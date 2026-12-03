import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, FilePlus2, Pencil, X } from "lucide-react";
import type { Deck } from "../lib/model";
import {
  createThemedSlide,
  getDeckLayouts,
  getDeckTheme,
} from "../lib/deck-themes";
import type { DeckSlideLayoutId } from "../lib/deck-themes";
import { DeferredSlideScene } from "./DeferredSlideScene";
import { isPosterDeck, posterDimensionsLabel } from "../lib/poster";
import {
  isUserSlideLayoutCompatible,
  userSlideLayoutPreviewDeck,
} from "../lib/user-layouts";
import type { UserSlideLayout } from "../lib/user-layouts";
import "./SlideTemplateDialog.css";

const layoutCategories = [
  { id: "all", name: "All layouts" },
  { id: "scientific", name: "Scientific" },
  { id: "keynote", name: "Keynote-inspired" },
] as const;

export function SlideTemplateDialog({
  deck,
  onChoose,
  onClose,
  userLayouts = [],
  onChooseUserLayout,
  onEditLayout,
  onEditUserLayout,
  onManageUserLayouts,
}: {
  deck: Deck;
  onChoose: (id: DeckSlideLayoutId) => void;
  onClose: () => void;
  userLayouts?: UserSlideLayout[];
  onChooseUserLayout?: (id: string) => void;
  onEditLayout?: (id: DeckSlideLayoutId) => void;
  onEditUserLayout?: (id: string) => void;
  onManageUserLayouts?: () => void;
}) {
  const dialog = useRef<HTMLElement>(null);
  const grid = useRef<HTMLDivElement>(null);
  const [category, setCategory] =
    useState<(typeof layoutCategories)[number]["id"]>("all");
  const layouts = useMemo(
    () =>
      getDeckLayouts(deck)
        .filter((template) => template.id !== "blank")
        .map((template) => ({
          ...template,
          slide: createThemedSlide(template.id, deck),
        })),
    [deck],
  );
  const visibleLayouts = layouts.filter(
    (template) => category === "all" || template.category === category,
  );
  const dedicatedTheme = getDeckTheme(deck)?.id === "keynote-white";
  const poster = isPosterDeck(deck);
  const userPreviews = useMemo(
    () =>
      userLayouts.map((entry) => ({
        entry,
        preview: userSlideLayoutPreviewDeck(entry),
        compatible: isUserSlideLayoutCompatible(entry, deck),
      })),
    [userLayouts, deck.slideSize.width, deck.slideSize.height],
  );
  useEffect(() => {
    const previous = document.activeElement;
    dialog.current?.querySelector<HTMLButtonElement>(".template-card")?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
      if (event.key !== "Tab") return;
      const buttons = Array.from(
        dialog.current?.querySelectorAll<HTMLButtonElement>(
          "button:not(:disabled)",
        ) ?? [],
      );
      const first = buttons[0],
        last = buttons.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (previous instanceof HTMLElement && previous.isConnected)
        previous.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={dialog}
        className="template-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="template-dialog-title"
        aria-describedby="template-dialog-description"
        onClick={(event) => event.stopPropagation()}
      >
        <header>
          <div>
            <div className="template-heading-meta">
              <span className="library-eyebrow">
                {poster
                  ? "POSTER LAYOUTS"
                  : dedicatedTheme
                    ? "KEYNOTE WHITE LAYOUTS"
                    : "SLIDE LAYOUTS"}
              </span>
              <span className="template-count" aria-live="polite">
                {visibleLayouts.length +
                  (category === "all" ? userLayouts.length : 0)}{" "}
                layouts
              </span>
            </div>
            <h2 id="template-dialog-title">
              {poster ? "Choose a poster layout." : "Choose a slide layout."}
            </h2>
            <p id="template-dialog-description">
              {poster
                ? `${posterDimensionsLabel(deck)}. Two or three research columns.`
                : dedicatedTheme
                  ? "Coordinated white layouts with bold type and media placeholders."
                  : "Scientific and Keynote-inspired starters."}{" "}
              All objects are editable.
              {onEditLayout && " Customize a layout to save your own version."}
            </p>
          </div>
          <button
            className="icon-button"
            aria-label={
              poster ? "Close poster templates" : "Close slide templates"
            }
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </header>
        {!dedicatedTheme && !poster && (
          <div
            className="template-filters"
            role="group"
            aria-label="Slide layout category"
          >
            {layoutCategories.map((item) => (
              <button
                key={item.id}
                className="template-filter"
                aria-pressed={category === item.id}
                onClick={(event) => {
                  setCategory(item.id);
                  if (grid.current) grid.current.scrollTop = 0;
                  event.currentTarget.focus();
                }}
              >
                {item.name}
              </button>
            ))}
          </div>
        )}
        <div ref={grid} className="template-grid">
          {visibleLayouts.map((template) => (
            <div key={template.id} className="template-card-actions">
              <button
                type="button"
                className="template-card"
                aria-label={`Use ${template.name} layout`}
                onClick={() => onChoose(template.id)}
              >
                <span
                  className="template-thumbnail"
                  style={
                    poster
                      ? {
                          aspectRatio: `${deck.slideSize.width} / ${deck.slideSize.height}`,
                        }
                      : undefined
                  }
                >
                  <DeferredSlideScene deck={deck} slide={template.slide} />
                </span>
                <span className="template-card-label">
                  <span>
                    <strong>{template.name}</strong>
                    <small>{template.description}</small>
                  </span>
                  <ArrowRight size={16} />
                </span>
              </button>
              {onEditLayout && (
                <button
                  type="button"
                  className="template-edit-action"
                  aria-label={`Customize ${template.name} layout`}
                  onClick={() => onEditLayout(template.id)}
                >
                  <Pencil size={13} aria-hidden="true" /> Customize
                </button>
              )}
            </div>
          ))}
          {userLayouts.length > 0 && category === "all" && (
            <>
              <h3 style={{ gridColumn: "1 / -1", margin: 0 }}>Your layouts</h3>
              {userPreviews.map(({ entry, preview, compatible }) => {
                return (
                  <div key={entry.id} className="template-card-actions">
                    <button
                      type="button"
                      className="template-card"
                      disabled={!compatible || !onChooseUserLayout}
                      aria-label={`Use ${entry.name} user layout`}
                      title={
                        compatible
                          ? "Insert an independent editable copy"
                          : "This layout requires a document with matching page dimensions"
                      }
                      onClick={() => onChooseUserLayout?.(entry.id)}
                    >
                      <span
                        className="template-thumbnail"
                        style={{
                          aspectRatio: `${entry.slideSize.width}/${entry.slideSize.height}`,
                        }}
                      >
                        <DeferredSlideScene
                          deck={preview}
                          slide={preview.slides[0]}
                        />
                      </span>
                      <span className="template-card-label">
                        <span>
                          <strong>{entry.name}</strong>
                          <small>
                            {compatible
                              ? "Saved user layout"
                              : `${entry.slideSize.width} × ${entry.slideSize.height} · different page size`}
                          </small>
                        </span>
                        <ArrowRight size={16} />
                      </span>
                    </button>
                    {onEditUserLayout && (
                      <button
                        type="button"
                        className="template-edit-action"
                        disabled={!compatible}
                        aria-label={`Edit ${entry.name} user layout`}
                        onClick={() => onEditUserLayout(entry.id)}
                      >
                        <Pencil size={13} aria-hidden="true" /> Edit layout
                      </button>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </div>
        <footer className="template-footer">
          <span>
            {poster
              ? "Inserted after the current poster."
              : "Inserted after the current slide."}
          </span>
          <div className="template-footer-actions">
            {onManageUserLayouts && (
              <button className="button light" onClick={onManageUserLayouts}>
                Manage user layouts
              </button>
            )}
            {onEditLayout && (
              <button
                type="button"
                className="button light"
                aria-label={
                  poster ? "Customize blank poster" : "Customize blank slide"
                }
                onClick={() => onEditLayout("blank")}
              >
                <Pencil size={13} aria-hidden="true" /> Customize blank
              </button>
            )}
            <button className="button light" onClick={() => onChoose("blank")}>
              <FilePlus2 size={15} /> {poster ? "Blank poster" : "Blank slide"}
            </button>
          </div>
        </footer>
      </section>
    </div>
  );
}
