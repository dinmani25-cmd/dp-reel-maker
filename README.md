# DP Reel Maker

Turn a text script into a vertical animated reel with a talking cat. Runs locally in the browser and can be packaged for Android.

## Features
- One-script-line-per-scene reel creation.
- Photo-based cat characters with per-photo expression choices.
- Computer voice, recorded narration, and uploaded voice-over.
- Audio cleanup and optional background music.
- Animated 9:16 video preview and export.
- Selectable 720p, 1080p, and 1440p output.
- MP4-first encoding with WebM fallback when MP4 is unavailable.
- Browser/PWA and Capacitor Android support.

## Project structure
- `index.html`: application shell and controls.
- `src/app.js`: application state, UI, timeline, animation orchestration and export workflow.
- `src/data/cats.js`: bundled default cat photo data.
- `src/audio.js`: recorded voice denoising.
- `src/renderer.js`: animation easing functions.
- `src/export.js`: resolution presets, codec selection and export validation.
- `src/styles.css`: application styling.
- `tests/export.test.js`: Node.js export reliability tests.

## Run locally
Serve the repository root over HTTPS or localhost (required for some browser media APIs). For example:

```bash
npx serve .
```

## Run tests

Requires Node.js 20 or later.

```bash
npm test
```

The export tests cover MP4 preference, WebM fallback, unsupported codecs, resolution dimensions/bitrates, and empty/invalid output validation.

## Android
The GitHub Actions workflow runs the tests, copies the modular web app into the Capacitor web directory, and builds a debug APK. See the Actions tab for the APK artifact.

## Export notes
MP4 is selected when the browser/device reports support for a tested H.264 profile. Otherwise the application falls back to WebM and reports that format. Video resolution depends on device memory, browser codec support and available processing power.
