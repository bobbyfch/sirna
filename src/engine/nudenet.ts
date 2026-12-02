/* Sirna — 100% browser-local visual anatomical detector powered by NudeNet v3 (320n.onnx, AGPL-3.0).
   Self-hosted at /assets/ml/nudenet_320n.onnx + /assets/ml/ort/ (zero external CDNs, zero uploads).
   Detects actual visual shapes & exact bounding boxes of exposed nipples/breasts & genitalia
   regardless of camera angle, pose, wide-angle selfie perspective, or crop. */

import { clampBox, type RedactBox, type RedactStyle } from "./redact";

export const NUDENET_INPUT_SIZE = 320;

export const NUDENET_LABELS = [
  "FEMALE_GENITALIA_COVERED",
  "FACE_FEMALE",
  "BUTTOCKS_EXPOSED",
  "FEMALE_BREAST_EXPOSED",
  "FEMALE_GENITALIA_EXPOSED",
  "MALE_BREAST_EXPOSED",
  "ANUS_EXPOSED",
  "FEET_EXPOSED",
  "BELLY_COVERED",
  "FEET_COVERED",
  "ARMPITS_COVERED",
  "ARMPITS_EXPOSED",
  "FACE_MALE",
  "BELLY_EXPOSED",
  "MALE_GENITALIA_EXPOSED",
  "ANUS_COVERED",
  "FEMALE_BREAST_COVERED",
  "BUTTOCKS_COVERED",
] as const;

export type NudeNetLabel = (typeof NUDENET_LABELS)[number];

/** Target exposed anatomical classes for 1-click Puting & Genital redaction. */
const TARGET_CLASSES: Record<number, { group: "chest" | "genital"; label: string; minScore: number }> = {
  3: { group: "chest", label: "Puting / Dada", minScore: 0.24 },       // FEMALE_BREAST_EXPOSED
  5: { group: "chest", label: "Puting / Dada", minScore: 0.28 },       // MALE_BREAST_EXPOSED
  4: { group: "genital", label: "Genital", minScore: 0.22 },           // FEMALE_GENITALIA_EXPOSED
  14: { group: "genital", label: "Genital", minScore: 0.22 },          // MALE_GENITALIA_EXPOSED
  6: { group: "genital", label: "Area intim", minScore: 0.26 },        // ANUS_EXPOSED
};

export interface NudeNetDetection {
  classId: number;
  className: NudeNetLabel;
  group: "chest" | "genital";
  label: string;
  score: number;
  /** Normalized [0..1] box coordinates relative to original image dimensions */
  x: number;
  y: number;
  w: number;
  h: number;
}

function boxIou(a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  if (inter <= 0) return 0;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

/**
 * Pure YOLOv8 / NudeNet v3 output tensor decoder (`[1, 22, N]`, typically `N = 2100`).
 * Applies confidence filtering, IoU NMS, un-letterboxing from top-left square pad, and slight 8% comfort padding.
 */
export function decodeNudeNetOutput(
  data: Float32Array,
  dims: readonly number[],
  origW: number,
  origH: number,
  inputSize = NUDENET_INPUT_SIZE,
  iouThreshold = 0.45,
): NudeNetDetection[] {
  if (origW <= 0 || origH <= 0 || dims.length < 3) return [];
  const channels = dims[1];
  const anchors = dims[2];
  if (channels < 22 || anchors <= 0 || data.length < channels * anchors) return [];

  const maxSide = Math.max(origW, origH);
  const scaleToOrig = maxSide / inputSize;

  const candidates: NudeNetDetection[] = [];

  for (let i = 0; i < anchors; i++) {
    let bestClass = -1;
    let bestScore = 0;
    for (let c = 0; c < NUDENET_LABELS.length; c++) {
      const score = data[(4 + c) * anchors + i];
      if (score > bestScore) {
        bestScore = score;
        bestClass = c;
      }
    }

    const target = TARGET_CLASSES[bestClass];
    if (!target || bestScore < target.minScore) continue;

    const cx = data[0 * anchors + i];
    const cy = data[1 * anchors + i];
    const bw = data[2 * anchors + i];
    const bh = data[3 * anchors + i];

    /* Convert center coords in 320x320 padded space -> original pixel coords */
    const px = (cx - bw / 2) * scaleToOrig;
    const py = (cy - bh / 2) * scaleToOrig;
    const pw = bw * scaleToOrig;
    const ph = bh * scaleToOrig;

    /* Add 8% comfort margin so exposed edge is cleanly covered */
    const padX = pw * 0.08;
    const padY = ph * 0.08;
    const norm = clampBox({
      x: (px - padX) / origW,
      y: (py - padY) / origH,
      w: (pw + padX * 2) / origW,
      h: (ph + padY * 2) / origH,
    });
    if (!norm) continue;

    candidates.push({
      classId: bestClass,
      className: NUDENET_LABELS[bestClass],
      group: target.group,
      label: target.label,
      score: bestScore,
      ...norm,
    });
  }

  /* Greedy NMS sorted by confidence descending */
  candidates.sort((a, b) => b.score - a.score);
  const kept: NudeNetDetection[] = [];
  for (const cand of candidates) {
    if (kept.some(k => boxIou(k, cand) > iouThreshold)) continue;
    kept.push(cand);
  }
  return kept;
}

type OrtModule = typeof import("onnxruntime-web/wasm");
type OrtSession = Awaited<ReturnType<OrtModule["InferenceSession"]["create"]>>;

let cachedSessionPromise: Promise<{ ort: OrtModule; session: OrtSession }> | null = null;

async function getNudeNetSession(): Promise<{ ort: OrtModule; session: OrtSession }> {
  if (!cachedSessionPromise) {
    cachedSessionPromise = (async () => {
      const ort = await import("onnxruntime-web/wasm");
      ort.env.wasm.wasmPaths = "/assets/ml/ort/";
      ort.env.wasm.numThreads = 1;
      ort.env.wasm.proxy = false;
      const session = await ort.InferenceSession.create("/assets/ml/nudenet_320n.onnx", {
        executionProviders: ["wasm"],
      });
      return { ort, session };
    })().catch(err => {
      cachedSessionPromise = null;
      throw err;
    });
  }
  return cachedSessionPromise;
}

/**
 * Runs NudeNet v3 (320n.onnx) 100% locally in browser via onnxruntime-web WASM.
 * Detects actual visual shapes of exposed nipples/breasts & genitalia.
 */
export async function detectExposedBodyNudeNet(
  blob: Blob,
  style: RedactStyle,
  emoji?: string,
  strength = 0.85,
): Promise<{ boxes: RedactBox[]; chestCount: number; genitalCount: number }> {
  const [{ ort, session }, bmp] = await Promise.all([getNudeNetSession(), createImageBitmap(blob)]);

  try {
    const origW = bmp.width;
    const origH = bmp.height;
    const maxSide = Math.max(origW, origH);
    const scale = NUDENET_INPUT_SIZE / maxSide;
    const drawW = Math.max(1, Math.round(origW * scale));
    const drawH = Math.max(1, Math.round(origH * scale));

    /* Pad to top-left square 320x320 with black background, matching NudeNet v3 _read_image */
    const cv = document.createElement("canvas");
    cv.width = NUDENET_INPUT_SIZE;
    cv.height = NUDENET_INPUT_SIZE;
    const ctx = cv.getContext("2d", { willReadFrequently: true });
    if (!ctx) return { boxes: [], chestCount: 0, genitalCount: 0 };

    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, NUDENET_INPUT_SIZE, NUDENET_INPUT_SIZE);
    ctx.drawImage(bmp, 0, 0, drawW, drawH);

    const imgData = ctx.getImageData(0, 0, NUDENET_INPUT_SIZE, NUDENET_INPUT_SIZE).data;
    const planeSize = NUDENET_INPUT_SIZE * NUDENET_INPUT_SIZE;
    const input = new Float32Array(3 * planeSize);
    for (let i = 0; i < planeSize; i++) {
      const o = i * 4;
      input[i] = imgData[o] / 255;
      input[planeSize + i] = imgData[o + 1] / 255;
      input[2 * planeSize + i] = imgData[o + 2] / 255;
    }

    const inputName = session.inputNames[0];
    const outputName = session.outputNames[0];
    const tensor = new ort.Tensor("float32", input, [1, 3, NUDENET_INPUT_SIZE, NUDENET_INPUT_SIZE]);
    const results = await session.run({ [inputName]: tensor });
    const outTensor = results[outputName];
    const outData = outTensor.data as Float32Array;

    const detections = decodeNudeNetOutput(outData, outTensor.dims, origW, origH);
    const ts = Date.now();
    const boxes: RedactBox[] = detections.map((d, i) => ({
      id: `nudenet-${d.group}-${ts}-${i}`,
      x: d.x,
      y: d.y,
      w: d.w,
      h: d.h,
      style,
      emoji,
      strength,
      label: d.label,
    }));

    return {
      boxes,
      chestCount: detections.filter(d => d.group === "chest").length,
      genitalCount: detections.filter(d => d.group === "genital").length,
    };
  } finally {
    bmp.close();
  }
}
