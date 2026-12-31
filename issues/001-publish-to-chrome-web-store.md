# Publish to the Chrome Web Store

**Status:** in progress. Code side done on branch `store-ready` (v1.3.0). Next: screenshots, developer account, submit.
**Why:** Extensions loaded with "Load unpacked" stay on one computer. A store listing lets Chrome sync install it everywhere, keeps it updated, and lets other people use it.

## Decided (2026-12-30)
- **Two versions.** Store version: no voice (removes the model-download review risk below). Voice version: installed from this GitHub repo (Load unpacked → `extension/`), for me and anyone I share it with.
- **License:** MIT. **Name:** Auto Reader.
- **Selling point:** the *automatic* part. Articles open ad-free and clutter-free without an ad blocker.

## Decisions to make
1. **Public or unlisted?** Unlisted: only people with the link can find it. Public: searchable, but competes with existing "Reader Mode" extensions that also auto-run and read aloud. Our difference is the on-device AI voice and that nothing leaves the computer.
2. **License for the repo.** The repo is public but has no license, so legally nobody else may reuse it. MIT is the usual simple choice. The bundled parts (Readability, Kokoro, ONNX runtime) are Apache-2.0/MIT, which is compatible with either.
3. **Where the privacy policy lives.** The easiest is a `PRIVACY.md` in this repo, or GitHub Pages from it. The store needs a public URL.
4. ~~Voice model: download or bundle?~~ Not needed: the store version has no voice.
5. **Trader or non-trader.** EU rule: say "non-trader" if you won't make money from it.

## ~~Main review risk: the voice model download~~ (avoided: no voice in the store version)
Store policy (MV3 requirements): the extension "may reference and load data … external to the extension, but these external resources must not contain any logic", and its "full functionality … must be easily discernible from its submitted code".
- All *code* is already bundled (Readability, Kokoro, ONNX runtime WASM). No CDN loads.
- The Kokoro model (an ONNX file of weights) downloads from Hugging Face on first Listen. It's data, not code, and transformers.js-based extensions do this in the store, but a reviewer *could* read an ONNX graph as "logic". If they reject it, the violation is called "Blue Argon".
- Options:
  - **A (try first):** keep the download, pinned to an exact revision. Explain it in the reviewer notes and the store description ("downloads a ~92–325 MB voice model from Hugging Face on first use; no user data is sent").
  - **B (fallback):** bundle the q8 model (~92 MB) in the package. That's safe for review, but it's a big install and every update re-downloads it.

## Code changes before submitting
- [x] Remove the unneeded `"tabs"` permission (host permissions already give tab URLs)
- [x] Add `minimum_chrome_version` (CSS Custom Highlights + `Intl.Segmenter` → Chrome 105+; WebGPU in workers → 113+). Use `"113"`.
- [x] Icons: 16, 32, 48, 128 px in `manifest.json` (and the toolbar `action`)
- [x] Move the Kokoro build tooling (`~/auto-reader-build` on Linux: `package.json`, lockfile, `tts-entry.js`, `build.sh`) into this repo under `build/`, so the minified `tts/kokoro.bundle.js` is reproducible from source. Reviewers may ask for it.
- [x] `build/package.mjs` makes `dist/…-store.zip` (voice parts stripped) and `dist/…-voice.zip`
- [x] `README.md` (what it is, install from source, build steps) and `LICENSE`
- [x] `THIRD_PARTY_NOTICES` listing Readability (Apache-2.0), Kokoro-82M model (Apache-2.0), kokoro-js/transformers.js (Apache-2.0), onnxruntime-web (MIT)
- [ ] Give "Couldn't load the voice" a clearer message offline / on first use
- [ ] Check it against a handful of sites people actually read (news, Substack, Medium, Wikipedia) and the blocklist defaults

## Store listing assets
- [x] 128×128 store icon
- [ ] 1–5 screenshots, 1280×800 (reader view light/dark, Listen with highlighting, popup)
- [ ] Small promo tile 440×280
- [x] Short description and full description: `store/listing.md`
- [x] Privacy tab text drafted in `store/listing.md`: single purpose ("show articles in a clean reader view and read them aloud"); justify `<all_urls>` ("must check each page to tell if it's an article and redraw it"), `storage`, `contextMenus`; data usage: "Website content" handled **locally only**, not sold or transferred; certify the Limited Use policy

- [x] Privacy policy: `PRIVACY.md` (URL: https://github.com/lalapetta/auto-reader/blob/main/PRIVACY.md, live once merged to main)

## Account and submit
- [ ] Register as a Chrome Web Store developer (one-time fee; was $5, confirm on the dashboard)
- [ ] Trader / non-trader declaration
- [ ] Upload the zip, fill the listing, submit. Broad host access means manual review, usually days, sometimes a couple of weeks.

## Later
- Microsoft Edge Add-ons takes the same zip and is free.
- Firefox would need small changes (background script instead of service worker, check the Highlight API and WebGPU-in-worker support).

## Sources
- Program policies, MV3 requirements: https://developer.chrome.com/docs/webstore/program-policies/mv3-requirements
- Remote hosted code: https://developer.chrome.com/docs/extensions/develop/migrate/remote-hosted-code
- Registration: https://developer.chrome.com/docs/webstore/register
- Trader declaration: https://developer.chrome.com/docs/webstore/program-policies/trader-disclosure
