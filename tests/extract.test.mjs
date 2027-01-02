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
  const article = window.run(window.document.cloneNode(true));
  const body = window.document.createElement("div");
  body.innerHTML = article.content;
  window.tidy(body);
  return Object.assign(body, { article });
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

// Runs the content script on a made-up page and says whether it opened the reader by itself.
async function autoOpens(html) {
  const { window } = new JSDOM(html, { url: "https://example.com/news/why-the-lighthouse-matters", runScripts: "outside-only" });
  // jsdom has no layout, so stand in for the browser's visibility check.
  window.Element.prototype.checkVisibility = function () {
    for (let el = this; el; el = el.parentElement) if (window.getComputedStyle(el).display === "none") return false;
    return true;
  };
  let opened = false;
  window.chrome = {
    runtime: {
      onMessage: { addListener() {} },
      sendMessage(msg) {
        if (msg.type === "check") return Promise.resolve({});
        opened = true;
        return new Promise(() => {}); // stop before the page is replaced
      }
    },
    storage: { sync: { get: async (defaults) => ({ ...defaults, minChars: 300 }) } }
  };
  window.eval(["lib/Readability.js", "lib/Readability-readerable.js", "settings.js", "extract.js", "content.js"].map(source).join("\n"));
  await new Promise((done) => setTimeout(done, 50));
  return opened;
}

test("a hidden sign-in popup does not stop an article opening by itself", async () => {
  const html = readFileSync(new URL("fixtures/hidden-login.html", import.meta.url), "utf8");
  assert.equal(await autoOpens(html), true);
  // A password box you can see still means a sign-in page.
  assert.equal(await autoOpens(html.replace("display: none", "display: block")), false);
});

test("screen-reader text, the site name in the title and a repeated date are left out", () => {
  const body = read("extra-text.html");
  assert.doesNotMatch(body.textContent, /opens (in )?(a )?new/);
  assert.match(body.textContent, /keepers' society still paints/);
  assert.equal(body.article.title, "Why the old lighthouse still matters");
  assert.equal(body.article.byline, "By Robin Example");
});

test("the author's blurb, photo, date line and sign-in link are left out, the article stays", () => {
  const body = read("author-blurb.html");
  assert.doesNotMatch(body.textContent, /sketchbooks|old radios|Published|Sign in|coast column/);
  assert.deepEqual([...body.querySelectorAll("img")].map((i) => i.src), ["https://img.example/harbour.jpg"]);
  // A sentence that also appears to be about the author is still part of the article.
  assert.match(body.textContent, /drawing boats there for years/);
  assert.match(body.textContent, /old harbour guide/);
});
