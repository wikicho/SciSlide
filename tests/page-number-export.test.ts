// @vitest-environment jsdom
import { readFile } from "node:fs/promises";
import { URL as NodeURL } from "node:url";
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import JSZip from "jszip";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PresenterDisplay } from "../src/components/PresenterApp";
import { SlideScene } from "../src/components/SlideScene";
import {
  createBlankSlide,
  createDemoDeck,
  DEFAULT_PAGE_NUMBERS,
  resolvePageNumber,
  validateDeck,
  type Deck,
  type ShapeObject,
} from "../src/lib/model";
import {
  exportDeckPdf,
  exportSlideSvg,
  getPdfExportPages,
  renderSlideSvg,
} from "../src/lib/export";
import { exportDeckPptx } from "../src/lib/export-pptx";

const converter = vi.hoisted(() => ({ scenes: [] as SVGSVGElement[] }));
// Inspect each scene handed to the converter; jsPDF and bundled TTFs are real.
vi.mock("svg2pdf.js", () => ({
  svg2pdf: vi.fn(async (svg: SVGSVGElement) => {
    converter.scenes.push(svg.cloneNode(true) as SVGSVGElement);
  }),
}));

function shape(id: string, step?: number): ShapeObject {
  return {
    id,
    name: id,
    type: "shape",
    shape: "rect",
    transform: { x: 100, y: 100, width: 100, height: 100, rotation: 0 },
    opacity: 1,
    visible: true,
    locked: false,
    metadata: {},
    fill: "#123456",
    stroke: "none",
    strokeWidth: 0,
    ...(step === undefined
      ? {}
      : { build: { step, effect: "appear" as const, durationMs: 250 } }),
  };
}

function numberedDeck(): Deck {
  const deck = createDemoDeck();
  deck.assets = [];
  deck.slides = [
    {
      ...createBlankSlide(),
      title: "Title",
      objects: [shape("title-initial"), shape("title-late", 4)],
    },
    {
      ...createBlankSlide(),
      title: "First numbered",
      objects: [
        shape("numbered-initial"),
        shape("numbered-late", 7),
        shape("same-step", 7),
        { ...shape("hidden-late", 100), visible: false },
      ],
    },
    { ...createBlankSlide(), title: "Last", objects: [shape("last")] },
  ];
  deck.pageNumbers = {
    ...DEFAULT_PAGE_NUMBERS,
    firstSlide: 2,
    startAt: 7,
    format: "number-total",
    hideFirst: true,
  };
  return deck;
}

function roleScopedDeck(): Deck {
  const deck = numberedDeck();
  const slide = (
    title: string,
    audienceUse?: Deck["slides"][number]["audienceUse"],
    step?: number,
  ) => ({
    ...createBlankSlide(),
    title,
    audienceUse,
    objects: step === undefined ? [] : [shape(`shape-${step}`, step)],
  });
  deck.slides = [
    slide("Leading backup", "backup"),
    slide("Opening handout", "handout"),
    slide("First main"),
    slide("Numbering boundary", "backup", 9),
    slide("Second main", undefined, 5),
    slide("Handout notes", "handout", 7),
    slide("Last main"),
    slide("Trailing backup", "backup"),
  ];
  deck.pageNumbers!.firstSlide = 4;
  return deck;
}

function blobBytes(blob: Blob): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(blob);
  });
}

describe("logical slide numbering and build PDF pages", () => {
  beforeEach(() => {
    converter.scenes = [];
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    Object.defineProperty(document, "fonts", {
      configurable: true,
      value: { ready: Promise.resolve(), add() {} },
    });
    vi.stubGlobal(
      "FontFace",
      class {
        async load() {
          return this;
        }
      },
    );
    vi.stubGlobal("fetch", async (url: URL) => {
      const filename = url.pathname.split("/").pop()!;
      const bytes = await readFile(
        new NodeURL(`../public/fonts/${filename}`, import.meta.url),
      );
      return {
        ok: true,
        arrayBuffer: async () => Uint8Array.from(bytes).buffer,
      };
    });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: text.length * 10 }),
    } as CanvasRenderingContext2D);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it("starts counting at the chosen slide while preserving absent-field hideFirst behavior", () => {
    const deck = numberedDeck();
    expect(deck.slides.map((_, i) => resolvePageNumber(deck, i)?.text)).toEqual(
      [undefined, "7 / 8", "8 / 8"],
    );
    delete deck.pageNumbers!.firstSlide;
    expect(deck.slides.map((_, i) => resolvePageNumber(deck, i)?.text)).toEqual(
      [undefined, "8 / 9", "9 / 9"],
    );
    deck.pageNumbers!.firstSlide = 1;
    expect(resolvePageNumber(deck, 0)?.text).toBe("7 / 9");
    deck.pageNumbers!.firstSlide = 3;
    deck.slides.pop();
    expect(deck.slides.every((_, i) => !resolvePageNumber(deck, i))).toBe(true);
  });

  it("validates first-slide settings and retains them in an independent snapshot", () => {
    const deck = numberedDeck();
    const snapshot = validateDeck(deck);
    expect(snapshot.pageNumbers?.firstSlide).toBe(2);
    snapshot.pageNumbers!.firstSlide = 3;
    expect(deck.pageNumbers?.firstSlide).toBe(2);
    for (const firstSlide of [0, -1, 1.5, 1001, NaN, Infinity, null, "2"]) {
      expect(() =>
        validateDeck({
          ...deck,
          pageNumbers: { ...deck.pageNumbers, firstSlide },
        }),
      ).toThrow();
    }
  });

  it("counts within each role scope after the original first-slide boundary", () => {
    const deck = roleScopedDeck();
    const numbers = (scope: Parameters<typeof resolvePageNumber>[2]) =>
      deck.slides.map(
        (_, index) => resolvePageNumber(deck, index, scope)?.text,
      );
    expect(numbers("all")).toEqual([
      undefined,
      undefined,
      undefined,
      "7 / 11",
      "8 / 11",
      "9 / 11",
      "10 / 11",
      "11 / 11",
    ]);
    expect(numbers("main")).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      "7 / 8",
      undefined,
      "8 / 8",
      undefined,
    ]);
    expect(numbers("handout")).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      "7 / 9",
      "8 / 9",
      "9 / 9",
      undefined,
    ]);

    delete deck.pageNumbers!.firstSlide;
    expect(numbers("main")).toEqual([
      undefined,
      undefined,
      undefined,
      undefined,
      "8 / 9",
      undefined,
      "9 / 9",
      undefined,
    ]);
    expect(numbers("handout")).toEqual([
      undefined,
      undefined,
      "8 / 11",
      undefined,
      "9 / 11",
      "10 / 11",
      "11 / 11",
      undefined,
    ]);
  });

  it("uses only main slides in presenter navigation and both preview numbers", async () => {
    const deck = roleScopedDeck();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    const onAction = vi.fn();
    const startedAt = Date.now();
    const render = (slideIndex: number, resumeSlideId?: string) =>
      act(async () =>
        root.render(
          createElement(PresenterDisplay, {
            deck,
            onAction,
            state: {
              slideId: deck.slides[slideIndex].id,
              step: 0,
              startedAt,
              resumeSlideId,
            },
          }),
        ),
      );
    const previews = () =>
      Array.from(host.querySelectorAll(".presenter-previews > section"));
    const numbers = () =>
      previews().map(
        (section) => section.querySelector(".slide-page-number")?.textContent,
      );
    try {
      await render(4);
      expect(previews()[0].querySelector("h2")?.textContent).toBe(
        "Current · 2 / 3 · Step 0",
      );
      expect(numbers()).toEqual(["7 / 8", "8 / 8"]);
      await render(3, deck.slides[4].id);
      expect(previews()[0].querySelector("h2")?.textContent).toBe(
        "Current · Backup slide · Step 0",
      );
      expect(numbers()).toEqual([undefined, "7 / 8"]);
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });

  it("keeps live scenes and standalone SVG numbers equal after changing slide order", async () => {
    const deck = numberedDeck();
    deck.slides.reverse();
    const host = document.createElement("div");
    document.body.append(host);
    const root = createRoot(host);
    try {
      for (const [index, slide] of deck.slides.entries()) {
        await act(async () =>
          root.render(createElement(SlideScene, { deck, slide })),
        );
        const document = new DOMParser().parseFromString(
          new TextDecoder().decode(
            await blobBytes(await exportSlideSvg(deck, slide)),
          ),
          "image/svg+xml",
        );
        const expected = [undefined, "7 / 8", "8 / 8"][index];
        expect(host.querySelector(".slide-page-number")?.textContent).toBe(
          expected,
        );
        expect(document.querySelector("[data-page-number]")?.textContent).toBe(
          expected,
        );
      }
    } finally {
      await act(async () => root.unmount());
      host.remove();
    }
  });

  it("expands only populated live build steps with original logical numbers and total", async () => {
    const deck = numberedDeck();
    const before = structuredClone(deck);
    const pages = getPdfExportPages(deck, true);
    expect(
      pages.map(({ slideIndex, presentationStep }) => [
        slideIndex,
        presentationStep,
      ]),
    ).toEqual([
      [0, 0],
      [0, 4],
      [1, 0],
      [1, 7],
      [2, 0],
    ]);
    expect(pages[2].slide).toBe(deck.slides[1]);
    const prepared: string[] = [];
    const pdf = await exportDeckPdf(deck, {
      includeBuildSteps: true,
      prepareSvg: (svg) =>
        prepared.push(svg.querySelector("title")!.textContent!),
    });
    const source = new TextDecoder("latin1").decode(await blobBytes(pdf));
    expect(source.startsWith("%PDF-")).toBe(true);
    expect(source.match(/\/Type \/Page\b/g)).toHaveLength(5);
    expect(prepared).toEqual([
      "Title",
      "Title",
      "First numbered",
      "First numbered",
      "Last",
    ]);
    expect(
      converter.scenes.map(
        (svg) => svg.querySelector("[data-page-number]")?.textContent,
      ),
    ).toEqual([undefined, undefined, "7 / 8", "7 / 8", "8 / 8"]);
    const objects = (svg: SVGSVGElement) =>
      [...svg.querySelectorAll("g > title")].map((title) => title.textContent);
    expect(converter.scenes.map(objects)).toEqual([
      ["title-initial"],
      ["title-initial", "title-late"],
      ["numbered-initial"],
      ["numbered-initial", "numbered-late", "same-step"],
      ["last"],
    ]);
    expect(deck).toEqual(before);
  });

  it("keeps one final-state PDF page per slide by default", async () => {
    const deck = numberedDeck();
    await exportDeckPdf(deck);
    expect(converter.scenes).toHaveLength(3);
    expect(converter.scenes[0].textContent).toContain("title-late");
    expect(converter.scenes[1].textContent).toContain("numbered-late");
    expect(
      converter.scenes.map(
        (svg) => svg.querySelector("[data-page-number]")?.textContent,
      ),
    ).toEqual([undefined, "7 / 8", "8 / 8"]);
  });

  it("exports Main and Handout build pages with scoped numbers and the physical boundary", async () => {
    const deck = roleScopedDeck();
    const before = structuredClone(deck);
    const indices = (mode: "all" | "handout") =>
      getPdfExportPages(deck, true, mode).map(
        ({ slideIndex, presentationStep }) => [slideIndex, presentationStep],
      );
    expect(indices("handout")).toEqual([
      [1, 0],
      [2, 0],
      [4, 0],
      [4, 5],
      [5, 0],
      [5, 7],
      [6, 0],
    ]);
    expect(indices("all")).toContainEqual([3, 9]);
    const pdf = await exportDeckPdf(deck, {
      handout: true,
      includeBuildSteps: true,
    });
    const source = new TextDecoder("latin1").decode(await blobBytes(pdf));
    expect(source.match(/\/Type \/Page\b/g)).toHaveLength(7);
    expect(
      converter.scenes.map(
        (svg) => svg.querySelector("[data-page-number]")?.textContent,
      ),
    ).toEqual([
      undefined,
      undefined,
      "7 / 9",
      "7 / 9",
      "8 / 9",
      "8 / 9",
      "9 / 9",
    ]);
    expect(deck).toEqual(before);

    const svg = await renderSlideSvg(deck, deck.slides[3], 3);
    expect(svg.querySelector("[data-page-number]")?.textContent).toBe("7 / 11");
    await expect(
      exportDeckPdf({ ...deck, slides: [deck.slides[3]] }, { handout: true }),
    ).rejects.toThrow("No slides are included in the handout.");
  });

  it("keeps imported font identities stable when an earlier object appears at a later build", async () => {
    const deck = numberedDeck();
    deck.assets = await Promise.all(
      [400, 700].map(async (weight) => {
        const bytes = await readFile(
          new NodeURL(`../public/fonts/inter-${weight}.ttf`, import.meta.url),
        );
        const face = `<style>@font-face{font-family:FigureFont;src:url(data:font/ttf;base64,${bytes.toString("base64")}) format('truetype');font-weight:400}</style>`;
        return {
          id: `figure-font-${weight}`,
          name: `labels-${weight}.svg`,
          mime: "image/svg+xml",
          dataUrl: `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">${face}<text y="30" font-family="FigureFont">Label</text></svg>`)}`,
          width: 100,
          height: 100,
        };
      }),
    );
    const figure = (id: string, step?: number) => ({
      ...shape(id, step),
      type: "figure" as const,
      assetId: `figure-font-${step === undefined ? 700 : 400}`,
      alt: id,
    });
    deck.slides[0].objects = [
      figure("late-figure", 4),
      figure("initial-figure"),
    ];
    const initial = await renderSlideSvg(deck, deck.slides[0], 0, undefined, {
      presentationStep: 0,
    });
    const final = await renderSlideSvg(deck, deck.slides[0], 0, undefined, {
      presentationStep: 4,
    });
    const fontFamilies = (svg: SVGSVGElement) =>
      [...svg.querySelectorAll("svg[data-figure-viewport] text")].map((node) =>
        node.getAttribute("font-family"),
      );
    expect(fontFamilies(initial)).toEqual(["slide-0-object-1-font-0"]);
    expect(fontFamilies(final)).toEqual([
      "slide-0-object-0-font-0",
      "slide-0-object-1-font-0",
    ]);
  });

  it("writes the same chosen first-slide numbers into native PowerPoint text", async () => {
    const deck = numberedDeck();
    const zip = await JSZip.loadAsync(
      await blobBytes(await exportDeckPptx(deck)),
    );
    const numbers: Array<string | undefined> = [];
    for (let index = 1; index <= 3; index++) {
      const document = new DOMParser().parseFromString(
        await zip.file(`ppt/slides/slide${index}.xml`)!.async("string"),
        "application/xml",
      );
      const texts = [
        ...document.getElementsByTagNameNS(
          "http://schemas.openxmlformats.org/drawingml/2006/main",
          "t",
        ),
      ].map((node) => node.textContent!);
      numbers.push(texts.find((text) => /^\d+ \/ \d+$/.test(text)));
    }
    expect(numbers).toEqual([undefined, "7 / 8", "8 / 8"]);
  });
});
