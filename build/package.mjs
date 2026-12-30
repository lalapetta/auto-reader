// Makes the two zips in dist/:
//   auto-reader-<version>-store.zip   for the Chrome Web Store: no voice (no Listen button,
//                                     no model download, no WebAssembly)
//   auto-reader-<version>-voice.zip   everything, the same as loading extension/ unpacked
// Usage: node build/package.mjs   (needs the `zip` command; no npm install needed)
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, mkdirSync, readdirSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const ext = join(root, "extension");
const dist = join(root, "dist");
const { version } = JSON.parse(readFileSync(join(ext, "manifest.json"), "utf8"));

mkdirSync(dist, { recursive: true });

function zipDir(dir, out) {
  rmSync(out, { force: true });
  execFileSync("zip", ["-qr", "-X", out, "."], { cwd: dir });
  console.log("wrote", out);
}

// Voice version: the extension folder as it is.
const work = mkdtempSync(join(tmpdir(), "auto-reader-"));
const voice = join(work, "voice");
cpSync(ext, voice, { recursive: true });
zipDir(voice, join(dist, `auto-reader-${version}-voice.zip`));

// Store version: drop everything marked as voice-only.
const store = join(work, "store");
cpSync(ext, store, { recursive: true });
for (const f of ["tts.js", "tts-worker.js", "tts"]) rmSync(join(store, f), { recursive: true, force: true });

for (const f of readdirSync(store).filter((f) => f.endsWith(".html"))) {
  const p = join(store, f);
  const html = readFileSync(p, "utf8").replace(/[ \t]*<!-- voice:start -->[\s\S]*?<!-- voice:end -->\n?/g, "");
  writeFileSync(p, html);
}

const manifestPath = join(store, "manifest.json");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
delete manifest.content_security_policy; // only needed for WebAssembly
delete manifest.cross_origin_embedder_policy; // only needed for multi-threaded WebAssembly
delete manifest.cross_origin_opener_policy;
manifest.description = "Opens blog posts and articles in a clean, distraction-free reader view automatically.";
writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n");

// Make sure nothing still points at the voice files.
const leftovers = readdirSync(store)
  .filter((f) => /\.(html|js|json)$/.test(f))
  .filter((f) => /tts\.js|tts-worker|kokoro|tts\/ort/.test(readFileSync(join(store, f), "utf8")));
if (leftovers.length) throw new Error("Store build still references voice files in: " + leftovers.join(", "));

zipDir(store, join(dist, `auto-reader-${version}-store.zip`));
rmSync(work, { recursive: true, force: true });
