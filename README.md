# Ectode

**Ectode** (`v1.7.2`) is an offline-first mobile and web utility (Android + PWA) for scanning QR codes and barcodes (from the camera, screen, or images), reconstructing them in crisp clean quality, generating and styling custom codes, and organizing them into folders.

---

## Features

### Scanning & Recognition
- **Real-time camera scanning** — native Android CameraX scanning with flashlight/torch control or browser camera support.
- **Screen capture scanning** — recognize codes directly from your device screen (via `MediaProjection` on Android or `getDisplayMedia` in the browser).
- **Image import** — scan from files, screenshots, clipboard paste, or drag-and-drop.
- **Supported formats**:
  - 2D: **QR Code** (with original ECC level `L / M / Q / H` detection & preservation), **PDF417**, **Data Matrix**, and **Aztec** (with UTF-8 & multi-line support)
  - 1D: **Code 128**, **Code 93**, **Code 39**, **EAN-13**, **EAN-8**, **UPC-A**, **UPC-E**, **ITF-14**, **Codabar**
- **Smart content parsing** — automatic detection of URLs, Wi-Fi networks, contacts (vCard/MeCard), phone numbers, e-mails, tickets, loyalty cards, and plain text.

### Clean Reconstruction & Generation
- **High-clarity output** — restores blurry or wrinkled scanned codes into crisp vector/raster graphics while preserving detected QR error correction levels.
- **Code generator**:
  - Unified code-standard bar starting with **QR Code** (with format templates for **Text**, **URL**, **Wi-Fi**, **Ticket**, **Loyalty Card**, **vCard Contact**, **Phone**, and **Email**), followed by **Code 128**, **Code 93**, **Code 39**, **EAN-13**, **EAN-8**, **UPC-A**, **UPC-E**, **ITF-14**, **Codabar**, **PDF417**, **Data Matrix**, and **Aztec**.
- **Appearance customization**:
  - Built-in color presets and custom RGB palette (with per-channel sliders and color swap),
  - **8 QR module shapes**, **8 corner border styles**, and **8 corner center styles** with independent corner colors,
  - Linear **gradient fill**, **transparent background** (PNG/SVG), **hide barcode text** toggle for 1D barcodes, error correction level (`L`, `M`, `Q`, `H`), and quiet-zone margins.
- **Adaptive workspace** — sticky preview panel with independently scrollable style controls, desktop drag-to-resize preview height (saved across sessions), and an optional unsaved-changes guard.
- **Flexible export** — save, copy, and share in **PNG**, **SVG**, and **JPEG** formats (tap to download in your default format, or long-press/click the badge to switch between `PNG / SVG / JPEG`).

### Organization, Offline & Quick Access
- **Folder library** — organize saved codes into default and custom folders with configurable icons, colors, and drag-and-drop folder reordering.
- **Search, sorting & favorites** — quick filtering and sorting for passes, tickets, and loyalty cards.
- **JSON Backup & Restore** — export and import your full saved code library and folder structure.
- **Progressive Web App (PWA)** — offline caching via service worker (`vite-plugin-pwa`), install prompt support, and offline indicator; all core features work completely offline.
- **Turnstile / Pass presentation mode (Android)** — fullscreen display with automatic screen brightness boost for reliable optical scanner reading.
- **Open links in supported apps (Android)** — open scanned links either in your browser or directly in a supported installed application.
- **Quick Settings Tiles (Android)** — pin quick-launch tiles for camera scanning or screen capture directly to the Android Quick Settings panel.

### Personalization
- **Dark (AMOLED) & Light themes** with adaptive system bars.
- **Multi-language UI (10 languages)**: English (`EN`) and Russian (`RU`), plus AI-translated French (`FR`), German (`DE`), Spanish (`ES`), Portuguese (`PT`), Italian (`IT`), Simplified Chinese (`ZH`), Korean (`KO`), and Japanese (`JA`), with automatic device locale detection.
- **Sound & haptic feedback**: independent sound toggle and native vibration toggle (shown on native platforms) that persist across restarts.

---

## Tech Stack

- **Frontend:** React 19, TypeScript, Vite 8, `vite-plugin-pwa`, Tailwind CSS 4, Motion, Lucide Icons
- **QR & Barcode Engine:** `qrcode`, `jsqr`, `jsbarcode`, `bwip-js` (PDF417, Data Matrix, Aztec), `@zxing/library`, Google ZXing (`com.google.zxing:core`)
- **Mobile Runtime:** Capacitor 8 (Android), CameraX 1.4.2
- **Native Android Plugins:**
  - `NativeCameraPlugin` — CameraX preview, decoding, and torch toggle
  - `ScreenCapturePlugin` / `ScreenCaptureService` — screen capture via `MediaProjection`
  - `QuickActionPlugin` / `QuickCameraTileService` / `QuickScreenTileService` — Android Quick Settings tiles and shortcuts
  - `NativeLinkPlugin` — opening links in supported installed apps or browsers
  - `ScreenBrightnessPlugin` — automatic brightness boost during code presentation
  - `NativeDownloadPlugin`, `NativeSharePlugin`, `NativeClipboardPlugin` — file saving, sharing, and clipboard integration

---

## Getting Started

### Prerequisites
- **Node.js** `22+`
- **npm**
- For Android builds: **JDK 21** and **Android SDK** (`minSdk 24` / `compileSdk 36` / `targetSdk 36`)

### Install & Run Web App

```bash
npm install
npm run dev
```

The development server will be available at `http://localhost:3000`.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Start the Vite dev server (port `3000`) |
| `npm run build` | Build the production web/PWA bundle into `dist/` |
| `npm run preview` | Preview the built `dist/` bundle locally |
| `npm run lint` | Run TypeScript type checking (`tsc --noEmit`) |
| `npm test` | Run unit tests (`src/utils/qrLogic.test.ts`) |
| `npm run android:prepare` | Build web assets, configure `AndroidManifest.xml`, and sync Capacitor |
| `npm run android:sync` | Build web assets, update `AndroidManifest.xml`, and sync existing Android project |
| `npm run android:apk` | Build a Debug APK |
| `npm run android:apk:release` | Build a Release APK |
| `npm run android:aab` | Build a Release Android App Bundle (`.aab`) |
| `npm run android:open` | Open the Android project in Android Studio |

---

## Build & CI/CD (GitHub Actions)

### Android APK & AAB ([`.github/workflows/android-apk.yml`](./.github/workflows/android-apk.yml))
Runs on pushes to `main` / `master` or manual `workflow_dispatch`:
1. Runs `npm run lint` and `npm test`.
2. Builds web assets and prepares the Capacitor Android project (`npm run android:prepare`).
3. Builds signed **Release APK** and **AAB** files when signing secrets are configured, or falls back to a **Debug APK** otherwise.
4. Automatically creates a GitHub Release tagged with the version from `package.json` and attaches the build artifacts.

To enable release signing, configure the following repository secrets in GitHub (`Settings → Secrets and variables → Actions`):
- `ANDROID_KEYSTORE_BASE64` — Base64-encoded keystore file
- `ANDROID_KEYSTORE_PASSWORD` — keystore password
- `ANDROID_KEY_ALIAS` — signing key alias
- `ANDROID_KEY_PASSWORD` — signing key password

### Web / PWA Deployment ([`.github/workflows/pages.yml`](./.github/workflows/pages.yml))
Runs on pushes to `main` / `master` or manual `workflow_dispatch`:
1. Runs `npm run lint` and `npm test`.
2. Builds the static PWA bundle with `VITE_BASE_PATH` configured for GitHub Pages.
3. Deploys the built site from `dist/` to GitHub Pages.

---

## Project Structure

```text
├── .github/workflows/       # CI/CD pipelines for Android releases and GitHub Pages PWA deployment
├── android/                 # Native Capacitor Android project and custom Java plugins
├── public/                  # Public static assets (app icons, PWA icons, brand graphics)
├── scripts/                 # Scripts for Android platform & manifest setup
├── src/
│   ├── components/          # UI components (scanner, gallery, generator, settings, modals)
│   ├── utils/
│   │   ├── locales/         # Localization dictionaries for all 10 supported languages
│   │   └── *.ts             # Parsing, QR/2D/1D rendering, styling, PWA, bridges, and tests
│   ├── App.tsx              # Root component and navigation
│   └── main.tsx             # React entry point
├── capacitor.config.ts      # Capacitor configuration (appId: com.raspingmango.ectode)
├── vite.config.ts           # Vite & PWA (Workbox) build configuration
└── package.json             # Dependencies and build scripts
```

---

## License

This project is licensed under the [MIT License](./LICENSE).
