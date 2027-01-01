import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const source = (f) => readFileSync(new URL("../extension/" + f, import.meta.url), "utf8");

function loadReaderWithFixture(fixture) {
  const readerHtml = source("reader.html");
  const fixtureHtml = readFileSync(new URL("fixtures/" + fixture, import.meta.url), "utf8");
  const { window } = new JSDOM(readerHtml, { url: "https://example.com/article", runScripts: "outside-only" });
  const { document } = window;
  const articleDoc = new JSDOM(fixtureHtml, { url: "https://example.com/article" }).window.document;
  document.getElementById("content").replaceChildren(...articleDoc.querySelector("article").childNodes);

  // JSDOM does not implement HTMLDialogElement.showModal/close yet.
  const dialog = document.getElementById("lightbox");
  if (dialog) {
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => {
      if (!dialog.open) return;
      dialog.open = false;
      dialog.dispatchEvent(new window.Event("close"));
    };
  }

  window.eval(source("lightbox.js") + "window.setupLightbox = setupLightbox; window.markZoomable = markZoomable;");
  window.setupLightbox(document.getElementById("content"), dialog);
  window.markZoomable(document.getElementById("content"));
  return { window, document, dialog };
}

function click(window, el, init = {}) {
  let prevented = false;
  const record = (e) => {
    prevented = e.defaultPrevented;
    // Stop JSDOM's "Not implemented: navigation" noise on unintercepted links.
    e.preventDefault();
  };
  window.addEventListener("click", record, { once: true });
  const ev = new window.MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ...init });
  el.dispatchEvent(ev);
  return { defaultPrevented: prevented };
}

test("clicking an image link opens a lightbox with a close button instead of navigating away", () => {
  const { window, document, dialog } = loadReaderWithFixture("image-gallery.html");
  assert.ok(dialog, "reader.html has a #lightbox dialog");
  const closeBtn = document.getElementById("lightbox-close");
  const imgEl = document.getElementById("lightbox-img");
  const capEl = document.getElementById("lightbox-caption");

  const chartImg = document.querySelector("#linked-chart img");
  assert.equal(chartImg.classList.contains("zoomable"), true);
  const ev = click(window, chartImg);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(dialog.open, true);
  assert.equal(imgEl.src, "https://img.example/chart-full.jpg");
  assert.equal(imgEl.alt, "A made up chart");
  assert.equal(capEl.textContent, "Comparison of made up results.");
  assert.equal(capEl.hidden, false);

  // If the linked full-size image fails to load, fall back to the article's img src.
  imgEl.onerror();
  assert.equal(imgEl.src, "https://img.example/chart-small.jpg");

  // Close button closes the lightbox and clears the image.
  click(window, closeBtn);
  assert.equal(dialog.open, false);
  assert.equal(imgEl.getAttribute("src"), null);
});

test("clicking the backdrop or an unlinked photo or extensionless CDN image link works cleanly", () => {
  const { window, document, dialog } = loadReaderWithFixture("image-gallery.html");
  const imgEl = document.getElementById("lightbox-img");
  const capEl = document.getElementById("lightbox-caption");

  // Extensionless CDN link pointing to the same image path opens the full URL.
  const cdnEv = click(window, document.querySelector("#cdn-photo img"));
  assert.equal(cdnEv.defaultPrevented, true);
  assert.equal(dialog.open, true);
  assert.equal(imgEl.src, "https://cdn.example/media/photo-1?w=2400");
  assert.equal(capEl.hidden, true);

  // Clicking the backdrop closes it.
  click(window, dialog);
  assert.equal(dialog.open, false);

  // Plain unlinked diagram opens in the lightbox with its caption.
  const plainEv = click(window, document.querySelector("#plain-diagram img"));
  assert.equal(plainEv.defaultPrevented, true);
  assert.equal(dialog.open, true);
  assert.equal(imgEl.src, "https://img.example/diagram.png");
  assert.equal(capEl.textContent, "How the made up pieces fit.");
  click(window, dialog);
  assert.equal(dialog.open, false);
});

test("webpage links, wiki file pages, tiny icons, and modifier-clicks are left alone", () => {
  const { window, document, dialog } = loadReaderWithFixture("image-gallery.html");

  // Image linking to an author page still navigates normally.
  const authorEv = click(window, document.querySelector("#author-link img"));
  assert.equal(authorEv.defaultPrevented, false);
  assert.equal(dialog.open, false);

  // MediaWiki File: page link is HTML, not a raw image.
  const wikiEv = click(window, document.querySelector("#wiki-file img"));
  assert.equal(wikiEv.defaultPrevented, false);
  assert.equal(dialog.open, false);

  // Tiny 18x18 icon does not open a lightbox.
  const iconEv = click(window, document.querySelector("#tiny-icon img"));
  assert.equal(iconEv.defaultPrevented, false);
  assert.equal(dialog.open, false);

  // Ctrl/Cmd-click on an image link still opens in a new tab.
  const modEv = click(window, document.querySelector("#linked-chart img"), { metaKey: true });
  assert.equal(modEv.defaultPrevented, false);
  assert.equal(dialog.open, false);
});

test("lightbox cycles through all zoomable article images with buttons and arrow keys", () => {
  const { window, document, dialog } = loadReaderWithFixture("image-gallery.html");
  const imgEl = document.getElementById("lightbox-img");
  const countEl = document.getElementById("lightbox-count");
  const prevBtn = document.getElementById("lightbox-prev");
  const nextBtn = document.getElementById("lightbox-next");

  click(window, document.querySelector("#linked-chart img"));
  assert.equal(countEl.hidden, false);
  assert.equal(countEl.textContent, "1 / 3");
  assert.equal(prevBtn.hidden, false);
  assert.equal(nextBtn.hidden, false);

  // Next button moves to image 2, then ArrowRight to image 3, then wraps to image 1.
  click(window, nextBtn);
  assert.equal(imgEl.src, "https://cdn.example/media/photo-1?w=2400");
  assert.equal(countEl.textContent, "2 / 3");

  dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  assert.equal(imgEl.src, "https://img.example/diagram.png");
  assert.equal(countEl.textContent, "3 / 3");

  dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true, cancelable: true }));
  assert.equal(imgEl.src, "https://img.example/chart-full.jpg");
  assert.equal(countEl.textContent, "1 / 3");

  // Previous wraps back to the last zoomable image.
  dialog.dispatchEvent(new window.KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
  assert.equal(imgEl.src, "https://img.example/diagram.png");
  assert.equal(countEl.textContent, "3 / 3");

  // When an article has only one zoomable image, cycling controls stay hidden.
  click(window, document.getElementById("lightbox-close"));
  document.getElementById("cdn-photo").remove();
  document.getElementById("plain-diagram").remove();
  click(window, document.querySelector("#linked-chart img"));
  assert.equal(prevBtn.hidden, true);
  assert.equal(nextBtn.hidden, true);
  assert.equal(countEl.hidden, true);
});
