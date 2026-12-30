#!/bin/sh
# Rebuilds the third-party parts of the extension from npm:
#   extension/lib/            Mozilla Readability (finds the article in a page)
#   extension/tts/            Kokoro voice bundle + ONNX runtime (the Listen button)
# Run from anywhere: sh build/build.sh   (needs Node.js; run `npm install` in build/ first)
set -e
cd "$(dirname "$0")"
EXT=../extension
mkdir -p "$EXT/lib" "$EXT/tts/ort"
cp node_modules/@mozilla/readability/Readability.js node_modules/@mozilla/readability/Readability-readerable.js "$EXT/lib/"
cp node_modules/@mozilla/readability/LICENSE.md "$EXT/lib/LICENSE.md"
npx esbuild tts-entry.js --bundle --format=esm --platform=browser --minify --legal-comments=external --outfile="$EXT/tts/kokoro.bundle.js"
cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.wasm "$EXT/tts/ort/"
echo "Built into $(cd "$EXT" && pwd)"
