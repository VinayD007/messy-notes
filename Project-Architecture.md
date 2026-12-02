# MessyNotes Project Architecture & Material 3 Design System

## 1. Repository Overview

MessyNotes is a cross-platform TypeScript monorepo sharing domain models, plain-text monospace/link utilities, offline-first synchronization logic, Supabase network hardening, and Material 3 design tokens between Web (`apps/web`) and Android (`apps/mobile`).

```text
messy-notes/
├── .github/workflows/
│   └── android-build.yml                # GitHub Actions CI preflight & Android release APK pipeline
├── apps/
│   ├── mobile/                          # Expo SDK 52 / React Native Android client (MMKV + NetInfo + Supabase)
│   └── web/                             # Vite + React Web client (IndexedDB/Dexie + Supabase)
├── packages/
│   └── shared/                          # @messy-notes/shared (types, sync/outbox, Supabase helpers, text spans, theme tokens)
├── supabase/
│   ├── config.toml                      # Supabase CLI configuration
│   └── migrations/                      # Postgres schema, RLS triggers, and 25 MB 'note-photos' bucket setup
├── Project-Architecture.md
├── projectContext.md
└── README.md
```

---

## 2. Mobile Material 3 Expressive Design System (`packages/shared/src/theme/tokens.ts`)

All visual, shape, motion, and typography tokens are centralized in `DarkMessNoteColors`, `LightMessNoteColors`, `MessNoteMetrics`, `MessNoteMotion`, and `MessNoteTypography` (seeded from **Violet Expressive `#6750A4`** for 412dp mobile viewports with 16dp outer gutters and 8dp intra-component spacing).

### 2.1 Violet Expressive Color Tokens (`DarkMessNoteColors` & `LightMessNoteColors`)

| Role | Token | Dark Value | Light Value | Usage |
| :--- | :--- | :--- | :--- | :--- |
| Screen Background | `bg`, `headerBg` | `#0F0D13` | `#FEF7FF` | Canvas across Auth, Feed, Search, Detail, Editor screens |
| Primary Surfaces | `surfaceCard`, `surfaceContainer`, `surfaceContainerLow` | `#1D1B20` / `#211F26` / `#19171D` | `#F3EDF7` / `#F3EDF7` / `#F7F2FA` | Navigation drawer, bottom sheets, dialogs, structured editor cards |
| Raised Surfaces | `surfaceElevated`, `surfaceContainerHigh`, `surfaceContainerHighest`, `monospaceBg` | `#2B2930` / `#36343B` | `#ECE6F0` / `#E6E0E9` | Floating pill BottomAppBar, search bar pills, document cards, unselected filter chips, monospace pills |
| Primary Accent | `noteBubbleAccent`, `linkAccent`, `monospaceText` | `#D0BCFF` | `#6750A4` / `#4F378B` (`monospaceText`) | Primary CTAs (Send, Save), selected note borders, active filter chips, status indicators |
| Content on Accent | `onAccent` | `#381E72` | `#FFFFFF` | High-contrast labels and icons rendered on accent fills |
| Primary Container | `primaryContainer` / `onPrimaryContainer` | `#4F378B` / `#EADDFF` | `#EADDFF` / `#21005D` | Quick-create FAB, active drawer item fill, active option toggles |
| Secondary Container | `secondaryContainer` / `onSecondaryContainer` | `#4A4458` / `#E8DEF8` | `#E8DEF8` / `#1D192B` | Theme switch icon button and secondary tonal controls |
| Primary Text | `textPrimary` | `#F5EFF7` | `#1D1B20` | Note body copy, headlines, dialog titles, drawer items |
| Secondary / Muted Text | `textSecondary` / `textMuted` | `#CAC4D0` / `#938F99` | `#49454F` / `#79747E` | Subtitles, descriptions, placeholders, timestamps, file sizes |
| Outlines & Hairlines | `borderSubtle`, `outlineVariant` | `#49454F` | `#CAC4D0` | Floating BottomAppBar pill outline, surface card borders, chip hairlines |
| Selected Tonal Fill | `selectedItemBackground` | `rgba(208, 188, 255, 0.2)` | `rgba(103, 80, 164, 0.14)` | Selected note fill and press state overlay |
| Destructive Actions | `destructiveAction` | `#FF5449` | `#B3261E` | Delete, Delete permanently, Empty bin, Discard changes, Sign out |
| Note Bubble Fill | `noteBubbleBackground` | `#1B1822` | `#F7F2FA` | Tonal note cards with `24dp` rounded corners |

- **App Icon & Branding:** Both Android (`apps/mobile/assets/{icon,adaptive-icon}.png`, `#FEC900` adaptive background, regenerated `mipmap-*` resources) and Web (`apps/web/public/{favicon.ico,favicon.png,icon-192.png,icon-512.png}`, sidebar brand logo) use the notepad icon on a yellow-to-orange gradient.

### 2.2 Shape, Rhythm & Spring Motion Tokens (`MessNoteMetrics`, `MessNoteMotion`)

| Token | Value | Application |
| :--- | :--- | :--- |
| `outerGutter` / `intraSpacing` | `16dp` / `8dp` | Consistent 16dp outer gutters and 8dp intra-component spacing across TopAppBar, Filter chips, Note cards, and Floating Pill BottomAppBar |
| `dialogCornerRadius` / `heroCornerRadius` | `32dp` / `30dp` | M3E dialogs, bottom sheet top corners |
| `noteCardCornerRadius` | `24dp` | Feed note bubbles (`MobileNoteBubble`) with spring press scale (`0.96`) |
| `fabSize` / `fabCornerRadius` | `56dp` / `18dp` | Expressive squircle quick-create `+` FAB aligned directly above Send in the floating BottomAppBar |
| `MessNoteMotion` | `expressiveFast` (`360/19`), `expressiveSpatial` (`240/18`) | M3E bouncy spring physics for card press feedback, drawer transitions, and morphing `+` menu pills |

### 2.3 Typographic Hierarchy & Accessibility Scaling (`MessNoteTypography`)

Both Web (`apps/web/index.html` Google Fonts stylesheet + `--font-sans: 'Google Sans', Roboto, sans-serif`) and Android (`apps/mobile/android/app/src/main/res/font/google_sans.xml` bundling `400`, `500`, `600`, and `700` `.ttf` weights registered via `ReactFontManager` in `MainActivity.kt` and `MessNoteFontFamily.regular = 'Google Sans'`) use `'Google Sans'` with the M3E Emphasized type scale:

- `displayHeadline`: `30sp` / `36` (`700`, tracking `-0.8`) — Auth display headline
- `titleLarge`: `22sp` / `28` (`700`, tracking `-0.45`) — TopAppBar title (`MessyNotes`, `Favorites`, `Bin`), drawer title, M3E dialog titles
- `titleMedium`: `16sp` / `22` (`700`, tracking `-0.15`) — Note titles, bottom sheet header, empty state headlines
- `bodyLarge`: `16sp` / `24` (`400`, tracking `0`) — Composer text input, form inputs, sheet rows, drawer nav items
- `bodyMedium`: `14sp` / `20` (`400`, tracking `0.05`) — Structured field/list rows, dialog descriptions, snackbar messages
- `labelLarge`: `14sp` / `20` (`700`, tracking `0.05`) — Filter chips, action pill buttons, confirmation buttons
- `labelMedium`: `12sp` / `16` (`600`, tracking `0.2`) — Status pills, timestamps, editor mode pills

---

## 3. Mobile Screen & Component Hierarchy (`apps/mobile/src/`)

```text
App.tsx (SafeAreaProvider, sole root StatusBar + RnStatusBar light/dark sync, auth/sync bootstrap)
├── AuthScreen.tsx (Sign In / Sign Up card)
└── FeedScreen.tsx (Home, Favorites, Bin, Search, Icon-based Multi-select, Drawer overlay)
    ├── Left-Aligned TopAppBar (Hamburger/Back button + stacked "MessyNotes" title & subtle status indicator; Right: Expand Editor & Search)
    ├── Horizontal Filter Chips ScrollView (All, Notes, Fields-Values, Lists; directly below header)
    ├── Horizontal Paged Feed (ScrollView pager + FlatList<Note> -> MobileNoteBubble.tsx)
    │   ├── MobilePlainTextView.tsx (Plain text + explicit monospace copy spans + clickable URLs)
    │   ├── Image Thumbnail Row (tap for fullscreen lightbox & gallery save)
    │   └── MobileDocumentCard.tsx (Compact file cards with type badge, truncated filename, formatted size, tap to open/share)
    ├── Attachment Action Sheet Modal (Photos & Videos via ImagePicker vs. Documents & Files via expo-document-picker)
    ├── Plus Menu Dimmed Scrim + Spring-Animated Quick Pills (Field-Value & List above Floating Pill BottomAppBar)
    ├── Floating Bottom Input Bar ("Start a Note...", Attachment clip icon, Send button + aligned '+' FAB above Send)
    ├── Spring-Animated Navigation Drawer (Right-rounded sheet, pan-to-close, Theme toggle, Web URL pill, Sign out)
    └── MobileDialogs.tsx (32dp M3E dialogs, bottom sheets with top-bar View Detail / Pin / Star toggles, editors, partial copy)
```

### 3.1 Confirmation Flows (`MobileConfirmDialog`) & Android Modal Safety

- **Root-Only `<StatusBar>` Rule:** `<StatusBar>` (`expo-status-bar`) and `RnStatusBar.setBarStyle` / `RnStatusBar.setBackgroundColor` live **exclusively** in `apps/mobile/src/App.tsx`. Placing `<StatusBar translucent={false} />` inside React Native Android `<Modal>` components causes native `WindowManager` crashes on dialog mount. Transparent modals (`MobileConfirmDialog`, `MobileOptionsSheet`, `MobilePartialCopyModal`, attachment sheet) use `statusBarTranslucent` instead.
- **Unified Confirmation Dialog (`MobileConfirmDialog`):** Uses active theme `palette.surfaceCard` and `palette.outlineVariant`:
  - **Move to bin** (`softDeleteNotes`), **Delete permanently** (`permanentlyDeleteNotes`), **Empty bin** (`emptyBin`), and **Discard changes** render a `palette.destructiveAction` primary button (`#FFFFFF` label) paired with a `palette.surfaceElevated` cancel pill.
  - **Open external link** renders with `palette.noteBubbleAccent` (`palette.onAccent` label) and cancel pill.
  - In-modal confirmation prompts (`MobileFieldValueModal`, `MobileListModal`) use `asOverlay` to avoid nested Android `<Modal>` stacking.

---

## 4. Web Desktop Layout Architecture (`apps/web/src/`)

On desktop viewports (`>= 769px`), `apps/web` uses a two-column split layout (`.web-desktop-layout`) separating persistent navigation/filtering on the left from the scrollable note canvas and floating composer on the right:

```text
App.tsx (.web-desktop-layout)
├── Left Persistent Sidebar (NavigationDrawer persistent={true}, 280px fixed rail)
│   ├── Brand Header (Clickable MessyNotes icon-192.png logo + Dark/Light Theme switch)
│   ├── Primary Views (All Notes + persistent indented .drawer-nested-filters [All, Notes, Fields-Values, Lists], Favorites, Bin)
│   └── Bottom Account Footer (.drawer-footer-group -> Download Android APK link + Account pill [Email, Sign out])
└── Right Workspace Column (.workspace-main)
    ├── TopHeader (Stacked workspace title & clickable Live/Syncing pill, Expand Editor left of Search, Icon-based Selection controls)
    ├── Scrollable Feed Stage (.feed-stage -> .feed-scroll -> centered max-width 820px feed-list)
    │   └── NoteBubble (Image strip + DocumentCard list)
    ├── Photo Lightbox (.photo-viewer-backdrop -> top-right .photo-viewer-download-btn for instant image download)
    └── Floating Composer Dock (.composer-dock-floating -> .composer-floating-wrap)
        ├── Dimmed Outside Scrim (.plus-menu-scrim when '+' menu is open)
        ├── Floating Quick Action (Single '+' FAB aligned above Send, opening Field-Value and List pills)
        └── BottomComposer (.composer-pill: "Start a Note...", Clip accepting WEB_ATTACHMENT_ACCEPT, Send)
```

### 4.1 Layout, Document & Interaction Rules
- **Persistent Left Sidebar (`>= 769px`):** Displays navigation views (`All Notes`, `Favorites`, `Bin`), permanently indented category sub-filters (`All`, `Notes`, `Fields-Values`, `Lists`), **Download Android APK** link (`https://github.com/VinayD007/messy-notes`), and the bottom **Account Pill**. Collapses behind the header menu button on narrow viewports (`<= 768px`).
- **Header Controls & Note Cards:** Expand Editor sits left of Search in `TopHeader`; selection mode uses icon buttons while keeping `"N selected"` visible. Feed note cards omit category type pills (`Note`/`Field-value`/`List`) for a clean timeline.
- **Note Options Header (`MobileOptionsSheet` / `SingleNoteOptionsModal`):** Top header action icons appear in fixed left-to-right order: **View note detail** (`visibility`), **Pin**, and **Favorite Star** with optimistic visual feedback.
- **Document Attachments (`MobileDocumentCard` / `DocumentCard`):**
  - Supports images, videos, PDFs, `.xls`, `.xlsx`, `.csv`, `.doc`, `.docx`, `.ppt`, `.pptx`, `.txt`, and `.zip` up to 25 MB (`MAX_ATTACHMENT_SIZE_BYTES`, max 12 attachments/note).
  - Mobile opens/downloads via `expo-sharing` (or signed URL fallback); Web opens PDFs/text in a new tab or triggers a direct download with the original filename.
  - Notes with only media/documents and no text disable Copy / Copy Partially and show `"No Text Found"` when tapped.
- **Video playback:** Web uses browser video controls and Android uses Expo Video. Each app uses its queued local copy when available and a signed URL for synced videos.
- **Plain-Text Note Rendering (No Markdown):** Regular notes across `PlainTextView` and `MobilePlainTextView` render literal plain text with monospace tap-to-copy spans and auto-detected clickable URLs.
- **Floating Bottom Composer & `+` Menu:** The `+` FAB opens **Field-Value** and **List** creation pills above the composer (`Ctrl+Enter` / `Cmd+Enter` quick-send on web); focusing the input auto-closes the `+` menu, and outside scrim taps dismiss it.

---

## 5. Behavioral, Network & Sync Integrity

- **Local Persistence & Outbox (`mmkvStorage.ts`, `localDb.ts`, `notesStore.ts`):**
  - Mobile uses unencrypted `messynotes-prefs` (theme + cached user profile) + AES-encrypted `messynotes-data-v1` (notes, `outbox`, `photo_outbox`) alongside local cached files in `note_photos/`.
  - Web uses Dexie IndexedDB (`messynotes_web_db`: `notes`, `outbox`, `photoOutbox` storing `Blob`s, `meta`).
- **Sync Engine (`syncEngine.ts`, `webSyncEngine.ts`, `supabaseRemote.ts`):**
  - Bi-directional Realtime `postgres_changes` channel (`notes:user:${userId}`) authenticated via `supabase.realtime.setAuth(...)`, paired with delta pulls, outbox coalescing (`coalesceOutboxMutation`), LWW conflict resolution (`resolveNoteConflict`), unchanged-edit suppression (`hasNotePatchChanges`), and `"Bucket not found"` storage recovery.
- **Resilient Supabase Client (`supabaseClientHelpers.ts`):**
  - Sanitizes env vars, supports both `sb_publishable_` and `eyJ...` JWT keys, wraps `fetch` in `createResilientFetch` (15s timeout + exponential retry on safe requests and auth token transport drops), and uses `ChunkedSecureStoreAdapter` on Android.
- **Gestures & Back Navigation:** Hardware back / `Escape` follows overlay priority order; left-to-right edge swipe steps backward through filter tabs or opens the drawer; capture-phase right-to-left swipe closes the drawer.

---

## 6. Android Gradle Build & CI/CD (`apps/mobile/android/` & `.github/workflows/android-build.yml`)

- **Static `settings.gradle` Plugin & Workspace Resolution:** Resolves `com.facebook.react.settings` and autolinked native modules across local `../node_modules` and hoisted workspace `../../../node_modules`.
- **Universal APK, ProGuard & Network Security:**
  - `build.gradle` + `gradle.properties` bundle `armeabi-v7a` and `arm64-v8a` into a universal `MessyNotes.apk` (`withMessyNotesApkName.js`, `splits.abi.enable false`, Hermes enabled).
  - `AndroidManifest.xml` + `res/xml/network_security_config.xml` enforce HTTPS (`usesCleartextTraffic="false"`) and trust system certificates for `supabase.co` / `supabase.in`.
  - `proguard-rules.pro` protects `com.oneline.notes.**`, RN/Hermes/TurboModules, Expo modules, MMKV, NetInfo, and SafeAreaContext.
- **Local Release JDK & SDK Environment:** Gradle 8.10.2 targets JDK 21 (`C:\Program Files\Java\jdk-21`) with Android SDK (`C:\Users\Lenovo\AppData\Local\Android\Sdk`) during `.\gradlew.bat assembleRelease --no-daemon`.
- **GitHub Actions Workflow (`.github/workflows/android-build.yml`):** Runs on pushes to `main` (JDK 21 + Android SDK 35), sanitizes `EXPO_PUBLIC_SUPABASE_URL` / `EXPO_PUBLIC_SUPABASE_ANON_KEY`, runs DNS + `/auth/v1/health` preflight checks, writes `apps/mobile/.env` for Gradle (removed `if: always()` afterwards), and uploads `MessyNotes.apk`.
