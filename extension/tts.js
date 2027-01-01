// "Listen": reads the article aloud with Kokoro, an on-device voice model.
// The model (~90 MB, or ~325 MB on WebGPU) downloads from Hugging Face on first use
// and is cached by the browser; after that it works offline. Kokoro itself runs in
// tts-worker.js so the page stays responsive.

const el = (id) => document.getElementById(id);
const listenBtn = el("listen");
const stopBtn = el("stop");
const voiceSel = el("voice");
const speedSel = el("speed");
const statusEl = el("tts-status");

const MAX_CHUNK = 300; // characters; Kokoro handles ~500 tokens per call
const BLOCKS = "h1, h2, h3, h4, h5, h6, p, li, blockquote, figcaption, dt, dd";

let worker = null;
let loading = null;
let jobId = 0;
const jobs = new Map();
let ctx = null;
let session = null; // { stopped, source, items }
let lastUserScroll = 0;

const prefs = (await getSettings()).tts;
voiceSel.value = prefs.voice;
speedSel.value = String(prefs.speed);
// The sentence already playing finishes; the one made ahead with the old voice/speed is redone.
voiceSel.onchange = speedSel.onchange = () => {
  prefs.voice = voiceSel.value;
  prefs.speed = Number(speedSel.value);
  chrome.storage.sync.set({ tts: prefs });
};
chrome.storage.onChanged.addListener((changes) => {
  if (changes.tts) prefs.readCaptions = !!changes.tts.newValue?.readCaptions;
});

for (const ev of ["wheel", "touchmove", "keydown"]) addEventListener(ev, () => (lastUserScroll = Date.now()), { passive: true });

listenBtn.onclick = async () => {
  if (!session) return start(0);
  if (ctx.state === "running") {
    await ctx.suspend();
    setButton("paused");
  } else {
    await ctx.resume();
    setButton("playing");
  }
};
stopBtn.onclick = stop;

// While reading, click any paragraph to jump there.
el("content").addEventListener("click", (e) => {
  if (e.defaultPrevented || !session || e.target.closest("a") || getSelection().toString()) return;
  const block = e.target.closest(BLOCKS);
  const i = session.items.findIndex((it) => it.node === block || block?.contains(it.node));
  if (i >= 0) start(i);
});

function setStatus(text) {
  statusEl.textContent = text || "";
}

function setButton(state) {
  listenBtn.textContent = state === "playing" ? "❚❚ Pause" : state === "paused" ? "▶ Resume" : "▶ Listen";
  stopBtn.hidden = state === "idle";
  el("bar").classList.toggle("playing", state !== "idle");
  document.documentElement.classList.toggle("tts-active", state !== "idle");
}

function call(msg, transfer) {
  return new Promise((resolve, reject) => {
    const id = ++jobId;
    jobs.set(id, { resolve, reject });
    worker.postMessage({ ...msg, id }, transfer || []);
  });
}

async function loadEngine() {
  if (!worker) {
    worker = new Worker("tts-worker.js", { type: "module" });
    worker.onmessage = ({ data }) => {
      if (data.type === "progress") return setStatus(`Downloading voice ${data.percent}% (first time only)`);
      const job = jobs.get(data.id);
      if (!job) return;
      jobs.delete(data.id);
      if (data.error) job.reject(new Error(data.error));
      else job.resolve(data);
    };
  }
  loading ??= call({ type: "load" }).catch((e) => {
    loading = null;
    throw e;
  });
  setStatus("Loading voice…");
  return loading;
}

function generate(text, voice, speed) {
  return call({ type: "generate", text, voice, speed });
}

// Split the article into sentence-sized pieces, remembering where each sits in the page.
function buildItems() {
  const blocks = [el("title"), ...el("content").querySelectorAll(BLOCKS)].filter(
    (b) =>
      !b.querySelector(BLOCKS) &&
      !b.closest("pre") &&
      (prefs.readCaptions || !b.closest("figure, figcaption")) &&
      b.textContent.trim()
  );
  const segmenter = new Intl.Segmenter(document.documentElement.lang || undefined, { granularity: "sentence" });
  const items = [];
  for (const node of blocks) {
    const raw = node.textContent;
    for (const { segment, index } of segmenter.segment(raw)) {
      let offset = index;
      for (const piece of splitLong(segment)) {
        items.push({ node, start: offset, end: offset + piece.length, text: speakable(piece) });
        offset += piece.length;
      }
    }
  }
  return items.filter((it) => /[\p{L}\p{N}]/u.test(it.text));
}

// Kokoro's voices are English; given Chinese, Japanese, Arabic etc. it just says
// "Chinese letter" over and over. Leave those words out of what gets spoken (they
// stay on the page), along with any brackets that end up empty.
function speakable(text) {
  let out = text.replace(/[^\p{Script=Latin}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]+/gu, " ");
  const emptyBrackets = /[(\[{《〈「『【“"]\s*[^\p{L}\p{N}()\[\]{}《》〈〉「」『』【】“”"]*?\s*[)\]}》〉」』】”"]/gu;
  for (let prev; prev !== out; ) {
    prev = out;
    out = out.replace(emptyBrackets, " ");
  }
  return out.replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
}

function splitLong(s) {
  if (s.length <= MAX_CHUNK) return [s];
  const out = [];
  let rest = s;
  while (rest.length > MAX_CHUNK) {
    const window = rest.slice(0, MAX_CHUNK);
    let cut = Math.max(window.lastIndexOf(", "), window.lastIndexOf("; "), window.lastIndexOf(" — "), window.lastIndexOf(": "));
    if (cut < MAX_CHUNK / 3) cut = window.lastIndexOf(" ");
    if (cut <= 0) cut = MAX_CHUNK;
    out.push(rest.slice(0, cut + 1));
    rest = rest.slice(cut + 1);
  }
  if (rest.trim()) out.push(rest);
  return out;
}

function rangeFor({ node, start, end }) {
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  let pos = 0;
  let startSet = false;
  for (let t = walker.nextNode(); t; t = walker.nextNode()) {
    const len = t.data.length;
    if (!startSet && start <= pos + len) {
      range.setStart(t, start - pos);
      startSet = true;
    }
    if (startSet && end <= pos + len) {
      range.setEnd(t, end - pos);
      return range;
    }
    pos += len;
  }
  range.selectNodeContents(node);
  return range;
}

function highlight(item) {
  if (!item) return CSS.highlights.delete("tts");
  const range = rangeFor(item);
  CSS.highlights.set("tts", new Highlight(range));
  // Follow along, unless the reader scrolled away on purpose in the last few seconds.
  const r = range.getBoundingClientRect();
  if (Date.now() - lastUserScroll > 4000 && (r.top < 60 || r.bottom > innerHeight - 40)) {
    window.scrollBy({ top: r.top - innerHeight * 0.35, behavior: "smooth" });
  }
}

async function start(index) {
  stop();
  const s = (session = { stopped: false, source: null, items: [] });
  setButton("playing");
  ctx ??= new AudioContext();
  if (ctx.state === "suspended") await ctx.resume();

  s.items = buildItems();
  try {
    await loadEngine();
  } catch (e) {
    console.error(e);
    if (session === s) {
      session = null;
      setButton("idle");
      setStatus("Couldn't load the voice. Check your connection and try again.");
    }
    return;
  }
  if (s.stopped) return;
  setStatus("");

  const items = s.items;
  const make = (i) => {
    const job = { voice: prefs.voice, speed: prefs.speed };
    job.result = generate(items[i].text, job.voice, job.speed).catch((e) => {
      console.warn("Skipping a sentence Kokoro couldn't read:", items[i].text, e);
      return null;
    });
    return job;
  };
  const stale = (job) => job.voice !== prefs.voice || job.speed !== prefs.speed;

  let next = make(index);
  for (let i = index; i < items.length; i++) {
    if (stale(next)) {
      worker.postMessage({ type: "cancel" });
      next = make(i);
    }
    // If the next sentence isn't ready yet (slow computer), say so instead of going quiet.
    const slow = setTimeout(() => !s.stopped && setStatus("…"), 400);
    const audio = await next.result;
    clearTimeout(slow);
    if (s.stopped) return;
    setStatus("");
    // Make the next sentence while this one plays.
    if (i + 1 < items.length) next = make(i + 1);
    if (!audio?.audio) continue;
    highlight(items[i]);
    await playBuffer(audio, s);
    if (s.stopped) return;
  }
  session = null;
  highlight(null);
  setButton("idle");
}

function playBuffer(audio, s) {
  return new Promise((resolve) => {
    const buffer = ctx.createBuffer(1, audio.audio.length, audio.rate);
    buffer.copyToChannel(audio.audio, 0);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);
    source.onended = resolve;
    s.source = source;
    source.start();
  });
}

function stop() {
  if (!session) return;
  session.stopped = true;
  worker?.postMessage({ type: "cancel" });
  try {
    session.source?.stop();
  } catch {}
  session = null;
  ctx?.resume();
  highlight(null);
  setButton("idle");
  setStatus("");
}
