// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  DIAGRAM_HEIGHT,
  DIAGRAM_WIDTH,
  layoutDiagramNodes,
  MAX_DIAGRAM_LABEL_LENGTH,
  MAX_DIAGRAM_NODES,
  readFigureDiagram,
  renderDiagramSvg,
} from "../src/lib/diagram";
import type { DiagramDefinition } from "../src/lib/diagram";
import type { FigureObject } from "../src/lib/model";

function svg(definition: DiagramDefinition): SVGSVGElement {
  const document = new DOMParser().parseFromString(
    renderDiagramSvg(definition),
    "image/svg+xml",
  );
  expect(document.querySelector("parsererror")).toBeNull();
  return document.documentElement as unknown as SVGSVGElement;
}

describe("native diagram figures", () => {
  it.each(["process", "hierarchy", "cycle"] as const)(
    "keeps the maximum number of %s nodes inside the diagram and draws their edges",
    (kind) => {
      const labels = Array.from(
        { length: MAX_DIAGRAM_NODES },
        (_, index) => `Step ${index + 1}`,
      );
      const definition = { kind, labels };
      const nodes = layoutDiagramNodes(definition);
      expect(nodes.map((node) => node.label)).toEqual(labels);
      for (const { x, y, width, height } of nodes) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(y).toBeGreaterThanOrEqual(0);
        expect(x + width).toBeLessThanOrEqual(DIAGRAM_WIDTH);
        expect(y + height).toBeLessThanOrEqual(DIAGRAM_HEIGHT);
      }
      const root = svg(definition);
      expect(root.getAttribute("viewBox")).toBe("0 0 900 540");
      const edges = kind === "cycle" ? nodes.length : nodes.length - 1;
      expect(root.querySelectorAll("path")).toHaveLength(edges);
      expect(root.querySelectorAll("polygon")).toHaveLength(edges);
      expect(root.querySelectorAll("rect[stroke]")).toHaveLength(nodes.length);
    },
  );

  it("uses distinct connectors for the two directions of a two-node cycle", () => {
    const root = svg({ kind: "cycle", labels: ["Refine", "Review"] });
    const [forward, backward] = [...root.querySelectorAll("path")].map((edge) =>
      edge.getAttribute("d"),
    );
    expect(forward).toContain(" Q ");
    expect(backward).toContain(" Q ");
    expect(forward).not.toBe(backward);
  });

  it("retains manual positions and anchors an edge to both moving rectangle perimeters", () => {
    const definition: DiagramDefinition = {
      kind: "process",
      labels: ["Data", "Model"],
      positions: [
        { x: 40, y: 60 },
        { x: 480, y: 60 },
      ],
    };
    expect(layoutDiagramNodes(definition)[1]).toMatchObject({ x: 480, y: 60 });
    expect(svg(definition).querySelector("path")?.getAttribute("d")).toBe(
      "M 230 109 L 480 109",
    );
    definition.positions![1].y = 200;
    expect(svg(definition).querySelector("path")?.getAttribute("d")).toMatch(
      /^M 230 [\d.]+ L 480 [\d.]+$/,
    );
    expect(
      svg(definition).querySelector("path")?.getAttribute("d"),
    ).not.toContain("109 L 480 109");
  });

  it("fits long labels and generates ordinary vector text with escaped markup", () => {
    const root = svg({
      kind: "hierarchy",
      labels: [
        "Data <script> & input",
        "읽기".repeat(MAX_DIAGRAM_LABEL_LENGTH / 2),
      ],
    });
    expect(root.textContent?.replace(/\s+/g, " ")).toContain(
      "Data <script> & input",
    );
    expect(root.querySelector("script,image,foreignObject,marker")).toBeNull();
    const wrapped = [
      ...root.querySelectorAll('text[font-family^="Nanum Gothic"]'),
    ];
    expect(wrapped.length).toBeGreaterThan(1);
    expect(wrapped.map((text) => text.textContent).join("")).toBe(
      "읽기".repeat(MAX_DIAGRAM_LABEL_LENGTH / 2),
    );
  });

  it("rejects blank labels and invalid geometry without invalidating the native figure", () => {
    expect(() =>
      renderDiagramSvg({ kind: "hierarchy", labels: ["Parent", "  "] }),
    ).toThrow(/label.*node 2/i);
    expect(() =>
      layoutDiagramNodes({ kind: "cycle", labels: ["Start"] }),
    ).toThrow(/2–8 nodes/i);
    const definition: DiagramDefinition = {
      kind: "process",
      labels: ["Data", "Model"],
      positions: [
        { x: 40, y: 60 },
        { x: 480, y: 60 },
      ],
    };
    const figure: FigureObject = {
      id: "diagram",
      name: "Diagram",
      type: "figure",
      assetId: "diagram-svg",
      alt: "Diagram",
      visible: true,
      locked: false,
      opacity: 1,
      transform: {
        x: 0,
        y: 0,
        width: DIAGRAM_WIDTH,
        height: DIAGRAM_HEIGHT,
        rotation: 0,
      },
      metadata: { diagram: { ...definition, unrelated: true } },
    };
    expect(readFigureDiagram(figure)).toEqual(definition);
    definition.positions![1].x = DIAGRAM_WIDTH;
    expect(() => renderDiagramSvg(definition)).toThrow(
      /node 2 needs to stay inside/i,
    );
    expect(readFigureDiagram(figure)).toBeUndefined();
  });
});
