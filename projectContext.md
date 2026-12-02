# MessyNotes — Project Context

> **Repository:** `https://github.com/VinayD007/messy-notes` (`main`)
> **App Package ID (Android):** `com.oneline.notes` (`MessyNotes.apk`)
> **Production Web URL:** `https://messy-notes-one.vercel.app/`

MessyNotes is an offline-first, real-time synced cross-platform notes application targeting **Android** (React Native / Expo SDK 52) and **Web** (React 18 + Vite + Dexie/IndexedDB), backed by **Supabase** (PostgreSQL, Row Level Security, Realtime `postgres_changes`, and Private Storage).

---

## 1. Monorepo Structure

```text
messy-notes/
├── .github/workflows/
│   └── android-build.yml                # GitHub Actions CI: secret preflight, .env injection, Gradle release APK build
├── package.json                         # Root npm workspaces ("packages/*", "apps/*") & scripts
├── tsconfig.base.json
├── Project-Architecture.md              # Design system & layout architecture specification
├── projectContext.md                    # Comprehensive engineering & architecture reference (this file)
├── README.md
├── packages/shared/                     # @messy-notes/shared
│   └── src/
│       ├── index.ts
│       ├── lib/supabaseClientHelpers.ts # Multi-source env resolution, sb_publishable_ & JWT keys, resilient fetch, diagnostics
│       ├── sync/
│       │   ├── merge.ts                 # LWW conflict resolution & Realtime payload reducer
│       │   ├── outbox.ts                # Coalesced mutation queue & optimistic concurrency replay engine
│       │   └── supabaseRemote.ts        # PostgREST remote adapter & Storage upload with bucket self-healing
│       ├── theme/tokens.ts              # M3 Expressive Dark/Light palettes, motion springs, metrics, Google Sans typography
│       ├── types/
│       │   ├── database.ts              # Supabase typed Database schema
│       │   └── note.ts                  # Note/Attachment domain models, badges, size checks, feed/search/pin helpers
│       └── utils/
│           ├── monospace.ts             # Backtick parsing (`code`), span offset tracking across edits/trims
│           └── urls.ts                  # Plain-text segmented rendering (mono > url > plain) & URL normalization
├── apps/mobile/                         # @messy-notes/mobile (Expo SDK 52, Android-only)
│   ├── app.json                         # App icons (#FEC900 adaptive icon bg), permissions, withMessyNotesApkName plugin
│   ├── metro.config.js
│   ├── plugins/withMessyNotesApkName.js # Config plugin renaming variant output APKs to MessyNotes.apk
│   ├── android/                         # Native Gradle project (JDK 21, SDK 35, Hermes, arm64-v8a + armeabi-v7a)
│   └── src/
│       ├── App.tsx                      # SafeAreaProvider, root StatusBar + RnStatusBar theme sync, auth/sync bootstrap
│       ├── components/
│       │   ├── MobileDialogs.tsx        # Confirm dialog, options sheet, detail modal, editors, partial copy modal
│       │   ├── MobileDocumentCard.tsx   # Compact file card with type badge, size, tap-to-download/share
│       │   ├── MobileNoteBubble.tsx     # Animated note bubble (image grid + document cards + monospace quick-copy)
│       │   └── MobilePlainTextView.tsx  # Plain-text renderer (mono pills + URL links; no Markdown)
│       ├── lib/
│       │   ├── mmkvStorage.ts           # Unencrypted prefs MMKV + AES-encrypted data MMKV (16-byte SecureStore key)
│       │   ├── photoStorage.ts          # Private note_photos/ cache, attachment copy, Sharing/Linking opener, GC
│       │   └── supabase.ts              # Chunked SecureStore adapter (1800B chunks) + resilient fetch client
│       ├── screens/
│       │   ├── AuthScreen.tsx           # Sign in / Sign up)
│       │   └── FeedScreen.tsx           # Left-aligned header, filter tabs + pager swipe, attachment action sheet, drawer
│       ├── store/
│       │   ├── authStore.ts             # Cached user boot, Supabase auth, signOut cleanup
│       │   ├── notesStore.ts            # Zustand notes state, attachment queueing, CRUD, selection, snackbar
│       │   └── themeStore.ts            # Synchronous dark/light preference persisted in MMKV
│       └── sync/syncEngine.ts           # NetInfo + AppState + Realtime + fallback polling + outbox/attachment flush
├── apps/web/                            # @messy-notes/web (Vite 6 + React 18)
│   ├── index.html                       # Google Fonts ('Google Sans'), favicons, PWA manifest
│   ├── vite.config.ts                   # Resolves @messy-notes/shared directly to source
│   ├── public/                          # icon-192.png, icon-512.png, favicon.png/.ico, manifest.webmanifest
│   └── src/
│       ├── App.tsx                      # Two-column desktop layout, Escape priority chain, theme toggle, photo lightbox
│       ├── index.css                    # M3 Expressive CSS variables (dark/light), layout, document cards
│       ├── components/
│       │   ├── AuthForm.tsx
│       │   ├── BottomComposer.tsx       # Floating composer pill, attachment chips, file size check, Ctrl+Enter send
│       │   ├── DocumentCard.tsx         # Web document card (opens PDF/text in new tab or triggers download)
│       │   ├── HeaderAndDrawer.tsx      # TopHeader (icon selection bar, Live/Syncing pill) & NavigationDrawer (with APK link)
│       │   ├── MaterialIcons.tsx        # Inline SVG Material icons
│       │   ├── NoteBubble.tsx           # Feed bubble with image strip + document list
│       │   ├── NoteDialogs.tsx          # Options modal, Detail modal, Expanded/Field/List editors, Partial Copy, Confirm
│       │   └── PlainTextView.tsx
│       ├── lib/
│       │   ├── localDb.ts               # Dexie IndexedDB (`messynotes_web_db`: notes, outbox, photoOutbox, meta)
│       │   └── supabase.ts              # Vite env + global config client with resilient fetch
│       ├── store/
│       │   ├── authStore.ts
│       │   └── notesStore.ts
│       └── sync/webSyncEngine.ts        # Online/offline events, IndexedDB cache, Realtime, fallback polling, outbox
└── supabase/
    ├── config.toml
    └── migrations/
        ├── 20261110000001_create_notes_schema.sql
        ├── 20261110000002_storage_bucket_fix.sql
        ├── 20261128000001_expand_attachments_bucket.sql
        └── 20261203000001_limit_category_pins.sql
```

---

## 2. Tech Stack & Key Dependencies

- **Language & Tooling:** TypeScript `^5.7.2` (workspaces managed via root `package.json`)
- **Backend SDK:** `@supabase/supabase-js` `^2.49.1`
- **State Management:** `zustand` `^5.0.3`
- **Mobile (`@messy-notes/mobile`):**
  - `expo` `~52.0.0`, `react` `18.3.1`, `react-native` `0.76.7` (Hermes enabled, `newArchEnabled=false`)
  - Local persistence & auth: `react-native-mmkv` `^2.12.2`, `expo-secure-store` `~14.0.1`, `expo-crypto` `~14.0.2`
  - Connectivity & media/files: `@react-native-community/netinfo` `11.4.1`, `expo-file-system` `~18.0.12`, `expo-image-picker` `~16.0.6`, `expo-document-picker` (`~13.0.3`), `expo-media-library` `~17.0.6`, `expo-sharing` (`~13.0.1`)
  - UI & feedback: `@expo/vector-icons` `^14.0.4`, `react-native-safe-area-context` `4.12.0`, `expo-clipboard` `~7.0.1`, `expo-haptics` `~14.0.1`, `expo-status-bar` `~2.0.1`
- **Web (`@messy-notes/web`):**
  - `react` `^18.3.1`, `react-dom` `^18.3.1`, `vite` `^6.0.11`, `dexie` `^4.4.7`

---

## 3. Domain Model, Note Types & Attachments (`packages/shared/src/types/note.ts`)

### 3.1 Polymorphic Notes
Every note belongs to `NoteType = 'regular' | 'field' | 'list'`:
- **`regular`:** `{ body: string; spans: TextSpan[] }`
  - Inline backticks (e.g., `` `token` ``) are parsed via `parseBackticksToSpans` into monospace spans; multi-backtick blocks are preserved literally. No Markdown parsing is performed—plain text renders with monospace copy chips (tap-to-copy) and auto-detected clickable URLs (`urls.ts`).
  - `adjustSpansForTextChange` and `adjustSpansForTrim` keep monospace span indices aligned during edits.
- **`field`:** `{ fields: FieldValueEntry[] }` (`id`, `field`, `value`, `insertionOrder`)
  - Displayed as `idx. field = value` with tap-to-copy monospace value pills. Editors support keyboard `Enter`/`returnKeyType="next"` field-to-value and row-to-row insertion.
- **`list`:** `{ items: ListRowEntry[] }` (`id`, `value`, `checked`, `insertionOrder`)
  - Displayed as numbered checklist rows.

### 3.2 Ordering, Pinning, Search & Copy Invariants
- **Primary Feed Order:** Always sorted newest-first by `created_at DESC` (tie-broken by `id`). Editing updates `updated_at` only and never alters feed position.
- **Unchanged Edit Suppression:** `hasNotePatchChanges` compares trimmed title, serialized content, and attachments before creating an update mutation, avoiding false `updated_at` bumps or `"edited"` badges.
- **Category Pinning (`MAX_PINS_PER_CATEGORY = 2`):** `applyPinOrdering` places pinned notes at the top strictly inside `Notes`, `Fields-Values`, and `Lists` filter views; ignored in `All`, `Favorites`, and `Bin`. Soft-deleting clears `pinned` / `pinned_at`.
- **Copy / Copy Partially Rule:** `buildGroupedText` compiles title + body or numbered rows. `hasCopyableText(note)` checks whether `buildGroupedText(note).trim().length > 0`. Notes containing **only media/documents and no text** disable Copy / Copy Partially actions and display the snackbar `"No Text Found"` when tapped.
- **Search Isolation:** Separate per-view search queries are maintained for Home, Favorites, and Bin (`matchesSearchQuery` checks title, body, field keys/values, and list items).

### 3.3 Multi-File Attachments & Documents
- **Schema (`NoteAttachment`, aliased as `PhotoAttachment` for backward compatibility):**
  ```ts
  export type AttachmentType = 'image' | 'video' | 'document';
  export interface NoteAttachment {
    id: string;
    fileName: string;
    storagePath: string; // `${userId}/${noteId}/${diskFileName}`
    mimeType: string;
    type: AttachmentType;
    fileSize?: number;
    url?: string;
  }
  ```
- **Limits & Validation:**
  - Maximum `12` attachments per note (`MAX_ATTACHMENTS_PER_NOTE` / `MAX_PHOTOS_PER_NOTE = 12`, also enforced by Postgres `CHECK` constraint).
  - Maximum `25 MB` (`26,214,400` bytes / `MAX_ATTACHMENT_SIZE_BYTES`) client-side limit checked before queueing via `validateAttachmentSize` and inline picker checks, showing clear error snackbars if exceeded.
- **Backward Compatibility:** `toDomainNote` normalizes legacy `photo_attachments` entries lacking `type`, `fileName`, or `fileSize` using `getAttachmentType(mimeType, fileName)`.
- **Badge & Formatting Helpers:**
  - `formatFileSize(bytes)` -> `B` / `KB` / `MB`.
  - `getDocumentBadge(mimeType, fileName)` returns extension label and accent color (`PDF` `#EF4444`, `XLS`/`XLSX`/`CSV` `#10B981`, `DOC`/`DOCX` `#3B82F6`, `PPT`/`PPTX` `#F97316`, `TXT`/`MD`/`JSON`/`RTF`/`LOG` `#6B7280`, `ZIP`/`RAR`/`7Z`/`TAR`/`GZ` `#8B5CF6`, fallback `FILE` `#6366F1`).
  - `WEB_ATTACHMENT_ACCEPT` enables `image/*`, `video/*`, `.pdf`, `.xls`, `.xlsx`, `.csv`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.txt`, `.zip`.

---

## 4. Supabase Backend, Auth & Resilient Client Setup

### 4.1 Database & Storage (`supabase/migrations/`)
- **`20261110000001_create_notes_schema.sql`:**
  - `public.notes` table with `note_type` enum (`'regular' | 'field' | 'list'`), JSONB shape constraints, max-12 `photo_attachments` constraint, pin/deleted consistency constraint, user-scoped RLS policies, delta sync index `(user_id, updated_at DESC)`, category/favorites/bin partial indexes, and `handle_notes_before_write()` trigger.
- **`20261110000002_storage_bucket_fix.sql` & `20261128000001_expand_attachments_bucket.sql`:**
  - Private Storage bucket `note-photos` (`NOTE_PHOTOS_BUCKET = 'note-photos'`) expanded to `26,214,400` bytes (25 MB) and `allowed_mime_types = NULL` (allows images, videos, PDFs, Office docs, text, and archives).
  - Idempotent `public.ensure_note_photos_bucket()` `SECURITY DEFINER` RPC allows authenticated clients to self-heal if the bucket does not yet exist (`supabaseRemote.ts` retries bucket creation + RPC on `"Bucket not found"` errors).

- **`20261203000001_limit_category_pins.sql`:** Serializes new pin requests per account and clears any pin beyond two in a category.

### 4.2 Client Initialization & Network Hardening (`packages/shared/src/lib/supabaseClientHelpers.ts`)
- **`resolveSupabaseConfig` & `normalizeEnvValue`:**
  - Strips accidental whitespace, `\r`/`\n`/`\t`, and surrounding quotes from build-injected variables.
  - Fallback resolution order:
    - **Mobile:** static `process.env.EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY` (required for `babel-preset-expo` build-time inlining) -> `Constants.expoConfig?.extra` -> `globalThis.__MESSY_NOTES_CONFIG__`.
    - **Web:** `import.meta.env.VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` -> `globalThis.__MESSY_NOTES_CONFIG__`.
  - Missing config never crashes module import; instead `isSupabaseConfigured = false` surfaces `SUPABASE_CONFIG_ERROR` gracefully in auth UI.
- **API Key Format Compatibility (`detectSupabaseKeyFormat`):**
  - Accepts both Supabase's modern `sb_publishable_*` keys and legacy `eyJ...` JWT keys without strict JWT regex rejection.
- **Resilient Fetch (`createResilientFetch`):**
  - Wraps global `fetch` with a `15,000 ms` `AbortController` timeout and exponential backoff retries (`maxNetworkRetries: 2`, `retryDelayMs: 350`) for safe idempotent requests (`GET`/`HEAD`) and a single transport-drop retry on `/auth/v1/token` password sign-in.
  - `formatSupabaseAuthError` translates raw `Network request failed`, timeouts, and DNS/TLS errors into actionable messages showing the masked Supabase URL.
- **Android Session Persistence (`ChunkedSecureStoreAdapter`):**
  - Splits Supabase auth session strings into `1800`-character chunks (`${key}__chunks`, `${key}__chunk_i`) in `expo-secure-store` to avoid Android's 2048-byte SecureStore item limit.
  - Registers `AppState` foreground/background listeners (`registerSupabaseAppStateRefresh`) to pause/resume auto-refresh cleanly.

---

## 5. Offline-First Storage & Real-Time Sync Architecture

### 5.1 Local Storage Engines
- **Mobile (`apps/mobile/src/lib/mmkvStorage.ts`):**
  - `messynotes-prefs` (unencrypted synchronous MMKV): stores UI theme mode (`theme_mode`) and cached user profile (`meta:cached_user`) so app launch and offline boot never block on SecureStore.
  - `messynotes-data-v1` (AES-encrypted MMKV keyed with a 16-byte key stored in SecureStore under `messynotes_mmkv_aes_key_v1`): stores cached notes (`note:<id>`), coalesced mutations (`outbox:<id>`), queued uploads (`photo_outbox:<storage_path>`), active user ID, and `last_pulled_at`.
  - **Local Attachment Cache (`apps/mobile/src/lib/photoStorage.ts`):** Copies picked media/documents into `${FileSystem.documentDirectory}note_photos/` using sanitized `${id}_${originalName}` disk filenames, records `fileSize` from picker or `FileSystem.getInfoAsync`, opens/downloads documents via `expo-sharing` (or signed URL fallback via `Linking`), and garbage-collects unreferenced files via `cleanupUnreferencedPhotos` only after clean sync.
- **Web (`apps/web/src/lib/localDb.ts`):**
  - Dexie IndexedDB database `messynotes_web_db` with object stores `notes`, `outbox`, `photoOutbox` (storing raw `Blob` objects offline), and `meta`.

### 5.2 Outbox Replay & Real-Time Synchronization
- **Outbox Coalescing (`coalesceOutboxMutation`):**
  - Combines sequential offline mutations on the same note (`create + update -> create`; deletions remain queued because a create can already be in flight).
- **Replay (`replayOutboxQueue`):**
  - Replays in `createdAt` order: flushes queued attachments first (`flushPhotoOutbox` / `flushWebPhotoOutbox`), then executes optimistic-concurrency updates (`updateNoteIfUnmodified` checking `updated_at`). On conflict, the newest `updated_at` wins. The server wins exact ties. If an attachment fails to upload, its note stays queued while unrelated notes continue to sync. Stale acknowledgments and retry results preserve newer queued edits.
- **Real-Time & Connectivity Triggers:**
  - Both `syncEngine.ts` (mobile) and `webSyncEngine.ts` (web) subscribe to Supabase Realtime channel `notes:user:${userId}` (`postgres_changes` on `public.notes` with `user_id=eq.${userId}`), passing `supabase.realtime.setAuth(session.access_token)`.
  - Incoming Realtime events update the local database and refresh the visible notes. Both caches keep pending local edits. Both clients page through note records and server IDs before reconciling permanent deletions.
  - Mobile triggers sync on `@react-native-community/netinfo` reconnect, `AppState === 'active'`, Realtime reconnect (3s timer), and 30s fallback polling when Realtime is disconnected.
  - Web triggers sync on browser `online`/`offline` events, `visibilitychange`, Realtime reconnect, and fallback polling.

---

## 6. UI, Navigation & Platform-Specific Details

### 6.1 Theme & Typography (`packages/shared/src/theme/tokens.ts`)
- **Material 3 Expressive Violet (`#6750A4`)** with full Dark (`bg: #0F0D13`, `surfaceCard: #1D1B20`, `noteBubbleAccent: #D0BCFF`) and Light (`bg: #FEF7FF`, `surfaceCard: #F3EDF7`, `noteBubbleAccent: #6750A4`) palettes.
- Typography uses **`Google Sans`** across Web (Google Fonts link in `index.html`) and Android (bundled `.ttf` weights 400/500/600/700 in `apps/mobile/android/app/src/main/res/font/google_sans.xml` registered in `MainActivity.kt`).

### 6.2 Mobile UI & Stability Rules (`apps/mobile/src/`)
- **Status Bar Management (Critical Android Rule):**
  - **Root Only:** [App.tsx](file:///C:/Users/Lenovo/.gemini/antigravity/scratch/messy-notes/apps/mobile/src/App.tsx) is the **sole** manager of `<StatusBar>` (`expo-status-bar`) and `RnStatusBar.setBarStyle` / `RnStatusBar.setBackgroundColor` across Light and Dark modes.
  - **No `<StatusBar>` Inside Modals:** Putting `<StatusBar translucent={false} ... />` inside React Native Android `<Modal>` components causes a native Android `WindowManager` dialog attachment crash on note tap (fixed in commit `dea7d88`). Transparent modals (`MobileConfirmDialog`, `MobileOptionsSheet`, `MobilePartialCopyModal`, attachment sheet) use `statusBarTranslucent` instead.
- **Header & Navigation (`FeedScreen.tsx`):**
  - Top bar features left-aligned hamburger menu button, stacked `MessyNotes` title + subtle status dot/text (`Live`, `Syncing...`, `Offline`) underneath, and right-aligned Expand Editor + Search icons.
  - Below the header sit four horizontal filter pills (`All`, `Notes`, `Fields-Values`, `Lists`) synchronized with a horizontal `ScrollView` pager (`screenWidth` pages) and edge-swipe gesture (`edgePanResponder` opens drawer from `All`, or steps backward across filter tabs).
  - Selection header replaces action text with clean icon buttons while preserving the `"N selected"` count.
- **Note Cards & Options:**
  - Note category type pills (`Note` / `Field-value` / `List`) are hidden on feed cards.
  - Note options bottom sheet header renders three action icons in exact left-to-right order: **View note detail** (`visibility`), **Pin** (`pin`/`pin-outline`), and **Favorite** (`star`/`star-border`).
  - Document attachments render as `MobileDocumentCard` components below any image thumbnails and inside `MobileNoteDetailModal`; tapping downloads if needed and opens via `expo-sharing`.
- **Bottom Input Bar & Attachment Sheet:**
  - Floating bottom input bar holds `"Start a Note..."`, attachment clip icon, and send button, with the morphing `+` FAB aligned directly above the send button (`Field-Value` / `List` quick-create pills).
  - Tapping the clip icon opens a bottom action sheet choosing between **Photos & Videos** (`ImagePicker`) and **Documents & Files** (`DocumentPicker` with `copyToCacheDirectory: true`, `multiple: true`).

- Android video cards use Expo Video with native playback controls and use the local file when it exists.

### 6.3 Web UI (`apps/web/src/`)
- Persistent 280px left sidebar (`>= 769px`, collapsing to drawer `<= 768px`) with clickable MessyNotes brand icon (`icon-192.png`), theme switch, `All Notes` + permanently indented sub-filter pills (`All`, `Notes`, `Fields-Values`, `Lists`), `Favorites`, `Bin`, **Download Android APK** link (`https://github.com/VinayD007/messy-notes`), and account email + Sign out footer pill.
- Top header mirrors mobile's stacked title + clickable `Live`/`Syncing...`/`Offline` status pill, Expand Editor, Search, and icon-based Selection actions.
- Web `DocumentCard` renders document badges and file sizes in both `NoteBubble` and `NoteDetailDialog`; clicking opens PDFs/text files in a new browser tab or downloads other documents with their original filename.

---

- Web video cards use browser playback controls and use the queued IndexedDB blob before upload.

## 7. Android Build, Icons & CI/CD

- **App Icons & Assets:**
  - Unified yellow-to-orange gradient notepad icon: bundled in `apps/mobile/assets/{icon,adaptive-icon}.png` (background `#FEC900`), regenerated Android `mipmap-*` launcher/foreground/round resources, and web `apps/web/public/{favicon.ico,favicon.png,icon-192.png,icon-512.png}` + sidebar brand icon.
- **Android Native Configuration:**
  - `AndroidManifest.xml`: Includes `INTERNET`, `ACCESS_NETWORK_STATE`, `READ_MEDIA_IMAGES`, storage permissions, `android:usesCleartextTraffic="false"`, and `android:networkSecurityConfig="@xml/network_security_config"` (trusting system CA anchors for `supabase.co` / `supabase.in`).
  - `settings.gradle`: Resolves `@react-native/gradle-plugin` and Expo autolinking statically across local and hoisted workspace `../../../node_modules`.
  - `build.gradle` & `gradle.properties`: Universal APK packaging `armeabi-v7a` and `arm64-v8a` (`splits.abi.enable false`), Hermes enabled, APK output named `MessyNotes.apk` (`withMessyNotesApkName.js`).
  - `proguard-rules.pro`: Keep rules for `com.oneline.notes.**`, RN/Hermes/TurboModules, Expo modules, MMKV, NetInfo, and SafeAreaContext.
- **Local Release APK Build (Windows PowerShell):**
  ```powershell
  $env:JAVA_HOME="C:\Program Files\Java\jdk-21"
  $env:ANDROID_HOME="C:\Users\Lenovo\AppData\Local\Android\Sdk"
  $env:NODE_ENV="production"
  cd apps\mobile\android
  .\gradlew.bat assembleRelease --no-daemon
  # Output: apps/mobile/android/app/build/outputs/apk/release/MessyNotes.apk
  ```
- **GitHub Actions (`.github/workflows/android-build.yml`):**
  - Runs on every push to `main` using JDK 21 + Android SDK 35.
  - Preflight Node script sanitizes `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_ANON_KEY`, logs masked URL & `keyFormat` (`publishable`/`jwt`/`custom`), verifies DNS resolution + HTTPS `/auth/v1/health`, writes `apps/mobile/.env` for Gradle, cleans it up after build (`if: always()`), and uploads `release-apk` artifact (`MessyNotes.apk`).

---

## 8. Workspace Verification Commands

```bash
npm run typecheck    # Runs tsc --noEmit across @messy-notes/shared, @messy-notes/mobile, and @messy-notes/web
npm run build:web    # Builds @messy-notes/web for production (tsc -b && vite build)
npm run dev:web      # Starts Vite dev server on port 5173
```
