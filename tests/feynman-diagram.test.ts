// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import {
  createFeynmanPreset,
  FEYNMAN_HEIGHT,
  FEYNMAN_WIDTH,
  readFigureFeynmanDiagram,
  renderFeynmanSvg,
  type FeynmanDiagramDefinition,
  type FeynmanLineKind,
} from "../src/lib/feynman-diagram";
import type { FigureObject } from "../src/lib/model";

function svg(source: string) {
  const document = new DOMParser().parseFromString(source, "image/svg+xml");
  expect(document.querySelector("parsererror")).toBeNull();
  return document.documentElement;
}

function segment(kind: FeynmanLineKind = "fermion"): FeynmanDiagramDefinition {
  return {
    vertices: [
      { id: "start", x: 140, y: 280, dot: false },
      { id: "end", x: 760, y: 280, dot: true },
    ],
    lines: [
      {
        id: "line",
        from: "start",
        to: "end",
        kind,
        arrow: "none",
        label: "",
        momentum: "",
        bend: 0,
      },
    ],
  };
}

describe("Feynman diagram vectors and source", () => {
  it("has independent editable physics presets, including a two-branch loop", () => {
    const annihilation = createFeynmanPreset("annihilation");
    expect(
      annihilation.lines.filter(({ kind }) => kind === "fermion"),
    ).toHaveLength(4);
    expect(
      annihilation.lines.filter(({ kind }) => kind === "photon"),
    ).toHaveLength(1);
    expect(
      createFeynmanPreset("compton").lines.filter(
        ({ kind }) => kind === "photon",
      ),
    ).toHaveLength(2);
    expect(
      createFeynmanPreset("gluon-splitting").lines.filter(
        ({ kind }) => kind === "gluon",
      ),
    ).toHaveLength(1);

    const loop = createFeynmanPreset("vacuum-polarization");
    const curved = loop.lines.filter(({ bend }) => bend !== 0);
    expect(curved).toHaveLength(2);
    expect([curved[0].from, curved[0].to].sort()).toEqual(
      [curved[1].from, curved[1].to].sort(),
    );
    expect(
      new Set(
        [
          ...svg(renderFeynmanSvg(loop)).querySelectorAll(
            "[data-feynman-line] path[stroke]",
          ),
        ].map((path) => path.getAttribute("d")),
      ).size,
    ).toBe(loop.lines.length);

    const originalX = annihilation.vertices[0].x;
    annihilation.vertices[0].x = 0;
    expect(createFeynmanPreset("annihilation").vertices[0].x).toBe(originalX);
    expect(createFeynmanPreset("blank").lines).toEqual([]);
  });

  it("makes propagator styles distinguishable and renders reversible vector arrowheads", () => {
    const fermion = svg(renderFeynmanSvg(segment()));
    const straight = fermion.querySelector("path[stroke]")!.getAttribute("d");
    const photon = svg(renderFeynmanSvg(segment("photon")));
    const gluon = svg(renderFeynmanSvg(segment("gluon")));
    const scalar = svg(renderFeynmanSvg(segment("scalar")));
    const ghost = svg(renderFeynmanSvg(segment("ghost")));
    expect(fermion.getAttribute("viewBox")).toBe(
      `0 0 ${FEYNMAN_WIDTH} ${FEYNMAN_HEIGHT}`,
    );
    expect(
      new Set([
        straight,
        photon.querySelector("path[stroke]")!.getAttribute("d"),
        gluon.querySelector("path[stroke]")!.getAttribute("d"),
      ]).size,
    ).toBe(3);
    const dashed = scalar
      .querySelector("[stroke-dasharray]")
      ?.getAttribute("stroke-dasharray");
    const dotted = ghost
      .querySelector("[stroke-dasharray]")
      ?.getAttribute("stroke-dasharray");
    expect(dashed).toBeTruthy();
    expect(dotted).toBeTruthy();
    expect(dotted).not.toBe(dashed);

    const definition = segment();
    definition.lines[0].arrow = "forward";
    const forward = svg(renderFeynmanSvg(definition));
    definition.lines[0].arrow = "reverse";
    const reverse = svg(renderFeynmanSvg(definition));
    expect(fermion.querySelector("polygon")).toBeNull();
    expect(
      forward.querySelector("polygon")?.getAttribute("points"),
    ).toBeTruthy();
    expect(
      reverse.querySelector("polygon")?.getAttribute("points"),
    ).toBeTruthy();
    expect(forward.querySelector("polygon")?.getAttribute("points")).not.toBe(
      reverse.querySelector("polygon")?.getAttribute("points"),
    );
    expect(reverse.querySelector("path[stroke]")?.getAttribute("d")).toBe(
      straight,
    );
    expect(fermion.querySelectorAll("circle")).toHaveLength(1);
  });

  it("outlines Unicode labels while keeping markup inert and the background transparent", () => {
    const definition = segment("photon");
    definition.lines[0].label = "γ <script> e⁻ & q̄";
    definition.lines[0].momentum = "p₁";
    const labeled = svg(renderFeynmanSvg(definition));
    expect(labeled.textContent).toContain(definition.lines[0].label);
    expect(labeled.textContent).toContain(definition.lines[0].momentum);
    expect(
      labeled.querySelector("script, image, foreignObject, text"),
    ).toBeNull();
    expect(labeled.querySelectorAll("path").length).toBeGreaterThan(2);
    expect(labeled.querySelector("rect")).toBeNull();
  });

  it("reverses the momentum arrow independently of the particle line and preserves text-only labels", () => {
    const definition = segment();
    const [line] = definition.lines;
    line.arrow = "reverse";
    line.momentum = "p₁";
    line.bend = 85;
    const original = svg(renderFeynmanSvg(definition));
    expect(original.textContent).toContain("p₁");
    expect(original.querySelector("[data-feynman-momentum]")).toBeNull();

    line.momentumArrow = "forward";
    const forward = svg(renderFeynmanSvg(definition));
    line.momentumArrow = "reverse";
    const reverse = svg(renderFeynmanSvg(definition));
    const particle = '[data-feynman-line="line"]';
    const momentum = '[data-feynman-momentum="line"]';
    expect(forward.querySelector(particle)?.outerHTML).toBe(
      original.querySelector(particle)?.outerHTML,
    );
    expect(reverse.querySelector(particle)?.outerHTML).toBe(
      original.querySelector(particle)?.outerHTML,
    );
    const geometry = (root: Element) =>
      [
        ...root.querySelectorAll(
          `${momentum} :is(path, line, polyline, polygon)`,
        ),
      ].map((element) => element.outerHTML);
    expect(geometry(forward).length).toBeGreaterThan(0);
    expect(geometry(reverse).length).toBeGreaterThan(0);
    expect(geometry(forward)).not.toEqual(geometry(reverse));

    line.momentumArrow = "none";
    const textOnly = svg(renderFeynmanSvg(definition));
    expect(textOnly.textContent).toContain("p₁");
    expect(textOnly.querySelector(momentum)).toBeNull();
    line.momentumArrow = "forward";
    line.momentum = " ";
    expect(geometry(svg(renderFeynmanSvg(definition))).length).toBeGreaterThan(
      0,
    );
  });

  it("rejects invalid endpoints and geometry without invalidating the figure fallback", () => {
    const definition = segment();
    const figure: FigureObject = {
      id: "feynman-test",
      type: "figure",
      name: "Feynman diagram",
      alt: "Feynman diagram",
      assetId: "source",
      visible: true,
      locked: false,
      opacity: 1,
      transform: { x: 0, y: 0, width: 900, height: 540, rotation: 0 },
      metadata: { feynmanDiagram: definition },
    };
    expect(readFigureFeynmanDiagram(figure)).toEqual(definition);
    for (const invalid of [
      {
        ...definition,
        vertices: [...definition.vertices, definition.vertices[0]],
      },
      {
        ...definition,
        vertices: [
          { ...definition.vertices[0], x: Infinity },
          definition.vertices[1],
        ],
      },
      { ...definition, lines: [{ ...definition.lines[0], to: "missing" }] },
      { ...definition, lines: [{ ...definition.lines[0], bend: 161 }] },
      {
        ...definition,
        lines: [{ ...definition.lines[0], momentumArrow: "sideways" }],
      },
    ]) {
      figure.metadata.feynmanDiagram = invalid;
      expect(() =>
        renderFeynmanSvg(invalid as FeynmanDiagramDefinition),
      ).toThrow();
      expect(readFigureFeynmanDiagram(figure)).toBeUndefined();
    }
  });
});
