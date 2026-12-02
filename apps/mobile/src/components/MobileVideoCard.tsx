import { useEffect, useState } from 'react';
import { useEvent } from 'expo';
import * as FileSystem from 'expo-file-system';
import { useVideoPlayer, VideoView } from 'expo-video';
import { StyleSheet, Text, View } from 'react-native';
import { NOTE_PHOTOS_BUCKET, type MessyNotePalette, type NoteAttachment } from '@messy-notes/shared';
import { getLocalPhotoUri } from '../lib/photoStorage';
import { supabase } from '../lib/supabase';
import { useNotesStore } from '../store/notesStore';

export function MobileVideoCard({
  attachment,
  palette,
}: {
  attachment: NoteAttachment;
  palette: MessyNotePalette;
}) {
  const { fileName, storagePath } = attachment;
  const isOnline = useNotesStore((state) => state.isOnline);
  const [uri, setUri] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      const diskName = storagePath.split('/').pop() || fileName;
      const localUri = getLocalPhotoUri(diskName);
      const info = await FileSystem.getInfoAsync(localUri);
      let nextUri: string | null = info.exists ? localUri : null;
      if (!nextUri && isOnline) {
        const { data } = await supabase.storage.from(NOTE_PHOTOS_BUCKET)
          .createSignedUrl(storagePath, 3600);
        nextUri = data?.signedUrl ?? null;
      }
      if (active) {
        setUri(nextUri);
        setFailed(false);
      }
    })().catch(() => {
      if (active) setFailed(true);
    });

    return () => { active = false; };
  }, [fileName, storagePath, isOnline]);

  return (
    <View style={styles.card}>
      {uri && !failed ? <VideoPreview key={uri} uri={uri} fileName={fileName} palette={palette} /> : null}
      <Text numberOfLines={1} style={{ color: palette.textSecondary }}>
        {fileName}{!uri || failed ? ' · Video unavailable' : ''}
      </Text>
    </View>
  );
}

function VideoPreview({ uri, fileName, palette }: {
  uri: string;
  fileName: string;
  palette: MessyNotePalette;
}) {
  const player = useVideoPlayer(uri);
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  return status === 'error' ? (
    <Text style={{ color: palette.destructiveAction }}>Video unavailable</Text>
  ) : (
    <VideoView
      player={player}
      accessibilityLabel={fileName}
      nativeControls
      style={[styles.video, { backgroundColor: palette.surfaceElevated }]}
    />
  );
}

const styles = StyleSheet.create({
  card: { gap: 4, marginVertical: 6 },
  video: { width: '100%', aspectRatio: 16 / 9, borderRadius: 12, overflow: 'hidden' },
});
