import { ChevronDown, Minus, Plus, Timer } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { desktop } from "../lib/desktop";
import type { Deck } from "../lib/model";
import { SlideScene } from "./SlideScene";
import { PlaybackScene } from "./PlaybackScene";
import { PresentationPenControls, usePresentationPen } from "./PresentationPen";
import {
  adjacentMainSlide,
  maxBuildStep,
  presentationPositionLabel,
} from "../lib/presentation";
import { BackupSlideControls } from "./BackupSlideControls";
import type {
  PresenterAction,
  PresenterInk,
  PresenterPointer,
  PresenterState,
} from "../lib/presenter";
import { usePresentationReceiver } from "./usePresentationReceiver";
import "./Presentation.css";

const NOTES_ZOOM_KEY = "scislide.presenter-notes-zoom";
const NOTES_ZOOM_MIN = 70;
const NOTES_ZOOM_MAX = 160;
const NOTES_ZOOM_STEP = 10;

function clock(seconds: number): string {
  const value = Math.max(0, Math.floor(seconds));
  return `${Math.floor(value / 60)
    .toString()
    .padStart(2, "0")}:${(value % 60).toString().padStart(2, "0")}`;
}

export function PresenterApp({ token }: { token: string }) {
  const {
    deck,
    state,
    connected,
    ended,
    send,
    sendPointer,
    sendInk,
    sendJump,
  } = usePresentationReceiver(token);
  if (ended)
    return (
      <main className="presenter-shell presenter-message">
        <h1>Presentation ended</h1>
        <p>You can close this window.</p>
      </main>
    );
  if (!deck || !state)
    return (
      <main className="presenter-shell presenter-message">
        <h1>Presenter display</h1>
        <p>
          {connected
            ? "Connecting to your presentation…"
            : "The presentation window is unavailable."}
        </p>
      </main>
    );
  return (
    <PresenterDisplay
      deck={deck}
      state={state}
      connected={connected}
      onAction={send}
      onPointerPosition={sendPointer}
      onInkChange={sendInk}
      onJumpToSlide={sendJump}
    />
  );
}

export function PresenterDisplay({
  deck,
  state,
  connected = true,
  onAction,
  onPointerPosition,
  onInkChange,
  onJumpToSlide,
}: {
  deck: Deck;
  state: PresenterState;
  connected?: boolean;
  onAction: (action: PresenterAction) => void;
  onPointerPosition?: (pointer: PresenterPointer | null) => void;
  onInkChange?: (ink: PresenterInk) => void;
  onJumpToSlide?: (id: string | null) => void;
}) {
  const index = Math.max(
    0,
    deck.slides.findIndex((slide) => slide.id === state.slideId),
  );
  const current = deck.slides[index];
  const next = state.resumeSlideId
    ? deck.slides.find((item) => item.id === state.resumeSlideId)
    : adjacentMainSlide(deck.slides, index, 1);
  const previous =
    state.resumeSlideId || adjacentMainSlide(deck.slides, index, -1);
  const pen = usePresentationPen(current.id, connected, onInkChange);
  return (
    <main className="presenter-shell">
      <header>
        <h1>
          <span className="presenter-title" title={deck.title}>
            {deck.title}
          </span>
          <small>Presenter display</small>
        </h1>
        <div className="presenter-tools">
          <PresenterTimer key={state.startedAt} startedAt={state.startedAt} />
          <PresentationPenControls pen={pen} />
          {connected && onJumpToSlide && (
            <BackupSlideControls
              deck={deck}
              slide={current}
              onJump={onJumpToSlide}
            />
          )}
          <button onClick={() => onAction("exit")}>End presentation</button>
        </div>
      </header>
      {!connected && (
        <p role="status">
          Connection interrupted. Return to the audience window.
        </p>
      )}
      <div className="presenter-content">
        <div className="presenter-previews">
          <section>
            <h2>
              Current · {presentationPositionLabel(deck.slides, index)} · Step{" "}
              {state.step}
            </h2>
            <PlaybackScene
              deck={deck}
              slide={current}
              slideIndex={index}
              playMedia={false}
              presentationStep={state.step}
              skipTransition={state.skipTransition}
              onPointerPosition={connected ? onPointerPosition : undefined}
              ink={pen.ink}
              penEnabled={pen.enabled}
              onInkChange={pen.update}
            />
          </section>
          <section>
            <h2>Next slide</h2>
            {next ? (
              <SlideScene
                deck={deck}
                slide={next}
                slideIndex={deck.slides.indexOf(next)}
                pageNumberScope="main"
                playMedia={false}
              />
            ) : (
              <p>Last slide</p>
            )}
          </section>
        </div>
        <PresenterNotes slideId={current.id} notes={current.notes} />
      </div>
      <nav className="presenter-navigation">
        <button
          disabled={!connected || (!previous && !state.step)}
          onClick={() => onAction("previous")}
        >
          Previous
        </button>
        <span>{current.title}</span>
        <button
          disabled={
            !connected || (!next && state.step >= maxBuildStep(current))
          }
          onClick={() => onAction("next")}
        >
          Next step / slide
        </button>
      </nav>
    </main>
  );
}

function PresenterNotes({
  slideId,
  notes,
}: {
  slideId: string;
  notes?: string;
}) {
  const canZoom = desktop?.platform === "linux";
  const [zoom, setZoom] = useState(() => {
    if (canZoom) {
      try {
        const saved = Number(localStorage.getItem(NOTES_ZOOM_KEY));
        if (
          saved >= NOTES_ZOOM_MIN &&
          saved <= NOTES_ZOOM_MAX &&
          saved % NOTES_ZOOM_STEP === 0
        )
          return saved;
      } catch {
        // The current presentation can still zoom without local storage.
      }
    }
    return 100;
  });
  const changeZoom = (next: number) => {
    setZoom(next);
    try {
      localStorage.setItem(NOTES_ZOOM_KEY, String(next));
    } catch {
      // Keep the zoom for the current presentation.
    }
  };
  return (
    <section
      className="presenter-notes"
      aria-labelledby="presenter-notes-heading"
    >
      <div className="presenter-notes-heading">
        <h2 id="presenter-notes-heading">Speaker notes</h2>
        {canZoom && (
          <div
            className="presenter-notes-zoom"
            role="group"
            aria-label="Speaker notes zoom"
          >
            <button
              type="button"
              aria-label="Zoom out speaker notes"
              title="Zoom out speaker notes"
              disabled={zoom === NOTES_ZOOM_MIN}
              onClick={() => changeZoom(zoom - NOTES_ZOOM_STEP)}
            >
              <Minus size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              aria-label={`Reset speaker notes zoom (current: ${zoom}%)`}
              title="Reset speaker notes zoom to 100%"
              onClick={() => changeZoom(100)}
            >
              {zoom}%
            </button>
            <button
              type="button"
              aria-label="Zoom in speaker notes"
              title="Zoom in speaker notes"
              disabled={zoom === NOTES_ZOOM_MAX}
              onClick={() => changeZoom(zoom + NOTES_ZOOM_STEP)}
            >
              <Plus size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>
      <div className="presenter-notes-body" key={slideId}>
        <p
          style={
            zoom === 100
              ? undefined
              : ({ "--presenter-notes-scale": zoom / 100 } as CSSProperties)
          }
        >
          {notes || "No speaker notes for this slide."}
        </p>
      </div>
    </section>
  );
}

function PresenterTimer({ startedAt }: { startedAt: number }) {
  const [elapsed, setElapsed] = useState(() => (Date.now() - startedAt) / 1000);
  const [paused, setPaused] = useState(false);
  const [duration, setDuration] = useState(20);
  const base = useRef({ at: startedAt, elapsed: 0 });
  const remaining = duration * 60 - elapsed;
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => {
      setElapsed(base.current.elapsed + (Date.now() - base.current.at) / 1000);
    }, 250);
    return () => clearInterval(timer);
  }, [paused]);
  return (
    <details
      className="presenter-timer"
      onBlur={({ currentTarget, relatedTarget }) => {
        if (!currentTarget.contains(relatedTarget)) currentTarget.open = false;
      }}
      onKeyDown={(event) => {
        const { currentTarget } = event;
        if (event.key !== "Escape" || !currentTarget.open) return;
        event.preventDefault();
        currentTarget.open = false;
        currentTarget.querySelector("summary")?.focus();
      }}
    >
      <summary title="Timer controls">
        <Timer size={18} aria-hidden="true" />
        <output aria-label="Elapsed time" aria-live="off">
          {clock(elapsed)}
        </output>
        <span className={remaining < 0 ? "timer-over" : undefined}>
          {remaining < 0 ? "Over time" : "Remaining"}
          <strong>{clock(Math.abs(remaining))}</strong>
        </span>
        <ChevronDown size={15} aria-hidden="true" />
      </summary>
      <div className="presenter-timer-controls">
        <label>
          Target minutes
          <input
            aria-label="Presentation target minutes"
            type="number"
            min={1}
            max={600}
            value={duration}
            onChange={(e) =>
              setDuration(
                Math.max(1, Math.min(600, Number(e.target.value) || 1)),
              )
            }
          />
        </label>
        <div className="presenter-timer-buttons">
          <button
            onClick={() => {
              base.current = { at: Date.now(), elapsed };
              setPaused(!paused);
            }}
          >
            {paused ? "Resume timer" : "Pause timer"}
          </button>
          <button
            onClick={() => {
              base.current = { at: Date.now(), elapsed: 0 };
              setElapsed(0);
            }}
          >
            Reset timer
          </button>
        </div>
      </div>
    </details>
  );
}
