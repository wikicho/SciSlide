import type { SlideObject } from "./model";
import { exportTextFontFamily } from "./text-fonts";
import { escapeSvgText, normalizeSvgLabel } from "./svg-text";

export const CHART_WIDTH = 900;
export const CHART_HEIGHT = 540;
export const MAX_CHART_SOURCE_LENGTH = 128 * 1024;
export const CHART_SERIES_COLORS = [
  "#176687",
  "#a74910",
  "#087451",
  "#8c4fa3",
  "#a33759",
  "#645341",
] as const;
export const MAX_CHART_SERIES = CHART_SERIES_COLORS.length;
export const MAX_CHART_SERIES_NAME_LENGTH = 100;
const MAX_DATA_ROWS = 1000;
const MAX_COLUMNS = 64;
const MAX_LABEL_LENGTH = 200;

export interface ScientificChart {
  kind: "scatter" | "line";
  source: string;
  xColumn: number;
  yColumn: number;
  errorColumn: number | null;
  xLabel: string;
  yLabel: string;
  xScale: "linear" | "log";
  yScale: "linear" | "log";
  /** The first series mirrors the original single-series fields. */
  series?: ScientificChartSeries[];
}

export interface ScientificChartSeries {
  name: string;
  color: string;
  kind: ScientificChart["kind"];
  yColumn: number;
  errorColumn: number | null;
}

export function getChartSeries(
  chart: ScientificChart,
): ScientificChartSeries[] {
  return (
    chart.series ?? [
      {
        name: "",
        color: CHART_SERIES_COLORS[0],
        kind: chart.kind,
        yColumn: chart.yColumn,
        errorColumn: chart.errorColumn,
      },
    ]
  );
}

interface ChartTable {
  headers: string[];
  rows: string[][];
}

/** Prefer tabs outside quotes in the first record, including TSV headers with commas. */
function chartDelimiter(source: string): string {
  let quoted = false;
  for (const character of source) {
    if (character === '"') quoted = !quoted;
    if (quoted) continue;
    if (character === "\t") return "\t";
    if (character === "\r" || character === "\n") break;
  }
  return ",";
}

/** Parse CSV and TSV records, including doubled quotes and quoted line breaks. */
export function readChartTable(input: string): ChartTable {
  if (input.length > MAX_CHART_SOURCE_LENGTH)
    throw new Error(
      `Chart data can contain up to ${MAX_CHART_SOURCE_LENGTH.toLocaleString()} characters.`,
    );
  const source = input
    .replace(/^\uFEFF/, "")
    .replace(/^(?: *(?:\r\n|\r|\n))+/, "");
  const delimiter = chartDelimiter(source);
  const records: string[][] = [];
  let row: string[] = [];
  let field = "";
  let state: "field" | "quoted" | "closed" = "field";

  function finishField() {
    if (row.length >= MAX_COLUMNS)
      throw new Error(`Chart data can contain at most ${MAX_COLUMNS} columns.`);
    row.push(field.trim());
    field = "";
    state = "field";
  }

  function finishRecord() {
    finishField();
    if (row.length > 1 || row[0]) {
      if (records.length > MAX_DATA_ROWS)
        throw new Error(
          `Chart data can contain at most ${MAX_DATA_ROWS} data rows.`,
        );
      records.push(row);
    }
    row = [];
  }

  for (let offset = 0; offset < source.length; offset++) {
    const character = source[offset];
    if (state === "quoted") {
      if (character === '"') {
        if (source[offset + 1] === '"') {
          field += '"';
          offset++;
        } else state = "closed";
      } else field += character;
    } else if (character === delimiter) {
      finishField();
    } else if (character === "\r" || character === "\n") {
      if (character === "\r" && source[offset + 1] === "\n") offset++;
      finishRecord();
    } else if (character === '"' && state === "field" && !field.trim()) {
      field = "";
      state = "quoted";
    } else if (character === '"' || (state === "closed" && character.trim())) {
      throw new Error(
        `Unexpected text after a quote in record ${records.length + 1}.`,
      );
    } else if (state !== "closed") {
      field += character;
    }
  }

  if (state === "quoted")
    throw new Error(`Unclosed quoted field in record ${records.length + 1}.`);
  finishRecord();
  const [headers, ...rows] = records;
  if (
    !headers ||
    headers.length < 2 ||
    headers.some((header) => !normalizeSvgLabel(header))
  )
    throw new Error(
      "Chart data needs a header row with at least two named columns.",
    );
  if (headers.some((header) => header.length > MAX_LABEL_LENGTH))
    throw new Error(
      `Column headers can contain up to ${MAX_LABEL_LENGTH} characters.`,
    );
  if (!rows.length)
    throw new Error("Add at least one data row below the header.");
  rows.forEach((columns, index) => {
    if (columns.length !== headers.length)
      throw new Error(
        `Data row ${index + 1} has ${columns.length} columns; expected ${headers.length}.`,
      );
  });
  return { headers, rows };
}

interface ChartPoint {
  x: number;
  y: number;
  yLow: number;
  yHigh: number;
}

const DECIMAL_NUMBER = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;

function chartNumber(
  value: string,
  row: number,
  column: number,
  prefix = "",
): number {
  const number = Number(value);
  if (
    !DECIMAL_NUMBER.test(value) ||
    !Number.isFinite(number) ||
    (number === 0 && /[1-9]/.test(value.split(/[eE]/, 1)[0]))
  )
    throw new Error(
      `${prefix}Data row ${row}, column ${column + 1} needs a finite decimal number.`,
    );
  return number;
}

interface PlottedSeries {
  settings: ScientificChartSeries;
  points: ChartPoint[];
}

function parseSeries(
  raw: unknown,
  columnCount: number,
  prefix: string,
): ScientificChartSeries {
  if (!raw || typeof raw !== "object" || Array.isArray(raw))
    throw new Error(`${prefix}Invalid chart series settings.`);
  const { name, color, kind, yColumn, errorColumn } = raw as Record<
    string,
    unknown
  >;
  if (
    typeof name !== "string" ||
    name.length > MAX_CHART_SERIES_NAME_LENGTH ||
    typeof color !== "string" ||
    !/^#[a-f0-9]{6}$/i.test(color) ||
    (kind !== "line" && kind !== "scatter") ||
    typeof yColumn !== "number" ||
    (errorColumn !== null && typeof errorColumn !== "number")
  )
    throw new Error(
      `${prefix}Use a name up to ${MAX_CHART_SERIES_NAME_LENGTH} characters, a valid color and chart type.`,
    );
  const columns = errorColumn === null ? [yColumn] : [yColumn, errorColumn];
  if (
    columns.some(
      (column) =>
        !Number.isInteger(column) || column < 0 || column >= columnCount,
    )
  )
    throw new Error(
      `${prefix}Select existing columns for Y and optional Y error.`,
    );
  return { name, color, kind, yColumn, errorColumn };
}

function readChart(value: unknown): {
  chart: ScientificChart;
  headers: string[];
  xValues: number[];
  plotted: PlottedSeries[];
} {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid scientific chart settings.");
  const {
    kind,
    source,
    xColumn,
    yColumn,
    errorColumn,
    xLabel,
    yLabel,
    xScale,
    yScale,
    series,
  } = value as Record<string, unknown>;
  if (
    typeof source !== "string" ||
    typeof xColumn !== "number" ||
    typeof xLabel !== "string" ||
    typeof yLabel !== "string" ||
    (xScale !== "linear" && xScale !== "log") ||
    (yScale !== "linear" && yScale !== "log")
  )
    throw new Error("Invalid scientific chart settings.");
  if (xLabel.length > MAX_LABEL_LENGTH || yLabel.length > MAX_LABEL_LENGTH)
    throw new Error(
      `Axis labels can contain up to ${MAX_LABEL_LENGTH} characters.`,
    );

  const { headers, rows } = readChartTable(source);
  if (!Number.isInteger(xColumn) || xColumn < 0 || xColumn >= headers.length)
    throw new Error("Select existing columns for X, Y, and optional Y error.");
  const seriesData =
    series === undefined
      ? [
          {
            name: "",
            color: CHART_SERIES_COLORS[0],
            kind,
            yColumn,
            errorColumn,
          },
        ]
      : series;
  if (
    !Array.isArray(seriesData) ||
    !seriesData.length ||
    seriesData.length > MAX_CHART_SERIES
  )
    throw new Error(`A chart needs 1–${MAX_CHART_SERIES} series.`);
  const seriesPrefix = (index: number) =>
    seriesData.length > 1 ? `Series ${index + 1}: ` : "";
  const settings = Array.from(seriesData, (raw, index) =>
    parseSeries(raw, headers.length, seriesPrefix(index)),
  );
  const primary = settings[0];

  const chart: ScientificChart = {
    kind: primary.kind,
    source,
    xColumn,
    yColumn: primary.yColumn,
    errorColumn: primary.errorColumn,
    xLabel,
    yLabel,
    xScale,
    yScale,
    ...(series !== undefined ? { series: settings } : {}),
  };
  const xValues = rows.map((record, index) => {
    const x = chartNumber(record[xColumn], index + 1, xColumn);
    if (xScale === "log" && x <= 0)
      throw new Error(
        `Data row ${index + 1} needs a positive X value for a log axis.`,
      );
    return x;
  });
  const plotted = settings.map((settings, seriesIndex) => {
    const { yColumn, errorColumn } = settings;
    const prefix = seriesPrefix(seriesIndex);
    const points = rows.map((record, index) => {
      const row = index + 1;
      const y = chartNumber(record[yColumn], row, yColumn, prefix);
      const error =
        errorColumn === null
          ? 0
          : chartNumber(record[errorColumn], row, errorColumn, prefix);
      if (error < 0)
        throw new Error(`${prefix}Data row ${row} has a negative Y error.`);
      const yLow = y - error;
      const yHigh = y + error;
      if (!Number.isFinite(yLow) || !Number.isFinite(yHigh))
        throw new Error(
          `${prefix}Data row ${row} has a Y error bound outside the finite number range.`,
        );
      if (yScale === "log" && yLow <= 0)
        throw new Error(
          `${prefix}Data row ${row} needs a positive Y value and lower error bound for a log axis.`,
        );
      return { x: xValues[index], y, yLow, yHigh };
    });
    return { settings, points };
  });
  return { chart, headers, xValues, plotted };
}

/** A figure remains usable as an SVG even if its optional chart settings are invalid. */
export function readFigureChart(
  object: SlideObject,
): ScientificChart | undefined {
  if (object.type !== "figure" || !object.metadata.scientificChart) return;
  try {
    return readChart(object.metadata.scientificChart).chart;
  } catch {
    return undefined;
  }
}

function niceStep(target: number): number {
  const power = 10 ** Math.floor(Math.log10(target));
  const scaled = target / power;
  return ([1, 2, 2.5, 5, 10].find((step) => step >= scaled) ?? 10) * power;
}

function tickLabels(values: number[]): string[] {
  // Closely spaced values may need more than the usual few significant digits.
  for (let digits = 5; digits <= 17; digits++) {
    const labels = values.map((value) => {
      const rounded = Number(value.toPrecision(digits));
      return String(Number.isFinite(rounded) ? rounded : value);
    });
    if (new Set(labels).size === labels.length) return labels;
  }
  return values.map(String);
}

function makeAxis(values: number[], scale: ScientificChart["xScale"]) {
  const logarithmic = scale === "log";
  const largest = values.reduce(
    (max, value) => Math.max(Math.abs(value), max),
    0,
  );
  // Linear normalization avoids overflow when a dataset spans +/- Number.MAX_VALUE.
  const divisor = 10 ** Math.floor(Math.log10(largest)) || largest || 1;
  const project = logarithmic ? Math.log10 : (value: number) => value / divisor;
  const projected = values.map(project);
  const min = Math.min(...projected);
  const max = Math.max(...projected);
  const span = max - min;
  const padding = span
    ? Math.max(
        span * 0.07,
        Number.EPSILON * Math.max(1, Math.abs(min), Math.abs(max)) * 32,
      )
    : logarithmic
      ? 0.25
      : Math.max(0.15, Math.abs(min) * 0.1);
  const start = min - padding;
  const end = max + padding;
  const position = (value: number) => (value - start) / (end - start);
  const step =
    logarithmic && end - start > 1
      ? Math.ceil((end - start) / 6)
      : niceStep((end - start) / 6);
  const first = Math.ceil(start / step);
  const ticks: { position: number; value: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const coordinate = (first + i) * step;
    if (coordinate > end) break;
    const value = logarithmic ? 10 ** coordinate : coordinate * divisor;
    if (!Number.isFinite(value) || (logarithmic && !value)) continue;
    if (ticks.at(-1)?.value !== value)
      ticks.push({ position: position(coordinate), value });
  }
  const labels = tickLabels(ticks.map((tick) => tick.value));
  return {
    position: (value: number) => position(project(value)),
    ticks: ticks.map((tick, index) => ({
      position: tick.position,
      label: labels[index],
    })),
  };
}

function coord(number: number): string {
  return String(Number(number.toFixed(3)));
}

function svgText(
  label: string,
  size: number,
  width: number,
  attributes: string,
) {
  const family = exportTextFontFamily(label, "Inter");
  // Keep long labels inside the allocated area, including full-width characters.
  const estimatedWidth = [...label].reduce(
    (sum, character) => sum + (/[^\u0020-\u024f]/u.test(character) ? 1 : 0.7),
    0,
  );
  const fitted = Math.min(size, width / Math.max(1, estimatedWidth));
  return `<text font-family="${family}, sans-serif" font-size="${coord(fitted)}" fill="#172438" ${attributes}>${escapeSvgText(label)}</text>`;
}

function renderSeries(
  { settings, points }: PlottedSeries,
  plotX: (value: number) => string,
  plotY: (value: number) => string,
): string {
  const { color, kind } = settings;
  const coordinates = points.map((point) => ({
    x: plotX(point.x),
    y: plotY(point.y),
    high: plotY(point.yHigh),
    low: plotY(point.yLow),
  }));
  const svg = ["<g>"];
  if (kind === "line" && coordinates.length > 1) {
    const path = coordinates
      .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
      .join(" ");
    svg.push(
      `<path d="${path}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linejoin="round"/>`,
    );
  }
  for (const point of coordinates) {
    if (point.high !== point.low) {
      const cap = coord(Number(point.x) - 5);
      svg.push(
        `<path d="M ${point.x} ${point.high} V ${point.low} M ${cap} ${point.high} h 10 M ${cap} ${point.low} h 10" fill="none" stroke="${color}" stroke-width="1.5"/>`,
      );
    }
    svg.push(
      `<circle cx="${point.x}" cy="${point.y}" r="4.5" fill="${color}" stroke="#ffffff" stroke-width="1.5"/>`,
    );
  }
  svg.push("</g>");
  return svg.join("\n");
}

/** Draw only standard SVG vector primitives so existing slide exports can reuse it. */
export function renderChartSvg(value: ScientificChart): string {
  const { chart, headers, xValues, plotted } = readChart(value);
  const legend = plotted.length > 1;
  const legendColumns = Math.min(3, plotted.length);
  const left = 116,
    right = 848,
    top = legend ? 31 + 26 * Math.ceil(plotted.length / legendColumns) : 37,
    bottom = 449;
  const xAxis = makeAxis(xValues, chart.xScale);
  const yAxis = makeAxis(
    plotted.flatMap(({ points }) =>
      points.flatMap((point) => [point.yLow, point.yHigh]),
    ),
    chart.yScale,
  );
  const plotX = (position: number) => coord(left + (right - left) * position);
  const plotY = (position: number) => coord(bottom - (bottom - top) * position);
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${CHART_WIDTH}" height="${CHART_HEIGHT}" viewBox="0 0 ${CHART_WIDTH} ${CHART_HEIGHT}">`,
    `<title>${legend ? "Multi-series chart" : chart.kind === "line" ? "Line chart" : "Scatter chart"}</title>`,
    `<rect width="${CHART_WIDTH}" height="${CHART_HEIGHT}" fill="#ffffff"/>`,
  ];

  if (legend) {
    const slot = (right - left) / legendColumns;
    plotted.forEach(({ settings }, index) => {
      const x = left + (index % legendColumns) * slot;
      const y = 25 + 26 * Math.floor(index / legendColumns);
      const { color, kind, yColumn } = settings;
      if (kind === "line")
        svg.push(
          `<path d="M ${coord(x)} ${y} h 22" fill="none" stroke="${color}" stroke-width="2.5"/>`,
        );
      svg.push(
        `<circle cx="${coord(x + 11)}" cy="${y}" r="4" fill="${color}"/>`,
      );
      const name =
        normalizeSvgLabel(settings.name) || normalizeSvgLabel(headers[yColumn]);
      svg.push(
        svgText(name, 17, slot - 42, `x="${coord(x + 30)}" y="${y + 5}"`),
      );
    });
  }

  for (const tick of xAxis.ticks) {
    const x = plotX(tick.position);
    svg.push(
      `<path d="M ${x} ${top} V ${bottom}" stroke="#e1e8ed" fill="none"/>`,
    );
    svg.push(
      svgText(
        tick.label,
        16,
        100,
        `x="${x}" y="${bottom + 26}" text-anchor="middle"`,
      ),
    );
  }
  for (const tick of yAxis.ticks) {
    const y = plotY(tick.position);
    svg.push(
      `<path d="M ${left} ${y} H ${right}" stroke="#e1e8ed" fill="none"/>`,
    );
    svg.push(
      svgText(
        tick.label,
        16,
        71,
        `x="${left - 12}" y="${coord(Number(y) + 5)}" text-anchor="end"`,
      ),
    );
  }
  svg.push(
    `<path d="M ${left} ${top} V ${bottom} H ${right}" fill="none" stroke="#26384a" stroke-width="2"/>`,
  );
  const xLabel =
    normalizeSvgLabel(chart.xLabel) ||
    normalizeSvgLabel(headers[chart.xColumn]);
  const yLabel =
    normalizeSvgLabel(chart.yLabel) ||
    (legend ? "Y" : normalizeSvgLabel(headers[chart.yColumn]));
  svg.push(
    svgText(
      xLabel,
      24,
      right - left,
      `x="${(left + right) / 2}" y="518" text-anchor="middle"`,
    ),
  );
  svg.push(
    svgText(
      yLabel,
      24,
      bottom - top,
      `x="30" y="${(top + bottom) / 2}" text-anchor="middle" transform="rotate(-90 30 ${(top + bottom) / 2})"`,
    ),
  );

  const xFor = (value: number) => plotX(xAxis.position(value));
  const yFor = (value: number) => plotY(yAxis.position(value));
  for (const series of plotted) svg.push(renderSeries(series, xFor, yFor));
  svg.push("</svg>");
  return svg.join("\n");
}
