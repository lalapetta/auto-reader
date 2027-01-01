# Auto Reader

A Chrome extension that spots blog posts and articles and opens them straight in a clean reader view. You get the text and images, without ads, pop-ups, cookie banners or sidebars, and without blocking anything. Sites like YouTube, Amazon and Google are left alone.

It also includes an optional **▶ Listen** button that reads articles aloud locally with [Kokoro](https://huggingface.co/hexgrad/Kokoro-82M).

## Install

Needs Chrome 114 or newer on a computer (Chrome on phones doesn't support extensions). No build step needed.

1. Get the code:
   - **Quickest:** [download the ZIP](https://github.com/lalapetta/auto-reader/archive/refs/heads/main.zip) and unzip it, or
   - **With Git:** `git clone https://github.com/lalapetta/auto-reader.git`

   Keep the folder somewhere permanent (for example `Documents`), because Chrome loads the extension from it.
2. Open `chrome://extensions` in Chrome and turn on **Developer mode** (top right).
3. Click **Load unpacked** and select the **`extension`** folder inside `auto-reader`.
4. Optional: pin it from the puzzle-piece icon next to the address bar.

**To update:** run `git pull` (or download and replace the folder from the ZIP), then click ↻ on Auto Reader in `chrome://extensions`.

## Using it

- Articles open in the reader automatically. **← Original** (or **Alt+Shift+R**) shows the real page; Back takes you to where you came from.
- **Aa** in the top bar: light, sepia or dark theme; serif or sans-serif text; text size; column width.
- Toolbar button: turn it on or off, open any page in the reader, or set a site to never or always use it. **More settings** has the list of sites it skips.
- Right-click a link → **Open link in Reader**.
- **▶ Listen** (optional): reads the article aloud on your computer; pick a voice and speed from the ▾ next to it. The sentence being read is highlighted, and clicking a paragraph jumps there. Image captions are skipped unless turned on in More settings. The voice model only downloads the first time you press Listen (from Hugging Face, ~325 MB with WebGPU or ~92 MB otherwise); after that it works offline.

## Problem reports

For people working on Auto Reader. Turn on **More settings → Show the report button**, then press **⚑** (Looks off) on a page that renders badly. It saves `auto-reader-report-….json` to your Downloads folder. In Claude Code, ask to "fix my reader reports".

## Privacy

Everything happens in your browser. Auto Reader doesn't collect, send or sell anything. See [PRIVACY.md](PRIVACY.md).

## Developing

- `extension/` is the extension. It runs as is, with no build step.
- `build/` rebuilds the bundled third-party code (Readability, the Kokoro bundle, the ONNX runtime) from npm, and builds the release zips:
  ```sh
  cd build && npm install   # once
  sh build.sh               # rebuild extension/lib and extension/tts from npm
  node package.mjs          # write dist/auto-reader-<version>-store.zip and -voice.zip
  ```
  `package.mjs` also produces a Chrome Web Store zip with voice stripped out (removing `<!-- voice:start -->`…`<!-- voice:end -->` blocks in `reader.html` and `options.html`, plus `tts.js`, `tts-worker.js` and `tts/`).
- `store/` has the icon source and Chrome Web Store listing text.
- `issues/` is the to-do list.

## License

MIT, see [LICENSE](LICENSE). Bundled third-party parts keep their own licenses, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) (including eSpeak NG under GPL-3.0 for Listen).
