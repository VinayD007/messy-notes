import { useEffect, useState } from 'react';
import {
  getAttachmentType,
  isNoteEdited,
  type Note,
  type PhotoAttachment,
} from '@messy-notes/shared';
import { useNotesStore } from '../store/notesStore';
import { VideoCard } from './VideoCard';
import { DocumentCard } from './DocumentCard';
import { CheckIcon, PushPinIcon, StarIcon } from './MaterialIcons';
import { PlainTextView } from './PlainTextView';

interface NoteBubbleProps {
  note: Note;
  isSelected: boolean;
  selectionMode: boolean;
  showPinBadge: boolean;
  onOpenOptions: (note: Note) => void;
  onRequestOpenLink: (normalizedUrl: string) => void;
  onPreviewPhoto: (url: string) => void;
}

export function NoteBubble({
  note,
  isSelected,
  selectionMode,
  showPinBadge,
  onOpenOptions,
  onRequestOpenLink,
  onPreviewPhoto,
}: NoteBubbleProps) {
  const {
    dirtyIds,
    toggleSelectNote,
    showSnackbar,
    getSignedPhotoUrl,
  } = useNotesStore();
  const isDirty = dirtyIds.has(note.id);
  const [photoUrls, setPhotoUrls] = useState<Record<string, string>>({});

  const imageAttachments = note.photo_attachments.filter(
    (att) => (att.type ?? getAttachmentType(att.mimeType, att.fileName)) === 'image'
  );
  const videoAttachments = note.photo_attachments.filter(
    (att) => (att.type ?? getAttachmentType(att.mimeType, att.fileName)) === 'video'
  );
  const documentAttachments = note.photo_attachments.filter(
    (att) => (att.type ?? getAttachmentType(att.mimeType, att.fileName)) === 'document'
  );

  useEffect(() => {
    let mounted = true;
    if (imageAttachments.length === 0) {
      setPhotoUrls({});
      return;
    }

    void Promise.all(
      imageAttachments.map(async (photo) => {
        const url = await getSignedPhotoUrl(photo.storagePath);
        return [photo.id, url] as const;
      })
    ).then((entries) => {
      if (!mounted) return;
      const next: Record<string, string> = {};
      for (const [id, url] of entries) {
        if (url) next[id] = url;
      }
      setPhotoUrls(next);
    });

    return () => {
      mounted = false;
    };
  }, [note.photo_attachments, getSignedPhotoUrl]);

  const handleBubbleClick = () => {
    if (selectionMode) {
      toggleSelectNote(note.id);
      return;
    }
    onOpenOptions(note);
  };

  const handleCopyMono = async (snippet: string) => {
    if (selectionMode) {
      toggleSelectNote(note.id);
      return;
    }
    await navigator.clipboard.writeText(snippet);
    showSnackbar({ message: `Copied: ${snippet}` });
  };

  return (
    <article
      className={`note-bubble ${isSelected ? 'selected' : ''}`}
      onClick={handleBubbleClick}
      onContextMenu={(e) => {
        e.preventDefault();
        toggleSelectNote(note.id);
      }}
      tabIndex={0}
      role="button"
    >
      {(note.favorite || isDirty || (showPinBadge && note.pinned) || selectionMode) && (
        <div className="bubble-top-row">
          <div className="bubble-badges">
            {note.favorite && (
              <span className="star-badge" title="Favorite">
                <StarIcon size={16} />
              </span>
            )}
            {isDirty && <span className="queued-tag">Queued</span>}
          </div>

          <div className="bubble-top-right">
            {showPinBadge && note.pinned && (
              <span className="pin-badge" title="Pinned">
                <PushPinIcon size={15} />
              </span>
            )}
            {selectionMode && (
              <span className={`select-circle ${isSelected ? 'checked' : ''}`}>
                {isSelected ? <CheckIcon size={14} /> : null}
              </span>
            )}
          </div>
        </div>
      )}

      {note.title ? <h3 className="bubble-title">{note.title}</h3> : null}

      {note.type === 'regular' && (
        <div className="bubble-text">
          <PlainTextView
            body={note.content.body}
            spans={note.content.spans}
            stopBubbleClick
            onCopyMono={(snippet) => {
              void handleCopyMono(snippet);
            }}
            onOpenLink={(href) => {
              if (selectionMode) {
                toggleSelectNote(note.id);
              } else {
                onRequestOpenLink(href);
              }
            }}
          />
        </div>
      )}

      {note.type === 'field' && (
        <div className="bubble-structured-list">
          {[...note.content.fields]
            .sort((a, b) => a.insertionOrder - b.insertionOrder)
            .map((entry, idx) => (
              <div key={entry.id} className="bubble-field-row">
                <span className="row-num">{idx + 1}.</span>
                <span className="field-name">{entry.field}</span>
                <span className="field-eq">=</span>
                <button
                  type="button"
                  className="field-val-mono"
                  title="Click to copy value"
                  onClick={(e) => {
                    if (selectionMode) {
                      return;
                    }
                    e.stopPropagation();
                    void handleCopyMono(entry.value);
                  }}
                >
                  {entry.value}
                </button>
              </div>
            ))}
        </div>
      )}

      {note.type === 'list' && (
        <div className="bubble-structured-list">
          {[...note.content.items]
            .sort((a, b) => a.insertionOrder - b.insertionOrder)
            .map((item, idx) => (
              <div key={item.id} className="bubble-list-row">
                <span className="row-num">{idx + 1}.</span>
                <span className="list-val">{item.value}</span>
              </div>
            ))}
        </div>
      )}

      {imageAttachments.length > 0 && (
        <PhotoStrip
          attachments={imageAttachments}
          photoUrls={photoUrls}
          onPreviewPhoto={onPreviewPhoto}
        />
      )}

      {!selectionMode && videoAttachments.map((video) => (
        <VideoCard key={video.id} attachment={video} />
      ))}
      {documentAttachments.length > 0 && (
        <div className="document-list">
          {documentAttachments.map((doc) => (
            <DocumentCard key={doc.id} attachment={doc} />
          ))}
        </div>
      )}

      <div className="bubble-footer">
        <span className="bubble-time">
          {new Date(note.created_at).toLocaleString([], {
            month: 'short',
            day: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {isNoteEdited(note) ? ' · edited' : ''}
        </span>
        {!selectionMode && (
          <button
            type="button"
            className="bubble-select-trigger"
            onClick={(e) => {
              e.stopPropagation();
              toggleSelectNote(note.id);
            }}
          >
            Select
          </button>
        )}
      </div>
    </article>
  );
}

function PhotoStrip({
  attachments,
  photoUrls,
  onPreviewPhoto,
}: {
  attachments: PhotoAttachment[];
  photoUrls: Record<string, string>;
  onPreviewPhoto: (url: string) => void;
}) {
  return (
    <div className="photo-strip">
      {attachments.map((photo) => {
        const url = photoUrls[photo.id];
        return url ? (
          <button
            key={photo.id}
            type="button"
            className="photo-thumb-btn"
            onClick={(e) => {
              e.stopPropagation();
              onPreviewPhoto(url);
            }}
          >
            <img src={url} alt={photo.fileName} className="photo-thumb" />
          </button>
        ) : (
          <div key={photo.id} className="photo-unavailable">
            Image
          </div>
        );
      })}
    </div>
  );
}
