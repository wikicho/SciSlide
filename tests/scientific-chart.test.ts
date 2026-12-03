// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import type { FigureObject } from "../src/lib/model";
import {
  CHART_SERIES_COLORS,
  MAX_CHART_SERIES,
  MAX_CHART_SOURCE_LENGTH,
  readChartTable,
  readFigureChart,
  renderChartSvg,
} from "../src/lib/scientific-chart";
import type { ScientificChart } from "../src/lib/scientific-chart";

function chart(overrides: Partial<ScientificChart> = {}): ScientificChart {
  return {
    kind: "scatter",
    source: "Energy (GeV),Flux,Uncertainty\n1,2,0.2\n10,5,0.3",
    xColumn: 0,
    yColumn: 1,
    errorColumn: 2,
    xLabel: "",
    yLabel: "",
    xScale: "linear",
    yScale: "linear",
    ...overrides,
  };
}

function svg(source: string): SVGSVGElement {
  const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
  expect(parsed.querySelector("parsererror")).toBeNull();
  return parsed.documentElement as unknown as SVGSVGElement;
}

function comparison(): ScientificChart {
  return chart({
    source: "Time,Measurement,Error,Prediction\n1,5,1,15\n2,7,2,20",
    series: [
      {
        name: "Observed <A>",
        color: CHART_SERIES_COLORS[0],
        kind: "scatter",
        yColumn: 1,
        errorColumn: 2,
      },
      {
        name: "",
        color: "#aa5511",
        kind: "line",
        yColumn: 3,
        errorColumn: null,
      },
    ],
  });
}

describe("chart data", () => {
  it("parses BOM, blank lines, quoted commas and doubled quotes in CSV", () => {
    expect(
      readChartTable(
        '\ufeff\r\n "Energy, GeV", "Rate ""r""", Comment\r\n1,2.5,"Line one\nLine two"\r\n',
      ),
    ).toEqual({
      headers: ["Energy, GeV", 'Rate "r"', "Comment"],
      rows: [["1", "2.5", "Line one\nLine two"]],
    });
  });

  it("prefers tabs as separators even with commas in a TSV header", () => {
    expect(readChartTable("Energy, GeV\tFlux, mJy\n1\t2.3e-5")).toEqual({
      headers: ["Energy, GeV", "Flux, mJy"],
      rows: [["1", "2.3e-5"]],
    });
  });

  it.each([
    ['X,"Y\n1,2', /unclosed quoted field/i],
    ['X,Y\n1,"2"junk', /unexpected text after a quote/i],
    ["X,Y\n1", /data row 1.*expected 2/i],
    ["X,\n1,2", /named columns/i],
    ["X,Y\n\n", /data row below the header/i],
    ["X,Y\n" + "1,2\n".repeat(1001), /1000 data rows/i],
    ["X".repeat(MAX_CHART_SOURCE_LENGTH + 1), /up to .* characters/i],
  ])("rejects malformed input and parser limits (%#)", (input, error) => {
    expect(() => readChartTable(input as string)).toThrow(error as RegExp);
  });

  it.each([
    [{ source: "X,Y,err\n0,5,1", xScale: "log" }, /positive X value/i],
    [{ source: "X,Y,err\n1,0,0", yScale: "log" }, /positive Y value/i],
    [{ source: "X,Y,err\n1,5,5", yScale: "log" }, /lower error bound/i],
    [{ source: "X,Y,err\n1,2,-1" }, /negative Y error/i],
    [{ source: "X,Y,err\n1,2," }, /row 1, column 3/i],
    [{ source: "X,Y,err\nNaN,5,1" }, /finite decimal number/i],
    [{ source: "X,Y,err\n0x1,5,1" }, /finite decimal number/i],
    [{ source: "X,Y,err\n1,1e308,1e308" }, /outside the finite number range/i],
    [{ xColumn: 3 }, /existing columns/i],
  ])("reports invalid chart selections and domains (%#)", (settings, error) => {
    expect(() =>
      renderChartSvg(chart(settings as Partial<ScientificChart>)),
    ).toThrow(error as RegExp);
  });
});

describe("rendered chart figures", () => {
  it("plots mixed line and scatter series on one scale with independent errors and an escaped legend", () => {
    const root = svg(renderChartSvg(comparison()));
    const [observed, predicted] = root.querySelectorAll("g");
    expect(observed.querySelectorAll("circle")).toHaveLength(2);
    expect(observed.querySelectorAll('path[stroke-width="1.5"]')).toHaveLength(
      2,
    );
    expect(observed.querySelector('path[stroke-linejoin="round"]')).toBeNull();
    expect(
      predicted
        .querySelector('path[stroke-linejoin="round"]')
        ?.getAttribute("stroke"),
    ).toBe("#aa5511");
    expect(predicted.querySelector('path[stroke-width="1.5"]')).toBeNull();
    const first = observed.querySelector("circle")!;
    const second = predicted.querySelector("circle")!;
    expect(first.getAttribute("cx")).toBe(second.getAttribute("cx"));
    expect(Number(first.getAttribute("cy"))).toBeGreaterThan(
      Number(second.getAttribute("cy")),
    );
    expect(root.textContent).toContain("Observed <A>");
    expect(root.textContent).toContain("Prediction");
    expect(root.querySelector("a,image")).toBeNull();
  });

  it("bounds multi-series input and reports which series has invalid errors or color", () => {
    const settings = comparison();
    const series = settings.series!;
    expect(() =>
      renderChartSvg({
        ...settings,
        series: Array(MAX_CHART_SERIES + 1).fill(series[0]),
      }),
    ).toThrow(/series/i);
    expect(() =>
      renderChartSvg({
        ...settings,
        series: [
          series[0],
          { ...series[1], color: "url(https://example.com/x)" },
        ],
      }),
    ).toThrow(/series 2.*color/i);
    expect(() =>
      renderChartSvg({
        ...settings,
        source: "Time,Measurement,Error,Prediction\n1,5,1,-2",
        yScale: "log",
      }),
    ).toThrow(/series 2.*lower error bound/i);
  });

  it("uses standard vector objects, escaping labels and defaulting to source headers", () => {
    const root = svg(
      renderChartSvg(chart({ xLabel: 'E < 10 & "escaped" <script>' })),
    );
    expect(root.getAttribute("viewBox")).toBe("0 0 900 540");
    expect(root.textContent).toContain('E < 10 & "escaped" <script>');
    expect(root.textContent).toContain("Flux");
    expect(root.querySelector("script,image,foreignObject")).toBeNull();
    expect(root.querySelectorAll("circle")).toHaveLength(2);
    expect(root.querySelectorAll('path[stroke-width="1.5"]')).toHaveLength(2);
    expect(root.querySelector('path[stroke-linejoin="round"]')).toBeNull();
  });

  it("connects successive rows for line plots and supports log axes and Korean text", () => {
    const root = svg(
      renderChartSvg(
        chart({
          kind: "line",
          xScale: "log",
          yScale: "log",
          yLabel: "유량 (mJy)",
        }),
      ),
    );
    const path = root
      .querySelector('path[stroke-linejoin="round"]')
      ?.getAttribute("d");
    expect(path).toMatch(/^M [\d.]+ [\d.]+ L [\d.]+ [\d.]+$/);
    expect(
      root.querySelector('text[font-family^="Nanum Gothic"]')?.textContent,
    ).toBe("유량 (mJy)");
  });

  it("keeps axes defined for single values and extreme finite numeric spans", () => {
    for (const source of [
      "X,Y\n1,0",
      "X,Y\n-1.7976931348623157e308,0\n1.7976931348623157e308,0",
      "X,Y\n5e-324,1e-322",
    ]) {
      const root = svg(renderChartSvg(chart({ source, errorColumn: null })));
      expect(root.outerHTML).not.toMatch(/NaN|Infinity/);
      expect(root.querySelectorAll("circle")).not.toHaveLength(0);
    }
  });

  it("validates optional chart metadata and leaves ordinary figures usable", () => {
    const settings = chart();
    const figure: FigureObject = {
      id: "chart",
      name: "Chart",
      type: "figure",
      assetId: "chart-asset",
      alt: "Result",
      visible: true,
      locked: false,
      opacity: 1,
      transform: { x: 10, y: 20, width: 900, height: 540, rotation: 0 },
      metadata: { scientificChart: { ...settings, unrecognized: true } },
    };
    expect(readFigureChart(figure)).toEqual(settings);
    const multi = comparison();
    figure.metadata.scientificChart = {
      ...multi,
      kind: "line",
      yColumn: 3,
      errorColumn: null,
    };
    expect(readFigureChart(figure)).toEqual(multi);
    figure.metadata.scientificChart = { ...settings, source: "X,Y\n1" };
    expect(readFigureChart(figure)).toBeUndefined();
    delete figure.metadata.scientificChart;
    expect(readFigureChart(figure)).toBeUndefined();
  });
});
