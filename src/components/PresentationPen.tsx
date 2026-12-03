import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { PointerEvent } from "react";
import { Eraser, PenLine } from "lucide-react";
import {
  MAX_PRESENTER_INK_POINTS,
  MAX_PRESENTER_INK_STROKES,
} from "../lib/presenter";
import type { PresenterInk, PresenterInkPoint } from "../lib/presenter";

type InkSender = (ink: PresenterInk) => void;

/** Use the SVG's displayed viewBox, excluding the letterboxes around it. */
export function pointOnPlaybackSlide(
  layer: HTMLDivElement,
  clientX: number,
  clientY: number,
  width: number,
  height: number,
): PresenterInkPoint | null {
  const rect = layer.querySelector("svg.slide-scene")?.getBoundingClientRect();
  if (!rect) return null;
  // getBoundingClientRect also follows the layer's CSS push translation.
  const scale = Math.min(rect.width / width, rect.height / height);
  if (!Number.isFinite(scale) || scale <= 0) return null;
  const viewportWidth = width * scale;
  const viewportHeight = height * scale;
  const x =
    (clientX - rect.left - (rect.width - viewportWidth) / 2) / viewportWidth;
  const y =
    (clientY - rect.top - (rect.height - viewportHeight) / 2) / viewportHeight;
  return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
}

export function usePresentationPen(
  slideId: string,
  available: boolean,
  onInkChange?: InkSender,
) {
  const [enabled, setEnabled] = useState(false);
  const [ink, setInk] = useState<PresenterInk | null>(null);
  useLayoutEffect(() => {
    setInk(null);
    if (!available) setEnabled(false);
  }, [available, slideId]);

  const update = useCallback(
    (next: PresenterInk) => {
      if (!available || next.slideId !== slideId) return;
      setInk(next);
      onInkChange?.(next);
    },
    [available, slideId, onInkChange],
  );

  return {
    available,
    enabled: available && enabled,
    ink: available && ink?.slideId === slideId ? ink : null,
    update,
    toggle: () => available && setEnabled((value) => !value),
    clear: () => update({ slideId, strokes: [] }),
  };
}

export function PresentationPenControls({
  pen,
}: {
  pen: ReturnType<typeof usePresentationPen>;
}) {
  return (
    <>
      <button
        type="button"
        className="presentation-pen-toggle"
        aria-pressed={pen.enabled}
        disabled={!pen.available}
        onClick={pen.toggle}
      >
        <PenLine size={14} aria-hidden="true" /> Pen
      </button>
      <button
        type="button"
        className="presentation-pen-clear"
        disabled={!pen.available || !pen.ink?.strokes.length}
        onClick={pen.clear}
      >
        <Eraser size={14} aria-hidden="true" /> Clear drawing
      </button>
    </>
  );
}

interface StrokeCapture {
  layer: HTMLDivElement;
  pointerId: number;
  pending: PresenterInkPoint | null;
  frame: number | null;
}

export function usePresentationPenGesture({
  slideId,
  width,
  height,
  enabled,
  ink,
  onInkChange,
}: {
  slideId: string;
  width: number;
  height: number;
  enabled: boolean;
  ink?: PresenterInk | null;
  onInkChange?: InkSender;
}) {
  const capture = useRef<StrokeCapture | null>(null);
  const latestInk = useRef(ink);
  const sender = useRef(onInkChange);

  const release = useCallback(() => {
    const active = capture.current;
    if (!active) return;
    capture.current = null;
    if (active.frame !== null) window.cancelAnimationFrame(active.frame);
    if (active.layer.hasPointerCapture?.(active.pointerId))
      active.layer.releasePointerCapture(active.pointerId);
  }, []);

  useLayoutEffect(() => {
    sender.current = onInkChange;
    if (!enabled || !onInkChange || latestInk.current !== ink) release();
    latestInk.current = ink;
  }, [enabled, ink, onInkChange, release]);
  useLayoutEffect(() => release, [slideId, width, height, release]);
  useEffect(() => {
    if (!enabled) return;
    window.addEventListener("blur", release);
    return () => window.removeEventListener("blur", release);
  }, [enabled, release]);

  function strokes() {
    return latestInk.current?.slideId === slideId
      ? latestInk.current.strokes
      : [];
  }

  function publish(next: PresenterInkPoint[][]) {
    const value = { slideId, strokes: next };
    latestInk.current = value;
    sender.current?.(value);
  }

  function append(...points: (PresenterInkPoint | null)[]) {
    const current = strokes();
    const lastStroke = current.at(-1);
    if (!lastStroke) return;
    let strokesToSend = current.slice(0, -1);
    let updated = lastStroke;
    for (const point of points) {
      const previous = updated.at(-1);
      if (!point || (previous?.x === point.x && previous.y === point.y))
        continue;
      if (updated.length >= MAX_PRESENTER_INK_POINTS && previous) {
        strokesToSend = [...strokesToSend, updated];
        updated = [previous, point];
      } else updated = [...updated, point];
    }
    if (updated !== lastStroke)
      publish([...strokesToSend, updated].slice(-MAX_PRESENTER_INK_STROKES));
  }

  function point(event: PointerEvent<HTMLDivElement>) {
    return pointOnPlaybackSlide(
      event.currentTarget,
      event.clientX,
      event.clientY,
      width,
      height,
    );
  }

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!enabled || !sender.current || capture.current || event.button !== 0)
      return;
    const origin = point(event);
    if (!origin) return;
    event.preventDefault();
    event.stopPropagation();
    const layer = event.currentTarget;
    capture.current = {
      layer,
      pointerId: event.pointerId,
      frame: null,
      pending: null,
    };
    layer.setPointerCapture?.(event.pointerId);
    publish([...strokes(), [origin]].slice(-MAX_PRESENTER_INK_STROKES));
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const active = capture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const location = point(event);
    if (!location) {
      append(active.pending);
      release();
      return;
    }
    active.pending = location;
    if (active.frame !== null) return;
    active.frame = window.requestAnimationFrame(() => {
      active.frame = null;
      const pending = active.pending;
      active.pending = null;
      if (capture.current === active) append(pending);
    });
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const active = capture.current;
    if (!active || active.pointerId !== event.pointerId) return;
    append(active.pending, event.type === "pointerup" ? point(event) : null);
    release();
  }

  return { start, move, finish };
}

export function PlaybackInk({
  ink,
  width,
  height,
}: {
  ink: PresenterInk;
  width: number;
  height: number;
}) {
  return (
    <svg
      className="playback-ink-overlay"
      data-presenter-ink="true"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      {ink.strokes.map((stroke, index) => {
        const path =
          stroke
            .map(
              (point, i) =>
                `${i === 0 ? "M" : "L"} ${point.x * width} ${point.y * height}`,
            )
            .join(" ") + (stroke.length === 1 ? " l 0 0" : "");
        return (
          <g
            key={index}
            data-ink-stroke="true"
            fill="none"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path
              d={path}
              stroke="white"
              strokeWidth="6"
              vectorEffect="non-scaling-stroke"
            />
            <path
              d={path}
              stroke="#e32949"
              strokeWidth="3.5"
              vectorEffect="non-scaling-stroke"
            />
          </g>
        );
      })}
    </svg>
  );
}
