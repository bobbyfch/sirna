import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { clampBox, paintRedactionRegion, type RedactBox, type RedactStyle } from "../engine/redact";

interface RedactionCanvasProps {
  imageUrl: string;
  imageName: string;
  style: RedactStyle;
  emoji?: string;
  boxes: RedactBox[];
  onAddBox: (box: RedactBox) => void;
  onRemoveBox?: (id: string) => void;
}

export function RedactionCanvas({
  imageUrl,
  imageName,
  style,
  emoji = "🙈",
  boxes,
  onAddBox,
  onRemoveBox,
}: RedactionCanvasProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [imgReady, setImgReady] = useState(false);
  const [draft, setDraft] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const startPt = useRef<{ x: number; y: number } | null>(null);

  /* Repaint live redaction preview whenever boxes, draft, or image size changes */
  useEffect(() => {
    const img = imgRef.current;
    const cv = canvasRef.current;
    if (!img || !cv || !imgReady || !img.naturalWidth) return;

    const rect = img.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width));
    const h = Math.max(1, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(w * dpr);
    cv.height = Math.round(h * dpr);
    const ctx = cv.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    for (const box of boxes) {
      paintRedactionRegion(ctx, img, img.naturalWidth, img.naturalHeight, w, h, box);
      /* Subtle vermilion dashed outline so user sees placed boxes clearly */
      ctx.save();
      ctx.strokeStyle = "rgba(232, 69, 44, 0.72)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(box.x * w, box.y * h, box.w * w, box.h * h);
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
        });
        ctx.save();
        ctx.strokeStyle = "#E8452C";
        ctx.lineWidth = 2;
        ctx.strokeRect(clamped.x * w, clamped.y * h, clamped.w * w, clamped.h * h);
        ctx.restore();
      }
    }
  }, [boxes, draft, emoji, imgReady, style]);

  /* Re-render overlay on resize */
  useEffect(() => {
    if (!imgReady) return;
    const onResize = () => setDraft(d => (d ? { ...d } : null));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [imgReady]);

  const toNorm = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv) return { x: 0, y: 0 };
    const rect = cv.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width))),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height))),
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toNorm(e);
    startPt.current = pt;
    setDraft({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!startPt.current) return;
    const pt = toNorm(e);
    setDraft({
      x: startPt.current.x,
      y: startPt.current.y,
      w: pt.x - startPt.current.x,
      h: pt.y - startPt.current.y,
    });
  };

  const finishDrag = () => {
    const start = startPt.current;
    const curDraft = draft;
    startPt.current = null;
    setDraft(null);
    if (!start || !curDraft) return;

    const clamped = clampBox(curDraft);
    if (clamped) {
      onAddBox({
        id: `box-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        ...clamped,
        style,
        emoji,
      });
      return;
    }

    /* Tap-to-toggle: clicking an existing box removes it */
    if (onRemoveBox) {
      for (let i = boxes.length - 1; i >= 0; i--) {
        const b = boxes[i];
        if (
          start.x >= b.x &&
          start.x <= b.x + b.w &&
          start.y >= b.y &&
          start.y <= b.y + b.h
        ) {
          onRemoveBox(b.id);
          return;
        }
      }
    }
  };

  return (
    <div className="relative inline-flex max-h-full max-w-full items-center justify-center select-none">
      <img
        ref={imgRef}
        id="shellImg"
        src={imageUrl}
        alt={`Mode sensor untuk ${imageName}`}
        draggable={false}
        onLoad={() => setImgReady(true)}
        className="motion-media block max-h-[min(62dvh,640px)] w-auto rounded-xl shadow-[0_20px_50px_-20px_rgba(0,0,0,0.38)]"
      />
      <canvas
        ref={canvasRef}
        id="redactCanvas"
        aria-label="Seret di atas gambar untuk menambahkan area sensor"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        className="absolute inset-0 h-full w-full cursor-crosshair touch-none rounded-xl"
      />
    </div>
  );
}
