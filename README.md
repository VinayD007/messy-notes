# MessyNotes (Android & Web + Supabase)

**MessyNotes** (`com.oneline.notes`) is an offline-first, real-time synced cross-platform notes application targeting **Android** and **Web**, backed by **Supabase** (PostgreSQL, Row Level Security, Realtime `postgres_changes`, and Private Storage).

## Tech Stack

- **Backend / Database:** Supabase (PostgreSQL, Row Level Security, Realtime `postgres_changes`, private `note-photos` Storage bucket up to 25 MB)
- **Web Client (`apps/web`):** React 18 + Vite 6 + TypeScript + Zustand + Dexie (IndexedDB `messynotes_web_db`)
- **Mobile Client (`apps/mobile`):** React Native 0.76 + Expo SDK 52 (Android-only, `com.oneline.notes`) + TypeScript + Zustand + `react-native-mmkv` (AES-encrypted storage) + `expo-secure-store` (chunked session persistence) + `@react-native-community/netinfo` + `expo-image-picker` + `expo-document-picker` + `expo-sharing`
- **Shared Domain & Sync (`packages/shared`):** `@messy-notes/shared` — polymorphic note & multi-file attachment models (`NoteAttachment`), ordering/pinning invariants, monospace backtick parser & span offset tracker, URL extraction & partial-copy tokenizer, coalesced mutation outbox & LWW replay engine (`coalesceOutboxMutation`, `replayOutboxQueue`, `createSupabaseNotesRemote`), resilient Supabase client helpers (`sb_publishable_` + JWT key support, `createResilientFetch`), and Material 3 Expressive Violet (`#6750A4`) Light & Dark theme tokens with `Google Sans` typography

## Repository Structure

```text
messy-notes/
├── .github/workflows/
│   └── android-build.yml
├── package.json
├── tsconfig.base.json
├── Project-Architecture.md
├── projectContext.md
├── README.md
├── supabase/
│   ├── config.toml
│   └── migrations/
│       ├── 20261110000001_create_notes_schema.sql
│       ├── 20261110000002_storage_bucket_fix.sql
│       ├── 20261128000001_expand_attachments_bucket.sql
│       └── 20261203000001_limit_category_pins.sql
├── packages/
│   └── shared/
│       └── src/
│           ├── index.ts
│           ├── lib/ (supabaseClientHelpers.ts)
│           ├── sync/ (merge.ts, outbox.ts, supabaseRemote.ts)
│           ├── types/ (note.ts, database.ts)
│           ├── utils/ (monospace.ts, urls.ts)
│           └── theme/ (tokens.ts)
├── apps/
│   ├── web/
│   │   ├── public/ (favicon.ico, favicon.png, icon-192.png, icon-512.png, manifest.webmanifest)
│   │   └── src/
│   │       ├── App.tsx
│   │       ├── lib/ (supabase.ts, localDb.ts)
│   │       ├── sync/webSyncEngine.ts
│   │       ├── store/ (authStore.ts, notesStore.ts)
│   │       └── components/ (AuthForm.tsx, BottomComposer.tsx, DocumentCard.tsx, HeaderAndDrawer.tsx, MaterialIcons.tsx, NoteBubble.tsx, NoteDialogs.tsx, PlainTextView.tsx)
│   └── mobile/
│       ├── app.json
│       ├── plugins/withMessyNotesApkName.js
│       └── src/
│           ├── App.tsx
│           ├── lib/ (supabase.ts, mmkvStorage.ts, photoStorage.ts)
│           ├── sync/syncEngine.ts
│           ├── store/ (authStore.ts, notesStore.ts, themeStore.ts)
│           ├── components/ (MobileDialogs.tsx, MobileDocumentCard.tsx, MobileNoteBubble.tsx, MobilePlainTextView.tsx)
│           └── screens/ (AuthScreen.tsx, FeedScreen.tsx)
```

## Key Architectural Guarantees

1. **Polymorphic Note Types (`regular`, `field`, `list`):**
   - `regular`: plain text body (no Markdown parsing) + inline `TextSpan` monospace offsets (`parseBackticksToSpans` + `Mono` selection toggle + tap-to-copy chips) and auto-detected clickable URLs.
   - `field`: ordered `FieldValueEntry` key/value pairs with keyboard `Enter`/Next row insertion, optional title, and `1. field = value` grouped compilation.
   - `list`: ordered `ListRowEntry` checklist items with optional title and numbered compilation.
2. **Multi-File Media & Document Attachments (`NoteAttachment`):**
   - Supports images, videos, and documents (`.pdf`, `.xls`, `.xlsx`, `.csv`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.txt`, `.zip`) up to **12 attachments per note** and **25 MB per file** (`MAX_ATTACHMENT_SIZE_BYTES`), while remaining backward compatible with legacy image notes.
   - **Mobile:** Clip button opens an action sheet for **Photos & Videos** (`expo-image-picker`) or **Documents & Files** (`expo-document-picker` with `copyToCacheDirectory: true`, `multiple: true`). Attached documents render as compact `MobileDocumentCard` badges and open/download via `expo-sharing`.
   - **Web:** File inputs accept images, videos, and documents via `WEB_ATTACHMENT_ACCEPT`, rendering `DocumentCard` items that open PDFs/text in a new tab or download files with their original filename.
   - **Video:** Feed and detail cards use browser video controls on Web and Expo Video on Android. Queued local videos can play before upload.
   - **Copy Rule:** Media/document-only notes with no text disable Copy / Copy Partially and display `'No Text Found'` when tapped.
3. **Feed Ordering, Pinning, Favorites & Bin Invariants:**
   - Feed sorts newest-first by `created_at DESC`; unchanged edits are suppressed (`hasNotePatchChanges`) and valid edits update `updated_at` only without reordering the feed.
   - Category pinning (max **2 pinned notes per category**) applies strictly inside `Notes`, `Fields-Values`, and `Lists` tabs — ignored in `All`, `Favorites`, and `Bin`.
   - Supabase enforces the two-pin limit when devices write concurrently.
   - Soft-deleting a pinned note clears its pin; Undo from the snackbar restores the pin only if `< 2` pins exist in that category.
4. **Real-Time, Offline-First Sync & Theme Support:**
   - **Web:** Caches notes, coalesced outbox mutations, and attachment `Blob`s in IndexedDB (`messynotes_web_db` via Dexie), hydrates immediately offline, subscribes to Realtime `notes:user:${userId}` (`postgres_changes`), and replays queued mutations automatically on `online` events with LWW conflict resolution.
   - **Mobile:** Persists preferences/cached user synchronously in `messynotes-prefs` and notes/outbox/`photo_outbox` entries in AES-encrypted `react-native-mmkv` storage (`messynotes-data-v1` keyed via `expo-secure-store`), replays queued mutations and attachment uploads on `@react-native-community/netinfo` reconnect / `AppState` foreground / Realtime recovery, and syncs Light/Dark status bar styles cleanly from root `App.tsx`.

## Setup & Commands

1. Run the SQL migrations in order in your Supabase SQL Editor (or via `supabase db push`):
   - `supabase/migrations/20261110000001_create_notes_schema.sql`
   - `supabase/migrations/20261110000002_storage_bucket_fix.sql`
   - `supabase/migrations/20261128000001_expand_attachments_bucket.sql`
   - `supabase/migrations/20261203000001_limit_category_pins.sql`
2. Copy `apps/web/.env.example` to `apps/web/.env` and `apps/mobile/.env.example` to `apps/mobile/.env` with your Supabase URL and Anon/Publishable key (`sb_publishable_...` or JWT).
3. Install dependencies, verify types, and run or build the Web client:
   ```bash
   npm install
   npm run typecheck
   npm run dev:web
   npm run build:web
   ```
4. Build the Android release APK (`MessyNotes.apk`) locally (requires JDK 21 and Android SDK) or launch via USB/ADB:
   ```powershell
   $env:JAVA_HOME="C:\Program Files\Java\jdk-21"
   $env:ANDROID_HOME="C:\Users\Lenovo\AppData\Local\Android\Sdk"
   $env:NODE_ENV="production"
   cd apps\mobile\android
   .\gradlew.bat assembleRelease --no-daemon
   ```
   ```powershell
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
   & "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:8081 tcp:8081
   npm run dev:android:usb
   ```

## Sync verification

Use the same test account on Web and Android. Use disposable notes and attachments.

1. Go offline on each client. Create a note, edit an existing note, and move another note to the Bin. Reconnect and check that both clients show the same changes.
2. Edit the same note offline on both clients. Reconnect in sequence and check that the newest update wins.
3. Permanently delete a note from the Bin on one client. Check that it disappears from the other client after synchronization.
4. Pin two different notes from the two clients when the category already has one pin. Check that both clients converge on two pins.
5. Attach an MP4 on each client. Play it before upload and then on the other client after sync.

Run `npm test` for the automated sync regression checks.
