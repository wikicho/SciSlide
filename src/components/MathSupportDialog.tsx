import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, Sigma, X } from "lucide-react";
import { renderEquation, SUPPORTED_MATH_PACKAGES } from "../lib/equations";
import type { EquationFontId } from "../lib/equations";

export function MathSupportDialog({
  font,
  onClose,
  onUse,
}: {
  font: EquationFontId;
  onClose: () => void;
  onUse: (source: string) => void;
}) {
  const [id, setId] = useState("amsfonts");
  const selected =
    SUPPORTED_MATH_PACKAGES.find((p) => p.id === id) ??
    SUPPORTED_MATH_PACKAGES[0];
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [fallbackCount, setFallbackCount] = useState(0);
  const dialogRef = useRef<HTMLElement>(null);
  useEffect(() => {
    let live = true;
    setPreview("");
    setError("");
    setFallbackCount(0);
    renderEquation(selected.example, font, 42, "#17263c")
      .then((r) => {
        if (live) {
          setPreview(r.svg);
          setFallbackCount(r.fallbackGlyphs?.length ?? 0);
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [selected.example, font]);
  useEffect(() => {
    const previous = document.activeElement;
    dialogRef.current?.querySelector<HTMLButtonElement>("button")?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
      if (e.key === "Tab") {
        const buttons = Array.from(
          dialogRef.current?.querySelectorAll<HTMLButtonElement>(
            "button:not(:disabled)",
          ) ?? [],
        );
        const first = buttons[0],
          last = buttons.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      window.removeEventListener("keydown", key);
      if (previous instanceof HTMLElement) previous.focus();
    };
  }, [onClose]);
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <section
        ref={dialogRef}
        className="math-library"
        role="dialog"
        aria-modal="true"
        aria-labelledby="math-library-title"
        onClick={(e) => e.stopPropagation()}
      >
        <header>
          <div>
            <span className="library-eyebrow">SCIENTIFIC MATHEMATICS</span>
            <h2 id="math-library-title">Math package library</h2>
            <p>Choose an example to edit, from AMS notation to physics equations.</p>
          </div>
          <button
            className="icon-button"
            title="Close math library"
            aria-label="Close math library"
            onClick={onClose}
          >
            <X size={19} />
          </button>
        </header>
        <div className="library-body">
          <nav aria-label="Math packages">
            {SUPPORTED_MATH_PACKAGES.map((p) => (
              <button
                key={p.id}
                className={p.id === selected.id ? "selected" : ""}
                onClick={() => setId(p.id)}
              >
                <span>
                  {p.label}
                  <small>
                    {p.enabledByDefault ? "Included" : "Enable per equation"}
                  </small>
                </span>
                <ChevronRight size={14} />
              </button>
            ))}
          </nav>
          <div className="library-detail">
            <div className="library-package-heading">
              <span className="object-type-icon">
                <Sigma size={22} />
              </span>
              <div>
                <h3>{selected.label}</h3>
                <span>
                  {selected.enabledByDefault ? (
                    <>
                      <Check size={12} /> Built in
                    </>
                  ) : (
                    "Enable per equation"
                  )}
                </span>
              </div>
            </div>
            <p>{selected.description}</p>
            <div
              className="library-preview"
              aria-label="Package example preview"
            >
              {error ? (
                <span className="library-error">{error}</span>
              ) : preview ? (
                <div dangerouslySetInnerHTML={{ __html: preview }} />
              ) : (
                <span>Typesetting…</span>
              )}
            </div>
            {fallbackCount > 0 && (
              <p className="math-fallback-note">
                Some symbols use STIX Two vector glyphs.
              </p>
            )}
            <div className="section-label">LATEX EXAMPLE</div>
            <pre>{selected.example}</pre>
            {!selected.enabledByDefault && (
              <p className="library-note">
                The package declaration applies to this equation.
              </p>
            )}
            <button
              className="button primary"
              disabled={!!error || !preview}
              onClick={() => {
                onUse(selected.example);
                onClose();
              }}
            >
              Use this example <ChevronRight size={14} />
            </button>
            <p className="field-hint">
              The example fills the source field. Select Apply equation to update
              the slide.
            </p>
          </div>
        </div>
        <footer>
          <code>\usepackage&#123;amsmath,amsfonts,amssymb&#125;</code>
          <span>
            Supported packages are bundled. Enter equation source with the bundled
            packages.
          </span>
        </footer>
      </section>
    </div>
  );
}
