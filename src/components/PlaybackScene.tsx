import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { CSSProperties, PointerEvent } from "react";
import type { Deck, Slide, SlideTransition } from "../lib/model";
import type { PresenterInk, PresenterPointer } from "../lib/presenter";
import {
  PlaybackInk,
  pointOnPlaybackSlide,
  usePresentationPenGesture,
} from "./PresentationPen";
import { SlideScene } from "./SlideScene";
import { useSlideMotion } from "./useSlideMotion";
import "./PlaybackScene.css";

interface PlaybackFrame {
  deck: Deck;
  slide: Slide;
  slideIndex: number;
  presentationStep: number;
}

interface SlideAnimation {
  from: PlaybackFrame;
  to: string;
  transition: SlideTransition;
}

const reducedMotionQuery = "(prefers-reduced-motion: reduce)";
const pushDirection = {
  left: [-100, 0],
  right: [100, 0],
  up: [0, -100],
  down: [0, 100],
} satisfies Record<SlideTransition["direction"], [number, number]>;

type PointerSender = (pointer: PresenterPointer | null) => void;

function usePresenterPointer(
  deckId: string,
  slideId: string,
  width: number,
  height: number,
  onPosition?: PointerSender,
) {
  const sender = useRef(onPosition);
  const last = useRef<PresenterPointer | null>(null);
  const frame = useRef<number | null>(null);
  const sample = useRef<{ layer: HTMLDivElement; x: number; y: number } | null>(
    null,
  );
  const clear = useCallback(() => {
    if (frame.current !== null) window.cancelAnimationFrame(frame.current);
    frame.current = null;
    sample.current = null;
    if (!last.current) return;
    last.current = null;
    sender.current?.(null);
  }, []);

  useLayoutEffect(() => {
    if (!onPosition) clear();
    sender.current = onPosition;
  }, [onPosition, clear]);
  useLayoutEffect(() => clear, [deckId, slideId, width, height, clear]);

  const enabled = !!onPosition;
  useEffect(() => {
    if (!enabled) return;
    window.addEventListener("blur", clear);
    return () => window.removeEventListener("blur", clear);
  }, [enabled, clear]);

  function move(event: PointerEvent<HTMLDivElement>) {
    if (!sender.current) return;
    sample.current = {
      layer: event.currentTarget,
      x: event.clientX,
      y: event.clientY,
    };
    if (frame.current !== null) return;
    frame.current = window.requestAnimationFrame(() => {
      frame.current = null;
      const point = sample.current;
      sample.current = null;
      const location =
        point &&
        pointOnPlaybackSlide(point.layer, point.x, point.y, width, height);
      if (!location) return clear();
      const { x, y } = location;
      if (
        last.current?.slideId === slideId &&
        last.current.x === x &&
        last.current.y === y
      )
        return;
      last.current = { slideId, x, y };
      sender.current?.(last.current);
    });
  }

  return { move, clear };
}

const cursorShape =
  "M 0 0 L 0 17 L 4.2 13.4 L 7.3 19.3 L 10.1 17.9 L 7 11.9 L 12.7 11.1 Z";

function PlaybackPointer({
  pointer,
  width,
  height,
}: {
  pointer: PresenterPointer;
  width: number;
  height: number;
}) {
  const x = pointer.x * width;
  const y = pointer.y * height;
  const scale = Math.min(width, height) / 900;
  const horizontal = x + 15 * scale > width ? -scale : scale;
  const vertical = y + 22 * scale > height ? -scale : scale;
  return (
    <svg
      className="playback-pointer-overlay"
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="xMidYMid meet"
      aria-hidden="true"
    >
      <g
        data-presenter-pointer="true"
        transform={`translate(${x} ${y}) scale(${horizontal} ${vertical})`}
      >
        <path
          d={cursorShape}
          fill="#e32949"
          stroke="#fff"
          strokeWidth="3"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
        <path
          d={cursorShape}
          fill="none"
          stroke="#8a1329"
          strokeWidth="1"
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </g>
    </svg>
  );
}

export function PlaybackScene({
  deck,
  slide,
  slideIndex,
  presentationStep,
  skipTransition = false,
  playMedia = true,
  pointer,
  onPointerPosition,
  ink,
  penEnabled = false,
  onInkChange,
}: PlaybackFrame & {
  skipTransition?: boolean;
  playMedia?: boolean;
  pointer?: PresenterPointer | null;
  onPointerPosition?: PointerSender;
  ink?: PresenterInk | null;
  penEnabled?: boolean;
  onInkChange?: (ink: PresenterInk) => void;
}) {
  const { width, height } = deck.slideSize;
  const root = useRef<HTMLDivElement>(null);
  const drawingEnabled = penEnabled && !!onInkChange;
  const presenterPointer = usePresenterPointer(
    deck.id,
    slide.id,
    width,
    height,
    drawingEnabled ? undefined : onPointerPosition,
  );
  const pen = usePresentationPenGesture({
    slideId: slide.id,
    width,
    height,
    enabled: drawingEnabled,
    ink,
    onInkChange,
  });
  const previous = useRef<PlaybackFrame>({
    deck,
    slide,
    slideIndex,
    presentationStep,
  });
  const [reduceMotion, setReduceMotion] = useState(
    () => window.matchMedia?.(reducedMotionQuery).matches ?? false,
  );
  const [animation, setAnimation] = useState<SlideAnimation | null>(null);
  useEffect(() => {
    const media = window.matchMedia?.(reducedMotionQuery);
    if (!media) return;
    const change = () => setReduceMotion(media.matches);
    change();
    media.addEventListener?.("change", change);
    return () => media.removeEventListener?.("change", change);
  }, []);

  // Keep the latest build as the outgoing frame, without animating a build-only change.
  useLayoutEffect(() => {
    const last = previous.current;
    previous.current = { deck, slide, slideIndex, presentationStep };
    if (skipTransition || reduceMotion || last.deck.id !== deck.id) {
      setAnimation(null);
    } else if (last.slide.id !== slide.id) {
      setAnimation(
        slide.transition
          ? { from: last, to: slide.id, transition: slide.transition }
          : null,
      );
    }
  }, [deck, slide, slideIndex, presentationStep, skipTransition, reduceMotion]);

  useEffect(() => {
    if (!animation) return;
    // Hidden windows and interrupted CSS animations may never fire animationend.
    const timeout = window.setTimeout(() => {
      setAnimation((current) => (current === animation ? null : current));
    }, animation.transition.durationMs + 50);
    return () => window.clearTimeout(timeout);
  }, [animation]);

  const active =
    animation?.to === slide.id &&
    animation.from.deck.id === deck.id &&
    !skipTransition &&
    !reduceMotion
      ? animation
      : null;
  const [shiftX, shiftY] = active
    ? pushDirection[active.transition.direction]
    : [0, 0];
  useSlideMotion(root, active, slide, presentationStep);
  const style = {
    "--playback-aspect": width / height,
    "--playback-duration": `${active?.transition.durationMs ?? 0}ms`,
    "--playback-push-x": `${shiftX}%`,
    "--playback-push-y": `${shiftY}%`,
  } as CSSProperties;

  return (
    <div
      className="playback-scene"
      ref={root}
      data-slide-transition={active?.transition.effect}
      style={style}
    >
      {active && (
        <div
          className="playback-scene-slide playback-scene-outgoing"
          key={`outgoing:${active.from.slide.id}`}
          aria-hidden="true"
          inert
        >
          <SlideScene
            {...active.from}
            playback
            playMedia={false}
            animateBuilds={false}
          />
        </div>
      )}
      <div
        className="playback-scene-slide playback-scene-current"
        key={`current:${deck.id}:${slide.id}`}
        data-pen-enabled={drawingEnabled ? "true" : undefined}
        onPointerDownCapture={drawingEnabled ? pen.start : undefined}
        onPointerMove={
          drawingEnabled
            ? pen.move
            : onPointerPosition
              ? presenterPointer.move
              : undefined
        }
        onPointerUp={drawingEnabled ? pen.finish : undefined}
        onPointerLeave={
          drawingEnabled
            ? pen.finish
            : onPointerPosition
              ? presenterPointer.clear
              : undefined
        }
        onPointerCancel={
          drawingEnabled
            ? pen.finish
            : onPointerPosition
              ? presenterPointer.clear
              : undefined
        }
        onLostPointerCapture={drawingEnabled ? pen.finish : undefined}
        onClickCapture={
          drawingEnabled
            ? (event) => {
                event.preventDefault();
                event.stopPropagation();
              }
            : undefined
        }
        onAnimationEnd={(event) => {
          if (event.target === event.currentTarget && active)
            setAnimation((current) => (current === active ? null : current));
        }}
      >
        <SlideScene
          deck={deck}
          slide={slide}
          slideIndex={slideIndex}
          presentationStep={presentationStep}
          playback
          playMedia={playMedia}
        />
        {ink?.slideId === slide.id && ink.strokes.length > 0 && (
          <PlaybackInk ink={ink} width={width} height={height} />
        )}
        {pointer?.slideId === slide.id && (
          <PlaybackPointer pointer={pointer} width={width} height={height} />
        )}
      </div>
    </div>
  );
}
