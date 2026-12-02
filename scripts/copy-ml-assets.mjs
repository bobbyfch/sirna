import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const mpDir = resolve("dist/assets/ml/mediapipe");
const tessDir = resolve("dist/assets/ml/tesseract");
mkdirSync(mpDir, { recursive: true });
mkdirSync(tessDir, { recursive: true });

const mpFiles = [
  "vision_wasm_internal.js",
  "vision_wasm_internal.wasm",
  "vision_wasm_module_internal.js",
  "vision_wasm_module_internal.wasm",
];
for (const f of mpFiles) {
  const src = resolve("node_modules/@mediapipe/tasks-vision/wasm", f);
  if (existsSync(src)) copyFileSync(src, resolve(mpDir, f));
}

const tessMap = [
  ["node_modules/tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-lstm.wasm", "tesseract-core-lstm.wasm"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tesseract-core-simd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-simd-lstm.wasm", "tesseract-core-simd-lstm.wasm"],
  ["node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["node_modules/tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm", "tesseract-core-relaxedsimd-lstm.wasm"],
];
for (const [srcRel, dstName] of tessMap) {
  const src = resolve(srcRel);
  if (existsSync(src)) copyFileSync(src, resolve(tessDir, dstName));
}

const ortDir = resolve("dist/assets/ml/ort");
mkdirSync(ortDir, { recursive: true });
for (const f of ["ort-wasm-simd-threaded.mjs", "ort-wasm-simd-threaded.wasm"]) {
  const src = resolve("node_modules/onnxruntime-web/dist", f);
  if (existsSync(src)) copyFileSync(src, resolve(ortDir, f));
}

console.log("Self-hosted ML WASM assets copied to dist/assets/ml/");
