import { useEffect, useMemo, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import {
  ArrowRight,
  Check,
  CircleHelp,
  FolderOpen,
  History,
  Play,
  Sparkles,
  X,
} from "lucide-react";
import { createThemeDeck, DECK_THEMES } from "../lib/deck-themes";
import type { DeckThemeId } from "../lib/deck-themes";
import type { PosterSettings } from "../lib/model";
import {
  createPosterDeck,
  POSTER_LAYOUTS,
  POSTER_PAPER_SIZES,
  posterDimensionsLabel,
} from "../lib/poster";
import { DeferredSlideScene } from "./DeferredSlideScene";
import "./ThemeChooser.css";

export function ThemeChooser({
  onChoose,
  onChoosePoster,
  onOpen,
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
  const posterCards = useRef<Array<HTMLButtonElement | null>>([]);
  const previews = useMemo(
    () =>
      DECK_THEMES.map((theme) => ({
        ...theme,
        deck: createThemeDeck(theme.id),
      })),
    [],
  );
  const theme = DECK_THEMES.find((candidate) => candidate.id === selected)!;
  const isPoster = documentType === "poster";
  const posterPreviews = useMemo(
    () =>
      isPoster
        ? POSTER_LAYOUTS.map((layout, index) => ({
            ...layout,
            columns: (index + 2) as PosterSettings["columns"],
            deck: createPosterDeck({
              paperSize: posterSettings.paperSize,
              orientation: posterSettings.orientation,
              columns: (index + 2) as PosterSettings["columns"],
            }),
          }))
        : [],
    [isPoster, posterSettings.paperSize, posterSettings.orientation],
  );
  const selectedPoster = posterPreviews.find(
    (preview) => preview.columns === posterSettings.columns,
  );
  const chooser = useRef<HTMLDivElement>(null);
  const previousBusy = useRef<boolean | undefined>(undefined);

  useEffect(() => {
    const previous = document.activeElement;
    cards.current[0]?.focus();
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, []);

  useEffect(() => {
    const wasBusy = previousBusy.current;
    previousBusy.current = busy;
    if (!busy && wasBusy !== false)
      (isPoster ? posterCards : cards).current
        .find((card) => card?.getAttribute("aria-checked") === "true")
        ?.focus();
  }, [busy, isPoster]);

  function selectWithKeyboard(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (busy) return;
    let next = index;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = (index + 1) % previews.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = (index + previews.length - 1) % previews.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = previews.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setSelected(previews[next].id);
    cards.current[next]?.focus();
  }

  function selectPosterWithKeyboard(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) {
    if (busy) return;
    let next = index;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowDown":
        next = (index + 1) % posterPreviews.length;
        break;
      case "ArrowLeft":
      case "ArrowUp":
        next = (index + posterPreviews.length - 1) % posterPreviews.length;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = posterPreviews.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setPosterSettings((current) => ({
      ...current,
      columns: posterPreviews[next].columns,
    }));
    posterCards.current[next]?.focus();
  }

  return (
    <div ref={chooser} className="theme-chooser" aria-busy={busy}>
      <header className="theme-chooser-topbar">
        <div className="theme-chooser-brand">
          <span className="theme-chooser-logo" aria-hidden="true">
            <Sparkles size={23} />
          </span>
          <span>
            SciSlide<small>Ideas, beautifully presented.</small>
          </span>
        </div>
        <div className="theme-chooser-top-actions">
          {onHelp && (
            <button
              type="button"
              className="theme-chooser-cancel"
              onClick={onHelp}
              disabled={busy}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts"
            >
              <CircleHelp size={18} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            className="theme-chooser-open"
            onClick={onOpen}
            disabled={busy}
          >
            <FolderOpen size={17} aria-hidden="true" />{" "}
            {isPoster ? "Open document" : "Open presentation"}
          </button>
          {onCancel && (
            <button
              type="button"
              className="theme-chooser-cancel"
              onClick={onCancel}
              disabled={busy}
            >
              <X size={17} aria-hidden="true" /> Cancel
            </button>
          )}
        </div>
      </header>
      <main
        className="theme-chooser-main"
        aria-labelledby="theme-chooser-title"
      >
        <section className="theme-chooser-intro">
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
                Presentation
              </button>
              <button
                type="button"
                aria-pressed={isPoster}
                onClick={() => setDocumentType("poster")}
                disabled={busy}
              >
                Poster
              </button>
            </div>
          )}
          <div className="theme-chooser-eyebrow">
            {isPoster ? "A NEW RESEARCH POSTER" : "A NEW PRESENTATION"}
          </div>
          <h1 id="theme-chooser-title">
            {isPoster ? "Make room for your research." : "Choose your theme."}
          </h1>
          <p>
            {isPoster
              ? "Bring your results together on one page."
              : "Start with a canvas that fits your story."}
            <br />
            Make every word, figure and equation your own.
          </p>
          {isPoster && (
            <div className="theme-chooser-poster-settings">
              <label>
                Poster size
                <select
                  aria-label="Poster size"
                  value={posterSettings.paperSize}
                  disabled={busy}
                  onChange={(event) =>
                    setPosterSettings((current) => ({
                      ...current,
                      paperSize: event.target
                        .value as PosterSettings["paperSize"],
                    }))
                  }
                >
                  {POSTER_PAPER_SIZES.map((size) => (
                    <option key={size.id} value={size.id}>
                      {size.name} · {size.widthMm} × {size.heightMm} mm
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
                  onChange={(event) =>
                    setPosterSettings((current) => ({
                      ...current,
                      orientation: event.target
                        .value as PosterSettings["orientation"],
                    }))
                  }
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </label>
            </div>
          )}
          <div className="theme-chooser-specs">
            <span>
              {selectedPoster
                ? posterDimensionsLabel(selectedPoster.deck)
                : "16:9 widescreen"}
            </span>
            <span>Editable layouts</span>
            <span>LaTeX equations</span>
          </div>
          {onResume && (
            <button
              type="button"
              className="theme-chooser-resume"
              aria-label="Resume previous work"
              onClick={onResume}
              disabled={busy}
            >
              <span className="theme-chooser-resume-icon" aria-hidden="true">
                <History size={21} />
              </span>
              <span>
                <strong>Resume previous work</strong>
                <small>Your saved workspace is ready.</small>
              </span>
              <ArrowRight size={18} aria-hidden="true" />
            </button>
          )}
          {onDemo && (
            <button
              type="button"
              className="theme-chooser-demo"
              onClick={onDemo}
              disabled={busy}
            >
              <Play size={14} aria-hidden="true" /> Explore demo
            </button>
          )}
          {onRecover && (
            <button
              type="button"
              className="theme-chooser-demo"
              disabled={busy}
              onClick={onRecover}
            >
              <History size={16} aria-hidden="true" /> Recovered documents
            </button>
          )}
        </section>
        <section
          className="theme-chooser-gallery"
          aria-label={
            isPoster ? "Choose a poster layout" : "Choose a starting style"
          }
        >
          {isPoster ? (
            <>
              <div className="theme-chooser-gallery-heading">
                <span>RESEARCH POSTER LAYOUTS</span>
                <span>2 editable layouts</span>
              </div>
              <div
                className="theme-chooser-grid theme-chooser-poster-grid"
                role="radiogroup"
                aria-label="Poster layout"
              >
                {posterPreviews.map((preview, index) => (
                  <button
                    type="button"
                    key={preview.id}
                    ref={(element) => {
                      posterCards.current[index] = element;
                    }}
                    className="theme-chooser-card"
                    role="radio"
                    aria-label={`${preview.columns}-column poster`}
                    aria-checked={posterSettings.columns === preview.columns}
                    aria-describedby={`poster-description-${preview.id}`}
                    tabIndex={
                      posterSettings.columns === preview.columns ? 0 : -1
                    }
                    disabled={busy}
                    onClick={() =>
                      setPosterSettings((current) => ({
                        ...current,
                        columns: preview.columns,
                      }))
                    }
                    onKeyDown={(event) =>
                      selectPosterWithKeyboard(event, index)
                    }
                  >
                    <span
                      className="theme-chooser-preview theme-chooser-poster-preview"
                      style={{
                        aspectRatio: `${preview.deck.slideSize.width} / ${preview.deck.slideSize.height}`,
                      }}
                      aria-hidden="true"
                    >
                      <DeferredSlideScene
                        deck={preview.deck}
                        slide={preview.deck.slides[0]}
                      />
                      {posterSettings.columns === preview.columns && (
                        <span className="theme-chooser-check">
                          <Check size={14} />
                        </span>
                      )}
                    </span>
                    <span className="theme-chooser-card-description">
                      <strong>{preview.columns} columns</strong>
                      <span id={`poster-description-${preview.id}`}>
                        {preview.description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="theme-chooser-selected" aria-live="polite">
                <p>
                  <strong>
                    {selectedPoster &&
                      posterDimensionsLabel(selectedPoster.deck)}
                    {" · "}
                    {posterSettings.columns} columns
                  </strong>
                  <span>
                    Edit every heading, text block and figure area. Export a PDF
                    at your selected paper size.
                  </span>
                </p>
              </div>
            </>
          ) : (
            <>
              <div className="theme-chooser-gallery-heading">
                <span>CURATED THEMES</span>
                <span>{previews.length} starting points</span>
              </div>
              <div
                className="theme-chooser-grid"
                role="radiogroup"
                aria-label="Presentation theme"
              >
                {previews.map((preview, index) => (
                  <button
                    type="button"
                    key={preview.id}
                    ref={(element) => {
                      cards.current[index] = element;
                    }}
                    className="theme-chooser-card"
                    role="radio"
                    aria-label={preview.name}
                    aria-checked={selected === preview.id}
                    aria-describedby={`theme-description-${preview.id}`}
                    tabIndex={selected === preview.id ? 0 : -1}
                    disabled={busy}
                    onClick={() => setSelected(preview.id)}
                    onKeyDown={(event) => selectWithKeyboard(event, index)}
                  >
                    <span className="theme-chooser-preview" aria-hidden="true">
                      <DeferredSlideScene
                        deck={preview.deck}
                        slide={preview.deck.slides[0]}
                      />
                      {selected === preview.id && (
                        <span className="theme-chooser-check">
                          <Check size={14} />
                        </span>
                      )}
                    </span>
                    <span className="theme-chooser-card-description">
                      <strong>{preview.name}</strong>
                      <span id={`theme-description-${preview.id}`}>
                        {preview.description}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
              <div className="theme-chooser-selected" aria-live="polite">
                <span className="theme-chooser-palette" aria-hidden="true">
                  {[
                    theme.palette.background,
                    theme.palette.ink,
                    theme.palette.accent,
                  ].map((color, index) => (
                    <i key={index} style={{ background: color }} />
                  ))}
                </span>
                <p>
                  <strong>{theme.name}</strong>
                  <span>{theme.detail}</span>
                </p>
              </div>
            </>
          )}
        </section>
      </main>
      <footer className="theme-chooser-footer">
        <p>
          {isPoster
            ? "One editable research poster, ready for your findings."
            : "One title slide to begin. Add layouts as your story grows."}
        </p>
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
          <ArrowRight size={17} aria-hidden="true" />
        </button>
      </footer>
    </div>
  );
}
