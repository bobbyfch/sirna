import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";

interface SignaturePadProps {
  onExportPng: (blob: Blob) => Promise<void>;
  disabled?: boolean;
  submitLabel?: string;
}

export function SignaturePad({ onExportPng, disabled = false, submitLabel = "Tempel Tanda Tangan ke PDF" }: SignaturePadProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPtRef = useRef<{ x: number; y: number } | null>(null);
  const [hasInk, setHasInk] = useState(false);
  const [inkColor, setInkColor] = useState<"#141413" | "#0F3D91">("#141413");

  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = Math.round(360 * dpr);
    cv.height = Math.round(130 * dpr);
    const ctx = cv.getContext("2d");
    if (ctx) {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
    }
  }, []);

  const toLocal = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const cv = canvasRef.current;
    if (!cv) return { x: 0, y: 0 };
    const rect = cv.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / Math.max(1, rect.width)) * 360,
      y: ((e.clientY - rect.top) / Math.max(1, rect.height)) * 130,
    };
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0 && e.pointerType === "mouse") return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    const pt = toLocal(e);
    lastPtRef.current = pt;
    const ctx = canvasRef.current?.getContext("2d");
    if (ctx) {
      ctx.fillStyle = inkColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 1.3, 0, Math.PI * 2);
      ctx.fill();
      setHasInk(true);
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !lastPtRef.current) return;
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (!ctx) return;
    const pt = toLocal(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(lastPtRef.current.x, lastPtRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
    lastPtRef.current = pt;
  };

  const endStroke = () => {
    drawingRef.current = false;
    lastPtRef.current = null;
  };

  const clearPad = () => {
    const cv = canvasRef.current;
    const ctx = cv?.getContext("2d");
    if (cv && ctx) {
      ctx.clearRect(0, 0, 360, 130);
    }
    setHasInk(false);
  };

  const handleSubmit = async () => {
    const cv = canvasRef.current;
    if (!cv || !hasInk) return;
    const blob = await new Promise<Blob | null>(resolve => cv.toBlob(b => resolve(b), "image/png"));
    if (blob) await onExportPng(blob);
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="relative overflow-hidden rounded-xl border border-dashed border-[var(--line)] bg-white">
        <canvas
          ref={canvasRef}
          id="pdfSignatureCanvas"
          aria-label="Area gambar tanda tangan untuk PDF"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={endStroke}
          onPointerCancel={endStroke}
          className="block h-[110px] w-full cursor-crosshair touch-none"
        />
        {!hasInk && (
          <span className="pointer-events-none absolute inset-0 grid place-items-center text-[11px] font-semibold text-neutral-400">
            Tanda tangan di sini (mouse / sentuh)
          </span>
        )}
      </div>
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1" role="group" aria-label="Warna tinta tanda tangan">
          {(
            [
              { hex: "#141413", label: "Hitam" },
              { hex: "#0F3D91", label: "Biru" },
            ] as const
          ).map(c => (
            <button
              key={c.hex}
              type="button"
              aria-pressed={inkColor === c.hex}
              onClick={() => setInkColor(c.hex)}
              className={`h-6 rounded-full border px-2 text-[10px] font-bold ${
                inkColor === c.hex
                  ? "border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]"
                  : "border-[var(--line)] bg-[var(--surface)] text-[var(--muted)]"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={clearPad}
          disabled={!hasInk || disabled}
          className="h-6 rounded-full border border-[var(--line)] bg-[var(--surface)] px-2.5 text-[10px] font-bold text-[var(--muted)] hover:text-[var(--danger)]"
        >
          Hapus coretan
        </button>
      </div>
      <button
        type="button"
        id="applyPdfSignBtn"
        disabled={!hasInk || disabled}
        onClick={() => void handleSubmit()}
        className="inline-flex h-8 items-center justify-center rounded-lg bg-[var(--brand)] px-3 text-[11.5px] font-bold text-[var(--brand-ink)] hover:opacity-90"
      >
        {disabled ? "Menempel tanda tangan…" : submitLabel}
      </button>
    </div>
  );
}
