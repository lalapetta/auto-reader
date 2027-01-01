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
  const a = readArticle(doc);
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
  markZoomable($("content"));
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
  setupLightbox($("content"), $("lightbox"));
  chrome.tabs.getCurrent().then((me) => {
    chrome.runtime.onMessage.addListener((msg) => {
      if (msg.type === "show-original" && msg.tabId === me?.id) showOriginal();
    });
  });
}
