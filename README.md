# Auto Reader

A Chrome extension that spots blog posts and articles and opens them straight in a clean reader view. You get the text and images, without ads, pop-ups, cookie banners or sidebars, and without blocking anything. Sites like YouTube, Amazon and Google are left alone.

There are two versions:

- **Store version:** the automatic reader view. Coming to the Chrome Web Store.
- **Voice version:** everything above, plus a ▶ Listen button that reads articles aloud with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M), a natural-sounding AI voice that runs entirely on your computer. Install it from this repo.

## Install the voice version from this repo

1. Get the code. Either:
   - with Git: `git clone https://github.com/lalapetta/auto-reader.git`, or
   - without Git: on GitHub click **Code → Download ZIP**, and unzip it.

   Keep the folder somewhere permanent (for example Documents), because Chrome loads the extension from it.
2. In Chrome, go to `chrome://extensions` and turn on **Developer mode** (top right).
3. Click **Load unpacked** and pick the **`extension`** folder inside `auto-reader`.
4. Optional: pin it with the puzzle-piece icon next to the address bar.

To update: `git pull` (or download the ZIP again), then click ↻ on Auto Reader in `chrome://extensions`.

The first time you press **Listen**, the voice model downloads once from Hugging Face. That's about 325 MB on computers with a usable graphics chip (WebGPU), otherwise 92 MB. After that it works offline.

Needs Chrome 114 or newer on a computer. Chrome on phones doesn't support extensions.

## Using it

- Articles open in the reader automatically. **← Original** (or **Alt+Shift+R**) shows the real page; Back takes you to where you came from.
- **Aa** in the top bar: light, sepia or dark theme; serif or sans-serif text; text size; column width.
- Toolbar button: turn it on or off, open any page in the reader, or set a site to never or always use it. **More settings** has the list of sites it skips.
- Right-click a link → **Open link in Reader**.
- **Listen** (voice version): pick a voice and speed from the ▾ next to it. The sentence being read is highlighted; click a paragraph to jump there. Image captions are skipped unless you turn them on in More settings.

## Problem reports

For people working on Auto Reader. Turn on **More settings → Show the report button**, then press **⚑** (Looks off) on a page that renders badly. It saves `auto-reader-report-….json` to your Downloads folder. In Claude Code, ask to "fix my reader reports".

## Privacy

Everything happens in your browser. Auto Reader doesn't collect, send or sell anything. See [PRIVACY.md](PRIVACY.md).

## Developing

- `extension/` is the extension. It runs as is, with no build step.
- `build/` rebuilds the bundled third-party code (Readability, the Kokoro bundle, the ONNX runtime) from npm, and makes the release zips:
  ```sh
  cd build && npm install   # once
  sh build.sh               # rebuild extension/lib and extension/tts from npm
  node package.mjs          # write dist/auto-reader-<version>-store.zip and -voice.zip
  ```
  Parts of `reader.html` and `options.html` between `<!-- voice:start -->` and `<!-- voice:end -->` are left out of the store version, along with `tts.js`, `tts-worker.js` and `tts/`.
- `store/` has the icon source and the Chrome Web Store listing text.
- `issues/` is the to-do list.

## License

MIT, see [LICENSE](LICENSE). Bundled third-party parts keep their own licenses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The voice version includes eSpeak NG (GPL-3.0).
