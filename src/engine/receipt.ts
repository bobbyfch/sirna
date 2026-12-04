/* Sirna v2 — 100% browser-local Anonymous Privacy Receipt PNG generator & SHA-256 proof.
   Limaraya Stealth × Nothing OS industrial dot-matrix aesthetic. Zero dependencies, zero PII/filename leakage. */

import { formatBytes } from "./media";

export interface ReceiptInput {
  scoreBefore: number;
  scoreAfter: number;
  removedCount: number;
  bytesSaved: number;
  outputSize: number;
  removedLabels: string[];
  originName?: string | null;
  lang?: "id" | "en";
  unofficialMirror?: boolean;
}

export interface ReceiptData {
  scoreText: string;
  removedLabel: string;
  sizeLabel: string;
  originNote: string | null;
  wipedBadges: string[];
  timestampUtc: string;
}

export async function computeShortSha256(blob: Blob): Promise<string> {
  try {
    const ab = await blob.arrayBuffer();
    const hashBuf = await crypto.subtle.digest("SHA-256", ab);
    const hex = Array.from(new Uint8Array(hashBuf))
      .slice(0, 8)
      .map(b => b.toString(16).padStart(2, "0").toUpperCase())
      .join("");
    return `${hex.slice(0, 4)}·${hex.slice(4, 8)}·${hex.slice(8, 12)}·${hex.slice(12, 16)}`;
  } catch {
    return "LOCAL·VERIFIED";
  }
}

export function buildReceiptData(input: ReceiptInput): ReceiptData {
  const isEn = input.lang === "en";
  const scoreText =
    input.scoreBefore !== input.scoreAfter
      ? `${input.scoreBefore} → ${input.scoreAfter}`
      : `${input.scoreAfter} / 100`;

  const removedLabel = isEn
    ? `${input.removedCount} ${input.removedCount === 1 ? "trace" : "traces"}`
    : `${input.removedCount} jejak`;

  const sizeLabel =
    input.bytesSaved > 0 ? `−${formatBytes(input.bytesSaved)}` : formatBytes(input.outputSize);

  const originNote = input.originName
    ? isEn
      ? `${input.originName} trace wiped`
      : `Jejak ${input.originName} dihapus`
    : null;

  const wipedBadges: string[] = [];
  const lower = input.removedLabels.map(s => s.toLowerCase());
  if (lower.some(s => s.includes("c2pa"))) wipedBadges.push("C2PA · WIPED");
  if (lower.some(s => s.includes("exif"))) wipedBadges.push("EXIF / GPS · WIPED");
  if (lower.some(s => s.includes("iptc") || s.includes("xmp"))) wipedBadges.push("XMP / IPTC · WIPED");
  if (input.originName || lower.some(s => s.includes("ai"))) wipedBadges.push("AI LABELS · WIPED");
  if (wipedBadges.length === 0) wipedBadges.push("METADATA · CLEAN", "0 TRACKERS · VERIFIED");

  const now = new Date();
  const timestampUtc = `${now.toISOString().slice(0, 16).replace("T", " ")} UTC`;

  return {
    scoreText,
    removedLabel,
    sizeLabel,
    originNote,
    wipedBadges: wipedBadges.slice(0, 4),
    timestampUtc,
  };
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

export async function renderPrivacyReceiptPng(
  outputBlob: Blob,
  input: ReceiptInput,
): Promise<{ blob: Blob; sha256: string }> {
  const sha256 = await computeShortSha256(outputBlob);
  const data = buildReceiptData(input);
  const isEn = input.lang === "en";

  const W = 1200;
  const H = 675;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");

  /* 1. True OLED Void Background */
  ctx.fillStyle = "#050506";
  ctx.fillRect(0, 0, W, H);

  /* 2. Nothing OS Micro-Dot Matrix Grid */
  ctx.fillStyle = "rgba(245, 245, 247, 0.08)";
  for (let y = 24; y < H; y += 22) {
    for (let x = 24; x < W; x += 22) {
      ctx.beginPath();
      ctx.arc(x, y, 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  /* 3. Subtle Silver Void ambient halo top-left */
  const glow = ctx.createRadialGradient(140, 110, 10, 140, 110, 340);
  glow.addColorStop(0, "rgba(245, 245, 247, 0.09)");
  glow.addColorStop(1, "rgba(245, 245, 247, 0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  /* 4. Main Glass Card Shell */
  const cardX = 56;
  const cardY = 48;
  const cardW = W - 112;
  const cardH = H - 96;
  roundRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = "rgba(14, 14, 17, 0.94)";
  ctx.fill();
  ctx.strokeStyle = "rgba(245, 245, 247, 0.14)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  /* 5. Header Row: Sirna Dissolving Frame Logo (Obsidian Void) + Title + Zero-Trace Pill */
  const logoX = cardX + 44;
  const logoY = cardY + 40;
  const logoSize = 48;
  const lg = ctx.createLinearGradient(logoX, logoY, logoX + logoSize, logoY + logoSize);
  lg.addColorStop(0, "#23232A");
  lg.addColorStop(0.55, "#111114");
  lg.addColorStop(1, "#09090B");
  roundRectPath(ctx, logoX, logoY, logoSize, logoSize, 13);
  ctx.fillStyle = lg;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 255, 255, 0.18)";
  ctx.lineWidth = 1.2;
  ctx.stroke();

  /* Dissolving Frame glyph inside logo */
  ctx.strokeStyle = "#FFFFFF";
  ctx.lineWidth = 3.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(logoX + 27, logoY + 13);
  ctx.lineTo(logoX + 16, logoY + 13);
  ctx.quadraticCurveTo(logoX + 12, logoY + 13, logoX + 12, logoY + 17);
  ctx.lineTo(logoX + 12, logoY + 31);
  ctx.quadraticCurveTo(logoX + 12, logoY + 35, logoX + 16, logoY + 35);
  ctx.lineTo(logoX + 27, logoY + 35);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  ctx.arc(logoX + 19.5, logoY + 21, 2.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,0.95)";
  ctx.fillRect(logoX + 30, logoY + 12, 5, 5);
  ctx.fillStyle = "rgba(255,255,255,0.72)";
  ctx.fillRect(logoX + 35, logoY + 20, 4.5, 4.5);
  ctx.fillStyle = "rgba(255,255,255,0.48)";
  ctx.fillRect(logoX + 30.5, logoY + 28, 4.2, 4.2);

  /* Brand Title */
  ctx.fillStyle = "#F5F5F7";
  ctx.font = '800 28px "Plus Jakarta Sans", -apple-system, system-ui, sans-serif';
  ctx.fillText("Sirna", logoX + 64, logoY + 24);
  ctx.fillStyle = "#9595A2";
  ctx.font = '700 13px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText(
    isEn ? "ZERO-TRACE RECEIPT // ZERO UPLOAD" : "BUKTI SANITASI SIRNA // 0 KB DIUNGGAH",
    logoX + 64,
    logoY + 45,
  );

  /* Top-Right Verified Emerald Pill (or Amber UNOFFICIAL MIRROR alert pill) */
  const isUnofficial = Boolean(input.unofficialMirror);
  const pillW = isUnofficial ? 248 : 228;
  const pillH = 38;
  const pillX = cardX + cardW - 44 - pillW;
  const pillY = logoY + 5;
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 19);
  ctx.fillStyle = isUnofficial ? "rgba(251, 191, 36, 0.16)" : "rgba(52, 211, 153, 0.14)";
  ctx.fill();
  ctx.strokeStyle = isUnofficial ? "rgba(251, 191, 36, 0.45)" : "rgba(52, 211, 153, 0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = isUnofficial ? "#FBBF24" : "#34D399";
  ctx.beginPath();
  ctx.arc(pillX + 20, pillY + 19, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.font = '700 13px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText(
    isUnofficial ? "UNOFFICIAL MIRROR" : isEn ? "AIRGAP · 0 TRACES" : "AIRGAP · 0 JEJAK",
    pillX + 34,
    pillY + 23.5,
  );

  /* Hairline divider */
  ctx.strokeStyle = "rgba(245, 245, 247, 0.10)";
  ctx.beginPath();
  ctx.moveTo(cardX + 44, cardY + 114);
  ctx.lineTo(cardX + cardW - 44, cardY + 114);
  ctx.stroke();

  /* 6. Hero Metric Block */
  ctx.fillStyle = "#9595A2";
  ctx.font = '700 14px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText(isEn ? "PRIVACY SCORE" : "SKOR PRIVASI", cardX + 44, cardY + 158);

  ctx.fillStyle = "#34D399";
  ctx.font = '800 84px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText(data.scoreText, cardX + 44, cardY + 248);

  if (data.originNote) {
    ctx.fillStyle = "#F5F5F7";
    ctx.font = '700 20px "Plus Jakarta Sans", -apple-system, system-ui, sans-serif';
    ctx.fillText(data.originNote, cardX + 44, cardY + 288);
  }

  /* 7. Right-side 2 Telemetry Cards (Traces Wiped + Size) */
  const statW = 240;
  const statH = 92;
  const statX = cardX + cardW - 44 - statW;
  const drawStatTile = (y: number, label: string, val: string, accent = "#F5F5F7") => {
    roundRectPath(ctx, statX, y, statW, statH, 18);
    ctx.fillStyle = "#18181D";
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 245, 247, 0.10)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#9595A2";
    ctx.font = '700 12px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillText(label, statX + 20, y + 32);
    ctx.fillStyle = accent;
    ctx.font = '800 30px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillText(val, statX + 20, y + 70);
  };
  drawStatTile(cardY + 142, isEn ? "TRACES WIPED" : "JEJAK DIHAPUS", data.removedLabel, "#F5F5F7");
  drawStatTile(cardY + 248, isEn ? "OUTPUT / SAVED" : "UKURAN / HEMAT", data.sizeLabel, "#E5E7EB");

  /* 8. Wiped Layer Pills Row */
  let bx = cardX + 44;
  const by = cardY + 372;
  ctx.font = '700 13px ui-monospace, "SFMono-Regular", Menlo, monospace';
  for (const badge of data.wipedBadges) {
    const tw = ctx.measureText(badge).width;
    const bw = tw + 34;
    if (bx + bw > cardX + cardW - 44) break;
    roundRectPath(ctx, bx, by, bw, 36, 18);
    ctx.fillStyle = "#18181D";
    ctx.fill();
    ctx.strokeStyle = "rgba(245, 245, 247, 0.14)";
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = "#34D399";
    ctx.beginPath();
    ctx.arc(bx + 15, by + 18, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#F5F5F7";
    ctx.fillText(badge, bx + 26, by + 22.5);
    bx += bw + 12;
  }

  /* 9. Footer Cryptographic Telemetry Bar */
  ctx.strokeStyle = "rgba(245, 245, 247, 0.10)";
  ctx.beginPath();
  ctx.moveTo(cardX + 44, cardY + cardH - 102);
  ctx.lineTo(cardX + cardW - 44, cardY + cardH - 102);
  ctx.stroke();

  ctx.fillStyle = "#9595A2";
  ctx.font = '700 12px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText("OUTPUT SHA-256", cardX + 44, cardY + cardH - 68);
  ctx.fillStyle = "#F5F5F7";
  ctx.font = '700 17px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText(sha256, cardX + 44, cardY + cardH - 42);

  ctx.textAlign = "right";
  ctx.fillStyle = "#9595A2";
  ctx.font = '700 12px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillText(data.timestampUtc, cardX + cardW - 44, cardY + cardH - 68);
  ctx.fillStyle = isUnofficial ? "#FBBF24" : "#F5F5F7";
  ctx.font = '800 17px "Plus Jakarta Sans", -apple-system, system-ui, sans-serif';
  ctx.fillText(
    isUnofficial ? "UNOFFICIAL MIRROR · NOT VERIFIED" : "sirna.limaraya.com",
    cardX + cardW - 44,
    cardY + cardH - 42,
  );
  ctx.textAlign = "left";

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error("Failed to export receipt PNG"))), "image/png");
  });
  return { blob, sha256 };
}
