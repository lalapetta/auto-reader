// Bundled into the extension as tts/kokoro.bundle.js (see build.sh).
import { KokoroTTS } from "kokoro-js";
import { env, StyleTextToSpeech2Model, AutoTokenizer } from "@huggingface/transformers";

export const MODEL_ID = "onnx-community/Kokoro-82M-v1.0-ONNX";
// Pinned model revision (last changed 2025-02-08) so the voice never changes under us.
export const MODEL_REVISION = "1939ad2a8e416c0acfeecc08a694d14ef25f2231";

env.allowLocalModels = false;
env.useBrowserCache = true;

// Run the ONNX runtime from files shipped inside the extension, never from a CDN.
export function configure(ortBaseUrl) {
  env.backends.onnx.wasm.wasmPaths = ortBaseUrl;
}

// Same as KokoroTTS.from_pretrained, but honours the pinned revision.
export async function loadKokoro({ device, onProgress }) {
  const opts = { revision: MODEL_REVISION, progress_callback: onProgress };
  const [model, tokenizer] = await Promise.all([
    StyleTextToSpeech2Model.from_pretrained(MODEL_ID, { ...opts, dtype: device === "webgpu" ? "fp32" : "q8", device }),
    AutoTokenizer.from_pretrained(MODEL_ID, opts)
  ]);
  return new KokoroTTS(model, tokenizer);
}
