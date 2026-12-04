import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import {
  clampBox,
  paintRedactionRegion,
  paintVerificationWatermark,
  type RedactBox,
  type RedactStyle,
} from "../engine/redact";

interface RedactionCanvasProps {
  imageUrl: string;
  imageName: string;
  style: RedactStyle;
  emoji?: string;
  strength?: number;
  watermarkText?: string;
  watermarkOpacity?: number;
  boxes: RedactBox[];
  selectedBoxId: string | null;
  zoom?: number;
  panActive?: boolean;
  multiTouchActive?: boolean;
  onSelectBox: (id: string | null) => void;
  onAddBox: (box: RedactBox) => void;
  onUpdateBox: (id: string, patch: Partial<RedactBox>) => void;
  onRemoveBox: (id: string) => void;
}

type HandleKind = "nw" | "ne" | "sw" | "se";

type DragState =
  | { mode: "draw"; startX: number; startY: number }
  | { mode: "move"; boxId: string; offsetX: number; offsetY: number; origW: number; origH: number }
  | { mode: "resize"; boxId: string; handle: HandleKind; orig: { x: number; y: number; w: number; h: number } };

export function RedactionCanvas({
  imageUrl,
  imageName,
  style,
  emoji = "🙈",
  strength = 0.75,
  watermarkText = "",
  watermarkOpacity = 0.36,
  boxes,
  selectedBoxId,
  zoom = 1,
  panActive = false,
  multiTouchActive = false,
  onSelectBox,
  onAddBox,
  onUpdateBox,
  onRemoveBox,
}: RedactionCanvasProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imgLoadTick, setImgLoadTick] = useState(0);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const dragRef = useRef<DragState | null>(null);

  /* Cancel any active box drag if 2-finger pinch/pan starts */
  useEffect(() => {
    if (multiTouchActive) {
      dragRef.current = null;
      setDraft(null);
    }
  }, [multiTouchActive]);

  /* Repaint live redaction & watermark preview */
  useEffect(() => {
    const img = imgRef.current;
    const cv = canvasRef.current;
    if (!img || !cv || imgLoadTick === 0 || !img.naturalWidth) return;

    const rect = img.getBoundingClientRect();
    const w = Math.max(1, Math.round(img.offsetWidth || img.clientWidth || rect.width));
    const h = Math.max(1, Math.round(img.offsetHeight || img.clientHeight || rect.height));
    const safeZoom = Math.max(1, zoom);
    const invZ = 1 / safeZoom;
    const dpr = Math.min((window.devicePixelRatio || 1) * Math.min(safeZoom, 2.5), 3.5);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (const box of boxes) {
      paintRedactionRegion(ctx, img, img.naturalWidth, img.naturalHeight, w, h, box);
      const isSel = box.id === selectedBoxId;
      const bx = box.x * w;
      const by = box.y * h;
      const bw = box.w * w;
      const bh = box.h * h;

      ctx.save();
      ctx.strokeStyle = isSel ? "#34D399" : "rgba(52, 211, 153, 0.78)";
      ctx.lineWidth = (isSel ? 2.2 : 1.5) * invZ;
      if (!isSel) ctx.setLineDash([4 * invZ, 3 * invZ]);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.setLineDash([]);

      /* Compact label tag for template/auto boxes (constant screen size under zoom) */
      if (box.label) {
        const tag = box.label;
        const fontPx = Math.max(3.5, 10 * invZ);
        const pillH = 16 * invZ;
        const padX = 5 * invZ;
        ctx.font = `700 ${fontPx}px system-ui, -apple-system, sans-serif`;
        const tw = ctx.measureText(tag).width + padX * 2;
        const ty = Math.max(2 * invZ, by - (pillH + 1 * invZ));
        ctx.fillStyle = isSel ? "#0F7B55" : "rgba(9, 9, 11, 0.88)";
        ctx.fillRect(bx, ty, tw, pillH);
        ctx.fillStyle = "#FFFFFF";
        ctx.textBaseline = "middle";
        ctx.fillText(tag, bx + padX, ty + pillH * 0.53);
      }

      /* 4 corner resize handles when selected */
      if (isSel) {
        const corners = [
          [bx, by],
          [bx + bw, by],
          [bx, by + bh],
          [bx + bw, by + bh],
        ];
        for (const [cx, cy] of corners) {
          ctx.beginPath();
          ctx.arc(cx, cy, 5.5 * invZ, 0, Math.PI * 2);
          ctx.fillStyle = "#FFFFFF";
          ctx.fill();
          ctx.lineWidth = 2 * invZ;
          ctx.strokeStyle = "#0F7B55";
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    if (draft) {
      const clamped = clampBox(draft);
      if (clamped) {
        paintRedactionRegion(ctx, img, img.naturalWidth, img.naturalHeight, w, h, {
          id: "draft",
          ...clamped,
          style,
          emoji,
          strength,
        });
        ctx.save();
        ctx.strokeStyle = "#34D399";
        ctx.lineWidth = 2 * invZ;
        ctx.strokeRect(clamped.x * w, clamped.y * h, clamped.w * w, clamped.h * h);
        ctx.restore();
      }
    }

    if (watermarkText.trim()) {
      paintVerificationWatermark(ctx, w, h, watermarkText, watermarkOpacity);
    }
  }, [boxes, draft, emoji, imageUrl, imgLoadTick, selectedBoxId, strength, style, watermarkOpacity, watermarkText, zoom]);

  /* Re-render overlay on window resize */
  useEffect(() => {
    if (imgLoadTick === 0) return;
    const onResize = () => setImgLoadTick(t => t + 1);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [imgLoadTick]);

  const toNorm = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv) return { x: 0, y: 0, pxW: 1, pxH: 1 };
    const rect = cv.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
      pxW: Math.max(1, rect.width),
      pxH: Math.max(1, rect.height),
    };
  };

  const hitCorner = (box: RedactBox, nx: number, ny: number, pxW: number, pxH: number): HandleKind | null => {
    const tolX = 14 / pxW;
    const tolY = 14 / pxH;
    const corners: Array<{ k: HandleKind; x: number; y: number }> = [
      { k: "nw", x: box.x, y: box.y },
      { k: "ne", x: box.x + box.w, y: box.y },
      { k: "sw", x: box.x, y: box.y + box.h },
      { k: "se", x: box.x + box.w, y: box.y + box.h },
    ];
    for (const c of corners) {
      if (Math.abs(nx - c.x) <= tolX && Math.abs(ny - c.y) <= tolY) return c.k;
    }
    return null;
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (panActive || multiTouchActive) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { x, y, pxW, pxH } = toNorm(e);

    /* 1. Check resize handle on selected box first */
    const selBox = boxes.find(b => b.id === selectedBoxId);
    if (selBox) {
      const handle = hitCorner(selBox, x, y, pxW, pxH);
      if (handle) {
        dragRef.current = {
          mode: "resize",
          boxId: selBox.id,
          handle,
          orig: { x: selBox.x, y: selBox.y, w: selBox.w, h: selBox.h },
        };
        return;
      }
    }

    /* 2. Check hit inside any existing box (topmost first) -> select & move */
    for (let i = boxes.length - 1; i >= 0; i--) {
      const b = boxes[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        onSelectBox(b.id);
        dragRef.current = {
          mode: "move",
          boxId: b.id,
          offsetX: x - b.x,
          offsetY: y - b.y,
          origW: b.w,
          origH: b.h,
        };
        return;
      }
    }

    /* 3. Empty space -> draw new redaction box */
    onSelectBox(null);
    dragRef.current = { mode: "draw", startX: x, startY: y };
    setDraft({ x, y, w: 0, h: 0 });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = dragRef.current;
    if (!d) return;
    const { x, y } = toNorm(e);

    if (d.mode === "draw") {
      setDraft({ x: d.startX, y: d.startY, w: x - d.startX, h: y - d.startY });
      return;
    }

    if (d.mode === "move") {
      const nx = Math.max(0, Math.min(1 - d.origW, x - d.offsetX));
      const ny = Math.max(0, Math.min(1 - d.origH, y - d.offsetY));
      onUpdateBox(d.boxId, { x: nx, y: ny });
      return;
    }

    if (d.mode === "resize") {
      const { orig, handle } = d;
      let x1 = orig.x;
      let y1 = orig.y;
      let x2 = orig.x + orig.w;
      let y2 = orig.y + orig.h;
      if (handle === "nw" || handle === "sw") x1 = Math.min(x2 - 0.02, Math.max(0, x));
      if (handle === "ne" || handle === "se") x2 = Math.max(x1 + 0.02, Math.min(1, x));
      if (handle === "nw" || handle === "ne") y1 = Math.min(y2 - 0.02, Math.max(0, y));
      if (handle === "sw" || handle === "se") y2 = Math.max(y1 + 0.02, Math.min(1, y));
      onUpdateBox(d.boxId, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
    }
  };

  const finishDrag = () => {
    const d = dragRef.current;
    const curDraft = draft;
    dragRef.current = null;
    setDraft(null);
    if (!d) return;

    if (d.mode === "draw" && curDraft) {
      const clamped = clampBox(curDraft);
      if (clamped) {
        const newBox: RedactBox = {
          id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          ...clamped,
          style,
          emoji,
          strength,
        };
        onAddBox(newBox);
        onSelectBox(newBox.id);
      }
    }
  };

  const selectedBox = boxes.find(b => b.id === selectedBoxId) ?? null;

  return (
    <div className="relative inline-flex max-h-full max-w-full items-center justify-center select-none">
      <img
        ref={imgRef}
        id="shellImg"
        src={imageUrl}
        alt={`Mode sensor untuk ${imageName}`}
        draggable={false}
        onLoad={() => setImgLoadTick(t => t + 1)}
        className="motion-media block max-h-[min(62dvh,640px)] w-auto rounded-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,0.38)]"
      />
      <canvas
        ref={canvasRef}
        id="redactCanvas"
        aria-label="Seret untuk menambah, geser, atau ubah ukuran area sensor"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className={`absolute inset-0 h-full w-full touch-none rounded-xl ${
          panActive ? "pointer-events-none cursor-grab" : "cursor-crosshair"
        }`}
      />
      {/* Quick floating delete badge on selected box */}
      {selectedBox && !panActive && (
        <button
          type="button"
          id="deleteSelectedBoxBtn"
          aria-label="Hapus area sensor terpilih"
          title="Hapus area ini (Del / Backspace)"
          onPointerDown={e => e.stopPropagation()}
          onClick={e => {
            e.stopPropagation();
            onRemoveBox(selectedBox.id);
            onSelectBox(null);
          }}
          style={{
            left: `${(selectedBox.x + selectedBox.w) * 100}%`,
            top: `${selectedBox.y * 100}%`,
            transform: `translate(-50%, -50%) scale(${1 / Math.max(1, zoom)})`,
          }}
          className="absolute z-20 grid h-6 w-6 place-items-center rounded-full bg-[var(--danger)] text-[11px] font-extrabold text-white shadow-md hover:brightness-110"
        >
          ×
        </button>
      )}
    </div>
  );
}
