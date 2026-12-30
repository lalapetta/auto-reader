# Third-party software

Auto Reader includes or downloads the following. Their licenses apply to those parts.

| Component | Used for | License | Included in |
|---|---|---|---|
| [Mozilla Readability](https://github.com/mozilla/readability) 0.6.0 | Finding the article in a page | Apache-2.0 (`extension/lib/LICENSE.md`) | both versions |
| [kokoro-js](https://github.com/hexgrad/kokoro) 1.2.1 | Read aloud | Apache-2.0 | voice version |
| [Transformers.js](https://github.com/huggingface/transformers.js) 3.8 | Running the voice model | Apache-2.0 | voice version |
| [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) | Running the voice model | MIT | voice version |
| [phonemizer](https://github.com/xenova/phonemizer), which contains [eSpeak NG](https://github.com/espeak-ng/espeak-ng) compiled to WebAssembly | Turning text into sounds for the voice | phonemizer: Apache-2.0; eSpeak NG: GPL-3.0-or-later | voice version |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) model and voices | The voice itself, downloaded on first use, not shipped | Apache-2.0 | voice version |

License texts of the bundled npm packages are collected in `extension/tts/kokoro.bundle.js.LEGAL.txt`.

## Note on the voice version
The voice version bundles eSpeak NG, which is GPL-3.0. Anyone passing on the voice version must pass it on under GPL-3.0 terms, including access to the source. This repository is that source, and eSpeak NG's is at the link above. Auto Reader's own code stays MIT. The store version doesn't include eSpeak NG or any other voice part.
