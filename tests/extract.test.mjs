import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const source = (f) => readFileSync(new URL("../extension/" + f, import.meta.url), "utf8");

// Just the clean-up step, on a made-up page's article.
function tidied(fixture) {
  const html = readFileSync(new URL("fixtures/" + fixture, import.meta.url), "utf8");
  const { window } = new JSDOM(html, { runScripts: "outside-only" });
  window.eval(source("extract.js") + "window.tidy = tidy;");
  const body = window.document.querySelector("article");
  window.tidy(body);
  return body;
}

// Runs a made-up page through the same extraction and clean-up as the reader.
function read(fixture) {
  const html = readFileSync(new URL("fixtures/" + fixture, import.meta.url), "utf8");
  const { window } = new JSDOM(html, { url: "https://example.com/reviews/a-page", runScripts: "outside-only" });
  window.eval(source("lib/Readability.js") + source("extract.js") + "window.run = (d) => readArticle(d); window.tidy = tidy;");
  const body = window.document.createElement("div");
  body.innerHTML = window.run(window.document.cloneNode(true)).content;
  window.tidy(body);
  return body;
}

test("a site's audio player becomes a working one", () => {
  const body = tidied("audio-player.html");
  const audio = body.querySelectorAll("audio");
  assert.equal(audio.length, 1);
  assert.equal(audio[0].src, "https://audio.example/episode.mp3?id=1");
  assert.equal(audio[0].controls, true);
  assert.doesNotMatch(body.textContent, /Download|Embed|iframe|hide caption/);
  // A link to audio inside a sentence stays a link.
  assert.ok(body.querySelector('a[href="https://audio.example/extra.mp3"]'));
});

test("product round-up keeps every product and its photo", () => {
  const body = read("product-roundup.html");
  const titles = [...body.querySelectorAll("h3")].map((h) => h.textContent.trim());
  assert.deepEqual(titles, ["Blue Teapot", "Green Lamp", "Red Blanket"]);
  assert.deepEqual([...body.querySelectorAll("img")].map((i) => i.alt), titles);
  assert.equal(body.querySelector(".related, p.related"), null);
});

test("trailing ads, affiliate disclaimers, and Google follow badges are stripped", () => {
  const body = read("trailing-ad.html");
  // Real content, hero photo, ad-free wrapper, and inline prose links stay.
  assert.deepEqual([...body.querySelectorAll("img")].map((i) => i.src), ["https://img.example/garden.jpg"]);
  assert.match(body.textContent, /mulch kept the soil cool/);
  assert.ok(body.querySelector('a[href="https://google.com/preferences/source"]'));
  // Ad containers, affiliate banner, and standalone Google follow badges are gone.
  assert.equal(body.querySelector('a[href*="promo.example"]'), null);
  assert.equal(body.querySelector('a[href*="preferences/source?q="]'), null);
  assert.equal(body.querySelector('a[href*="news.google.com/publications"]'), null);
  assert.doesNotMatch(body.textContent, /Disclosure:|Follow Example/);
});
