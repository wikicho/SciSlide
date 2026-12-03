import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent, PointerEvent } from "react";
import { ChevronDown, ChevronUp, Plus, Trash2, X } from "lucide-react";
import {
  DIAGRAM_HEIGHT,
  DIAGRAM_WIDTH,
  layoutDiagramNodes,
  MAX_DIAGRAM_LABEL_LENGTH,
  MAX_DIAGRAM_NODES,
  MIN_DIAGRAM_NODES,
  renderDiagramSvg,
} from "../lib/diagram";
import type { DiagramDefinition } from "../lib/diagram";
import "./FigureEditorDialog.css";
import "./DiagramDialog.css";

type DiagramNode = ReturnType<typeof layoutDiagramNodes>[number];
type Position = Pick<DiagramNode, "x" | "y">;

const newDiagram: DiagramDefinition = {
  kind: "process",
  labels: ["Step 1", "Step 2", "Step 3"],
};

const arrowMoves: Partial<Record<string, [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};

interface NodeDrag {
  index: number;
  pointerId: number;
  start: Position;
  node: DiagramNode;
  unitsPerPixelX: number;
  unitsPerPixelY: number;
  oldPositions: DiagramDefinition["positions"];
  target: HTMLButtonElement;
}

export function DiagramDialog({
  initial,
  onApply,
  onClose,
}: {
  initial?: DiagramDefinition;
  onApply: (definition: DiagramDefinition) => void | Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const controlsId = useId();
  const dialog = useRef<HTMLFormElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const typeField = useRef<HTMLSelectElement>(null);
  const labelFields = useRef<(HTMLInputElement | null)[]>([]);
  const focusNext = useRef<number | null>(null);
  const drag = useRef<NodeDrag | null>(null);
  const mounted = useRef(true);
  const applying = useRef(false);
  const [draft, setDraft] = useState(initial ?? newDiagram);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const missingLabel = draft.labels.some((label) => !label.trim());

  const preview = useMemo(() => {
    const definition: DiagramDefinition = {
      ...draft,
      labels: draft.labels.map(
        (label, index) => label.trim() || `Node ${index + 1}`,
      ),
    };
    try {
      const svg = renderDiagramSvg(definition);
      return {
        definition,
        nodes: layoutDiagramNodes(definition),
        src: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      };
    } catch (error) {
      return {
        error:
          error instanceof Error
            ? error.message
            : "Check the diagram settings.",
      };
    }
  }, [draft]);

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
    (busy ? dialog.current : typeField.current)?.focus({ preventScroll: true });
  }, [busy]);
  useEffect(() => {
    if (focusNext.current === null) return;
    labelFields.current[focusNext.current]?.focus();
    focusNext.current = null;
  }, [draft.labels]);

  function update(fields: Partial<DiagramDefinition>) {
    endDrag();
    setDraft((current) => ({ ...current, ...fields }));
    setError("");
  }

  function changeLabels(labels: string[], nextFocus: number) {
    focusNext.current = nextFocus;
    update({ labels, positions: undefined });
  }

  function reorder(from: number, to: number) {
    if (to < 0 || to >= draft.labels.length) return;
    const reordered = [...draft.labels];
    [reordered[from], reordered[to]] = [reordered[to], reordered[from]];
    changeLabels(reordered, to);
  }

  function moveNode(
    index: number,
    node: DiagramNode,
    destination: (current: Position) => Position,
  ) {
    const nodes = preview.nodes;
    if (!nodes) return;
    const limit = (value: number, max: number) =>
      Math.max(0, Math.min(max, value));
    setDraft((current) => {
      const positions =
        current.positions ?? nodes.map(({ x, y }) => ({ x, y }));
      const previous = positions[index];
      if (!previous) return current;
      const next = destination(previous);
      const position = {
        x: limit(next.x, DIAGRAM_WIDTH - node.width),
        y: limit(next.y, DIAGRAM_HEIGHT - node.height),
      };
      if (previous.x === position.x && previous.y === position.y)
        return current;
      return {
        ...current,
        positions: positions.map((value, i) =>
          i === index ? position : value,
        ),
      };
    });
    setError("");
  }

  function startDrag(
    event: PointerEvent<HTMLButtonElement>,
    index: number,
    node: DiagramNode,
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
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      index,
      pointerId: event.pointerId,
      start: { x: event.clientX, y: event.clientY },
      node,
      unitsPerPixelX: DIAGRAM_WIDTH / frame.width,
      unitsPerPixelY: DIAGRAM_HEIGHT / frame.height,
      oldPositions: draft.positions,
      target: event.currentTarget,
    };
  }

  function dragNode(event: PointerEvent<HTMLButtonElement>) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    const { node, index, start, unitsPerPixelX, unitsPerPixelY } = active;
    const destination = {
      x: node.x + (event.clientX - start.x) * unitsPerPixelX,
      y: node.y + (event.clientY - start.y) * unitsPerPixelY,
    };
    moveNode(index, node, () => destination);
  }

  function endDrag() {
    const active = drag.current;
    if (!active) return;
    drag.current = null;
    if (active.target.hasPointerCapture?.(active.pointerId))
      active.target.releasePointerCapture(active.pointerId);
  }

  function finishDrag(
    event: PointerEvent<HTMLButtonElement>,
    cancelled: boolean,
  ) {
    const active = drag.current;
    if (!active || active.pointerId !== event.pointerId) return;
    if (
      cancelled ||
      (event.clientX === active.start.x && event.clientY === active.start.y)
    ) {
      update({ positions: active.oldPositions });
    } else {
      dragNode(event);
      endDrag();
    }
  }

  function nudge(
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
    node: DiagramNode,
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
    const step = event.shiftKey ? 12 : 2;
    moveNode(index, node, ({ x, y }) => ({
      x: x + vector[0] * step,
      y: y + vector[1] * step,
    }));
  }

  async function apply(event: FormEvent) {
    event.preventDefault();
    if (!preview.definition || missingLabel || applying.current || drag.current)
      return;
    applying.current = true;
    setBusy(true);
    setError("");
    try {
      await onApply(preview.definition);
    } catch (error) {
      if (mounted.current)
        setError(
          error instanceof Error
            ? error.message
            : "The diagram could not be applied.",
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
      if (drag.current) update({ positions: drag.current.oldPositions });
      else close();
    } else if (event.key === "Tab") {
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled), select:not(:disabled)",
      );
      const first = controls?.[0];
      const last = controls?.[controls.length - 1];
      if (
        !first ||
        (event.shiftKey
          ? document.activeElement === first
          : document.activeElement === last)
      ) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  }

  const validation = missingLabel
    ? "Enter a label for each node."
    : preview.error;
  return (
    <div className="modal-backdrop">
      <form
        ref={dialog}
        className="figure-editor-dialog diagram-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy}
        tabIndex={-1}
        onSubmit={apply}
        onKeyDown={handleKey}
      >
        <header>
          <h2 id={titleId}>{initial ? "Edit diagram" : "Insert diagram"}</h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close diagram dialog"
            disabled={busy}
            onClick={close}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="figure-editor-main">
          <fieldset
            className="figure-editor-fields"
            aria-label="Diagram settings"
            disabled={busy}
          >
            <label>
              Diagram type
              <select
                ref={typeField}
                value={draft.kind}
                onChange={(event) =>
                  update({
                    kind: event.target.value as DiagramDefinition["kind"],
                    positions: undefined,
                  })
                }
              >
                <option value="process">Process</option>
                <option value="hierarchy">Hierarchy</option>
                <option value="cycle">Cycle</option>
              </select>
            </label>
            <ol className="diagram-labels">
              {draft.labels.map((label, index) => (
                <li key={index}>
                  <label>
                    {`Node ${index + 1}`}
                    <input
                      ref={(element) => {
                        labelFields.current[index] = element;
                      }}
                      type="text"
                      aria-label={`Node ${index + 1} label`}
                      aria-invalid={!label.trim()}
                      maxLength={MAX_DIAGRAM_LABEL_LENGTH}
                      value={label}
                      onChange={(event) =>
                        update({
                          labels: draft.labels.map((value, i) =>
                            i === index ? event.target.value : value,
                          ),
                        })
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Move node ${index + 1} up`}
                    title="Move up"
                    disabled={index === 0}
                    onClick={() => reorder(index, index - 1)}
                  >
                    <ChevronUp size={17} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Move node ${index + 1} down`}
                    title="Move down"
                    disabled={index === draft.labels.length - 1}
                    onClick={() => reorder(index, index + 1)}
                  >
                    <ChevronDown size={17} aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove node ${index + 1}`}
                    title="Remove node"
                    disabled={draft.labels.length <= MIN_DIAGRAM_NODES}
                    onClick={() =>
                      changeLabels(
                        draft.labels.filter((_, i) => i !== index),
                        Math.min(index, draft.labels.length - 2),
                      )
                    }
                  >
                    <Trash2 size={15} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ol>
            <button
              type="button"
              className="button light"
              disabled={draft.labels.length >= MAX_DIAGRAM_NODES}
              onClick={() =>
                changeLabels(
                  [...draft.labels, `Node ${draft.labels.length + 1}`],
                  draft.labels.length,
                )
              }
            >
              <Plus size={15} aria-hidden="true" /> Add node
            </button>
          </fieldset>
          <figure className="figure-editor-preview">
            <figcaption className="diagram-preview-header">
              <span>Preview</span>
              <button
                type="button"
                className="button light"
                disabled={busy || !draft.positions}
                onClick={() => update({ positions: undefined })}
              >
                Reset layout
              </button>
            </figcaption>
            {preview.src && (
              <div
                className="diagram-canvas"
                ref={canvas}
                role="group"
                aria-label="Diagram layout"
                aria-describedby={controlsId}
              >
                <img
                  src={preview.src}
                  alt="Diagram preview"
                  draggable={false}
                />
                {preview.nodes.map((node, index) => (
                  <button
                    key={index}
                    type="button"
                    className="diagram-node-handle"
                    aria-label={`Move node ${index + 1} on canvas`}
                    disabled={busy}
                    style={{
                      left: `${(node.x / DIAGRAM_WIDTH) * 100}%`,
                      top: `${(node.y / DIAGRAM_HEIGHT) * 100}%`,
                      width: `${(node.width / DIAGRAM_WIDTH) * 100}%`,
                      height: `${(node.height / DIAGRAM_HEIGHT) * 100}%`,
                    }}
                    onPointerDown={(event) => startDrag(event, index, node)}
                    onPointerMove={dragNode}
                    onPointerUp={(event) => finishDrag(event, false)}
                    onPointerCancel={(event) => finishDrag(event, true)}
                    onLostPointerCapture={(event) => finishDrag(event, true)}
                    onKeyDown={(event) => nudge(event, index, node)}
                  />
                ))}
              </div>
            )}
            <div id={controlsId} className="diagram-preview-help">
              Drag boxes to position them. Use arrow keys to move a focused box.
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
              disabled={busy || missingLabel || !preview.definition}
            >
              {busy
                ? "Applying…"
                : initial
                  ? "Apply diagram changes"
                  : "Insert diagram"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
