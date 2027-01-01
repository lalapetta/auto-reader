// Runs Kokoro off the page's main thread, so the reader never freezes while a
// sentence is being generated. Jobs run one at a time; "cancel" drops queued ones.
import { configure, loadKokoro } from "./tts/kokoro.bundle.js";

configure(new URL("tts/ort/", self.location).href);

let tts = null;
let generation = 0; // bumped by "cancel"; queued jobs from an older generation are skipped
let queue = Promise.resolve();

self.onmessage = ({ data }) => {
  if (data.type === "cancel") {
    generation++;
    return;
  }
  const gen = generation;
  queue = queue.then(() => run(data, gen));
};

async function run(msg, gen) {
  try {
    if (msg.type === "load") {
      const device = await load();
      self.postMessage({ id: msg.id, ok: true, device });
    } else if (msg.type === "generate") {
      if (gen !== generation) return self.postMessage({ id: msg.id, cancelled: true });
      const out = await tts.generate(msg.text, { voice: msg.voice, speed: msg.speed });
      self.postMessage({ id: msg.id, ok: true, audio: out.audio, rate: out.sampling_rate }, [out.audio.buffer]);
    }
  } catch (e) {
    self.postMessage({ id: msg.id, error: String(e?.message || e) });
  }
}

async function load() {
  if (tts) return tts.device;
  const files = {};
  let saved = false; // the model is already on disk, so nothing is being downloaded
  const onProgress = (p) => {
    // Reading the saved copy reports progress too.
    if (saved || p.status !== "progress" || !p.total) return;
    files[p.file] = [p.loaded, p.total];
    const [done, total] = Object.values(files).reduce((a, [l, t]) => [a[0] + l, a[1] + t], [0, 0]);
    if (total > 5e6) self.postMessage({ type: "progress", percent: Math.floor((done / total) * 100) });
  };
  let gpu = false;
  try {
    gpu = !!(await navigator.gpu?.requestAdapter());
  } catch {}
  if (gpu) {
    saved = await isSaved("model.onnx");
    try {
      tts = await loadKokoro({ device: "webgpu", onProgress });
      tts.device = "webgpu";
      return tts.device;
    } catch (e) {
      console.warn("WebGPU failed, falling back to WASM", e);
    }
  }
  saved = await isSaved("model_quantized.onnx");
  tts = await loadKokoro({ device: "wasm", onProgress });
  tts.device = "wasm";
  return tts.device;
}

// Whether the voice library has already stored this model file.
async function isSaved(file) {
  try {
    const keys = await (await caches.open("transformers-cache")).keys();
    return keys.some((request) => request.url.endsWith("/onnx/" + file));
  } catch {
    return false;
  }
}
