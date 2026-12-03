import { DEFAULT_PAGE_NUMBERS, newId } from "./model";
import type {
  BaseSlideObject,
  Deck,
  PosterSettings,
  ShapeObject,
  Slide,
  SlideObject,
  TextObject,
} from "./model";

export const POSTER_PAPER_SIZES = [
  { id: "A0", name: "A0", widthMm: 841, heightMm: 1189 },
  { id: "A1", name: "A1", widthMm: 594, heightMm: 841 },
] as const;

export const POSTER_LAYOUTS = [
  {
    id: "poster-two-column",
    name: "Two-column poster",
    description:
      "Background and methods beside a large result and conclusions.",
    category: "scientific",
  },
  {
    id: "poster-three-column",
    name: "Three-column poster",
    description: "A clear research story with a dedicated central figure.",
    category: "scientific",
  },
] as const;

export type PosterLayoutId = (typeof POSTER_LAYOUTS)[number]["id"];

const PX_PER_MM = 96 / 25.4;
const colors = {
  ink: "#17263c",
  muted: "#526479",
  accent: "#237e76",
  pale: "#eef5f4",
  line: "#d5e4e0",
};

/** Keep full precision: px96 is a physical unit, not the figure's raster DPI. */
export function posterSize(settings: PosterSettings): Deck["slideSize"] {
  const paper = POSTER_PAPER_SIZES.find(
    (candidate) => candidate.id === settings.paperSize,
  );
  if (!paper) throw new Error("Unsupported poster paper size.");
  if (!["portrait", "landscape"].includes(settings.orientation))
    throw new Error("Unsupported poster orientation.");
  if (settings.columns !== 2 && settings.columns !== 3)
    throw new Error("Poster columns must be 2 or 3.");
  const landscape = settings.orientation === "landscape";
  return {
    width: (landscape ? paper.heightMm : paper.widthMm) * PX_PER_MM,
    height: (landscape ? paper.widthMm : paper.heightMm) * PX_PER_MM,
    unit: "px96",
  };
}

export function isPosterDeck(deck: Deck): boolean {
  return deck.documentType === "poster";
}

/** Show the actual document size even after a native file is resized. */
export function posterDimensionsLabel(deck: Deck): string {
  const millimeters = (pixels: number) =>
    String(Number((pixels / PX_PER_MM).toFixed(1)));
  const dimensions = `${millimeters(deck.slideSize.width)} × ${millimeters(deck.slideSize.height)} mm`;
  if (!isPosterDeck(deck) || !deck.poster) return dimensions;
  const expected = posterSize(deck.poster);
  return Math.abs(expected.width - deck.slideSize.width) < 0.001 &&
    Math.abs(expected.height - deck.slideSize.height) < 0.001
    ? `${deck.poster.paperSize} · ${dimensions}`
    : dimensions;
}

export function createPosterDeck(settings: PosterSettings): Deck {
  const deck: Deck = {
    formatVersion: "0.5.0",
    id: newId(),
    title: "Untitled poster",
    documentType: "poster",
    poster: { ...settings },
    slideSize: posterSize(settings),
    theme: {
      fontFamily: "Inter",
      equation: {
        fontSetId: "mathjax-stix2",
        fontSize: 72,
        color: colors.ink,
      },
    },
    pageNumbers: { ...DEFAULT_PAGE_NUMBERS, enabled: false },
    slides: [],
    assets: [],
  };
  deck.slides = [
    createPosterSlide(
      settings.columns === 2 ? "poster-two-column" : "poster-three-column",
      deck,
    ),
  ];
  return deck;
}

/** Templates become independent, unlocked native objects, with no sample assets. */
export function createPosterSlide(id: PosterLayoutId, deck: Deck): Slide {
  if (!POSTER_LAYOUTS.some((layout) => layout.id === id))
    throw new Error(`Unknown poster layout: ${String(id)}.`);
  const columns = id === "poster-two-column" ? 2 : 3;
  const { width, height } = deck.slideSize;
  const short = Math.min(width, height);
  const margin = short * 0.045;
  const gap = short * 0.027;
  const bodyFont = Math.max(4, short * 0.014);
  const headingFont = bodyFont * 1.4;
  const titleFont = bodyFont * 2.55;
  const contentWidth = width - margin * 2;
  const columnWidth = (contentWidth - gap * (columns - 1)) / columns;
  const bodyTop = short * 0.255;
  const footerTop = height - short * 0.09;
  const bodyHeight = footerTop - bodyTop - gap;
  const objects: SlideObject[] = [];

  function base(
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
  ): BaseSlideObject {
    return {
      id: newId(),
      type: "shape",
      name,
      transform: { x, y, width: w, height: h, rotation: 0 },
      opacity: 1,
      visible: true,
      locked: false,
      metadata: {},
    };
  }

  function rect(
    name: string,
    x: number,
    y: number,
    w: number,
    h: number,
    fill: string,
    stroke = "none",
  ): void {
    const shape: ShapeObject = {
      ...base(name, x, y, w, h),
      type: "shape",
      shape: "rect",
      fill,
      stroke,
      strokeWidth: stroke === "none" ? 0 : short * 0.0006,
    };
    objects.push(shape);
  }

  function text(
    name: string,
    value: string,
    x: number,
    y: number,
    w: number,
    h: number,
    size = bodyFont,
    weight = 400,
    color = colors.ink,
    align: TextObject["align"] = "left",
  ): void {
    objects.push({
      ...base(name, x, y, w, h),
      type: "text",
      text: value,
      fontFamily: deck.theme.fontFamily,
      fontFamilySource: "deck",
      fontSize: size,
      fontWeight: weight,
      color,
      align,
    });
  }

  function section(
    title: string,
    number: string,
    column: number,
    offset: number,
    copy: string,
    copyHeight: number,
  ): number {
    const x = margin + column * (columnWidth + gap);
    const y = bodyTop + offset;
    text(
      `${title} section number`,
      number,
      x,
      y,
      columnWidth,
      bodyFont * 1.2,
      bodyFont * 0.8,
      700,
      colors.accent,
    );
    text(
      `${title} heading`,
      title,
      x,
      y + bodyFont * 1.5,
      columnWidth,
      headingFont * 1.5,
      headingFont,
      700,
    );
    const copyTop = y + bodyFont * 4.3;
    rect(
      `${title} divider`,
      x,
      copyTop - bodyFont * 0.5,
      columnWidth,
      short * 0.0007,
      colors.line,
    );
    if (copy) text(`${title} body`, copy, x, copyTop, columnWidth, copyHeight);
    return copyTop;
  }

  rect(
    "Header accent",
    margin,
    margin,
    short * 0.075,
    short * 0.003,
    colors.accent,
  );
  text(
    "Research area",
    "RESEARCH AREA · CONFERENCE",
    margin,
    margin + bodyFont,
    contentWidth,
    bodyFont * 1.5,
    bodyFont * 0.8,
    700,
    colors.accent,
  );
  text(
    "Poster title",
    "Your research title goes here",
    margin,
    margin + bodyFont * 3,
    contentWidth,
    titleFont * 2.3,
    titleFont,
    700,
  );
  text(
    "Authors",
    "First Author · Second Author · Collaborators",
    margin,
    short * 0.178,
    contentWidth,
    bodyFont * 1.6,
    bodyFont * 1.05,
    600,
  );
  text(
    "Affiliations",
    "Department, University or Research Institute · City, Country",
    margin,
    short * 0.202,
    contentWidth,
    bodyFont * 1.6,
    bodyFont * 0.83,
    400,
    colors.muted,
  );
  rect(
    "Header divider",
    margin,
    bodyTop - gap,
    contentWidth,
    short * 0.001,
    colors.ink,
  );

  section(
    "Introduction",
    "01 / CONTEXT",
    0,
    0,
    "What question does this research address?\n\nSummarize the motivation, the gap in current understanding, and your central objective.",
    bodyHeight * 0.3,
  );
  section(
    "Methods",
    "02 / APPROACH",
    0,
    bodyHeight * 0.45,
    "Describe the model, data, or experimental setup.\n\nOutline the key steps and assumptions. Add an editable equation or a small schematic where it helps explain your approach.",
    bodyHeight * 0.4,
  );

  const resultsColumn = 1;
  const resultsX = margin + resultsColumn * (columnWidth + gap);
  const resultsTop = section(
    "Results",
    "03 / EVIDENCE",
    resultsColumn,
    0,
    "Lead with the result your audience should remember.",
    bodyFont * 4.5,
  );
  const figureTop = resultsTop + bodyFont * 5;
  const figureHeight = bodyHeight * (columns === 2 ? 0.4 : 0.49);
  const figurePadding = columnWidth * 0.06;
  rect(
    "Main figure area",
    resultsX,
    figureTop,
    columnWidth,
    figureHeight,
    colors.pale,
    colors.line,
  );
  rect(
    "Figure accent",
    resultsX + figurePadding,
    figureTop + figurePadding,
    columnWidth * 0.12,
    short * 0.0015,
    colors.accent,
  );
  text(
    "Figure placeholder title",
    "YOUR MAIN FIGURE",
    resultsX + figurePadding,
    figureTop + figureHeight * 0.35,
    columnWidth - figurePadding * 2,
    bodyFont * 3,
    bodyFont,
    700,
    colors.accent,
    "center",
  );
  text(
    "Figure placeholder guidance",
    "Insert a graph, image, or diagram.\nReplace these editable placeholders.",
    resultsX + figurePadding,
    figureTop + figureHeight * 0.54,
    columnWidth - figurePadding * 2,
    bodyFont * 4.5,
    bodyFont * 0.82,
    400,
    colors.muted,
    "center",
  );
  text(
    "Figure caption",
    "Figure 1. Explain what is shown, identify the key comparison, and state the interpretation.",
    resultsX,
    figureTop + figureHeight + bodyFont,
    columnWidth,
    bodyFont * 5,
    bodyFont * 0.78,
    400,
    colors.muted,
  );

  const conclusionColumn = columns === 2 ? 1 : 2;
  section(
    "Conclusions",
    "04 / TAKEAWAY",
    conclusionColumn,
    columns === 2 ? bodyHeight * 0.76 : 0,
    "State your main finding in one or two sentences.\n\nExplain why it matters and what the next step should be.",
    bodyHeight * (columns === 2 ? 0.17 : 0.31),
  );
  if (columns === 3) {
    const x = margin + 2 * (columnWidth + gap);
    const y = bodyTop + bodyHeight * 0.45;
    rect("Takeaway panel", x, y, columnWidth, bodyHeight * 0.22, colors.pale);
    text(
      "Highlighted takeaway",
      "The one idea to take away from this work.",
      x + figurePadding,
      y + figurePadding,
      columnWidth - figurePadding * 2,
      bodyHeight * 0.18,
      bodyFont * 1.16,
      600,
      colors.accent,
    );
    section(
      "References",
      "05 / FURTHER READING",
      2,
      bodyHeight * 0.74,
      "[1] Author et al., Journal (Year).\n[2] Author et al., Journal (Year).",
      bodyHeight * 0.15,
    );
  }

  rect(
    "Footer divider",
    margin,
    footerTop,
    contentWidth,
    short * 0.0007,
    colors.line,
  );
  text(
    "Contact and acknowledgements",
    "CONTACT · name@institute.edu     ACKNOWLEDGEMENTS · Funding and collaborators",
    margin,
    footerTop + bodyFont,
    contentWidth,
    bodyFont * 2,
    bodyFont * 0.75,
    400,
    colors.muted,
  );
  return {
    id: newId(),
    title:
      columns === 2
        ? "Two-column research poster"
        : "Three-column research poster",
    background: "#ffffff",
    notes: "",
    objects,
  };
}
