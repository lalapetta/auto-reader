# "Listen" (read aloud) button in the reader's top bar

**Status:** Kokoro version built and working (v1.1.0). Built-in voices option not started.
**Why:** Have articles read aloud from the reader view.

## Plan
1. **Phase 1, built-in voices:** ▶ Listen button using Chrome's `speechSynthesis` with the computer's own voices. Free, offline, no setup. Highlight the sentence being read; pause/resume; speed control; voice picker.
   - On a Mac, the free "Premium"/"Enhanced" voices sound much better: System Settings → Accessibility → Spoken Content → System Voice → Manage Voices.
2. **Phase 2, "HD voice":** Kokoro (open-source text-to-speech model) running in the browser. About a 90 MB one-time download, then offline. More natural, but slower to start on long articles. Check for newer local models before building.

## Options considered
- **Piper:** lighter and faster than Kokoro, less natural. Fallback for slower computers.
- **Chrome's "Google" voices:** free, no account, but send the text to Google.
- **Google Cloud text-to-speech:** about 1M characters/month free with the better voices (~30 long articles). Needs a Cloud account with a card and an API key.
- **ElevenLabs:** excellent quality, but the free plan is ~10k characters/month, less than one long article.
- **Wispr Flow / Whisper:** not applicable. They do speech-to-text (dictation), not text-to-speech.

## Kokoro build notes (2026-12-29)
- `tts.js` drives the Listen button; `tts/kokoro.bundle.js` and `tts/ort/` are generated. Rebuild with `~/auto-reader-build/build.sh`.
- kokoro-js 1.2.1 (last release May 2025), transformers.js 3.8.1, ONNX runtime from the extension (no CDN).
- Model pinned to revision `1939ad2a…` (last changed 2025-02-08). No auto-update: the model rarely changes, and pinning keeps the voice stable. To check for a new one, look at https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX and `npm view kokoro-js version`.
- Uses WebGPU when available (fp32 model, ~325 MB), otherwise CPU/WASM (q8, ~92 MB). Downloaded once, then cached by Chrome.
- Reader page is cross-origin isolated (`credentialless`) so WASM can use several threads. Article images still load.
- Tested headless on Linux (CPU only): first sentence after ~7 s, then pauses between longer sentences because CPU generation is slower than speech. Should be smooth on a Mac with WebGPU; not yet confirmed.
- Web Store: model weights are data, not code, so this is fine under the "no remote code" rule. The ~24 MB of bundled files are OK.

## Ideas
- Media keys / Mac Now Playing controls
- Remember position per article
- Fall back to built-in voices while Kokoro downloads, or when it's too slow

## v1.2.0 (2026-12-29)
- Kokoro moved into a Web Worker (`tts-worker.js`). Changing speed froze the page before, because generation ran on the page's main thread. Now the longest main-thread stall in a headless test is about 18 ms.
- Changing voice or speed while reading: the current sentence finishes, and the next one is regenerated with the new setting.
- Sentence splitting now uses the browser's built-in `Intl.Segmenter`.
- Image captions (`figure`/`figcaption`) are skipped by default. Option: Settings → Listen → "Read image captions aloud".

## v1.2.1
- Text in scripts the English voices can't say (Chinese, Japanese, Korean, Cyrillic, Arabic…) is left out of what's spoken. It still shows on the page. Brackets left empty are dropped too. Before, Kokoro said "Chinese letter" for each character.
- Idea: for non-English articles, use a matching Kokoro language voice (it has Chinese, Japanese and others) or the Mac's built-in voice for that language.
