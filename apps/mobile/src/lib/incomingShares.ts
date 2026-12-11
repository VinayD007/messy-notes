import * as FileSystem from 'expo-file-system';
import { DeviceEventEmitter, NativeModules } from 'react-native';

export interface DraftAttachment {
  uri: string;
  name?: string;
  mimeType?: string;
  size?: number;
}

export interface IncomingShare {
  text: string;
  images: DraftAttachment[];
  skippedImages: boolean;
}

const nativeShare = NativeModules.MessyNotesIncomingShare as
  | { takePendingShares: () => Promise<IncomingShare[]> }
  | undefined;

export function listenForIncomingShares(onShares: (shares: IncomingShare[]) => void): () => void {
  let active = true;
  const drain = () => {
    void nativeShare?.takePendingShares().then((shares) => {
      if (active && shares.length) onShares(shares);
    }).catch(() => {});
  };
  const subscription = DeviceEventEmitter.addListener('messyNotesShareReceived', drain);
  drain();
  return () => {
    active = false;
    subscription.remove();
  };
}

export function removeSharedDraftFile(attachment: DraftAttachment): void {
  const directory = FileSystem.cacheDirectory;
  if (directory && attachment.uri.startsWith(`${directory}incoming-shares/`)) {
    void FileSystem.deleteAsync(attachment.uri, { idempotent: true }).catch(() => {});
  }
}
