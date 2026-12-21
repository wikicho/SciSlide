import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import {
  ArrowRight,
  Check,
  ChevronRight,
  CirclePlay,
  FileText,
  FolderOpen,
  History,
  Keyboard,
  Presentation,
  X,
} from "lucide-react";
import {
  createThemeDeck,
  DECK_THEMES,
  getDeckLayouts,
} from "../lib/deck-themes";
import type { DeckThemeId } from "../lib/deck-themes";
import type { Deck, PosterSettings } from "../lib/model";
import {
  createPosterDeck,
  isPosterDeck,
  POSTER_LAYOUTS,
  POSTER_PAPER_SIZES,
  posterDimensionsLabel,
} from "../lib/poster";
import { Brand } from "./Brand";
import { DeferredSlideScene } from "./DeferredSlideScene";
import "./ThemeChooser.css";

function documentSummary(deck: Deck) {
  const unit = isPosterDeck(deck) ? "poster" : "slide";
  const count = deck.slides.length;
  return `${deck.title.trim() || "Untitled"} · ${count} ${unit}${count === 1 ? "" : "s"}`;
}

export function ThemeChooser({
  onChoose,
  onChoosePoster,
  onOpen,
  previousDocument,
  onResume,
  onRecover,
  onDemo,
  onCancel,
  onHelp,
  busy = false,
}: {
  onChoose: (id: DeckThemeId) => void;
  onChoosePoster?: (settings: PosterSettings) => void;
  onOpen: () => void;
  previousDocument?: Deck;
  onResume?: () => void;
  onRecover?: () => void;
  onDemo?: () => void;
  onCancel?: () => void;
  onHelp?: () => void;
  busy?: boolean;
}) {
  const [selected, setSelected] = useState<DeckThemeId>("scientific");
  const [documentType, setDocumentType] = useState<"presentation" | "poster">(
    "presentation",
  );
  const [posterSettings, setPosterSettings] = useState<PosterSettings>({
    paperSize: "A0",
    orientation: "portrait",
    columns: 3,
  });
  const cards = useRef<Array<HTMLButtonElement | null>>([]);
  const previews = useMemo(
    () =>
      DECK_THEMES.map((theme) => ({
        ...theme,
        deck: createThemeDeck(theme.id),
      })),
    [],
  );
  const isPoster = documentType === "poster";
  const landscape = posterSettings.orientation === "landscape";
  const posterPreviews = useMemo(
    () =>
      isPoster
        ? POSTER_LAYOUTS.map((layout, index) => {
            const columns = (index + 2) as PosterSettings["columns"];
            return {
              ...layout,
              columns,
              deck: createPosterDeck({
                paperSize: posterSettings.paperSize,
                orientation: posterSettings.orientation,
                columns,
              }),
            };
          })
        : [],
    [isPoster, posterSettings.paperSize, posterSettings.orientation],
  );
  const choices = isPoster ? posterPreviews : previews;
  const current = choices.find((choice) =>
    "columns" in choice
      ? choice.columns === posterSettings.columns
      : choice.id === selected,
  )!;

  useEffect(() => {
    const previous = document.activeElement;
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);

  useEffect(() => {
    if (!busy)
      cards.current
        .find((card) => card?.getAttribute("aria-checked") === "true")
        ?.focus({ preventScroll: true });
  }, [busy]);

  function select(index: number) {
    const choice = choices[index];
    if ("columns" in choice) {
      setPosterSettings((settings) => ({
        ...settings,
        columns: choice.columns,
      }));
    } else {
      setSelected(choice.id);
    }
  }

  function selectWithKeyboard(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (busy || event.altKey || event.metaKey || event.ctrlKey) return;
    let next: number;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowUp": {
        // Follow the rendered rows when the gallery changes width.
        const secondRow = cards.current.findIndex(
          (card) => card && card.offsetTop !== cards.current[0]?.offsetTop,
        );
        const step = Math.max(1, secondRow);
        next = index + (event.key === "ArrowDown" ? step : -step);
        break;
      }
      case "ArrowRight":
      case "ArrowLeft":
        next = index + (event.key === "ArrowRight" ? 1 : -1);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = choices.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    next = (next + choices.length) % choices.length;
    select(next);
    cards.current[next]?.focus();
  }

  return (
    <div
      className="theme-chooser"
      aria-busy={busy}
      onKeyDown={(event) => {
        if (
          event.key === "Escape" &&
          onCancel &&
          !busy &&
          !event.defaultPrevented &&
          !event.nativeEvent.isComposing
        ) {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <header className="theme-chooser-topbar">
        <Brand showVersion />
        <div className="theme-chooser-top-actions">
          {onDemo && (
            <button
              type="button"
              onClick={onDemo}
              disabled={busy}
              aria-label="Explore demo"
              title="Explore demo"
            >
              <CirclePlay size={18} aria-hidden="true" />{" "}
              <span>Explore demo</span>
            </button>
          )}
          {onRecover && (
            <button
              type="button"
              disabled={busy}
              onClick={onRecover}
              aria-label="Recovered documents"
              title="Recovered documents"
            >
              <History size={18} aria-hidden="true" />{" "}
              <span>Recovered documents</span>
            </button>
          )}
          {onHelp && (
            <button
              type="button"
              onClick={onHelp}
              disabled={busy}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts"
            >
              <Keyboard size={19} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="theme-chooser-open"
            onClick={onOpen}
            disabled={busy}
            aria-label={isPoster ? "Open document" : "Open presentation"}
            title="Open a .scislide or .pptx file"
          >
            <FolderOpen size={18} aria-hidden="true" />
            <span>Open{isPoster ? " document" : " presentation"}</span>
          </button>
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              disabled={busy}
              aria-label="Cancel"
              title="Cancel (Esc)"
            >
              <X size={18} aria-hidden="true" /> <span>Cancel</span>
            </button>
          )}
        </div>
      </header>
      <main
        className="theme-chooser-main"
        aria-labelledby="theme-chooser-title"
      >
        <div className="theme-chooser-content">
          {onResume && (
            <button
              type="button"
              className="theme-chooser-resume"
              aria-label="Resume previous work"
              aria-describedby="previous-document"
              onClick={onResume}
              disabled={busy}
            >
              <History size={20} aria-hidden="true" />
              <strong>Resume previous work</strong>
              <span id="previous-document">
                {previousDocument
                  ? documentSummary(previousDocument)
                  : "Your saved workspace"}
              </span>
              <ChevronRight size={19} aria-hidden="true" />
            </button>
          )}
          <div className="theme-chooser-intro">
            <div>
              <h1 id="theme-chooser-title">
                {isPoster ? "Choose a poster layout." : "Choose your theme."}
              </h1>
              <p>
                {isPoster
                  ? "Your PDF will match the paper size and orientation you choose."
                  : "Start with a title slide, then add figures, equations, and results."}
              </p>
            </div>
            {onChoosePoster && (
              <div
                className="theme-chooser-document-types"
                role="group"
                aria-label="Document type"
              >
                <button
                  type="button"
                  aria-pressed={!isPoster}
                  onClick={() => setDocumentType("presentation")}
                  disabled={busy}
                >
                  <Presentation size={17} aria-hidden="true" /> Presentation
                </button>
                <button
                  type="button"
                  aria-pressed={isPoster}
                  onClick={() => setDocumentType("poster")}
                  disabled={busy}
                >
                  <FileText size={17} aria-hidden="true" /> Poster
                </button>
              </div>
            )}
          </div>
          <div className={isPoster ? "theme-chooser-poster" : undefined}>
            {isPoster && (
              <div className="theme-chooser-poster-settings">
                <label>
                  Poster size
                  <select
                    aria-label="Poster size"
                    value={posterSettings.paperSize}
                    disabled={busy}
                    onChange={(event) => {
                      const paperSize = event.target
                        .value as PosterSettings["paperSize"];
                      setPosterSettings((settings) => ({
                        ...settings,
                        paperSize,
                      }));
                    }}
                  >
                    {POSTER_PAPER_SIZES.map((size) => (
                      <option key={size.id} value={size.id}>
                        {size.name} · {landscape ? size.heightMm : size.widthMm}{" "}
                        × {landscape ? size.widthMm : size.heightMm} mm
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Orientation
                  <select
                    aria-label="Poster orientation"
                    value={posterSettings.orientation}
                    disabled={busy}
                    onChange={(event) => {
                      const orientation = event.target
                        .value as PosterSettings["orientation"];
                      setPosterSettings((settings) => ({
                        ...settings,
                        orientation,
                      }));
                    }}
                  >
                    <option value="portrait">Portrait</option>
                    <option value="landscape">Landscape</option>
                  </select>
                </label>
              </div>
            )}
            <div
              className="theme-chooser-grid"
              role="radiogroup"
              aria-label={isPoster ? "Poster layout" : "Presentation theme"}
            >
              {choices.map((preview, index) => (
                <button
                  type="button"
                  key={preview.id}
                  ref={(element) => {
                    cards.current[index] = element;
                  }}
                  className="theme-chooser-card"
                  role="radio"
                  aria-label={
                    "columns" in preview
                      ? `${preview.columns}-column poster`
                      : preview.name
                  }
                  aria-checked={current === preview}
                  aria-describedby={`theme-description-${preview.id}`}
                  tabIndex={current === preview ? 0 : -1}
                  disabled={busy}
                  onClick={() => select(index)}
                  onKeyDown={(event) => selectWithKeyboard(event, index)}
                >
                  <span className="theme-chooser-preview" aria-hidden="true">
                    <DeferredSlideScene
                      deck={preview.deck}
                      slide={preview.deck.slides[0]}
                    />
                    {current === preview && (
                      <span className="theme-chooser-check">
                        <Check size={15} strokeWidth={3} />
                      </span>
                    )}
                  </span>
                  <span className="theme-chooser-card-description">
                    <strong>
                      {"columns" in preview
                        ? `${preview.columns} columns`
                        : preview.name}
                    </strong>
                    {"palette" in preview && (
                      <span
                        className="theme-chooser-palette"
                        aria-hidden="true"
                      >
                        {[
                          preview.palette.background,
                          preview.palette.ink === preview.palette.accent
                            ? preview.palette.muted
                            : preview.palette.ink,
                          preview.palette.accent,
                        ].map((color, i) => (
                          <i key={i} style={{ background: color }} />
                        ))}
                      </span>
                    )}
                    <span
                      id={`theme-description-${preview.id}`}
                      className="screen-reader-only"
                    >
                      {preview.description}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
      <footer className="theme-chooser-footer">
        <div
          className="theme-chooser-selected"
          aria-live="polite"
          aria-atomic="true"
        >
          <strong>{current.name}</strong>
          <span>
            {isPoster
              ? posterDimensionsLabel(current.deck)
              : `16:9 widescreen · ${getDeckLayouts(current.deck).filter((layout) => layout.id !== "blank").length} editable layouts`}
          </span>
        </div>
        <button
          type="button"
          className="theme-chooser-create"
          onClick={() =>
            isPoster
              ? onChoosePoster?.({ ...posterSettings })
              : onChoose(selected)
          }
          disabled={busy}
        >
          {busy
            ? isPoster
              ? "Opening poster…"
              : "Opening presentation…"
            : isPoster
              ? "Create poster"
              : "Create presentation"}
          <ArrowRight size={18} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
