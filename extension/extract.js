// Getting the article out of a page (Readability, plus fixes for what it gets wrong)
// and cleaning up the result. Shared by the content script and the reader page.

// Changes `doc`, so pass a copy of a live page.
function readArticle(doc, options = {}) {
  keepPhotoWrappers(doc);
  // Shopping round-ups are full of links, and whole products get dropped as clutter.
  const linkDensityModifier = doc.querySelector('a[rel~="sponsored"]') ? 0.1 : 0;
  return new Readability(doc, { ...options, linkDensityModifier }).parse();
}

// Readability throws out anything whose class names look like clutter. Size and state
// classes such as "image--eq-extra-small" ("extra") took photos with them, so drop
// those from the wrappers around photos.
function keepPhotoWrappers(doc) {
  for (const img of doc.querySelectorAll("img")) {
    for (let el = img.parentElement; el && el.textContent.trim().length < 200; el = el.parentElement) {
      for (const name of [...el.classList]) if (name.includes("--")) el.classList.remove(name);
    }
  }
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
    // A linked photo, perhaps with its credit, is not a link card.
    const outsideCaption = a.cloneNode(true);
    outsideCaption.querySelectorAll("figcaption").forEach((n) => n.remove());
    if (!words(outsideCaption) && a.querySelector("img, picture, video")) continue;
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
