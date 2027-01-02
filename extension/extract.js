// Getting the article out of a page (Readability, plus fixes for what it gets wrong)
// and cleaning up the result. Shared by the content script and the reader page.

// Changes `doc`, so pass a copy of a live page.
function readArticle(doc, options = {}) {
  stripScreenReaderText(doc);
  stripAuthorBlurbs(doc);
  stripClutter(doc);
  keepPhotoWrappers(doc);
  // Shopping round-ups are full of links, and whole products get dropped as clutter.
  const linkDensityModifier = doc.querySelector('a[rel~="sponsored"]') ? 0.1 : 0;
  const article = new Readability(doc, { ...options, linkDensityModifier }).parse();
  if (article) {
    article.title = withoutSiteName(article.title, article.siteName);
    article.byline = withoutDate(article.byline, article.publishedTime);
  }
  return article;
}

// Text that sites hide from view but read out to screen readers, such as "(opens a new
// tab)" after a link. The class names go away later, so it has to happen first.
function stripScreenReaderText(doc) {
  for (const el of doc.querySelectorAll(".screen-reader-text, .screen-reader-only, .sr-only, .visually-hidden, .visuallyhidden")) {
    if (el.textContent.trim().length < 100 && !el.querySelector("img, picture, video, audio")) el.remove();
  }
}

// Text about the writer rather than the subject, above or below the article. The bio is
// matched against the one the page declares in its own metadata, so article text is safe.
function stripAuthorBlurbs(doc) {
  const letters = (s) => s.replace(/<[^>]*>|&\w+;/g, " ").replace(/[^\p{L}\p{N}]/gu, "").toLowerCase();
  const bios = [], days = new Set();
  const visit = (node, isAuthor) => {
    if (!node || typeof node !== "object") return;
    if (isAuthor && typeof node.description === "string") bios.push(letters(node.description));
    if (typeof node.datePublished === "string") days.add(node.datePublished.slice(0, 10));
    for (const [key, value] of Object.entries(node)) visit(value, key === "author" || (isAuthor && Array.isArray(node)));
  };
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    try { visit(JSON.parse(script.textContent)); } catch { /* broken metadata */ }
  }

  if (bios.length) {
    for (const el of [...doc.body.querySelectorAll("div, section, aside, p")]) {
      const text = letters(el.textContent);
      if (el.isConnected && text.length >= 60 && bios.some((bio) => bio.includes(text))) el.remove();
    }
  }

  // Bio boxes and author photos that say what they are.
  for (const el of [...doc.body.querySelectorAll("[class]")]) {
    if (!/(author[-_](bio|box|card|img|image|avatar|photo)|about[-_](the[-_])?author)/i.test(el.getAttribute("class"))) continue;
    if (el.isConnected && !el.querySelector("article, main, h1, h2") && el.textContent.trim().length < 1000) el.remove();
  }

  // "Published Mar 1, 2026": the reader already shows the date.
  for (const time of [...doc.body.querySelectorAll("time[datetime]")]) {
    const line = time.parentElement;
    const text = line.textContent.replace(/\s+/g, " ").trim();
    if (days.has(time.getAttribute("datetime").slice(0, 10)) && text.length < 60 && /^(published|posted)\b/i.test(text)) line.remove();
  }

  for (const el of [...doc.body.querySelectorAll("a, button")]) {
    if (/^(sign|log) ?in to your .{0,30}account$/i.test(el.textContent.replace(/\s+/g, " ").trim())) el.remove();
  }
}

// "Headline | Site Name" becomes "Headline".
function withoutSiteName(title, siteName) {
  if (!title || !siteName) return title;
  const name = siteName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return title.replace(new RegExp(`\\s+[|–—-]\\s+${name}\\s*$`, "i"), "") || title;
}

// The reader shows the publication date after the byline, so drop the same date from the
// end of the byline. A different date, such as an update, stays.
function withoutDate(byline, published) {
  if (!byline) return byline;
  const text = byline.replace(/\s+/g, " ").trim();
  const end = text.match(/[\s,|·•–—-]*\b((?:[A-Z][a-z]{2,8}\.? \d{1,2}, |\d{1,2} [A-Z][a-z]{2,8},? )\d{4})$/);
  if (!end || !published || new Date(end[1]).toDateString() !== new Date(published).toDateString()) return text;
  return text.slice(0, end.index) || null;
}

// Readability only looks for "-ad-" (with a leading hyphen), so ad containers like
// "ad-disclaimer-container" or "ad-slot" and follow badges like "google-preferred-source-badge"
// slip through. Strip short non-article blocks with those markers before Readability runs.
const CLUTTER_CLASS_OR_ID = /(?:^|\s)(?:ads?|advert(?:isement)?|adslot|adunit)(?:$|\s)|(?:^|[\s_-])ad[-_](?:slot|unit|container|wrapper|wrap|box|banner|block|break|space|placement|placeholder|disclaimer|disclosure|promo|widget|module|leaderboard|inline|in[-_]?article|footer|header|sidebar|rail|card|frame|label|notice|section|area|zone|region|spot|link|cta)\b|affiliate[-_](?:disclaimer|disclosure)|(?:disclaimer|disclosure)[-_]affiliate|preferred[-_]source|google[-_](?:news[-_](?:badge|follow)|follow)|follow[-_]on[-_]google/i;

function stripClutter(doc) {
  for (const el of [...doc.querySelectorAll("[class], [id], [aria-label], [data-ad-slot], [data-ad-unit], [data-google-query-id]")]) {
    if (!el.isConnected || /^(HTML|HEAD|BODY|MAIN|ARTICLE|A|IMG)$/.test(el.tagName)) continue;
    const label = `${el.getAttribute("class") || ""} ${el.getAttribute("id") || ""}`;
    const aria = (el.getAttribute("aria-label") || "").trim();
    const isAdAttr = el.hasAttribute("data-ad-slot") || el.hasAttribute("data-ad-unit") || el.hasAttribute("data-google-query-id");
    if (!isAdAttr && !CLUTTER_CLASS_OR_ID.test(label) && !/^(advertisement|sponsored)$/i.test(aria)) continue;
    if (el.querySelector("article, main")) continue;
    if (el.textContent.trim().length >= 300 || el.querySelectorAll("p").length > 2) continue;
    el.remove();
  }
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

  // Podcast and radio players need the site's scripts. Put the browser's own player
  // where the site's was, using its download link.
  for (const link of [...root.querySelectorAll("a[href]")]) {
    const src = link.getAttribute("href");
    if (!link.isConnected || !/^https?:[^?#]+\.(mp3|m4a)([?#]|$)/i.test(src) || !/^(download( audio| mp3)?)?$/i.test(words(link))) continue;
    // The widget is everything around the link that is short and has no pictures.
    let widget = link;
    while (widget.parentElement && widget.parentElement !== root && words(widget.parentElement).length < 600 &&
           !widget.parentElement.querySelector("img, picture, video")) widget = widget.parentElement;
    const figure = document.createElement("figure");
    const audio = document.createElement("audio");
    audio.controls = true;
    audio.preload = "none"; // nothing is fetched until you press play
    audio.src = src;
    figure.append(audio);
    const length = widget.textContent.match(/\d+[- ]minute listen/i);
    if (length) figure.append(Object.assign(document.createElement("figcaption"), { textContent: length[0] }));
    widget.replaceWith(figure);
  }

  // Labels for caption show/hide buttons that no longer do anything.
  for (const el of [...root.querySelectorAll("b, span, button, a")]) {
    if (el.isConnected && /^(hide|toggle|show) caption$/i.test(words(el))) el.remove();
  }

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

  // Standalone "Add as a preferred source on Google" and "Follow on Google News" badges.
  for (const a of [...root.querySelectorAll("a[href]")]) {
    if (!root.contains(a)) continue;
    if (!/^https?:\/\/(?:www\.)?google\.com\/preferences\/source\b|^https?:\/\/news\.google\.com\/publications\b/i.test(a.getAttribute("href"))) continue;
    const box = a.closest("p, figure, aside, div");
    if (!box || box === root) continue;
    const t = words(box);
    const onlyThis = box.querySelectorAll("a[href]").length === 1 &&
      (t === words(a) || (t.length < 120 && /\b(preferred source|follow\b.{0,40}google news|add\b.{0,40}google)\b/i.test(t)));
    if (!onlyThis) continue;
    if ([...box.querySelectorAll("img")].some((img) => !a.contains(img))) continue;
    let gone = box;
    while (gone.parentElement && gone.parentElement !== root &&
           words(gone.parentElement) === t &&
           gone.parentElement.querySelectorAll("a[href]").length === 1 &&
           ![...gone.parentElement.querySelectorAll("img")].some((img) => !gone.contains(img))) {
      gone = gone.parentElement;
    }
    gone.remove();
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
