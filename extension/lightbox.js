// Opens article photos in a lightbox with a close button instead of leaving
// the reader page for a bare image file.

const IMAGE_EXT = /\.(jpe?g|png|gif|webp|avif|svg|bmp|tiff?)$/i;
const WIKI_PAGE = /\/wiki\/[^/]+:/i;
const MIN_PHOTO_PX = 80;

function parseHttpUrl(href, base) {
  try {
    const u = new URL(href, base);
    return u.protocol === "http:" || u.protocol === "https:" ? u : null;
  } catch {
    return null;
  }
}

function imgUrls(img) {
  const urls = [];
  for (const s of [img.currentSrc, img.getAttribute("src")]) {
    if (s) urls.push(s);
  }
  const srcset = img.getAttribute("srcset");
  if (srcset) {
    for (const part of srcset.trim().split(/,\s+/)) {
      const token = part.trim().split(/\s+/)[0];
      if (token) urls.push(token);
    }
  }
  return urls.map((s) => parseHttpUrl(s, img.baseURI)).filter(Boolean);
}

function isImageLink(link, img) {
  const href = parseHttpUrl(link.getAttribute("href"), link.baseURI);
  if (!href || WIKI_PAGE.test(href.pathname)) return false;
  if (IMAGE_EXT.test(href.pathname)) return true;
  return imgUrls(img).some((u) => u.origin === href.origin && u.pathname === href.pathname);
}

function isTinyIcon(img) {
  if (img.naturalWidth || img.naturalHeight) {
    return Math.max(img.naturalWidth, img.naturalHeight) < MIN_PHOTO_PX;
  }
  const w = Number(img.getAttribute("width")), h = Number(img.getAttribute("height"));
  if (w > 0 && h > 0) return Math.max(w, h) < MIN_PHOTO_PX;
  const rect = img.getBoundingClientRect?.();
  if (rect && (rect.width || rect.height)) return Math.max(rect.width, rect.height) < MIN_PHOTO_PX;
  return false;
}

function lightboxSource(img) {
  const fallback = img.currentSrc || img.getAttribute("src") || "";
  const link = img.closest("a[href]");
  if (link) {
    if (!isImageLink(link, img)) return null;
    return { src: link.href, fallback };
  }
  if (!fallback || isTinyIcon(img)) return null;
  return { src: fallback, fallback };
}

function captionFor(img) {
  const fig = img.closest("figure");
  if (!fig) return "";
  const cap = [...fig.querySelectorAll("figcaption")].find((c) => c.closest("figure") === fig);
  return cap ? cap.textContent.replace(/\s+/g, " ").trim() : "";
}

function markZoomable(root) {
  for (const img of root.querySelectorAll("img")) {
    img.classList.toggle("zoomable", Boolean(lightboxSource(img)));
  }
}

function setupLightbox(content, dialog) {
  if (!content || !dialog) return;
  const viewImg = dialog.querySelector("#lightbox-img");
  const caption = dialog.querySelector("#lightbox-caption");
  const closeBtn = dialog.querySelector("#lightbox-close");
  const prevBtn = dialog.querySelector("#lightbox-prev");
  const nextBtn = dialog.querySelector("#lightbox-next");
  const countEl = dialog.querySelector("#lightbox-count");
  const figure = dialog.querySelector("figure");
  let items = [];
  let index = 0;

  function show(i) {
    if (!items.length) return;
    index = (i + items.length) % items.length;
    const { img, target } = items[index];
    viewImg.onerror = () => {
      if (target.fallback && viewImg.src !== target.fallback) {
        viewImg.onerror = null;
        viewImg.src = target.fallback;
      }
    };
    viewImg.src = target.src;
    viewImg.alt = img.alt || "";
    const text = captionFor(img);
    caption.textContent = text;
    caption.hidden = !text;
    const multi = items.length > 1;
    prevBtn.hidden = nextBtn.hidden = countEl.hidden = !multi;
    if (multi) countEl.textContent = `${index + 1} / ${items.length}`;
  }

  closeBtn.addEventListener("click", () => dialog.close());
  prevBtn.addEventListener("click", () => show(index - 1));
  nextBtn.addEventListener("click", () => show(index + 1));
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target === figure) dialog.close();
  });
  dialog.addEventListener("keydown", (e) => {
    if (items.length < 2) return;
    if (e.key === "ArrowLeft") { e.preventDefault(); show(index - 1); }
    else if (e.key === "ArrowRight") { e.preventDefault(); show(index + 1); }
  });
  dialog.addEventListener("close", () => {
    items = [];
    viewImg.onerror = null;
    viewImg.removeAttribute("src");
  });

  // Re-check once images load so unattributed icons lose the zoom cursor.
  content.addEventListener("load", (e) => {
    if (e.target?.tagName === "IMG") e.target.classList.toggle("zoomable", Boolean(lightboxSource(e.target)));
  }, true);

  content.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    let img = e.target.closest("img");
    if (!img) {
      const a = e.target.closest("a[href]");
      if (a && !a.textContent.trim()) img = a.querySelector("img");
    }
    if (!img) return;
    const target = lightboxSource(img);
    if (!target) return;
    e.preventDefault();
    items = [...content.querySelectorAll("img")]
      .map((el) => ({ img: el, target: lightboxSource(el) }))
      .filter((it) => it.target);
    const start = items.findIndex((it) => it.img === img);
    show(start >= 0 ? start : 0);
    dialog.showModal();
  });
}
