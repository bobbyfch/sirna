import {
  useEffect,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from "react";
import {
  clampViewportTransform,
  IDENTITY_VIEWPORT,
  zoomAtPoint,
  type ViewportTransform,
} from "../engine/viewport";

interface ZoomPanStageProps {
  transform: ViewportTransform;
  onChange: (next: ViewportTransform) => void;
  panActive: boolean;
  allowDoubleClickZoom?: boolean;
  onMultiTouchChange?: (active: boolean) => void;
  children: ReactNode;
}

interface TouchPoint {
  x: number;
  y: number;
}

export function ZoomPanStage({
  transform,
  onChange,
  panActive,
  allowDoubleClickZoom = false,
  onMultiTouchChange,
  children,
}: ZoomPanStageProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const transformRef = useRef(transform);
  const onChangeRef = useRef(onChange);
  const onMultiTouchRef = useRef(onMultiTouchChange);

  const touchMapRef = useRef<Map<number, TouchPoint>>(new Map());
  const pinchStateRef = useRef<{ dist: number; mx: number; my: number } | null>(null);
  const panDragRef = useRef<{ pointerId: number; startClientX: number; startClientY: number; startTx: number; startTy: number } | null>(null);
  const [draggingPan, setDraggingPan] = useState(false);

  transformRef.current = transform;
  onChangeRef.current = onChange;
  onMultiTouchRef.current = onMultiTouchChange;

  const getDims = () => {
    const stage = stageRef.current;
    const content = contentRef.current;
    return {
      stageW: Math.max(1, stage?.clientWidth ?? 1),
      stageH: Math.max(1, stage?.clientHeight ?? 1),
      contentW: Math.max(1, content?.offsetWidth ?? stage?.clientWidth ?? 1),
      contentH: Math.max(1, content?.offsetHeight ?? stage?.clientHeight ?? 1),
    };
  };

  /* Native non-passive wheel + Safari gesture listeners */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = stage.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      const cur = transformRef.current;
      const { stageW, stageH, contentW, contentH } = getDims();

      if (e.ctrlKey || e.metaKey) {
        const factor = Math.max(0.75, Math.min(1.35, Math.exp(-e.deltaY * 0.01)));
        onChangeRef.current(zoomAtPoint(cur, cur.zoom * factor, px, py, stageW, stageH, contentW, contentH));
        return;
      }

      if (Math.abs(e.deltaX) > 0 && cur.zoom > 1.01) {
        onChangeRef.current(
          clampViewportTransform(
            { zoom: cur.zoom, tx: cur.tx - e.deltaX, ty: cur.ty - e.deltaY },
            stageW,
            stageH,
            contentW,
            contentH,
          ),
        );
        return;
      }

      const factor = Math.max(0.75, Math.min(1.35, Math.exp(-e.deltaY * 0.0025)));
      onChangeRef.current(zoomAtPoint(cur, cur.zoom * factor, px, py, stageW, stageH, contentW, contentH));
    };

    const preventSafariGesture = (e: Event) => {
      e.preventDefault();
    };

    const onWindowTouchEnd = (e: PointerEvent) => {
      if (e.pointerType !== "touch") return;
      if (touchMapRef.current.delete(e.pointerId) && touchMapRef.current.size < 2) {
        pinchStateRef.current = null;
        onMultiTouchRef.current?.(false);
      }
    };

    stage.addEventListener("wheel", handleWheel, { passive: false });
    stage.addEventListener("gesturestart", preventSafariGesture, { passive: false });
    stage.addEventListener("gesturechange", preventSafariGesture, { passive: false });
    window.addEventListener("pointerup", onWindowTouchEnd);
    window.addEventListener("pointercancel", onWindowTouchEnd);

    return () => {
      stage.removeEventListener("wheel", handleWheel);
      stage.removeEventListener("gesturestart", preventSafariGesture);
      stage.removeEventListener("gesturechange", preventSafariGesture);
      window.removeEventListener("pointerup", onWindowTouchEnd);
      window.removeEventListener("pointercancel", onWindowTouchEnd);
    };
  }, []);

  /* Window fallback listeners during active mouse pan drag */
  useEffect(() => {
    if (!draggingPan) return;

    const onWindowMove = (e: PointerEvent) => {
      const drag = panDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const cur = transformRef.current;
      const { stageW, stageH, contentW, contentH } = getDims();
      onChangeRef.current(
        clampViewportTransform(
          { zoom: cur.zoom, tx: drag.startTx + dx, ty: drag.startTy + dy },
          stageW,
          stageH,
          contentW,
          contentH,
        ),
      );
    };

    const onWindowUp = (e: PointerEvent) => {
      const drag = panDragRef.current;
      if (!drag || e.pointerId !== drag.pointerId) return;
      panDragRef.current = null;
      setDraggingPan(false);
    };

    window.addEventListener("pointermove", onWindowMove);
    window.addEventListener("pointerup", onWindowUp);
    window.addEventListener("pointercancel", onWindowUp);
    return () => {
      window.removeEventListener("pointermove", onWindowMove);
      window.removeEventListener("pointerup", onWindowUp);
      window.removeEventListener("pointercancel", onWindowUp);
    };
  }, [draggingPan]);

  const computeTwoTouchMetrics = () => {
    const pts = Array.from(touchMapRef.current.values());
    if (pts.length < 2) return null;
    const [a, b] = pts;
    const dist = Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    return { dist, mx, my };
  };

  const onPointerDownCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;

    if (e.pointerType === "touch") {
      const rect = stage.getBoundingClientRect();
      touchMapRef.current.set(e.pointerId, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });

      if (touchMapRef.current.size >= 2) {
        pinchStateRef.current = computeTwoTouchMetrics();
        panDragRef.current = null;
        setDraggingPan(false);
        onMultiTouchRef.current?.(true);
        return;
      }
    }

    const isMiddleClick = e.button === 1;
    const isSinglePan = e.button === 0 && panActive && touchMapRef.current.size <= 1;
    if (isMiddleClick || isSinglePan) {
      if (isMiddleClick) e.preventDefault();
      panDragRef.current = {
        pointerId: e.pointerId,
        startClientX: e.clientX,
        startClientY: e.clientY,
        startTx: transformRef.current.tx,
        startTy: transformRef.current.ty,
      };
      setDraggingPan(true);
    }
  };

  const onPointerMoveCapture = (e: ReactPointerEvent<HTMLDivElement>) => {
    const stage = stageRef.current;
    if (!stage) return;

    if (e.pointerType === "touch" && touchMapRef.current.has(e.pointerId)) {
      const rect = stage.getBoundingClientRect();
      touchMapRef.current.set(e.pointerId, {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      });

      if (touchMapRef.current.size >= 2) {
        const metrics = computeTwoTouchMetrics();
        const prev = pinchStateRef.current;
        if (metrics && prev) {
          const { stageW, stageH, contentW, contentH } = getDims();
          const dmx = metrics.mx - prev.mx;
          const dmy = metrics.my - prev.my;
          const panned = clampViewportTransform(
            {
              zoom: transformRef.current.zoom,
              tx: transformRef.current.tx + dmx,
              ty: transformRef.current.ty + dmy,
            },
            stageW,
            stageH,
            contentW,
            contentH,
          );
          const nextZoom = panned.zoom * (metrics.dist / prev.dist);
          onChangeRef.current(zoomAtPoint(panned, nextZoom, metrics.mx, metrics.my, stageW, stageH, contentW, contentH));
        }
        pinchStateRef.current = metrics;
        return;
      }
    }

    const drag = panDragRef.current;
    if (drag && e.pointerId === drag.pointerId) {
      const dx = e.clientX - drag.startClientX;
      const dy = e.clientY - drag.startClientY;
      const cur = transformRef.current;
      const { stageW, stageH, contentW, contentH } = getDims();
      onChangeRef.current(
        clampViewportTransform(
          { zoom: cur.zoom, tx: drag.startTx + dx, ty: drag.startTy + dy },
          stageW,
          stageH,
          contentW,
          contentH,
        ),
      );
    }
  };

  const endTouchOrPan = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType === "touch") {
      touchMapRef.current.delete(e.pointerId);
      if (touchMapRef.current.size < 2) {
        pinchStateRef.current = null;
        onMultiTouchRef.current?.(false);
      }
    }
    const drag = panDragRef.current;
    if (drag && e.pointerId === drag.pointerId) {
      panDragRef.current = null;
      setDraggingPan(false);
    }
  };

  const handleDoubleClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if (!allowDoubleClickZoom) return;
    const stage = stageRef.current;
    if (!stage) return;
    const cur = transformRef.current;
    if (cur.zoom > 1.05) {
      onChangeRef.current(IDENTITY_VIEWPORT);
      return;
    }
    const rect = stage.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { stageW, stageH, contentW, contentH } = getDims();
    onChangeRef.current(zoomAtPoint(cur, 2.2, px, py, stageW, stageH, contentW, contentH));
  };

  const cursorClass = draggingPan ? "cursor-grabbing" : panActive ? "cursor-grab" : "";

  return (
    <div
      ref={stageRef}
      onPointerDownCapture={onPointerDownCapture}
      onPointerMoveCapture={onPointerMoveCapture}
      onPointerUpCapture={endTouchOrPan}
      onPointerCancelCapture={endTouchOrPan}
      onDoubleClick={handleDoubleClick}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden touch-none ${cursorClass}`}
    >
      <div
        ref={contentRef}
        style={{
          transform: `translate3d(${transform.tx}px, ${transform.ty}px, 0) scale(${transform.zoom})`,
          transformOrigin: "center center",
          willChange: transform.zoom > 1 ? "transform" : undefined,
        }}
        className="relative inline-flex max-h-full max-w-full items-center justify-center"
      >
        {children}
      </div>
    </div>
  );
}
