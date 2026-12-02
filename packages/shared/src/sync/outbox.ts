import { compareIsoTimestamps, toDomainNote, type Note, type NoteRow } from '../types/note';
import { resolveNoteConflict } from './merge';

export type OutboxMutationType = 'create' | 'update' | 'delete' | 'perm_delete';

export interface OutboxMutation {
  noteId: string;
  userId: string;
  operation: OutboxMutationType;
  payload: Note | null;
  baseUpdatedAt: string | null;
  createdAt: string;
  updatedAt: string;
  retryCount: number;
  lastError: string | null;
}

export interface SyncRemoteAdapter {
  upsertNote: (note: Note) => Promise<NoteRow>;
  updateNoteIfUnmodified: (
    note: Note,
    expectedUpdatedAt: string
  ) => Promise<NoteRow | null>;
  fetchRemoteNote: (noteId: string, userId: string) => Promise<NoteRow | null>;
  permanentDeleteNote: (noteId: string, userId: string) => Promise<void>;
}

export interface OutboxReplayHooks {
  shouldReplay?: (mutation: OutboxMutation) => Promise<boolean>;
  onSynced: (mutation: OutboxMutation, serverRow: NoteRow) => Promise<void> | void;
  onDeleted: (mutation: OutboxMutation) => Promise<void> | void;
  onRetry: (
    updatedMutation: OutboxMutation,
    errorMessage: string
  ) => Promise<void> | void;
}

export interface OutboxReplayResult {
  syncedCount: number;
  failedCount: number;
  lastError: string | null;
}

/**
 * Coalesces sequential offline mutations targeting the same note so the outbox
 * replays only the minimal net state transition without duplicate network writes.
 * Keeps deletions queued because an earlier create may already be in flight.
 */
export function coalesceOutboxMutation(params: {
  existing: OutboxMutation | null;
  noteId: string;
  userId: string;
  operation: OutboxMutationType;
  payload: Note | null;
  serverUpdatedAt: string | null;
  nowIso?: string;
}): OutboxMutation {
  const { existing, noteId, userId, operation, payload, serverUpdatedAt } = params;
  const requestedTime = params.nowIso ?? new Date().toISOString();
  const previousTime = existing ? Date.parse(existing.updatedAt) : Number.NaN;
  const now = Date.parse(requestedTime) <= previousTime
    ? new Date(previousTime + 1).toISOString()
    : requestedTime;

  if (!existing) {
    return {
      noteId,
      userId,
      operation,
      payload,
      baseUpdatedAt: serverUpdatedAt,
      createdAt: now,
      updatedAt: now,
      retryCount: 0,
      lastError: null,
    };
  }

  const baseUpdatedAt = existing.baseUpdatedAt ?? serverUpdatedAt;

  if (operation === 'perm_delete') {
    return {
      ...existing,
      operation: 'perm_delete',
      payload: null,
      baseUpdatedAt,
      updatedAt: now,
      retryCount: 0,
      lastError: null,
    };
  }

  const nextOperation: OutboxMutationType =
    existing.operation === 'create'
      ? 'create'
      : operation;

  return {
    ...existing,
    operation: nextOperation,
    payload,
    baseUpdatedAt,
    updatedAt: now,
    retryCount: 0,
    lastError: null,
  };
}

export function rebaseOutboxMutation(
  pending: OutboxMutation,
  serverUpdatedAt: string
): OutboxMutation {
  return {
    ...pending,
    operation: pending.operation === 'create' ? 'update' : pending.operation,
    baseUpdatedAt: serverUpdatedAt,
    retryCount: 0,
    lastError: null,
  };
}

/**
 * Computes exponential retry delay (capped at 60 seconds) for failed outbox items.
 */
export function getRetryBackoffMs(retryCount: number): number {
  const exponent = Math.max(0, Math.min(retryCount, 6));
  return Math.min(60_000, 1_500 * Math.pow(2, exponent));
}

/**
 * Replays queued mutations sequentially against Supabase with optimistic
 * concurrency checks and Last-Write-Wins (updated_at) conflict resolution.
 */
export async function replayOutboxQueue(
  mutations: OutboxMutation[],
  userId: string,
  remote: SyncRemoteAdapter,
  hooks: OutboxReplayHooks
): Promise<OutboxReplayResult> {
  const ordered = [...mutations]
    .filter((m) => m.userId === userId)
    .sort((a, b) => compareIsoTimestamps(a.createdAt, b.createdAt));

  let syncedCount = 0;
  let failedCount = 0;
  let lastError: string | null = null;

  for (const mutation of ordered) {
    try {
      if (hooks.shouldReplay && !(await hooks.shouldReplay(mutation))) continue;

      if (mutation.operation === 'perm_delete') {
        await remote.permanentDeleteNote(mutation.noteId, userId);
        await hooks.onDeleted(mutation);
        syncedCount += 1;
        continue;
      }

      if (!mutation.payload) {
        await hooks.onDeleted(mutation);
        continue;
      }

      if (mutation.operation === 'create' || mutation.baseUpdatedAt === null) {
        const serverRow = await remote.upsertNote(mutation.payload);
        await hooks.onSynced(mutation, serverRow);
        syncedCount += 1;
        continue;
      }

      const matched = await remote.updateNoteIfUnmodified(
        mutation.payload,
        mutation.baseUpdatedAt
      );
      if (matched) {
        await hooks.onSynced(mutation, matched);
        syncedCount += 1;
        continue;
      }

      const remoteRow = await remote.fetchRemoteNote(mutation.noteId, userId);
      if (!remoteRow) {
        const recreated = await remote.upsertNote(mutation.payload);
        await hooks.onSynced(mutation, recreated);
        syncedCount += 1;
        continue;
      }

      const resolution = resolveNoteConflict(
        mutation.payload,
        toDomainNote(remoteRow)
      );

      if (resolution.winner === 'remote') {
        await hooks.onSynced(mutation, remoteRow);
      } else {
        const updated = await remote.updateNoteIfUnmodified(mutation.payload, remoteRow.updated_at);
        if (!updated) throw new Error('Note changed during synchronization. Retrying.');
        await hooks.onSynced(mutation, updated);
      }
      syncedCount += 1;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Mutation sync failed';
      failedCount += 1;
      lastError = message;
      await hooks.onRetry(
        {
          ...mutation,
          retryCount: mutation.retryCount + 1,
          lastError: message,
        },
        message
      );
      // Abort remaining FIFO queue items on failure to preserve ordering and avoid hammering offline sockets.
      break;
    }
  }

  return { syncedCount, failedCount, lastError };
}

export async function uploadQueuedAttachments<T>(
  entries: T[],
  userId: string,
  getPath: (entry: T) => string,
  upload: (entry: T) => Promise<void>
): Promise<{ failedPaths: Set<string>; error: string | null }> {
  const failedPaths = new Set<string>();
  const failedFiles: string[] = [];
  for (const entry of entries) {
    const path = getPath(entry);
    if (!path.startsWith(`${userId}/`)) continue;
    try {
      await upload(entry);
    } catch {
      failedPaths.add(path);
      const diskName = path.split('/').pop() ?? path;
      failedFiles.push(diskName.replace(/^[^_]+_/, ''));
    }
  }
  return {
    failedPaths,
    error: failedFiles.length ? `Attachment upload failed: ${failedFiles.join(', ')}` : null,
  };
}

export function getReadyOutboxMutations(
  mutations: OutboxMutation[],
  failedPaths: ReadonlySet<string>
): OutboxMutation[] {
  return mutations.filter((mutation) =>
    !mutation.payload?.photo_attachments.some((attachment) => failedPaths.has(attachment.storagePath))
  );
}
