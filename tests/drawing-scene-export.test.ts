// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { URL as NodeURL } from "node:url";
import { inflateSync } from "node:zlib";
import { jsPDF } from "jspdf";
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SlideScene } from "../src/components/SlideScene";
import { exportDeckPdf, renderSlideSvg } from "../src/lib/export";
import {
  localTexInputFingerprint,
  localTexInputs,
} from "../src/lib/equation-renderer";
import { createDemoDeck, type Deck, type ShapeObject } from "../src/lib/model";
import { lineEndpoints, shapeGeometry } from "../src/lib/shape-geometry";
import { createTemplateSlide } from "../src/lib/slide-templates";

// Use the library's real ESM implementation rather than its Node-resolved UMD
// entry, which expects a browser-global jsPDF in the jsdom environment.
vi.mock("svg2pdf.js", () => import("svg2pdf.js/dist/svg2pdf.es.js"));

function shape(overrides: Partial<ShapeObject> = {}): ShapeObject {
  return {
    id: "test-arrow",
    type: "shape",
    name: "Scientific callout",
    shape: "arrow",
    transform: { x: 110, y: 90, width: 300, height: 120, rotation: 15 },
    opacity: 0.5,
    visible: true,
    locked: false,
    metadata: {},
    fill: "none",
    stroke: "#123456",
    strokeWidth: 3,
    strokeStyle: "dashed",
    line: { start: { x: 0, y: 1 }, end: { x: 1, y: 0 } },
    ...overrides,
  };
}

function drawingDeck(objects: ShapeObject[] = [shape()]): Deck {
  const deck = createDemoDeck();
  deck.slides = [{ ...deck.slides[0], title: "Vector drawing", objects }];
  deck.pageNumbers = undefined;
  deck.assets = [];
  return deck;
}

function blobBytes(blob: Blob): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(Buffer.from(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

function pdfStreams(source: string): string[] {
  return [...source.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)].map(
    (match) => {
      const bytes = Buffer.from(match[1], "latin1");
      try {
        return inflateSync(bytes).toString("latin1");
      } catch {
        return bytes.toString("latin1");
      }
    },
  );
}

describe("vector drawing scenes and export", () => {
  let host: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve(), add: vi.fn() },
    });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal(
      "FontFace",
      class {
        async load() {
          return this;
        }
      },
    );
    vi.stubGlobal("fetch", async (url: URL) => {
      const bytes = await readFile(
        new NodeURL(
          `../public/fonts/${url.pathname.split("/").pop()!}`,
          import.meta.url,
        ),
      );
      return {
        ok: true,
        arrayBuffer: async () => Uint8Array.from(bytes).buffer,
      };
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("uses explicit vector arrowheads and the same dashed transparent geometry in the scene and SVG", async () => {
    const deck = drawingDeck();
    const arrow = deck.slides[0].objects[0] as ShapeObject;
    await act(async () =>
      root.render(createElement(SlideScene, { deck, slide: deck.slides[0] })),
    );
    const exported = await renderSlideSvg(deck, deck.slides[0], 0);
    const editorPath = host.querySelector("g > path")!;
    const exportPath = exported.querySelector("g > path")!;
    expect(exportPath.getAttribute("d")).toBe(editorPath.getAttribute("d"));
    expect(exportPath.getAttribute("stroke-dasharray")).toBe("12 6");
    expect(exportPath.getAttribute("fill")).toBe("none");
    const head = exported.querySelector("polygon")!;
    expect(head.getAttribute("points")?.startsWith("300,0 ")).toBe(true);
    expect(head.getAttribute("points")).toBe(
      host.querySelector("polygon")!.getAttribute("points"),
    );
    expect(head.getAttribute("fill")).toBe(arrow.stroke);
    expect(exported.querySelector("g")?.getAttribute("opacity")).toBe("0.5");
    expect(exported.querySelector("g")?.getAttribute("transform")).toBe(
      "translate(110 90) rotate(15 150 60)",
    );
    expect(exported.querySelector("marker,image,foreignObject")).toBeNull();
  });

  it("handles reversed and two-headed lines without nonfinite geometry or oversized heads", () => {
    const object = shape({
      shape: "line",
      strokeStyle: "dotted",
      startArrow: true,
      endArrow: true,
      transform: { x: 0, y: 0, width: 9, height: 20, rotation: 0 },
      line: { start: { x: 1, y: 0 }, end: { x: 0, y: 0 } },
    });
    const primitives = shapeGeometry(object);
    expect(primitives).toHaveLength(3);
    expect(primitives[0].attributes.d).toBe("M 6 0 L 3 0");
    expect(primitives[0].attributes["stroke-dasharray"]).toBe("0 6");
    const headPoints = String(primitives[1].attributes.points)
      .split(" ")
      .map((point) => point.split(",").map(Number));
    expect(headPoints.map((point) => point[0])).toEqual([9, 6, 6]);
    expect(headPoints[1][1]).toBeCloseTo(-1.65);
    expect(headPoints[2][1]).toBeCloseTo(1.65);
    expect(JSON.stringify(primitives)).not.toMatch(/NaN|Infinity/);
    expect(lineEndpoints(object)).toEqual({
      start: { x: 9, y: 0 },
      end: { x: 0, y: 0 },
    });
    object.line!.end = { ...object.line!.start };
    expect(shapeGeometry(object)).toHaveLength(1);
    expect(shapeGeometry(object)[0].attributes.d).toBe("M 9 0 L 9 0");
    expect(shapeGeometry(shape({ endArrow: false }))).toHaveLength(1);
  });

  it("selects lines by a widened stroke and edits only their endpoints", async () => {
    const deck = drawingDeck();
    const onPointer = vi.fn();
    const onResize = vi.fn();
    const onEndpoint = vi.fn();
    await act(async () =>
      root.render(
        createElement(SlideScene, {
          deck,
          slide: deck.slides[0],
          selected: ["test-arrow"],
          onPointer,
          onResize,
          onEndpoint,
        }),
      ),
    );
    const hit = host.querySelector("[data-line-hit]")!;
    expect(hit.getAttribute("pointer-events")).toBe("stroke");
    expect(hit.getAttribute("stroke-width")).toBe("16");
    expect(host.querySelector("g > rect[fill=transparent]")).toBeNull();
    expect(host.querySelectorAll(".endpoint-handle")).toHaveLength(2);
    expect(host.querySelector(".resize-handle")).toBeNull();
    await act(async () =>
      host
        .querySelector(".endpoint-handle")!
        .dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })),
    );
    expect(onEndpoint).toHaveBeenCalledOnce();
    expect(onEndpoint.mock.calls[0][2]).toBe("start");
    expect(onPointer).not.toHaveBeenCalled();
    expect(onResize).not.toHaveBeenCalled();
  });

  it("hides endpoint and corner handles for locked or grouped objects", async () => {
    for (const object of [
      shape({ locked: true }),
      shape({ groupId: "group-1" }),
      shape({ shape: "rect", locked: true }),
      shape({ shape: "ellipse", groupId: "group-1" }),
    ]) {
      const deck = drawingDeck([object]);
      await act(async () =>
        root.render(
          createElement(SlideScene, {
            deck,
            slide: deck.slides[0],
            selected: [object.id],
            onPointer: vi.fn(),
            onResize: vi.fn(),
            onEndpoint: vi.fn(),
          }),
        ),
      );
      expect(host.querySelector(".selection")).not.toBeNull();
      expect(host.querySelector(".endpoint-handle,.resize-handle")).toBeNull();
    }
  });

  it("keeps individual corner and endpoint handles screen-sized as the scene zooms", async () => {
    const line = shape();
    const rectangle = shape({
      id: "test-rectangle",
      shape: "rect",
      line: undefined,
    });
    const deck = drawingDeck([line, rectangle]);
    const props = {
      deck,
      slide: deck.slides[0],
      selected: [line.id, rectangle.id],
      onResize: vi.fn(),
      onEndpoint: vi.fn(),
    };
    for (const guideScale of [0.5, 2]) {
      await act(async () =>
        root.render(createElement(SlideScene, { ...props, guideScale })),
      );
      const corners = host.querySelectorAll('.selection > rect[fill="white"]');
      expect(corners).toHaveLength(4);
      for (const corner of corners) {
        expect(Number(corner.getAttribute("width")) * guideScale).toBe(12);
        expect(Number(corner.getAttribute("height")) * guideScale).toBe(12);
      }
      const resize = host.querySelectorAll(".resize-handle");
      expect(resize).toHaveLength(1);
      expect(Number(resize[0].getAttribute("x")) + 6 / guideScale).toBe(
        rectangle.transform.width,
      );
      expect(Number(resize[0].getAttribute("y")) + 6 / guideScale).toBe(
        rectangle.transform.height,
      );
      const endpoints = host.querySelectorAll(".endpoint-handle");
      expect(endpoints).toHaveLength(2);
      for (const endpoint of endpoints)
        expect(Number(endpoint.getAttribute("r")) * guideScale * 2).toBe(14);
    }
  });

  it("draws a single group outline with zoom-sized controls only while editing", async () => {
    const groupId = "group-1";
    const objects = [
      shape({ id: "first", shape: "rect", groupId }),
      shape({ id: "second", shape: "ellipse", groupId }),
    ];
    const deck = drawingDeck(objects);
    const props = {
      deck,
      slide: deck.slides[0],
      selected: objects.map((object) => object.id),
      guideScale: 0.5,
      groupHandles: {
        bounds: { x: 110, y: 10, width: 300, height: 120 },
        canResize: true,
        onResize: vi.fn(),
        onRotate: vi.fn(),
      },
    };
    await act(async () => root.render(createElement(SlideScene, props)));
    const outline = host.querySelector("[data-group-selection] > rect")!;
    const resize = host.querySelector('[aria-label="Resize group"]')!;
    const rotate = host.querySelector('[aria-label="Rotate group"]')!;
    expect(outline.getAttribute("width")).toBe("300");
    expect(outline.getAttribute("vector-effect")).toBe("non-scaling-stroke");
    expect(resize.getAttribute("width")).toBe("28");
    expect(rotate.getAttribute("r")).toBe("14");
    expect(Number(rotate.getAttribute("cy"))).toBeGreaterThanOrEqual(14);
    expect(host.querySelector(".selection")).toBeNull();
    await act(async () => {
      resize.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
      rotate.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true }));
    });
    expect(props.groupHandles.onResize).toHaveBeenCalledOnce();
    expect(props.groupHandles.onRotate).toHaveBeenCalledOnce();
    await act(async () =>
      root.render(
        createElement(SlideScene, {
          ...props,
          groupHandles: { ...props.groupHandles, canResize: false },
        }),
      ),
    );
    expect(host.querySelector('[aria-label="Resize group"]')).toBeNull();
    expect(host.querySelector('[aria-label="Rotate group"]')).not.toBeNull();
    await act(async () =>
      root.render(createElement(SlideScene, { ...props, playback: true })),
    );
    expect(host.querySelector("[data-group-selection]")).toBeNull();
  });

  it("captures drawing above existing objects and keeps previews and guides out of playback and exports", async () => {
    const deck = drawingDeck();
    let captureTarget: SVGSVGElement | null = null;
    const onDrawStart = vi.fn((event) => {
      captureTarget = event.currentTarget;
    });
    const onPointer = vi.fn();
    const onBackground = vi.fn();
    const props = {
      deck,
      slide: deck.slides[0],
      drawing: true,
      onDrawStart,
      onPointer,
      onBackground,
      draftShape: shape({ id: "draft-only" }),
      guides: [{ axis: "x" as const, position: 400 }],
    };
    await act(async () => root.render(createElement(SlideScene, props)));
    expect(host.querySelector("[data-drawing-preview]")).not.toBeNull();
    expect(
      host.querySelector("[data-alignment-guides] path")?.getAttribute("d"),
    ).toBe("M 400 0 V 900");
    await act(async () =>
      host
        .querySelector("[data-line-hit]")!
        .dispatchEvent(
          new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
        ),
    );
    expect(onDrawStart).toHaveBeenCalledOnce();
    expect(captureTarget).toBe(host.querySelector("svg"));
    expect(onPointer).not.toHaveBeenCalled();
    expect(onBackground).not.toHaveBeenCalled();
    await act(async () =>
      root.render(createElement(SlideScene, { ...props, playback: true })),
    );
    expect(
      host.querySelector("[data-drawing-preview],[data-alignment-guides]"),
    ).toBeNull();
    const exported = await renderSlideSvg(deck, deck.slides[0], 0);
    expect(
      exported.querySelector(
        "[data-drawing-preview],[data-alignment-guides],[data-line-hit],.selection",
      ),
    ).toBeNull();
    expect(exported.querySelectorAll("polygon")).toHaveLength(1);
  });

  it("converts dashed arrows and unfilled outlines into real PDF paths without rasterization", async () => {
    // This uses the genuine svg2pdf converter. Shape-only scenes require no
    // mocked SVG text metrics, and jsPDF embeds the real bundled Inter fonts.
    const deck = drawingDeck([
      shape(),
      shape({ id: "outline", shape: "ellipse", strokeStyle: "dotted" }),
    ]);
    const bytes = await blobBytes(await exportDeckPdf(deck));
    const source = bytes.toString("latin1");
    expect(source).toMatch(/^%PDF-/);
    expect(source).not.toContain("/Subtype /Image");
    const streams = pdfStreams(source);
    const drawingStream = streams.find((stream) => /\nS\n/.test(stream));
    expect(drawingStream).toBeDefined();
    expect(drawingStream).toMatch(/\[[\d. ]+\] 0\. d/);
    expect(drawingStream).toMatch(/\n[\d.\- ]+ l\n/);
    expect(drawingStream).toMatch(/\nf\n/); // Solid arrowhead polygon.
    expect(drawingStream).toContain("/GS1 gs"); // Half-opacity shape.
  });

  it("scales saved Local LaTeX vectors consistently in playback, SVG and PDF", async () => {
    const deck = createDemoDeck();
    const slide = deck.slides[0];
    const equation = slide.objects.find(
      (object) => object.type === "equation",
    )!;
    slide.objects = [equation];
    deck.slides = [slide];
    deck.assets = [];
    deck.pageNumbers = undefined;
    equation.renderer = "local-latex";
    equation.renderScale = 2;
    equation.localTex = { engine: "latex", preamble: "" };
    equation.localTex.render = {
      svg: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30" viewBox="0 0 40 30"><path d="M0 0L40 0L40 30Z" fill="#123456"/></svg>',
      width: 40,
      height: 30,
      inputFingerprint: localTexInputFingerprint(localTexInputs(equation, deck)),
      profile: {
        engine: "latex",
        engineVersion: "fixture",
        converterVersion: "fixture",
        dependencies: [],
      },
      warnings: [],
    };
    const onMetrics = vi.fn();
    await act(async () =>
      root.render(
        createElement(SlideScene, { deck, slide, playback: true, onMetrics }),
      ),
    );
    expect(
      host.querySelector('g[aria-label][transform="scale(2)"] path'),
    ).not.toBeNull();
    expect(onMetrics).toHaveBeenCalledWith(equation.id, 80, 60);
    const svg = await renderSlideSvg(deck, slide, 0);
    expect(
      svg.querySelector('svg[width="80"][height="60"] path'),
    ).not.toBeNull();

    const pdf = await blobBytes(await exportDeckPdf(deck));
    const source = pdf.toString("latin1");
    expect(source).not.toContain("/Subtype /Image");
    const drawing = pdfStreams(source).find((stream) =>
      stream.includes("40. 30. l"),
    );
    expect(drawing).toContain("2. 0. 0. 2. 0. 0. cm");
  });

  it("exports all six Keynote-inspired layouts as PDF text and vector shapes", async () => {
    const deck = createDemoDeck();
    deck.assets = [];
    deck.pageNumbers = undefined;
    deck.slides = (
      [
        "minimal-white",
        "minimal-black",
        "minimal-white-content",
        "minimal-black-content",
        "color-statement",
        "figure-showcase",
      ] as const
    ).map((id) => createTemplateSlide(id, deck.theme));

    // jsdom has no browser text geometry. Measure the real bundled Inter glyphs
    // with jsPDF, then supply that width through the browser measurement APIs.
    // The exporter, svg2pdf converter and PDF font validation are unchanged.
    const metrics = new jsPDF({ unit: "px", hotfixes: ["px_scaling"] });
    for (const weight of [400, 500, 600, 700]) {
      const name = `inter-${weight}.ttf`;
      const bytes = await readFile(
        new NodeURL(`../public/fonts/${name}`, import.meta.url),
      );
      metrics.addFileToVFS(name, bytes.toString("base64"));
      metrics.addFont(
        name,
        "Inter",
        weight === 400 ? "normal" : weight === 700 ? "bold" : `${weight}normal`,
      );
    }
    const measure = (text: string, fontSize: number, fontWeight: number) => {
      metrics.setFont(
        "Inter",
        fontWeight === 400
          ? "normal"
          : fontWeight === 700
            ? "bold"
            : `${fontWeight}normal`,
      );
      metrics.setFontSize(fontSize * 0.75); // CSS px to PDF points.
      return metrics.getTextWidth(text);
    };
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText(this: { font: string }, text: string) {
        const size = Number(this.font.match(/([\d.]+)px/)?.[1] ?? 16);
        const weight = Number(
          this.font.match(/\b(400|500|600|700)\b/)?.[1] ?? 400,
        );
        return { width: measure(text, size, weight) };
      },
    } as CanvasRenderingContext2D);
    const originalGetBBox = Object.getOwnPropertyDescriptor(
      SVGElement.prototype,
      "getBBox",
    );
    Object.defineProperty(SVGElement.prototype, "getBBox", {
      configurable: true,
      value(this: SVGElement) {
        return {
          x: 0,
          y: 0,
          width: measure(
            this.textContent ?? "",
            Number(this.getAttribute("font-size")?.replace("px", "") ?? 16),
            Number(this.getAttribute("font-weight")) || 400,
          ),
          height: 16,
        };
      },
    });
    try {
      const bytes = await blobBytes(await exportDeckPdf(deck));
      const source = bytes.toString("latin1");
      expect(source).toMatch(/^%PDF-/);
      expect([...source.matchAll(/\/Type \/Page\b/g)]).toHaveLength(6);
      expect(source).not.toContain("/Subtype /Image");
      expect(source).toContain("/FontFile2");
      expect(source).toContain("/ToUnicode");
      const pageStreams = pdfStreams(source).filter((stream) =>
        /\bBT\b/.test(stream),
      );
      expect(pageStreams).toHaveLength(6);
      for (const stream of pageStreams) {
        expect(stream).toMatch(/\/F\d+ [\d.]+ Tf/);
        expect(stream).toMatch(/<[\da-f]+> Tj/i);
      }
      // The showcase's editable orbit ellipses become PDF Bezier curves,
      // strokes and fills rather than a flattened image or empty placeholder.
      expect(pageStreams[5]).toMatch(/\n[\d.\- ]+ c\n/);
      expect(pageStreams[5]).toMatch(/\nS\n/);
      expect(pageStreams[5]).toMatch(/\nf\n/);
    } finally {
      if (originalGetBBox)
        Object.defineProperty(SVGElement.prototype, "getBBox", originalGetBBox);
      else Reflect.deleteProperty(SVGElement.prototype, "getBBox");
    }
  });
});
