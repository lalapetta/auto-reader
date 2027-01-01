const params = new URLSearchParams(location.search);
const $ = (id) => document.getElementById(id);
let article = null;
let settings;
let fetchedPage = null; // original HTML, when the reader downloaded the page itself

init();

async function init() {
  settings = await getSettings();
  applyLook();
  wireControls();
  if (settings.reportButton) setupReport();

  try {
    if (params.get("id")) {
      article = await chrome.runtime.sendMessage({ type: "get", id: params.get("id") });
    }
    // Fallback after a browser restart (session storage is gone) or for "Open link in Reader".
    if (!article && params.get("url")) {
      article = await fetchArticle(params.get("url"));
    }
  } catch (e) {
    console.error(e);
  }
  if (!article) {
    const url = params.get("url");
    $("content").innerHTML = "";
    $("content").append(Object.assign(document.createElement("p"), {
      className: "muted",
      textContent: "Couldn't load this article. It may have expired after a browser restart."
    }));
    if (url) $("original").onclick = () => (location.href = url);
    return;
  }
  render(article);
}

async function fetchArticle(url) {
  const res = await fetch(url, { credentials: "include" });
  const html = await res.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  const base = doc.createElement("base");
  base.href = res.url || url;
  if (settings.reportButton) fetchedPage = snapshotHTML(doc);
  doc.head.prepend(base);
  const a = new Readability(doc).parse();
  if (!a) return null;
  return {
    title: a.title, byline: a.byline, siteName: a.siteName || new URL(url).hostname,
    published: a.publishedTime, content: a.content, length: a.length, dir: a.dir,
    lang: doc.documentElement.lang, url: res.url || url
  };
}

function render(a) {
  document.title = a.title;
  if (a.lang) document.documentElement.lang = a.lang;
  if (a.dir) $("page").dir = a.dir;

  const site = document.createElement("a");
  site.href = a.url;
  site.textContent = a.siteName || new URL(a.url).hostname;
  $("site").replaceChildren(site);
  $("title").textContent = a.title;

  const minutes = Math.max(1, Math.round((a.length || 0) / 1000)); // ~200 wpm at ~5 chars/word
  const bits = [a.byline, formatDate(a.published), `${minutes} min read`].filter(Boolean);
  $("meta").textContent = bits.join(" · ");

  $("content").replaceChildren(sanitize(a.content));
}

function formatDate(s) {
  if (!s) return "";
  const d = new Date(s);
  return isNaN(d) ? "" : d.toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" });
}

// Readability output comes from the page, so strip anything active before showing it.
function sanitize(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, link, meta, iframe, object, embed, form, input, button, noscript").forEach((n) => n.remove());
  for (const el of doc.body.querySelectorAll("*")) {
    for (const attr of [...el.attributes]) {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "style" || name === "class" || name === "id") el.removeAttribute(attr.name);
      else if ((name === "href" || name === "src") && /^\s*javascript:/i.test(attr.value)) el.removeAttribute(attr.name);
    }
    if (el.tagName === "IMG") el.loading = "lazy";
  }
  tidy(doc.body);
  const frag = document.createDocumentFragment();
  frag.append(...doc.body.childNodes);
  return frag;
}

// Fix leftovers from site widgets that Readability keeps: custom video players,
// "disable your ad blocker" notices and related-story link cards.
function tidy(root) {
  const textOnly = (el) => !el.querySelector("img, video, audio, picture, svg");
  const words = (el) => el.textContent.replace(/\s+/g, " ").trim();

  // Videos: use the browser's own controls; the site's play buttons and timers are gone.
  for (const video of root.querySelectorAll("video")) {
    video.controls = true;
    video.removeAttribute("autoplay");
    video.removeAttribute("width");
    video.removeAttribute("height");
    const box = video.closest("figure") || video.parentElement;
    if (!box || box === root) continue;
    const inFigure = box.tagName === "FIGURE";
    const thumb = inFigure && [...box.querySelectorAll("img")].find((img) => img.getAttribute("src"));
    if (!video.poster || video.poster.startsWith("data:")) {
      if (thumb) video.poster = thumb.getAttribute("src");
      else video.removeAttribute("poster");
    }
    if (inFigure) box.querySelectorAll("img").forEach((img) => img.remove());
    for (const el of [...box.querySelectorAll("*")]) {
      const t = words(el);
      if (el.isConnected && /\d/.test(t) && el !== video && !el.contains(video) && !video.contains(el) &&
          el.tagName !== "FIGCAPTION" && !el.closest("figcaption") && textOnly(el) && /^[\d\s:/.-]*$/.test(t)) el.remove();
    }
  }

  // Ad-blocker nags and empty ad slots.
  for (const el of [...root.querySelectorAll("p, div, span, aside")]) {
    if (!el.isConnected) continue;
    const t = words(el);
    if (t.length < 200 && /(disable|turn off|pause|whitelist|allowlist).{0,30}ad.?block/i.test(t)) {
      let gone = el;
      while (gone.parentElement && gone.parentElement !== root && words(gone.parentElement) === t) gone = gone.parentElement;
      gone.remove();
    }
  }

  // Link cards (a link wrapping a title, blurb and thumbnail) become a one-line link.
  for (const a of [...root.querySelectorAll("a[href]")]) {
    if (!a.querySelector("div, p, h1, h2, h3, h4, h5, h6")) continue;
    const titleEl = a.querySelector("h1, h2, h3, h4, h5, h6") ||
      [...a.querySelectorAll("p, div")].find((el) => words(el) && !el.querySelector("p, div"));
    const title = (titleEl && words(titleEl)) || words(a);
    if (!title) { a.remove(); continue; }
    const line = document.createElement("p");
    line.className = "related";
    const link = document.createElement("a");
    link.href = a.getAttribute("href");
    link.textContent = title;
    line.append(link);
    const wrap = a.parentElement;
    if (wrap && wrap !== root && /^(FIGURE|DIV)$/.test(wrap.tagName) && words(wrap) === words(a)) wrap.replaceWith(line);
    else a.replaceWith(line);
  }
}

function applyLook() {
  const r = settings.reader;
  const root = document.documentElement;
  root.dataset.theme = r.theme;
  root.dataset.font = r.font;
  root.style.setProperty("--size", r.size + "px");
  root.style.setProperty("--width", r.width + "px");
  document.querySelectorAll("button[data-theme]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.theme === r.theme));
  document.querySelectorAll("button[data-font]").forEach((b) => b.setAttribute("aria-pressed", b.dataset.font === r.font));
}

function update(change) {
  Object.assign(settings.reader, change);
  applyLook();
  chrome.storage.sync.set({ reader: settings.reader });
}

function showOriginal() {
  const url = article?.url || params.get("url");
  if (!url) return;
  chrome.runtime.sendMessage({ type: "bypass", url }).then(() => (location.href = url));
}

function wireControls() {
  document.querySelectorAll("button[data-theme]").forEach((b) => (b.onclick = () => update({ theme: b.dataset.theme })));
  document.querySelectorAll("button[data-font]").forEach((b) => (b.onclick = () => update({ font: b.dataset.font })));
  // Open each drop-down under its own button.
  document.querySelectorAll(".menu").forEach((menu) => menu.addEventListener("beforetoggle", (e) => {
    if (e.newState !== "open") return;
    const at = document.querySelector(`[popovertarget="${menu.id}"]`).getBoundingClientRect();
    menu.style.top = at.bottom + 8 + "px";
    menu.style.left = Math.max(8, Math.min(at.left, document.documentElement.clientWidth - 248)) + "px";
  }));
  $("smaller").onclick = () => update({ size: Math.max(14, settings.reader.size - 1) });
  $("bigger").onclick = () => update({ size: Math.min(32, settings.reader.size + 1) });
  $("narrower").onclick = () => update({ width: Math.max(480, settings.reader.width - 60) });
  $("wider").onclick = () => update({ width: Math.min(1100, settings.reader.width + 60) });
  $("original").onclick = showOriginal;
  chrome.tabs.getCurrent().then((me) => {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === "show-original" && msg.tabId === me?.id) showOriginal();
    });
  });
}
