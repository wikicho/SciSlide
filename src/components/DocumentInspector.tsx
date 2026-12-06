import { memo } from "react";
import { isObjectLocked } from "../lib/drawing";
import { FONT_OPTIONS } from "../lib/equations";
import { inlineMathFont } from "../lib/inline-math";
import {
  DEFAULT_PAGE_NUMBERS,
  MIN_SLIDE_TRANSITION_DURATION_MS,
  MAX_SLIDE_TRANSITION_DURATION_MS,
} from "../lib/model";
import type {
  Deck,
  EquationObject,
  Slide,
  SlideTransition,
} from "../lib/model";
import { isPosterDeck, posterDimensionsLabel } from "../lib/poster";
import { setSlideMaster } from "../lib/slide-masters";
import { inheritDeckTextFont } from "../lib/text-fonts";
import { CommitNumberInput } from "./CommitNumberInput";
import { Field } from "./Field";
import { SlideMasterControls } from "./SlideMasterControls";

interface DocumentInspectorProps {
  deck: Deck;
  slide: Slide;
  hidden: boolean;
  selected: string[];
  change: (mutate: (deck: Deck) => void, key?: string) => void;
  notify: (message: string) => void;
}

export const DocumentInspector = memo(function DocumentInspector({
  deck,
  slide,
  hidden,
  selected,
  change,
  notify,
}: DocumentInspectorProps) {
  const poster = isPosterDeck(deck);
  const pageNumbers = {
    ...DEFAULT_PAGE_NUMBERS,
    ...deck.pageNumbers,
    enabled: deck.pageNumbers?.enabled ?? false,
  };
  const updateSlideTransition = (transition?: SlideTransition) => {
    change((next) => {
      const target = next.slides.find((item) => item.id === slide.id)!;
      if (transition) target.transition = transition;
      else delete target.transition;
    });
  };
  return (
    <div hidden={hidden} data-inspector-section="document">
      <div className="inspector-section">
        <div className="section-label">{poster ? "POSTER" : "SLIDE"}</div>
        {poster && (
          <p className="field-hint">
            {posterDimensionsLabel(deck)} · PDF exports at this physical size.
          </p>
        )}
        <Field label={poster ? "Poster page title" : "Slide title"}>
          <input
            value={slide.title}
            onChange={(e) =>
              change((d) => {
                d.slides.find((s) => s.id === slide.id)!.title = e.target.value;
              }, "slidetitle")
            }
          />
        </Field>
        <Field label="Background">
          <div className="color-field">
            <input
              aria-label={poster ? "Poster background" : "Slide background"}
              type="color"
              disabled={!!slide.masterSlideId}
              value={slide.background}
              onChange={(e) =>
                change((d) => {
                  d.slides.find((s) => s.id === slide.id)!.background =
                    e.target.value;
                })
              }
            />
            <span>{slide.background.toUpperCase()}</span>
          </div>
        </Field>
      </div>
      {!poster && (
        <div className="inspector-section">
          <div className="section-label">TRANSITION</div>
          <Field label="Slide transition">
            <select
              value={slide.transition?.effect ?? "none"}
              onChange={(event) => {
                const effect = event.target.value;
                updateSlideTransition(
                  effect === "fade" || effect === "push" || effect === "morph"
                    ? {
                        effect,
                        durationMs: slide.transition?.durationMs ?? 400,
                        direction: slide.transition?.direction ?? "left",
                      }
                    : undefined,
                );
              }}
            >
              <option value="none">None</option>
              <option value="fade">Fade</option>
              <option value="push">Push</option>
              <option value="morph">Object motion</option>
            </select>
          </Field>
          {slide.transition && (
            <Field label="Transition duration (ms)">
              <CommitNumberInput
                resetKey={slide.id}
                value={slide.transition.durationMs}
                min={MIN_SLIDE_TRANSITION_DURATION_MS}
                max={MAX_SLIDE_TRANSITION_DURATION_MS}
                step={50}
                onCommit={(durationMs) => {
                  if (slide.transition)
                    updateSlideTransition({
                      ...slide.transition,
                      durationMs: Math.round(durationMs),
                    });
                }}
              />
            </Field>
          )}
          {slide.transition?.effect === "push" && (
            <Field label="Push direction">
              <select
                value={slide.transition.direction}
                onChange={(event) => {
                  if (slide.transition)
                    updateSlideTransition({
                      ...slide.transition,
                      direction: event.target
                        .value as SlideTransition["direction"],
                    });
                }}
              >
                <option value="left">Left</option>
                <option value="right">Right</option>
                <option value="up">Up</option>
                <option value="down">Down</option>
              </select>
            </Field>
          )}
        </div>
      )}
      {!poster && (
        <div className="inspector-section">
          <div className="section-label">SLIDE USE</div>
          <Field label="Slide use">
            <select
              value={slide.audienceUse ?? "main"}
              onChange={(event) => {
                const use = event.target.value;
                change((next) => {
                  const item = next.slides.find(
                    (candidate) => candidate.id === slide.id,
                  )!;
                  if (use === "backup" || use === "handout")
                    item.audienceUse = use;
                  else delete item.audienceUse;
                });
              }}
            >
              <option value="main">Main</option>
              <option value="backup">Backup</option>
              <option value="handout">Handout only</option>
            </select>
          </Field>
        </div>
      )}
      {!poster && (
        <SlideMasterControls
          deck={deck}
          slide={slide}
          onChange={(master) => {
            try {
              change((next) => setSlideMaster(next, slide.id, master));
            } catch (error) {
              notify((error as Error).message);
            }
          }}
        />
      )}
      <div className="inspector-section">
        <div className="section-label">DECK TYPOGRAPHY</div>
        <Field label="Default text font">
          <select
            aria-label="Default text font"
            value={deck.theme.fontFamily}
            onChange={(event) =>
              change((next) => {
                next.theme.fontFamily = event.target.value;
              })
            }
          >
            <option value="Inter">Inter</option>
            <option value="Nanum Gothic">Nanum Gothic</option>
            {!["Inter", "Nanum Gothic"].includes(deck.theme.fontFamily) && (
              <option value={deck.theme.fontFamily}>
                {deck.theme.fontFamily} (existing font)
              </option>
            )}
          </select>
        </Field>
        <p className="field-hint">
          Applies to new text and objects using the deck default. Math fonts
          keep their own settings.
        </p>
        <button
          className="text-button"
          disabled={
            !slide.objects.some(
              (candidate) =>
                candidate.type === "text" &&
                selected.includes(candidate.id) &&
                !isObjectLocked(candidate, slide.objects),
            )
          }
          onClick={() =>
            change((next) => {
              const destination = next.slides.find(
                (candidate) => candidate.id === slide.id,
              )!;
              for (const candidate of destination.objects)
                if (
                  candidate.type === "text" &&
                  selected.includes(candidate.id) &&
                  !isObjectLocked(candidate, destination.objects)
                )
                  inheritDeckTextFont(candidate, next);
            })
          }
        >
          Use deck text font for selected text
        </button>
        <Field label="Default math font">
          <select
            aria-label="Default math font"
            value={deck.theme.equation.fontSetId}
            onChange={(e) =>
              change((d) => {
                d.theme.equation.fontSetId = e.target.value as NonNullable<
                  EquationObject["style"]["fontSetId"]
                >;
              })
            }
          >
            {FONT_OPTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <p className="field-hint">
          Applies to equations using deck typography.
        </p>
        <Field label="Inline math font">
          <select
            aria-label="Inline math font"
            value={inlineMathFont(deck)}
            onChange={(e) =>
              change((d) => {
                d.theme.inlineMathFontSetId = e.target.value as NonNullable<
                  Deck["theme"]["inlineMathFontSetId"]
                >;
              })
            }
          >
            {FONT_OPTIONS.map((font) => (
              <option key={font.id} value={font.id}>
                {font.label}
              </option>
            ))}
          </select>
        </Field>
        <p className="field-hint">
          Latin Modern uses the traditional LaTeX math style in text boxes.
        </p>
      </div>
      <div className="inspector-section">
        <div className="section-label">PAGE NUMBERS</div>
        <label className="check-field">
          <input
            type="checkbox"
            checked={pageNumbers.enabled}
            onChange={(e) =>
              change((d) => {
                d.pageNumbers = {
                  ...pageNumbers,
                  enabled: e.target.checked,
                };
              })
            }
          />
          <span>Show page numbers</span>
        </label>
        <div className="field-row">
          <Field label="Position">
            <select
              aria-label="Page number position"
              disabled={!pageNumbers.enabled}
              value={pageNumbers.position}
              onChange={(e) =>
                change((d) => {
                  d.pageNumbers = {
                    ...pageNumbers,
                    position: e.target.value as typeof pageNumbers.position,
                  };
                })
              }
            >
              <option value="bottom-left">Bottom left</option>
              <option value="bottom-center">Bottom center</option>
              <option value="bottom-right">Bottom right</option>
            </select>
          </Field>
          <Field label="Format">
            <select
              aria-label="Page number format"
              disabled={!pageNumbers.enabled}
              value={pageNumbers.format}
              onChange={(e) =>
                change((d) => {
                  d.pageNumbers = {
                    ...pageNumbers,
                    format: e.target.value as typeof pageNumbers.format,
                  };
                })
              }
            >
              <option value="number">1</option>
              <option value="number-total">Number / last page</option>
            </select>
          </Field>
        </div>
        <Field label="Start numbering at">
          <input
            aria-label="Page number starting value"
            type="number"
            min="0"
            max="10000"
            step="1"
            disabled={!pageNumbers.enabled}
            value={pageNumbers.startAt}
            onChange={(e) =>
              change((d) => {
                d.pageNumbers = {
                  ...pageNumbers,
                  startAt: Math.max(
                    0,
                    Math.min(10000, Math.round(Number(e.target.value))),
                  ),
                };
              }, "page-start")
            }
          />
        </Field>
        <Field label="First numbered slide">
          <select
            aria-label="First numbered slide"
            disabled={!pageNumbers.enabled}
            value={pageNumbers.firstSlide ?? "legacy"}
            onChange={(event) =>
              change((d) => {
                const settings = { ...pageNumbers };
                if (event.target.value === "legacy") delete settings.firstSlide;
                else settings.firstSlide = Number(event.target.value);
                d.pageNumbers = settings;
              })
            }
          >
            <option value="legacy">Existing numbering behavior</option>
            {deck.slides.map((s, index) => (
              <option key={s.id} value={index + 1}>
                {index + 1} · {s.title}
              </option>
            ))}
            {!!pageNumbers.firstSlide &&
              pageNumbers.firstSlide > deck.slides.length && (
                <option value={pageNumbers.firstSlide}>
                  Slide {pageNumbers.firstSlide} · beyond current deck
                </option>
              )}
          </select>
        </Field>
        <label className="check-field">
          <input
            type="checkbox"
            disabled={
              !pageNumbers.enabled || pageNumbers.firstSlide !== undefined
            }
            checked={
              pageNumbers.firstSlide === undefined && pageNumbers.hideFirst
            }
            onChange={(e) =>
              change((d) => {
                d.pageNumbers = {
                  ...pageNumbers,
                  hideFirst: e.target.checked,
                };
              })
            }
          />
          <span>Hide number on the first slide</span>
        </label>
        <div className="field-row">
          <Field label="Size">
            <input
              aria-label="Page number size"
              type="number"
              min="4"
              max="200"
              disabled={!pageNumbers.enabled}
              value={pageNumbers.fontSize}
              onChange={(e) =>
                change((d) => {
                  d.pageNumbers = {
                    ...pageNumbers,
                    fontSize: Math.max(
                      4,
                      Math.min(200, Number(e.target.value)),
                    ),
                  };
                }, "page-size")
              }
            />
          </Field>
          <Field label="Color">
            <input
              aria-label="Page number color"
              type="color"
              disabled={!pageNumbers.enabled}
              value={pageNumbers.color}
              onChange={(e) =>
                change((d) => {
                  d.pageNumbers = {
                    ...pageNumbers,
                    color: e.target.value,
                  };
                })
              }
            />
          </Field>
        </div>
        <p className="field-hint">
          Applies to every slide and static exports. Hiding the first number
          keeps the remaining numbering unchanged.
        </p>
      </div>
    </div>
  );
});
