import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { JSDOM } from "jsdom";

const source = (f) => readFileSync(new URL("../extension/" + f, import.meta.url), "utf8");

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

test("product round-up keeps every product and its photo", () => {
  const body = read("product-roundup.html");
  const titles = [...body.querySelectorAll("h3")].map((h) => h.textContent.trim());
  assert.deepEqual(titles, ["Blue Teapot", "Green Lamp", "Red Blanket"]);
  assert.deepEqual([...body.querySelectorAll("img")].map((i) => i.alt), titles);
  assert.equal(body.querySelector(".related, p.related"), null);
});
