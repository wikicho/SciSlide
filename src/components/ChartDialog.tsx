import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { FormEvent, KeyboardEvent } from "react";
import { Upload, X } from "lucide-react";
import {
  CHART_SERIES_COLORS,
  getChartSeries,
  MAX_CHART_SERIES,
  MAX_CHART_SERIES_NAME_LENGTH,
  MAX_CHART_SOURCE_LENGTH,
  readChartTable,
  renderChartSvg,
} from "../lib/scientific-chart";
import type {
  ScientificChart,
  ScientificChartSeries,
} from "../lib/scientific-chart";
import "./FigureEditorDialog.css";
import "./ChartDialog.css";

const defaultChart: ScientificChart = {
  kind: "scatter",
  source: "",
  xColumn: 0,
  yColumn: 1,
  errorColumn: null,
  xLabel: "",
  yLabel: "",
  xScale: "linear",
  yScale: "linear",
};

function failureMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export function ChartDialog({
  initial,
  onApply,
  onClose,
}: {
  initial?: ScientificChart;
  onApply: (chart: ScientificChart) => void | Promise<void>;
  onClose: () => void;
}) {
  const titleId = useId();
  const dialog = useRef<HTMLFormElement>(null);
  const sourceInput = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);
  const running = useRef(false);
  const [draft, setDraft] = useState(initial ?? defaultChart);
  const [pending, setPending] = useState<"file" | "apply" | null>(null);
  const [error, setError] = useState("");

  const table = useMemo(() => {
    if (!draft.source.trim()) return null;
    try {
      return { headers: readChartTable(draft.source).headers };
    } catch (error) {
      return { error: failureMessage(error, "Check the data format.") };
    }
  }, [draft.source]);
  const headers = table?.headers;
  const preview = useMemo(() => {
    if (!headers) return null;
    const fittedSeries = getChartSeries(draft).map((entry) => ({
      ...entry,
      yColumn: headers[entry.yColumn] === undefined ? 1 : entry.yColumn,
      errorColumn:
        entry.errorColumn !== null && headers[entry.errorColumn] !== undefined
          ? entry.errorColumn
          : null,
    }));
    const first = fittedSeries[0];
    const { series: _, ...base } = draft;
    const styledSeries =
      fittedSeries.length > 1 ||
      first.name.trim() ||
      first.color !== CHART_SERIES_COLORS[0];
    const chart: ScientificChart = {
      ...base,
      xColumn: headers[draft.xColumn] === undefined ? 0 : draft.xColumn,
      kind: first.kind,
      yColumn: first.yColumn,
      errorColumn: first.errorColumn,
      ...(styledSeries ? { series: fittedSeries } : {}),
    };
    try {
      const svg = renderChartSvg(chart);
      return {
        chart,
        dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`,
      };
    } catch (error) {
      return {
        chart,
        error: failureMessage(error, "Check the chart settings."),
      };
    }
  }, [draft, headers]);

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
    (pending ? dialog.current : sourceInput.current)?.focus({
      preventScroll: true,
    });
  }, [pending]);

  function update(fields: Partial<ScientificChart>) {
    setDraft((current) => ({ ...current, ...fields }));
    setError("");
  }

  function updateSeries(index: number, fields: Partial<ScientificChartSeries>) {
    setDraft((current) => ({
      ...current,
      series: getChartSeries(current).map((entry, position) =>
        position === index ? { ...entry, ...fields } : entry,
      ),
    }));
    setError("");
  }

  function appendSeries() {
    if (!headers || !preview) return;
    const existing = getChartSeries(preview.chart);
    if (existing.length >= MAX_CHART_SERIES) return;
    const x = preview.chart.xColumn;
    const unused = headers.findIndex(
      (_, index) =>
        index !== x &&
        existing.every(
          ({ yColumn, errorColumn }) =>
            index !== yColumn && index !== errorColumn,
        ),
    );
    const color =
      CHART_SERIES_COLORS.find((candidate) =>
        existing.every((entry) => entry.color !== candidate),
      ) ?? CHART_SERIES_COLORS[existing.length];
    update({
      series: [
        ...existing,
        {
          name: "",
          color,
          kind: "scatter",
          yColumn: unused === -1 ? existing[0].yColumn : unused,
          errorColumn: null,
        },
      ],
    });
  }

  async function run(kind: "file" | "apply", action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setPending(kind);
    setError("");
    try {
      await action();
    } catch (error) {
      if (mounted.current)
        setError(
          failureMessage(
            error,
            kind === "file"
              ? "The data file could not be read."
              : "The chart could not be applied.",
          ),
        );
    } finally {
      running.current = false;
      if (mounted.current) setPending(null);
    }
  }

  function openFile(file: File) {
    void run("file", async () => {
      const limit = MAX_CHART_SOURCE_LENGTH;
      const tooLarge = `Use a CSV or TSV file with at most ${limit.toLocaleString()} characters.`;
      // Allow for multi-byte UTF-8 while avoiding work on an oversized file.
      if (file.size > limit * 4 + 3) throw new Error(tooLarge);
      const source = await file.text();
      if (source.length > limit) throw new Error(tooLarge);
      if (mounted.current) update({ source });
    });
  }

  function apply(event: FormEvent) {
    event.preventDefault();
    if (!preview?.dataUrl) return;
    void run("apply", async () => onApply(preview.chart));
  }

  function close() {
    if (!running.current) onClose();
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
      if (!event.repeat) close();
    } else if (event.key === "Tab") {
      const controls = dialog.current?.querySelectorAll<HTMLElement>(
        "button:not(:disabled), input:not(:disabled):not([hidden]), select:not(:disabled), textarea:not(:disabled)",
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

  const columns = headers?.map((header, index) => (
    <option key={index} value={index}>
      {headers.indexOf(header) === headers.lastIndexOf(header)
        ? header
        : `${header} (column ${index + 1})`}
    </option>
  ));
  const series = getChartSeries(preview?.chart ?? draft);
  const validation = table?.error || preview?.error;
  return (
    <div className="modal-backdrop">
      <form
        ref={dialog}
        className="figure-editor-dialog chart-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={!!pending}
        tabIndex={-1}
        onSubmit={apply}
        onKeyDown={handleKey}
      >
        <header>
          <h2 id={titleId}>
            {initial ? "Edit scientific chart" : "Insert scientific chart"}
          </h2>
          <button
            type="button"
            className="icon-button"
            aria-label="Close chart dialog"
            disabled={!!pending}
            onClick={close}
          >
            <X size={19} aria-hidden="true" />
          </button>
        </header>
        <div className="figure-editor-main">
          <fieldset
            className="figure-editor-fields"
            aria-label="Chart data and settings"
            disabled={!!pending}
          >
            <div className="chart-dialog-source">
              <label>
                CSV or TSV data
                <textarea
                  ref={sourceInput}
                  rows={5}
                  value={draft.source}
                  spellCheck={false}
                  placeholder={
                    "time (s),signal (V),error (V)\n0,0.9,0.1\n1,1.4,0.2"
                  }
                  onChange={(event) => update({ source: event.target.value })}
                />
              </label>
              <div className="chart-dialog-source-actions">
                <span>Use the first row for column names.</span>
                <button
                  type="button"
                  className="button light"
                  aria-label="Open CSV or TSV file"
                  onClick={() => fileInput.current?.click()}
                >
                  <Upload size={14} aria-hidden="true" />
                  {pending === "file" ? "Reading file…" : "Open CSV/TSV"}
                </button>
                <input
                  ref={fileInput}
                  type="file"
                  accept=".csv,.tsv,text/csv,text/tab-separated-values"
                  hidden
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = "";
                    if (file) openFile(file);
                  }}
                />
              </div>
            </div>
            <div className="chart-dialog-settings">
              {(["x", "y"] as const).map((axis) => {
                const name = axis.toUpperCase();
                const column = `${axis}Column` as const;
                const label = `${axis}Label` as const;
                const scale = `${axis}Scale` as const;
                return (
                  <div className="chart-dialog-axis" key={axis}>
                    {axis === "x" && (
                      <label>
                        X column
                        <select
                          disabled={!headers}
                          value={preview?.chart.xColumn ?? ""}
                          onChange={(event) =>
                            update({ xColumn: Number(event.target.value) })
                          }
                        >
                          {!headers && <option value="">Add data first</option>}
                          {columns}
                        </select>
                      </label>
                    )}
                    <label>
                      {`${name} axis label`}
                      <input
                        type="text"
                        value={draft[label]}
                        placeholder={
                          axis === "y" && series.length > 1
                            ? "Y"
                            : headers?.[preview?.chart[column] ?? 0]
                        }
                        onChange={(event) =>
                          update({ [label]: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      {`${name} scale`}
                      <select
                        value={draft[scale]}
                        onChange={(event) =>
                          update({
                            [scale]: event.target
                              .value as ScientificChart["xScale"],
                          })
                        }
                      >
                        <option value="linear">Linear</option>
                        <option value="log">Logarithmic</option>
                      </select>
                    </label>
                  </div>
                );
              })}
            </div>
            <section
              className="chart-dialog-series-list"
              aria-label="Chart series"
            >
              {series.map((entry, index) => (
                <fieldset className="chart-dialog-series" key={index}>
                  <legend>Series {index + 1}</legend>
                  <div className="chart-dialog-series-fields">
                    <label>
                      Name
                      <input
                        type="text"
                        aria-label={`Series ${index + 1} name`}
                        maxLength={MAX_CHART_SERIES_NAME_LENGTH}
                        value={entry.name}
                        placeholder={headers?.[entry.yColumn]}
                        onChange={(event) =>
                          updateSeries(index, { name: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Color
                      <input
                        type="color"
                        aria-label={`Series ${index + 1} color`}
                        value={entry.color}
                        onChange={(event) =>
                          updateSeries(index, { color: event.target.value })
                        }
                      />
                    </label>
                    <label>
                      Chart type
                      <select
                        aria-label={
                          index ? `Series ${index + 1} chart type` : undefined
                        }
                        value={entry.kind}
                        onChange={(event) =>
                          updateSeries(index, {
                            kind: event.target
                              .value as ScientificChartSeries["kind"],
                          })
                        }
                      >
                        <option value="scatter">Scatter</option>
                        <option value="line">Line</option>
                      </select>
                    </label>
                    <label>
                      Y column
                      <select
                        aria-label={
                          index ? `Series ${index + 1} Y column` : undefined
                        }
                        disabled={!headers}
                        value={headers ? entry.yColumn : ""}
                        onChange={(event) =>
                          updateSeries(index, {
                            yColumn: Number(event.target.value),
                          })
                        }
                      >
                        {!headers && <option value="">Add data first</option>}
                        {columns}
                      </select>
                    </label>
                    <label>
                      Y error column
                      <select
                        aria-label={
                          index
                            ? `Series ${index + 1} Y error column`
                            : undefined
                        }
                        disabled={!headers}
                        title="Symmetric error values (±)"
                        value={headers ? (entry.errorColumn ?? "") : ""}
                        onChange={(event) =>
                          updateSeries(index, {
                            errorColumn:
                              event.target.value === ""
                                ? null
                                : Number(event.target.value),
                          })
                        }
                      >
                        <option value="">None</option>
                        {columns}
                      </select>
                    </label>
                    {series.length > 1 && (
                      <button
                        type="button"
                        className="button light chart-dialog-remove-series"
                        aria-label={`Remove series ${index + 1}`}
                        onClick={() =>
                          update({
                            series: series.filter(
                              (_, position) => position !== index,
                            ),
                          })
                        }
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </fieldset>
              ))}
              <button
                type="button"
                className="button light"
                disabled={!headers || series.length >= MAX_CHART_SERIES}
                onClick={appendSeries}
              >
                Add series
              </button>
            </section>
          </fieldset>
          <figure className="figure-editor-preview">
            <figcaption>Preview</figcaption>
            {preview?.dataUrl ? (
              <img src={preview.dataUrl} alt="Chart preview" />
            ) : (
              <p
                role="status"
                className={validation ? "figure-editor-error" : ""}
              >
                {validation ?? "Add data to preview the chart."}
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
              disabled={!!pending}
              onClick={close}
            >
              Cancel
            </button>
            <button
              type="submit"
              className="button primary"
              disabled={!!pending || !preview?.dataUrl}
            >
              {pending === "apply"
                ? "Applying…"
                : initial
                  ? "Apply chart changes"
                  : "Insert chart"}
            </button>
          </div>
        </footer>
      </form>
    </div>
  );
}
