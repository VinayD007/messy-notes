import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../packages/shared/src/types/database';
import type { Note, NoteRow } from '../packages/shared/src/types/note';
import { fetchRemoteNoteIds, pullNotePages } from '../packages/shared/src/sync/supabaseRemote';
import {
  coalesceOutboxMutation,
  getReadyOutboxMutations,
  uploadQueuedAttachments,
  rebaseOutboxMutation,
  replayOutboxQueue,
  type OutboxMutation,
  type OutboxReplayHooks,
  type SyncRemoteAdapter,
} from '../packages/shared/src/sync/outbox';

const userId = 'test-user';
const firstTime = '2026-12-03T01:00:00.000Z';
const secondTime = '2026-12-03T01:01:00.000Z';

function note(id: string, updatedAt = firstTime): Note {
  return {
    id, user_id: userId, type: 'regular', title: null, favorite: false,
    pinned: false, pinned_at: null, deleted_at: null, photo_attachments: [],
    content: { body: 'test note', spans: [] },
    created_at: firstTime, updated_at: updatedAt,
  };
}

function mutation(operation: OutboxMutation['operation'], payload: Note | null, existing?: OutboxMutation) {
  return coalesceOutboxMutation({
    existing: existing ?? null,
    noteId: payload?.id ?? existing!.noteId,
    userId, operation, payload,
    serverUpdatedAt: existing?.baseUpdatedAt ?? null,
    nowIso: firstTime,
  });
}

function remote(overrides: Partial<SyncRemoteAdapter>): SyncRemoteAdapter {
  const unexpected = async () => { throw new Error('Unexpected remote call'); };
  return {
    upsertNote: unexpected,
    updateNoteIfUnmodified: unexpected,
    fetchRemoteNote: unexpected,
    permanentDeleteNote: unexpected,
    ...overrides,
  };
}

function hooks(overrides: Partial<OutboxReplayHooks> = {}): OutboxReplayHooks {
  const unexpected = () => { throw new Error('Unexpected replay result'); };
  return { onSynced: unexpected, onDeleted: unexpected, onRetry: unexpected, ...overrides };
}

test('a soft delete preserves the queued create, and a permanent delete is replayed', async () => {
  const original = note('one');
  const create = mutation('create', original);
  const deleted = mutation('delete', { ...original, deleted_at: firstTime }, create);
  assert.equal(deleted.operation, 'create');
  assert.equal(deleted.payload?.deleted_at, firstTime);
  const permanent = mutation('perm_delete', null, deleted);
  assert.ok(permanent.updatedAt > deleted.updatedAt);

  const deletedIds: string[] = [];
  await replayOutboxQueue([permanent], userId, remote({
    permanentDeleteNote: async (id) => { deletedIds.push(id); },
  }), hooks({ onDeleted: (item) => { assert.equal(item, permanent); } }));
  assert.deepEqual(deletedIds, [original.id]);
});

test('an acknowledgement rebases a newer edit or deletion without replacing it', async () => {
  const original = note('one');
  const create = mutation('create', original);
  for (const pending of [
    mutation('update', { ...original, title: 'newer edit' }, create),
    mutation('perm_delete', null, create),
  ]) {
    await replayOutboxQueue([create], userId, remote({
      upsertNote: async () => note('one', secondTime),
    }), hooks({
      onSynced: (sent, row) => {
        const rebased = rebaseOutboxMutation(pending, row.updated_at);
        assert.ok(rebased.updatedAt > sent.updatedAt);
        assert.equal(rebased.baseUpdatedAt, secondTime);
        assert.equal(rebased.payload, pending.payload);
        assert.equal(rebased.operation, pending.operation === 'create' ? 'update' : 'perm_delete');
      },
    }));
  }
});

test('a failed attempt reports its original revision and leaves newer work identifiable', async () => {
  const original = note('one');
  const create = mutation('create', original);
  const newer = mutation('update', { ...original, title: 'newer edit' }, create);
  let retried: OutboxMutation | undefined;
  const result = await replayOutboxQueue([create], userId, remote({
    upsertNote: async () => { throw new Error('Disconnected'); },
  }), hooks({ onRetry: (item) => { retried = item; } }));
  assert.equal(result.failedCount, 1);
  assert.equal(retried?.updatedAt, create.updatedAt);
  assert.notEqual(retried?.updatedAt, newer.updatedAt);
  assert.equal(retried?.retryCount, 1);

  const skipped = await replayOutboxQueue([create], userId, remote({}), hooks({
    shouldReplay: async (item) => item.updatedAt === newer.updatedAt,
  }));
  assert.equal(skipped.syncedCount, 0);
  assert.equal(skipped.failedCount, 0);
});

test('devices replay their offline edits and converge on the newer write', async () => {
  let server = note('one');
  const left = { ...mutation('update', note('one', secondTime)), baseUpdatedAt: firstTime };
  const right = { ...left, payload: { ...note('one', firstTime), title: 'older edit' } };
  const adapter = remote({
    updateNoteIfUnmodified: async (value, expected) => {
      if (server.updated_at !== expected) return null;
      server = value;
      return server;
    },
    fetchRemoteNote: async () => server,
  });
  const snapshots: NoteRow[] = [];
  for (const queued of [left, right]) {
    await replayOutboxQueue([queued], userId, adapter, hooks({
      onSynced: (_sent, row) => { snapshots.push(row); },
    }));
  }
  assert.deepEqual(snapshots, [left.payload, left.payload]);
});

test('a third write during conflict resolution causes a retry instead of an overwrite', async () => {
  const original = note('one');
  const queued = {
    ...mutation('update', note('one', '2026-12-03T01:02:00.000Z')),
    baseUpdatedAt: original.updated_at,
  };
  const checks: string[] = [];
  const result = await replayOutboxQueue([queued], userId, remote({
    updateNoteIfUnmodified: async (_payload, timestamp) => {
      checks.push(timestamp);
      return null;
    },
    fetchRemoteNote: async () => note('one', secondTime),
  }), hooks({ onRetry: () => {} }));
  assert.deepEqual(checks, [firstTime, secondTime]);
  assert.equal(result.failedCount, 1);
});

function pagedSupabase(rows: NoteRow[], failOnRequest = 0) {
  let requests = 0;
  return {
    from() {
      let selected = '*';
      const order: string[] = [];
      const filters: ((row: NoteRow) => boolean)[] = [];
      const query = {
        select(columns: string) { selected = columns; return query; },
        eq(column: 'user_id', value: string) {
          filters.push((row) => row[column] === value);
          return query;
        },
        order(column: string) { order.push(column); return query; },
        limit() { return query; },
        gte(column: 'updated_at', value: string) {
          filters.push((row) => row[column] >= value);
          return query;
        },
        gt(column: 'id', value: string) {
          filters.push((row) => row[column] > value);
          return query;
        },
        or(expression: string) {
          const parsed = /^updated_at\.gt\.(.+),and\(updated_at\.eq\.(.+),id\.gt\.(.+)\)$/.exec(expression);
          assert.ok(parsed);
          const [, timestamp, sameTimestamp, id] = parsed;
          filters.push((row) => row.updated_at > timestamp! ||
            (row.updated_at === sameTimestamp && row.id > id!));
          return query;
        },
        then(resolve: (result: unknown) => void) {
          requests += 1;
          if (requests === failOnRequest) {
            resolve({ data: null, error: { message: 'Page failed' } });
            return;
          }
          const results = rows.filter((row) => filters.every((filter) => filter(row)))
            .sort((a, b) => {
              if (order.includes('updated_at') && a.updated_at !== b.updated_at) {
                return a.updated_at.localeCompare(b.updated_at);
              }
              return a.id.localeCompare(b.id);
            })
            .slice(0, 1);
          resolve({ data: selected === 'id' ? results.map(({ id }) => ({ id })) : results, error: null });
        },
      };
      return query;
    },
  } as unknown as SupabaseClient<Database>;
}

test('pagination crosses timestamp ties and a server cap smaller than the requested page', async () => {
  const rows = [note('a', secondTime), note('b'), note('c')];
  const client = pagedSupabase(rows);
  assert.deepEqual([...await fetchRemoteNoteIds(client, userId)], ['a', 'b', 'c']);
  const applied: string[] = [];
  const newest = await pullNotePages(client, userId, firstTime, async (page) => {
    applied.push(...page.map(({ id }) => id));
  });
  assert.deepEqual(applied, ['b', 'c', 'a']);
  assert.equal(newest, secondTime);
});

test('a failed page rejects the complete ID scan so partial IDs cannot drive deletes', async () => {
  await assert.rejects(fetchRemoteNoteIds(pagedSupabase([note('a'), note('b')], 2), userId), /Page failed/);
});

test('a failed attachment stays queued while other uploads and notes can proceed', async () => {
  const failedPath = userId + '/one/id_broken.mp4';
  const goodPath = userId + '/two/id_working.mp4';
  const attempted: string[] = [];
  const result = await uploadQueuedAttachments(
    [failedPath, 'other-user/one/id_ignored.mp4', goodPath],
    userId,
    (path) => path,
    async (path) => {
      attempted.push(path);
      if (path === failedPath) throw new Error('Upload failed');
    }
  );
  const queued = [failedPath, goodPath].map((storagePath, index) => mutation('create', {
    ...note(String(index)),
    photo_attachments: [{
      id: storagePath, fileName: 'clip.mp4', storagePath, mimeType: 'video/mp4', type: 'video',
    }],
  }));
  assert.deepEqual(attempted, [failedPath, goodPath]);
  assert.equal(result.error, 'Attachment upload failed: broken.mp4');
  assert.deepEqual(getReadyOutboxMutations(queued, result.failedPaths), [queued[1]]);
});
