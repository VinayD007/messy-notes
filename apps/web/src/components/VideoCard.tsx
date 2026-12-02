import { useEffect, useState } from 'react';
import type { NoteAttachment } from '@messy-notes/shared';
import { webLocalDb } from '../lib/localDb';
import { useNotesStore } from '../store/notesStore';

export function VideoCard({ attachment }: { attachment: NoteAttachment }) {
  const { fileName, storagePath } = attachment;
  const getSignedPhotoUrl = useNotesStore((state) => state.getSignedPhotoUrl);
  const isOnline = useNotesStore((state) => state.isOnline);
  const dirty = useNotesStore((state) => state.dirtyIds.has(storagePath.split('/')[1] ?? ''));
  const [url, setUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let objectUrl: string | undefined;
    void (async () => {
      const local = await webLocalDb.photoOutbox.get(storagePath);
      if (!active) return;
      if (local) objectUrl = URL.createObjectURL(local.blob);
      const nextUrl = objectUrl ?? await getSignedPhotoUrl(storagePath);
      if (active) {
        setUrl(nextUrl);
        setFailed(false);
      }
    })().catch(() => {
      if (active) setFailed(true);
    });

    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [storagePath, getSignedPhotoUrl, isOnline, dirty]);

  return (
    <figure
      className="video-card"
      onClick={(event) => event.stopPropagation()}
      onPointerDown={(event) => event.stopPropagation()}
    >
      {url && !failed ? (
        <video
          aria-label={fileName}
          controls
          playsInline
          preload="metadata"
          src={url}
          onError={() => setFailed(true)}
        />
      ) : null}
      <figcaption>{fileName}{!url || failed ? ' · Video unavailable' : ''}</figcaption>
    </figure>
  );
}
