import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, PointerEvent } from "react";
import { Plus, Trash2, X } from "lucide-react";
import {
  FEYNMAN_HEIGHT,
  FEYNMAN_PRESETS,
  FEYNMAN_WIDTH,
  MAX_FEYNMAN_LABEL_LENGTH,
  MAX_FEYNMAN_LINES,
  MAX_FEYNMAN_VERTICES,
  MIN_FEYNMAN_LINE_LENGTH,
  createFeynmanPreset,
  renderFeynmanSvg,
} from "../lib/feynman-diagram";
import type {
  FeynmanDiagramDefinition,
  FeynmanLine,
  FeynmanLineKind,
  FeynmanPresetId,
  FeynmanVertex,
} from "../lib/feynman-diagram";
import "./FigureEditorDialog.css";
import "./FeynmanDiagramDialog.css";

const particleTypes: Record<FeynmanLineKind, string> = {
  fermion: "Fermion",
  photon: "Photon / W / Z",
  gluon: "Gluon",
  scalar: "Scalar",
  ghost: "Ghost",
};

const arrowMoves: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface PointDrag {
  vertex: FeynmanVertex;
  pointerId: number;
  startX: number;
  startY: number;
  unitsPerPixelX: number;
  unitsPerPixelY: number;
  target: HTMLButtonElement;
}

export function FeynmanDiagramDialog({
  initial,
  onApply,
  onClose,
}: {
  initial?: FeynmanDiagramDefinition;
  onApply: (
    definition: FeynmanDiagramDefinition,
    svg: string,
  ) => void | Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const controlsId = useId();
  const dialog = useRef<HTMLFormElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const presetInput = useRef<HTMLSelectElement>(null);
  const addVertexButton = useRef<HTMLButtonElement>(null);
  const addLineButton = useRef<HTMLButtonElement>(null);
  const drag = useRef<PointDrag | null>(null);
  const mounted = useRef(true);
  const applying = useRef(false);
  const nextId = useRef(1);
  const [draft, setDraft] = useState(
    () => initial ?? createFeynmanPreset("annihilation"),
  );
  const [preset, setPreset] = useState<FeynmanPresetId | "">(
    initial ? "" : "annihilation",
  );
  const [pointId, selectPoint] = useState(draft.vertices[0]?.id ?? "");
  const [lineId, selectLine] = useState(draft.lines[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const vertices = new Map(draft.vertices.map((vertex) => [vertex.id, vertex]));
  const point = vertices.get(pointId);
  const line = draft.lines.find((candidate) => candidate.id === lineId);
  const hasVisibleLine = draft.lines.some(({ from, to }) => {
    const start = vertices.get(from);
    const end = vertices.get(to);
    return (
      start &&
      end &&
      Math.hypot(end.x - start.x, end.y - start.y) >= MIN_FEYNMAN_LINE_LENGTH
    );
  });
  const pointLabels = new Map(
    draft.vertices.map((vertex, index) => [vertex.id, "Point " + (index + 1)]),
  );
  const preview = useMemo(() => {
    try {
      const svg = renderFeynmanSvg(draft);
      return {
        svg,
        src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
      };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Check the Feynman diagram settings.",
      };
    }
  }, [draft]);
  const canApply = Boolean(preview.svg && hasVisibleLine);
  const validation =
    preview.error ??
    (hasVisibleLine
      ? ""
      : draft.lines.length === 0
        ? "Connect two points with a particle line to insert the diagram."
        : "Separate the connected points to make a particle line visible.");

  useEffect(() => {
    mounted.current = true;
    const opener = document.activeElement;
    return () => {
      mounted.current = false;
      if (opener instanceof HTMLElement && opener.isConnected)
        opener.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => {
    (busy ? dialog.current : presetInput.current)?.focus({
      preventScroll: true,
    });
  }, [busy]);

  function loadPreset() {
    if (!preset) return;
    const definition = createFeynmanPreset(preset);
    setDraft({ ...definition, ink: draft.ink });
    selectPoint(definition.vertices[0]?.id ?? "");
    selectLine(definition.lines[0]?.id ?? "");
    setError("");
  }

  function addPoint(dot: boolean) {
    const used = new Set(draft.vertices.map((vertex) => vertex.id));
    let id = "point-" + nextId.current++;
    while (used.has(id)) id = "point-" + nextId.current++;

    // Prefer a clear position that the user can grab directly after adding it.
    const vacancies = Array.from({ length: 40 }, (_, index) => ({
      x: 100 + (index % 8) * 100,
      y: 70 + Math.floor(index / 8) * 100,
    }));
    const position = vacancies.find(({ x, y }) =>
      draft.vertices.every(
        (vertex) => Math.hypot(vertex.x - x, vertex.y - y) >= 44,
      ),
    ) ?? { x: FEYNMAN_WIDTH / 2, y: FEYNMAN_HEIGHT / 2 };
    setDraft({
      ...draft,
      vertices: [...draft.vertices, { id, ...position, dot }],
    });
    selectPoint(id);
    setError("");
  }

  function removePoint(id: string) {
    const vertices = draft.vertices.filter((vertex) => vertex.id !== id);
    const lines = draft.lines.filter(
      (candidate) => candidate.from !== id && candidate.to !== id,
    );
    setDraft({ ...draft, vertices, lines });
    selectPoint(vertices[0]?.id ?? "");
    if (!lines.some((candidate) => candidate.id === lineId))
      selectLine(lines[0]?.id ?? "");
    if (vertices.length === 0) addVertexButton.current?.focus();
    setError("");
  }

  function updatePoint(
    id: string,
    changes: Partial<Omit<FeynmanVertex, "id">>,
  ) {
    setDraft((current) => ({
      ...current,
      vertices: current.vertices.map((vertex) =>
        vertex.id === id ? { ...vertex, ...changes } : vertex,
      ),
    }));
    setError("");
  }

  function movePoint(id: string, x: number, y: number) {
    updatePoint(id, {
      x: Math.max(0, Math.min(Math.round(x * 10) / 10, FEYNMAN_WIDTH)),
      y: Math.max(0, Math.min(Math.round(y * 10) / 10, FEYNMAN_HEIGHT)),
    });
  }

  function startDrag(
    event: PointerEvent<HTMLButtonElement>,
    vertex: FeynmanVertex,
  ) {
    const frame = canvas.current?.getBoundingClientRect();
    if (
      event.button !== 0 ||
      drag.current ||
      applying.current ||
      !frame?.width ||
      !frame.height
    )
      return;
    event.preventDefault();
    selectPoint(vertex.id);
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      vertex,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      unitsPerPixelX: FEYNMAN_WIDTH / frame.width,
      unitsPerPixelY: FEYNMAN_HEIGHT / frame.height,
      target: event.currentTarget,
    };
  }

  function dragPoint(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const { vertex, startX, startY, unitsPerPixelX, unitsPerPixelY } = active;
    movePoint(
      vertex.id,
      vertex.x + (event.clientX - startX) * unitsPerPixelX,
      vertex.y + (event.clientY - startY) * unitsPerPixelY,
    );
  }

  function endDrag(cancelled: boolean) {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    const { vertex, target, pointerId } = active;
    if (cancelled) updatePoint(vertex.id, { x: vertex.x, y: vertex.y });
    if (target.hasPointerCapture?.(pointerId))
      target.releasePointerCapture(pointerId);
  }

  function finishDrag(
    event: PointerEvent<HTMLButtonElement>,
    cancelled: boolean,
  ) {
    if (drag.current?.pointerId !== event.pointerId) return;
    if (!cancelled) dragPoint(event);
    endDrag(cancelled);
  }

  function nudge(
    event: KeyboardEvent<HTMLButtonElement>,
    vertex: FeynmanVertex,
  ) {
    const vector = arrowMoves[event.key];
    if (
      !vector ||
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      drag.current ||
      event.nativeEvent.isComposing
    )
      return;
    event.preventDefault();
    selectPoint(vertex.id);
    const step = event.shiftKey ? 12 : 2;
    movePoint(
      vertex.id,
      vertex.x + vector[0] * step,
      vertex.y + vector[1] * step,
    );
  }

  function addLine() {
    const start = point ?? draft.vertices[0];
    const end = draft.vertices.find((vertex) => vertex.id !== start?.id);
    if (!start || !end) return;
    const used = new Set(draft.lines.map((candidate) => candidate.id));
    let id = "line-" + nextId.current++;
    while (used.has(id)) id = "line-" + nextId.current++;
    setDraft({
      ...draft,
      lines: [
        ...draft.lines,
        {
          id,
          from: start.id,
          to: end.id,
          kind: "fermion",
          arrow: "forward",
          label: "",
          momentum: "",
          bend: 0,
        },
      ],
    });
    selectLine(id);
    setError("");
  }

  function updateLine(id: string, changes: Partial<Omit<FeynmanLine, "id">>) {
    setDraft((current) => ({
      ...current,
      lines: current.lines.map((candidate) =>
        candidate.id === id ? { ...candidate, ...changes } : candidate,
      ),
    }));
    setError("");
  }

  function removeLine(id: string) {
    const lines = draft.lines.filter((candidate) => candidate.id !== id);
    setDraft({ ...draft, lines });
    selectLine(lines[0]?.id ?? "");
    if (lines.length === 0) addLineButton.current?.focus();
    setError("");
  }

  async function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canApply || !preview.svg || applying.current || drag.current) return;
    applying.current = true;
    setBusy(true);
    setError("");
    try {
      await onApply(draft, preview.svg);
    } catch (error) {
      if (mounted.current)
        setError(
          error instanceof Error
            ? error.message
            : "The Feynman diagram could not be applied.",
        );
    } finally {
      applying.current = false;
      if (mounted.current) setBusy(false);
    }
  }

  function close() {
    if (!applying.current) onClose();
  }

  function handleKey(event: KeyboardEvent<HTMLFormElement>) {
    event.stopPropagation();
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.keyCode === 229
    )
      return;
    if (event.key === "Escape") {
      event.preventDefault();
      if (event.repeat) return;
      if (drag.current) endDrag(true);
      else close();
    } else if (event.key === "Tab") {
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "button:enabled, input:enabled, select:enabled",
      );
      const first = controls?.[0];
      const last = controls?.[controls.length - 1];
      if (
        !first ||
        document.activeElement === dialog.current ||
        document.activeElement === (event.shiftKey ? first : last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  }

  return (
    <div className="modal-backdrop">
      <form
        ref={dialog}
        className="figure-editor-dialog feynman-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy}
        tabIndex={-1}
        onSubmit={apply}
        onKeyDown={handleKey}
      >
        <header>
          <h2 id={titleId}>
            {initial ? "Edit Feynman diagram" : "Insert Feynman diagram"}
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close Feynman diagram dialog"
            disabled={busy}
            onClick={close}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="figure-editor-main">
          <fieldset className="figure-editor-fields" disabled={busy}>
            <div className="feynman-preset">
              <label>
                Preset
                <select
                  ref={presetInput}
                  value={preset}
                  onChange={(event) =>
                    setPreset(event.target.value as FeynmanPresetId | "")
                  }
                >
                  <option value="">Choose a preset</option>
                  {FEYNMAN_PRESETS.map(({ id, label }) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button light"
                disabled={!preset}
                onClick={loadPreset}
              >
                Load preset
              </button>
            </div>
            <label className="feynman-ink">
              Ink
              <select
                value={draft.ink ?? "dark"}
                onChange={(event) => {
                  const ink = event.target
                    .value as FeynmanDiagramDefinition["ink"];
                  setDraft((current) => ({ ...current, ink }));
                  setError("");
                }}
              >
                <option value="dark">Dark</option>
                <option value="light">Light</option>
              </select>
            </label>
            <section className="feynman-settings">
              <h3>Vertices and endpoints</h3>
              <div className="feynman-actions">
                <button
                  type="button"
                  className="button light"
                  disabled={draft.vertices.length >= MAX_FEYNMAN_VERTICES}
                  onClick={() => addPoint(false)}
                >
                  <Plus size={14} aria-hidden="true" /> Add endpoint
                </button>
                <button
                  ref={addVertexButton}
                  type="button"
                  className="button light"
                  disabled={draft.vertices.length >= MAX_FEYNMAN_VERTICES}
                  onClick={() => addPoint(true)}
                >
                  <Plus size={14} aria-hidden="true" /> Add vertex
                </button>
              </div>
              {point && (
                <div className="feynman-point-fields">
                  <label>
                    Selected point
                    <select
                      value={point.id}
                      onChange={(event) => selectPoint(event.target.value)}
                    >
                      {draft.vertices.map((vertex) => (
                        <option key={vertex.id} value={vertex.id}>
                          {pointLabels.get(vertex.id)}
                          {vertex.dot ? " · vertex" : " · endpoint"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label="Remove selected point"
                    title="Remove this point and its lines"
                    onClick={() => removePoint(point.id)}
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                  <label className="feynman-checkbox">
                    <input
                      type="checkbox"
                      checked={point.dot}
                      onChange={(event) =>
                        updatePoint(point.id, { dot: event.target.checked })
                      }
                    />
                    Show vertex dot
                  </label>
                </div>
              )}
            </section>
            <section className="feynman-settings">
              <h3>Particle lines</h3>
              <div className="feynman-actions">
                <button
                  ref={addLineButton}
                  type="button"
                  className="button light"
                  disabled={
                    draft.vertices.length < 2 ||
                    draft.lines.length >= MAX_FEYNMAN_LINES
                  }
                  onClick={addLine}
                >
                  <Plus size={14} aria-hidden="true" /> Add particle line
                </button>
              </div>
              {line && (
                <>
                  <div className="feynman-point-fields">
                    <label>
                      Selected particle line
                      <select
                        value={line.id}
                        onChange={(event) => selectLine(event.target.value)}
                      >
                        {draft.lines.map((candidate, index) => (
                          <option key={candidate.id} value={candidate.id}>
                            {index + 1}. {pointLabels.get(candidate.from)} →{" "}
                            {pointLabels.get(candidate.to)}
                            {candidate.label ? " · " + candidate.label : ""}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Remove selected particle line"
                      title="Remove this particle line"
                      onClick={() => removeLine(line.id)}
                    >
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                  <div className="feynman-line-fields">
                    <label>
                      From point
                      <select
                        value={line.from}
                        onChange={(event) =>
                          updateLine(line.id, { from: event.target.value })
                        }
                      >
                        {draft.vertices.map((vertex) => (
                          <option
                            key={vertex.id}
                            value={vertex.id}
                            disabled={vertex.id === line.to}
                          >
                            {pointLabels.get(vertex.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      To point
                      <select
                        value={line.to}
                        onChange={(event) =>
                          updateLine(line.id, { to: event.target.value })
                        }
                      >
                        {draft.vertices.map((vertex) => (
                          <option
                            key={vertex.id}
                            value={vertex.id}
                            disabled={vertex.id === line.from}
                          >
                            {pointLabels.get(vertex.id)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Particle type
                      <select
                        value={line.kind}
                        onChange={(event) =>
                          updateLine(line.id, {
                            kind: event.target.value as FeynmanLineKind,
                          })
                        }
                      >
                        {Object.entries(particleTypes).map(([kind, label]) => (
                          <option key={kind} value={kind}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label>
                      Arrow direction
                      <select
                        value={line.arrow}
                        onChange={(event) =>
                          updateLine(line.id, {
                            arrow: event.target.value as FeynmanLine["arrow"],
                          })
                        }
                      >
                        <option value="none">No arrow</option>
                        <option value="forward">From start to end</option>
                        <option value="reverse">From end to start</option>
                      </select>
                    </label>
                    <label>
                      Particle label
                      <input
                        type="text"
                        value={line.label}
                        placeholder="e.g. e⁻ or γ"
                        maxLength={MAX_FEYNMAN_LABEL_LENGTH}
                        onChange={(event) =>
                          updateLine(line.id, { label: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Momentum label
                      <input
                        type="text"
                        value={line.momentum}
                        placeholder="e.g. p₁ or k"
                        maxLength={MAX_FEYNMAN_LABEL_LENGTH}
                        onChange={(event) =>
                          updateLine(line.id, { momentum: event.target.value })
                        }
                      />
                    </label>
                    <label className="feynman-bend">
                      <span>
                        Line bend{" "}
                        <output aria-hidden="true">{line.bend}</output>
                      </span>
                      <input
                        type="range"
                        aria-label="Line bend"
                        min="-160"
                        max="160"
                        step="1"
                        value={line.bend}
                        onChange={(event) =>
                          updateLine(line.id, {
                            bend: event.target.valueAsNumber,
                          })
                        }
                      />
                    </label>
                    <label>
                      Momentum arrow
                      <select
                        value={line.momentumArrow ?? "none"}
                        onChange={(event) =>
                          updateLine(line.id, {
                            momentumArrow: event.target
                              .value as FeynmanLine["momentumArrow"],
                          })
                        }
                      >
                        <option value="none">No arrow</option>
                        <option value="forward">From → to</option>
                        <option value="reverse">To → from</option>
                      </select>
                    </label>
                  </div>
                </>
              )}
            </section>
          </fieldset>
          <figure className="figure-editor-preview">
            <figcaption>Preview</figcaption>
            <div
              className="feynman-canvas"
              data-ink={draft.ink ?? "dark"}
              ref={canvas}
              role="group"
              aria-label="Feynman diagram layout"
              aria-describedby={controlsId}
            >
              {preview.src && (
                <img
                  src={preview.src}
                  alt="Feynman diagram preview"
                  draggable={false}
                />
              )}
              {draft.vertices.map((vertex, index) => (
                <button
                  key={vertex.id}
                  type="button"
                  className="feynman-point-handle"
                  aria-label={pointLabels.get(vertex.id) + " on canvas"}
                  aria-pressed={vertex.id === pointId}
                  disabled={busy}
                  style={{
                    left: (vertex.x / FEYNMAN_WIDTH) * 100 + "%",
                    top: (vertex.y / FEYNMAN_HEIGHT) * 100 + "%",
                  }}
                  onClick={() => selectPoint(vertex.id)}
                  onPointerDown={(event) => startDrag(event, vertex)}
                  onPointerMove={dragPoint}
                  onPointerUp={(event) => finishDrag(event, false)}
                  onPointerCancel={(event) => finishDrag(event, true)}
                  onLostPointerCapture={(event) => finishDrag(event, true)}
                  onKeyDown={(event) => nudge(event, vertex)}
                >
                  <span aria-hidden="true">{index + 1}</span>
                </button>
              ))}
            </div>
            <div id={controlsId} className="feynman-preview-help">
              Drag a point or use the arrow keys when it has focus. Hold Shift
              for larger steps.
            </div>
            {validation && (
              <p role="status" className="figure-editor-error">
                {validation}
              </p>
            )}
          </figure>
        </div>
        <footer>
          {error && (
            <p role="alert" className="figure-editor-error">
              {error}
            </p>
          )}
          <div className="figure-editor-actions">
            <button
              type="button"
              className="button light"
              disabled={busy}
              onClick={close}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button primary"
              disabled={busy || !canApply}
            >
              {busy
                ? "Applying…"
                : initial
                  ? "Apply Feynman diagram changes"
                  : "Insert Feynman diagram"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
