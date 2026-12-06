import { sanitizeLocalEquationSvg } from "./local-equation-svg";
import {
  MAX_EQUATION_SOURCE_CHARACTERS,
  MAX_LOCAL_PREAMBLE_CHARACTERS,
} from "./local-tex-draft";

export type FontSetId = "mathjax-stix2" | "mathjax-fira" | "mathjax-modern";
export type LocalTexEngine = "latex" | "xelatex";
export const MIN_EQUATION_RENDER_SCALE = 0.001;
export const MAX_EQUATION_RENDER_SCALE = 1000;
export interface LocalTexRender {
  svg: string;
  width: number;
  height: number;
  inputFingerprint: string;
  profile: {
    engine: string;
    engineVersion: string;
    converterVersion: string;
    dependencies: Array<{ name: string; sha256: string }>;
  };
  warnings: string[];
}
export interface LocalTexConfiguration {
  engine: LocalTexEngine;
  preamble: string;
  render?: LocalTexRender;
}

export interface Transform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
}

export interface BaseSlideObject {
  id: string;
  type: "text" | "equation" | "figure" | "shape" | "video";
  name: string;
  transform: Transform;
  opacity: number;
  visible: boolean;
  locked: boolean;
  /** Flat groups are local to one slide; all members move as a single unit. */
  groupId?: string;
  metadata: Record<string, unknown>;
  build?: ObjectBuild;
}

export interface ObjectBuild {
  step: number;
  effect: "appear" | "fade";
  durationMs: number;
}

export interface TextStyleRange {
  start: number;
  end: number;
  color: string;
}

export interface TextObject extends BaseSlideObject {
  type: "text";
  text: string;
  fontFamily: string;
  /** Absence means an explicit legacy font; deck retains a compatible fallback. */
  fontFamilySource?: "deck";
  /** Absence follows the deck's inline math setting; copied text can keep its own. */
  inlineMathFontSetId?: FontSetId;
  fontSize: number;
  fontWeight: number;
  color: string;
  /** Optional source-range colors preserve ordinary editable text. */
  textStyles?: TextStyleRange[];
  /** Preserve font size; derive the box width/height from its content. */
  autoFit?: "content";
  align: "left" | "center" | "right";
}

export interface EquationObject extends BaseSlideObject {
  type: "equation";
  latex: string;
  style: { fontSetId?: FontSetId; fontSize?: number; color?: string };
  /** Geometric scale after typesetting, independent of compiler inputs. */
  renderScale?: number;
  displayMode: boolean;
  description: string;
  renderer?: "mathjax" | "local-latex";
  localTex?: LocalTexConfiguration;
}

export interface FigureObject extends BaseSlideObject {
  type: "figure";
  assetId: string;
  alt: string;
  /** Reversible source crop. Coordinates are fractions of the original asset. */
  crop?: FigureCrop;
}

export interface FigureCrop {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface VideoObject extends BaseSlideObject {
  type: "video";
  assetId: string;
  alt: string;
  autoplay: boolean;
  loop: boolean;
  muted: boolean;
  controls: boolean;
}

export interface ShapeObject extends BaseSlideObject {
  type: "shape";
  shape: "rect" | "ellipse" | "line" | "arrow";
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeStyle?: "solid" | "dashed" | "dotted";
  /** Rectangle radius in slide pixels. Older shapes use the original 12px. */
  cornerRadius?: number;
  /** Endpoints relative to the object's unrotated frame, between zero and one. */
  line?: {
    start: { x: number; y: number };
    end: { x: number; y: number };
  };
  startArrow?: boolean;
  endArrow?: boolean;
}

export type SlideObject =
  TextObject | EquationObject | FigureObject | ShapeObject | VideoObject;
export type AnySlideObject = SlideObject;

export const MIN_SLIDE_TRANSITION_DURATION_MS = 100;
export const MAX_SLIDE_TRANSITION_DURATION_MS = 2_000;

export interface SlideTransition {
  effect: "fade" | "push" | "morph";
  durationMs: number;
  direction: "left" | "right" | "up" | "down";
}

export interface Slide {
  id: string;
  title: string;
  background: string;
  notes: string;
  /** Transition when entering this slide. Omission uses an instant cut. */
  transition?: SlideTransition;
  audienceUse?: "backup" | "handout";
  masterSlideId?: string;
  objects: AnySlideObject[];
}

export interface Asset {
  id: string;
  name: string;
  mime: string;
  dataUrl: string;
  width: number;
  height: number;
}

export type PosterPaperSize = "A0" | "A1";
export type PosterOrientation = "portrait" | "landscape";
export type PosterColumns = 2 | 3;

export interface PosterSettings {
  paperSize: PosterPaperSize;
  orientation: PosterOrientation;
  columns: PosterColumns;
}

export interface Deck {
  formatVersion: "0.5.0";
  id: string;
  title: string;
  /** Missing on older files, which remain ordinary presentations. */
  documentType?: "presentation" | "poster";
  poster?: PosterSettings;
  slideSize: { width: number; height: number; unit: "px96" };
  theme: {
    equation: { fontSetId: FontSetId; fontSize: number; color: string };
    /** Inline math defaults to Latin Modern, independently of equation objects. */
    inlineMathFontSetId?: FontSetId;
    fontFamily: string;
  };
  slides: Slide[];
  assets: Asset[];
  pageNumbers?: PageNumberSettings;
}

export interface PageNumberSettings {
  enabled: boolean;
  position: "bottom-left" | "bottom-center" | "bottom-right";
  format: "number" | "number-total";
  /** 1-based position in the editor's slide order, before filtering by role. */
  firstSlide?: number;
  startAt: number;
  hideFirst: boolean;
  fontSize: number;
  color: string;
}

export const DEFAULT_PAGE_NUMBERS: Readonly<PageNumberSettings> = {
  enabled: true,
  position: "bottom-right",
  format: "number",
  startAt: 1,
  hideFirst: false,
  fontSize: 22,
  color: "#657489",
};

export type SlideNumberScope = "all" | "main" | "handout";

export function isSlideInNumberScope(
  slide: Slide,
  scope: SlideNumberScope,
): boolean {
  if (scope === "main") return slide.audienceUse === undefined;
  if (scope === "handout") return slide.audienceUse !== "backup";
  return true;
}

/** Use original deck indices to locate a slide and apply the numbering boundary. */
export function resolveSlidePosition(
  slides: readonly Slide[],
  index: number,
  scope: SlideNumberScope,
  firstIndex = 0,
): { current: number; total: number } | null {
  if (
    !Number.isInteger(index) ||
    !Number.isInteger(firstIndex) ||
    firstIndex < 0 ||
    index < firstIndex ||
    index >= slides.length ||
    !isSlideInNumberScope(slides[index], scope)
  )
    return null;
  if (scope === "all") {
    return {
      current: index - firstIndex + 1,
      total: slides.length - firstIndex,
    };
  }

  let current = 0;
  let total = 0;
  for (let i = firstIndex; i < slides.length; i++) {
    if (!isSlideInNumberScope(slides[i], scope)) continue;
    total++;
    if (i === index) current = total;
  }
  return { current, total };
}

/** Derived from the current order, so inserting, deleting or moving slides needs no updates. */
export function resolvePageNumber(
  deck: Deck,
  index: number,
  scope: SlideNumberScope = "all",
): {
  text: string;
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  fontSize: number;
  color: string;
} | null {
  const settings = deck.pageNumbers;
  if (!settings?.enabled) return null;
  const firstIndex = (settings.firstSlide ?? 1) - 1;
  const position = resolveSlidePosition(deck.slides, index, scope, firstIndex);
  if (
    !position ||
    (settings.firstSlide === undefined &&
      settings.hideFirst &&
      position.current === 1)
  )
    return null;
  const current = settings.startAt + position.current - 1;
  const last = settings.startAt + position.total - 1;
  return {
    text:
      settings.format === "number-total"
        ? `${current} / ${last}`
        : String(current),
    x:
      settings.position === "bottom-left"
        ? 32
        : settings.position === "bottom-center"
          ? deck.slideSize.width / 2
          : deck.slideSize.width - 32,
    y: deck.slideSize.height - 36,
    anchor:
      settings.position === "bottom-left"
        ? "start"
        : settings.position === "bottom-center"
          ? "middle"
          : "end",
    fontSize: settings.fontSize,
    color: settings.color,
  };
}

export const FONT_SET_IDS: readonly FontSetId[] = [
  "mathjax-stix2",
  "mathjax-fira",
  "mathjax-modern",
];
export const SUPPORTED_IMAGE_MIMES = [
  "image/svg+xml",
  "image/png",
  "image/jpeg",
] as const;
export const SUPPORTED_VIDEO_MIMES = ["video/mp4", "video/webm"] as const;
export const MAX_VIDEO_BYTES = 40 * 1024 * 1024;

export function newId(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `id-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  );
}

export function createBlankSlide(): Slide {
  return {
    id: newId(),
    title: "Untitled slide",
    background: "#ffffff",
    notes: "",
    objects: [],
  };
}

type UnknownRecord = Record<string, unknown>;

function record(value: unknown, at: string): UnknownRecord {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error(`${at} must be an object.`);
  return value as UnknownRecord;
}

function string(
  value: unknown,
  at: string,
  max = 2000,
): asserts value is string {
  if (typeof value !== "string" || value.length > max)
    throw new Error(`${at} must be text shorter than ${max} characters.`);
}

function id(value: unknown, at: string): asserts value is string {
  string(value, at, 128);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/.test(value))
    throw new Error(`${at} is not a valid identifier.`);
}

function number(
  value: unknown,
  at: string,
  min = -1_000_000,
  max = 1_000_000,
): asserts value is number {
  if (
    typeof value !== "number" ||
    !Number.isFinite(value) ||
    value < min ||
    value > max
  )
    throw new Error(`${at} must be a finite number between ${min} and ${max}.`);
}

function boolean(value: unknown, at: string): asserts value is boolean {
  if (typeof value !== "boolean")
    throw new Error(`${at} must be true or false.`);
}

/** Reject empty, nonfinite or out-of-source regions before rendering/import. */
export function validateFigureCrop(value: unknown): FigureCrop {
  const crop = record(value, "Figure crop");
  number(crop.x, "Figure crop left", 0, 1);
  number(crop.y, "Figure crop top", 0, 1);
  number(crop.width, "Figure crop width", 0.000001, 1);
  number(crop.height, "Figure crop height", 0.000001, 1);
  // Allow only floating point addition roundoff at the right/bottom boundary.
  if (
    crop.x + crop.width > 1 + Number.EPSILON * 4 ||
    crop.y + crop.height > 1 + Number.EPSILON * 4
  )
    throw new Error("Figure crop must remain inside the original image.");
  return {
    x: crop.x,
    y: crop.y,
    width: crop.width,
    height: crop.height,
  };
}

function color(value: unknown, at: string): asserts value is string {
  string(value, at, 64);
  // An explicit subset is portable across browser SVG and PDF export, with no URL-based paints.
  if (
    !/^(#[\da-fA-F]{3,8}|transparent|none|[a-zA-Z]{1,24}|rgba?\([\d\s.,%]+\))$/.test(
      value,
    )
  )
    throw new Error(`${at} is not a supported color.`);
}

function fontSet(value: unknown, at: string): asserts value is FontSetId {
  if (!FONT_SET_IDS.includes(value as FontSetId))
    throw new Error(`${at} uses an unavailable math font.`);
}

function array(
  value: unknown,
  at: string,
  max: number,
): asserts value is unknown[] {
  if (!Array.isArray(value) || value.length > max)
    throw new Error(`${at} must be a list with at most ${max} items.`);
}

function uniqueId(value: unknown, at: string, identifiers: Set<string>): void {
  id(value, at);
  if (identifiers.has(value))
    throw new Error(`${at} duplicates the identifier “${value}”.`);
  identifiers.add(value);
}

/** Validate before a loaded document can replace the current deck. Unknown metadata is retained. */
export function validateDeck(value: unknown): Deck {
  const deck = record(value, "Document");
  if (
    !["0.1.0", "0.2.0", "0.3.0", "0.4.0", "0.5.0"].includes(
      deck.formatVersion as string,
    )
  )
    throw new Error(
      `Unsupported SciSlide format: ${String(deck.formatVersion)}. This build reads 0.1.0 through 0.5.0.`,
    );
  const identifiers = new Set<string>();
  const groupOwners = new Map<string, string>();
  uniqueId(deck.id, "Document ID", identifiers);
  string(deck.title, "Document title");
  if (
    deck.documentType !== undefined &&
    !["presentation", "poster"].includes(deck.documentType as string)
  )
    throw new Error("Unsupported document type.");
  if (deck.documentType === "poster" && deck.poster === undefined)
    throw new Error("Poster settings are missing.");
  if (deck.poster !== undefined) {
    const poster = record(deck.poster, "Poster settings");
    if (!["A0", "A1"].includes(poster.paperSize as string))
      throw new Error("Unsupported poster paper size.");
    if (!["portrait", "landscape"].includes(poster.orientation as string))
      throw new Error("Unsupported poster orientation.");
    if (poster.columns !== 2 && poster.columns !== 3)
      throw new Error("Poster columns must be 2 or 3.");
  }
  const size = record(deck.slideSize, "Slide size");
  number(size.width, "Slide width", 100, 20_000);
  number(size.height, "Slide height", 100, 20_000);
  if (size.unit !== "px96") throw new Error("Slide units must be px96.");
  const theme = record(deck.theme, "Theme");
  string(theme.fontFamily, "Text font", 200);
  const equationTheme = record(theme.equation, "Equation theme");
  fontSet(equationTheme.fontSetId, "Equation theme");
  number(equationTheme.fontSize, "Equation font size", 4, 500);
  color(equationTheme.color, "Equation color");
  if (theme.inlineMathFontSetId !== undefined)
    fontSet(theme.inlineMathFontSetId, "Inline math font");
  if (deck.pageNumbers !== undefined) {
    const settings = record(deck.pageNumbers, "Page number settings");
    boolean(settings.enabled, "Page number visibility");
    if (
      !["bottom-left", "bottom-center", "bottom-right"].includes(
        settings.position as string,
      )
    )
      throw new Error("Unsupported page number position.");
    if (!["number", "number-total"].includes(settings.format as string))
      throw new Error("Unsupported page number format.");
    number(settings.startAt, "Page number start", 0, 10_000);
    if (!Number.isInteger(settings.startAt))
      throw new Error("Page number start must be an integer.");
    if (settings.firstSlide !== undefined) {
      number(settings.firstSlide, "First numbered slide", 1, 1000);
      if (!Number.isInteger(settings.firstSlide))
        throw new Error("First numbered slide must be an integer.");
    }
    boolean(settings.hideFirst, "First page number visibility");
    number(settings.fontSize, "Page number size", 4, 200);
    color(settings.color, "Page number color");
  }
  array(deck.assets, "Assets", 500);
  const assetIds = new Set<string>();
  const assetMimes = new Map<string, string>();
  deck.assets.forEach((value, index) => {
    const asset = record(value, `Asset ${index + 1}`);
    uniqueId(asset.id, "Asset ID", identifiers);
    assetIds.add(asset.id as string);
    assetMimes.set(asset.id as string, asset.mime as string);
    string(asset.name, "Asset name");
    if (
      ![...SUPPORTED_IMAGE_MIMES, ...SUPPORTED_VIDEO_MIMES].includes(
        asset.mime as (typeof SUPPORTED_IMAGE_MIMES)[number],
      )
    )
      throw new Error(
        "Unsupported media type; use SVG, PNG, JPEG, MP4, or WebM.",
      );
    const video = SUPPORTED_VIDEO_MIMES.includes(
      asset.mime as (typeof SUPPORTED_VIDEO_MIMES)[number],
    );
    string(
      asset.dataUrl,
      "Media content",
      video ? Math.ceil(MAX_VIDEO_BYTES / 3) * 4 + 128 : 32 * 1024 * 1024,
    );
    const embedded = /^data:([^;,]+)([^,]*),([\s\S]*)$/.exec(
      asset.dataUrl as string,
    );
    if (!embedded || embedded[1] !== asset.mime)
      throw new Error("Media content does not match its media type.");
    if (
      video &&
      (!embedded[2].split(";").includes("base64") ||
        !/^[a-zA-Z0-9+/]*={0,2}$/.test(embedded[3]) ||
        !embedded[3].length ||
        embedded[3].length % 4)
    )
      throw new Error("Videos must contain embedded base64 MP4 or WebM data.");
    if (
      video &&
      (embedded[3].length * 3) / 4 -
        (embedded[3].endsWith("==") ? 2 : embedded[3].endsWith("=") ? 1 : 0) >
        MAX_VIDEO_BYTES
    )
      throw new Error("A video exceeds the 40 MB limit.");
    number(asset.width, "Figure width", 0.01, 100_000);
    number(asset.height, "Figure height", 0.01, 100_000);
  });
  array(deck.slides, "Slides", 1000);
  if (!deck.slides.length)
    throw new Error("A deck must contain at least one slide.");
  let objectCount = 0;
  deck.slides.forEach((value, slideIndex) => {
    const slide = record(value, `Slide ${slideIndex + 1}`);
    uniqueId(slide.id, "Slide ID", identifiers);
    string(slide.title, "Slide title");
    color(slide.background, "Slide background");
    string(slide.notes, "Slide notes", 100_000);
    if (slide.masterSlideId !== undefined) id(slide.masterSlideId, "Master slide ID");
    if (slide.audienceUse !== undefined && slide.audienceUse !== "backup" && slide.audienceUse !== "handout")
      throw new Error("Unsupported slide use.");
    if (slide.transition !== undefined) {
      const transition = record(slide.transition, "Slide transition");
      if (transition.effect !== "fade" && transition.effect !== "push" && transition.effect !== "morph")
        throw new Error("Unsupported slide transition effect.");
      if (
        !["left", "right", "up", "down"].includes(
          transition.direction as string,
        )
      )
        throw new Error("Unsupported slide transition direction.");
      number(
        transition.durationMs,
        "Slide transition duration",
        MIN_SLIDE_TRANSITION_DURATION_MS,
        MAX_SLIDE_TRANSITION_DURATION_MS,
      );
      if (!Number.isInteger(transition.durationMs))
        throw new Error("Slide transition duration must be an integer.");
    }
    array(slide.objects, "Slide objects", 1000);
    objectCount += slide.objects.length;
    if (objectCount > 10_000)
      throw new Error("This deck exceeds the 10,000-object limit.");
    slide.objects.forEach((value) => {
      const object = record(value, "Slide object");
      uniqueId(object.id, "Object ID", identifiers);
      string(object.name, "Object name");
      number(object.opacity, "Object opacity", 0, 1);
      boolean(object.visible, "Object visibility");
      boolean(object.locked, "Object lock");
      if (object.groupId !== undefined) {
        id(object.groupId, "Group ID");
        const owner = groupOwners.get(object.groupId);
        if (owner && owner !== slide.id)
          throw new Error("A group cannot span multiple slides.");
        groupOwners.set(object.groupId, slide.id as string);
      }
      record(object.metadata, "Object metadata");
      if (object.build !== undefined) {
        const build = record(object.build, "Object build");
        number(build.step, "Build step", 0, 100);
        if (!Number.isInteger(build.step))
          throw new Error("Build step must be an integer.");
        if (!["appear", "fade"].includes(build.effect as string))
          throw new Error("Unsupported build effect.");
        number(build.durationMs, "Build duration", 100, 3000);
      }
      const transform = record(object.transform, "Object transform");
      number(transform.x, "Object x");
      number(transform.y, "Object y");
      number(transform.width, "Object width", 0.01);
      number(transform.height, "Object height", 0.01);
      number(transform.rotation, "Object rotation", -360_000, 360_000);
      switch (object.type) {
        case "text":
          string(object.text, "Text content", 100_000);
          string(object.fontFamily, "Text font", 200);
          if (
            object.fontFamilySource !== undefined &&
            object.fontFamilySource !== "deck"
          )
            throw new Error("Unsupported text font source.");
          if (object.inlineMathFontSetId !== undefined)
            fontSet(object.inlineMathFontSetId, "Text inline math font");
          number(object.fontSize, "Text size", 4, 500);
          number(object.fontWeight, "Text weight", 100, 1000);
          color(object.color, "Text color");
          if (object.autoFit !== undefined && object.autoFit !== "content")
            throw new Error("Unsupported text box fitting mode.");
          if (object.textStyles !== undefined) {
            if (
              !Array.isArray(object.textStyles) ||
              object.textStyles.length > 4096
            )
              throw new Error("Text color ranges must be a bounded array.");
            let previousEnd = 0;
            for (const candidate of object.textStyles) {
              const range = record(candidate, "Text color range");
              number(
                range.start,
                "Text color start",
                0,
                (object.text as string).length,
              );
              number(
                range.end,
                "Text color end",
                0,
                (object.text as string).length,
              );
              if (
                !Number.isInteger(range.start) ||
                !Number.isInteger(range.end) ||
                (range.start as number) < previousEnd ||
                (range.end as number) <= (range.start as number)
              )
                throw new Error(
                  "Text color ranges must be ordered and non-overlapping.",
                );
              color(range.color, "Selected text color");
              previousEnd = range.end as number;
            }
          }
          if (!["left", "center", "right"].includes(object.align as string))
            throw new Error("Unsupported text alignment.");
          break;
        case "equation": {
          string(
            object.latex,
            "Equation source",
            MAX_EQUATION_SOURCE_CHARACTERS,
          );
          boolean(object.displayMode, "Equation display mode");
          string(object.description, "Equation description", 10_000);
          const style = record(object.style, "Equation style");
          if (style.fontSetId !== undefined)
            fontSet(style.fontSetId, "Equation font");
          if (style.fontSize !== undefined)
            number(style.fontSize, "Equation size", 4, 500);
          if (style.color !== undefined) color(style.color, "Equation color");
          if (object.renderScale !== undefined)
            number(
              object.renderScale,
              "Equation render scale",
              MIN_EQUATION_RENDER_SCALE,
              MAX_EQUATION_RENDER_SCALE,
            );
          if (
            object.renderer !== undefined &&
            !["mathjax", "local-latex"].includes(object.renderer as string)
          )
            throw new Error("Unsupported equation renderer.");
          if (
            object.renderer === "local-latex" &&
            object.localTex === undefined
          )
            throw new Error("Local LaTeX equation settings are missing.");
          if (object.localTex !== undefined) {
            const local = record(object.localTex, "Local LaTeX settings");
            if (!["latex", "xelatex"].includes(local.engine as string))
              throw new Error("Choose latex or xelatex for Local LaTeX.");
            string(
              local.preamble,
              "Local LaTeX preamble",
              MAX_LOCAL_PREAMBLE_CHARACTERS,
            );
            if (local.render !== undefined) {
              const render = record(local.render, "Local LaTeX render");
              string(render.svg, "Local LaTeX SVG", 2 * 1024 * 1024);
              sanitizeLocalEquationSvg(render.svg);
              number(render.width, "Local LaTeX width", 0.01, 100_000);
              number(render.height, "Local LaTeX height", 0.01, 100_000);
              string(
                render.inputFingerprint,
                "Local LaTeX input fingerprint",
                100_000,
              );
              const profile = record(render.profile, "Local LaTeX profile");
              string(profile.engine, "Local LaTeX engine", 200);
              string(profile.engineVersion, "Local LaTeX engine version", 1000);
              string(
                profile.converterVersion,
                "Local LaTeX converter version",
                1000,
              );
              array(profile.dependencies, "Local LaTeX dependencies", 2000);
              for (const entry of profile.dependencies) {
                const dependency = record(entry, "Local LaTeX dependency");
                string(dependency.name, "Local LaTeX dependency name", 2000);
                if (
                  typeof dependency.sha256 !== "string" ||
                  !/^[a-f0-9]{64}$/.test(dependency.sha256)
                )
                  throw new Error(
                    "A Local LaTeX dependency fingerprint is invalid.",
                  );
              }
              array(render.warnings, "Local LaTeX warnings", 100);
              render.warnings.forEach((warning) =>
                string(warning, "Local LaTeX warning", 2000),
              );
            }
          }
          break;
        }
        case "figure":
          id(object.assetId, "Figure asset reference");
          if (!assetIds.has(object.assetId as string))
            throw new Error(`Missing figure asset: ${String(object.assetId)}.`);
          if (
            !SUPPORTED_IMAGE_MIMES.includes(
              assetMimes.get(
                object.assetId as string,
              ) as (typeof SUPPORTED_IMAGE_MIMES)[number],
            )
          )
            throw new Error("A figure must reference an image asset.");
          string(object.alt, "Figure description", 10_000);
          if (object.crop !== undefined) validateFigureCrop(object.crop);
          break;
        case "video":
          id(object.assetId, "Video asset reference");
          if (!assetIds.has(object.assetId as string))
            throw new Error(`Missing video asset: ${String(object.assetId)}.`);
          if (
            !SUPPORTED_VIDEO_MIMES.includes(
              assetMimes.get(
                object.assetId as string,
              ) as (typeof SUPPORTED_VIDEO_MIMES)[number],
            )
          )
            throw new Error("A video must reference an MP4 or WebM asset.");
          string(object.alt, "Video description", 10_000);
          boolean(object.autoplay, "Video autoplay");
          boolean(object.loop, "Video loop");
          boolean(object.muted, "Video mute");
          boolean(object.controls, "Video controls");
          break;
        case "shape":
          if (
            !["rect", "ellipse", "line", "arrow"].includes(
              object.shape as string,
            )
          )
            throw new Error("Unsupported shape.");
          color(object.fill, "Shape fill");
          color(object.stroke, "Shape stroke");
          number(object.strokeWidth, "Shape stroke width", 0, 1000);
          if (object.cornerRadius !== undefined)
            number(object.cornerRadius, "Rectangle corner radius", 0);
          if (
            object.strokeStyle !== undefined &&
            !["solid", "dashed", "dotted"].includes(
              object.strokeStyle as string,
            )
          )
            throw new Error("Unsupported shape stroke style.");
          if (object.startArrow !== undefined)
            boolean(object.startArrow, "Start arrow");
          if (object.endArrow !== undefined)
            boolean(object.endArrow, "End arrow");
          if (object.line !== undefined) {
            if (!["line", "arrow"].includes(object.shape as string))
              throw new Error("Only lines and arrows can have line endpoints.");
            const line = record(object.line, "Line endpoints");
            for (const endpoint of ["start", "end"]) {
              const point = record(line[endpoint], `Line ${endpoint}`);
              number(point.x, `Line ${endpoint} x`, 0, 1);
              number(point.y, `Line ${endpoint} y`, 0, 1);
            }
          }
          break;
        default:
          throw new Error(`Unsupported slide object: ${String(object.type)}.`);
      }
    });
  });
  for (const groupId of groupOwners.keys())
    if (identifiers.has(groupId))
      throw new Error(`Group ID duplicates the identifier “${groupId}”.`);
  // Media strings are immutable. Keep JSON normalization of editable/unknown
  // fields without allocating another serialized copy of every image/video.
  const sourceAssets = deck.assets as Asset[];
  const snapshot = JSON.parse(
    JSON.stringify({
      ...deck,
      formatVersion: "0.5.0",
      assets: sourceAssets.map((asset) => ({ ...asset, dataUrl: "" })),
    }),
  ) as Deck;
  snapshot.assets.forEach((asset, index) => {
    asset.dataUrl = sourceAssets[index].dataUrl;
  });
  for (const slide of snapshot.slides) {
    const groups = new Map<string, number>();
    for (const object of slide.objects)
      if (object.groupId)
        groups.set(object.groupId, (groups.get(object.groupId) ?? 0) + 1);
    for (const object of slide.objects) {
      // Older readers ignore the optional marker, so keep their explicit
      // fallback in sync in the validated/saved snapshot.
      if (object.type === "text" && object.fontFamilySource === "deck")
        object.fontFamily = snapshot.theme.fontFamily;
      if (object.groupId && groups.get(object.groupId) === 1)
        delete object.groupId;
      if (object.type === "equation" && object.localTex?.render)
        object.localTex.render.svg = sanitizeLocalEquationSvg(
          object.localTex.render.svg,
        );
    }
  }
  return snapshot;
}

function common(
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
) {
  return {
    id: newId(),
    name,
    transform: { x, y, width, height, rotation: 0 },
    opacity: 1,
    visible: true,
    locked: false,
    metadata: {},
  };
}

function text(
  name: string,
  value: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fontSize = 36,
  color = "#263449",
  fontWeight = 400,
): TextObject {
  return {
    ...common(name, x, y, width, height),
    type: "text",
    text: value,
    fontFamily: "Inter",
    fontFamilySource: "deck",
    fontSize,
    fontWeight,
    color,
    align: "left",
  };
}

function shape(
  name: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fill: string,
): ShapeObject {
  return {
    ...common(name, x, y, width, height),
    type: "shape",
    shape: "rect",
    fill,
    stroke: "none",
    strokeWidth: 0,
  };
}

function equation(
  name: string,
  latex: string,
  x: number,
  y: number,
  width: number,
  height: number,
  fontSize = 45,
): EquationObject {
  return {
    ...common(name, x, y, width, height),
    type: "equation",
    latex,
    displayMode: true,
    style: { fontSize },
    description: name,
  };
}

function spectrumSvg(): string {
  const curve = (peak: number, amplitude: number) =>
    Array.from({ length: 121 }, (_, i) => {
      const x = 74 + i * 3.8;
      const logFrequency = -4 + i / 30;
      const scaled = 10 ** (logFrequency - peak);
      const signal = amplitude * (scaled ** 3 / (1 + scaled ** 2) ** 2);
      const y =
        368 -
        Math.max(
          0,
          Math.min(280, 65 * (Math.log10(Math.max(signal, 0.00001)) + 5)),
        );
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="620" height="500" viewBox="0 0 620 500"><rect width="620" height="500" rx="22" fill="#ffffff"/><text x="40" y="46" font-family="Inter,Arial,sans-serif" font-size="20" font-weight="600" fill="#17263c">A possible gravitational-wave signal</text><text x="40" y="73" font-family="Inter,Arial,sans-serif" font-size="13" fill="#768396">Illustrative spectra · arbitrary normalization</text><g stroke="#e5eaf0" stroke-dasharray="4 6">${[120, 200, 280, 360].map((y) => `<path d="M74 ${y}H550"/>`).join("")}${[74, 188, 302, 416, 530].map((x) => `<path d="M${x} 104V368"/>`).join("")}</g><path d="M74 104V368H550" fill="none" stroke="#8895a7" stroke-width="1.5"/><path d="${curve(-1.6, 0.36)}" fill="none" stroke="#26867a" stroke-width="4"/><path d="${curve(-1.0, 0.11)}" fill="none" stroke="#6d78c4" stroke-width="3"/><path d="${curve(-2.2, 0.025)}" fill="none" stroke="#d1a267" stroke-width="3"/><g fill="#657489" font-family="Inter,Arial,sans-serif" font-size="13"><text x="57" y="373" text-anchor="end">10<tspan dy="-5" font-size="9">-5</tspan></text><text x="57" y="285" text-anchor="end">10<tspan dy="-5" font-size="9">-3</tspan></text><text x="57" y="197" text-anchor="end">10<tspan dy="-5" font-size="9">-1</tspan></text><text x="74" y="393" text-anchor="middle">10<tspan dy="-5" font-size="9">-4</tspan></text><text x="188" y="393" text-anchor="middle">10<tspan dy="-5" font-size="9">-3</tspan></text><text x="302" y="393" text-anchor="middle">10<tspan dy="-5" font-size="9">-2</tspan></text><text x="416" y="393" text-anchor="middle">10<tspan dy="-5" font-size="9">-1</tspan></text><text x="530" y="393" text-anchor="middle">1</text><text x="309" y="422" text-anchor="middle">Frequency f [Hz]</text><text transform="translate(23 241) rotate(-90)" text-anchor="middle">Signal amplitude</text></g><g font-family="Inter,Arial,sans-serif" font-size="13"><path d="M82 459H106" stroke="#26867a" stroke-width="4"/><text x="116" y="464" fill="#657489">Benchmark A</text><path d="M260 459H284" stroke="#6d78c4" stroke-width="3"/><text x="294" y="464" fill="#657489">Benchmark B</text><path d="M438 459H462" stroke="#d1a267" stroke-width="3"/><text x="472" y="464" fill="#657489">Benchmark C</text></g></svg>`;
}

/** Original illustrative content; the plot is a demo, not experimental data. */
export function createDemoDeck(): Deck {
  const assetId = newId();
  const asset: Asset = {
    id: assetId,
    name: "illustrative-phase-transition-spectrum.svg",
    mime: "image/svg+xml",
    dataUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(spectrumSvg())}`,
    width: 620,
    height: 500,
  };
  const first: Slide = {
    id: newId(),
    title: "A window into the early Universe",
    background: "#f6f8fa",
    notes:
      "This is an illustrative scientific deck. The spectra are synthetic demo curves and are not an experimental prediction. Introduce the phase-transition energy ratio before discussing the spectrum.",
    objects: [
      shape("Teal accent", 100, 108, 52, 6, "#26867a"),
      text(
        "Section label",
        "COSMOLOGY / RESEARCH BRIEF",
        100,
        138,
        780,
        35,
        22,
        "#26867a",
        600,
      ),
      text(
        "Title",
        "A window into the\nearly Universe",
        100,
        208,
        745,
        196,
        69,
        "#17263c",
        600,
      ),
      text(
        "Introduction",
        "First-order phase transitions can leave\na gravitational-wave signature.\n\nThe energy released sets the stage.",
        104,
        440,
        690,
        196,
        32,
        "#657489",
      ),
      equation(
        "Transition strength",
        "\\alpha = \\frac{\\rho_{\\mathrm{vac}}}{\\rho_{\\mathrm{rad}}}",
        112,
        682,
        560,
        110,
        51,
      ),
      {
        ...common("Illustrative spectrum", 876, 218, 640, 516),
        type: "figure",
        assetId,
        alt: "Three illustrative peaked gravitational-wave spectra on logarithmic frequency axes.",
      },
      text(
        "Footer",
        "SCISLIDE  /  SCIENTIFIC PRESENTATIONS",
        104,
        828,
        1100,
        28,
        17,
        "#8290a2",
        500,
      ),
    ],
  };
  const second: Slide = {
    id: newId(),
    title: "Three parameters, one signal",
    background: "#ffffff",
    notes:
      "Define the transition strength alpha, inverse duration beta/H*, and characteristic transition temperature. These formulas show how editable equation objects coexist with explanatory text.",
    objects: [
      shape("Teal accent", 100, 108, 52, 6, "#26867a"),
      text(
        "Section label",
        "THE PHYSICAL PICTURE",
        100,
        138,
        1200,
        35,
        22,
        "#26867a",
        600,
      ),
      text(
        "Title",
        "Three parameters, one signal",
        100,
        212,
        1380,
        95,
        64,
        "#17263c",
        600,
      ),
      text(
        "Subtitle",
        "A compact language for the dynamics of a phase transition.",
        104,
        325,
        1360,
        60,
        31,
        "#657489",
      ),
      shape("Strength card", 100, 436, 438, 316, "#f0f6f5"),
      shape("Duration card", 582, 436, 438, 316, "#f2f3fa"),
      shape("Temperature card", 1064, 436, 438, 316, "#faf5ee"),
      text(
        "Strength label",
        "01   STRENGTH",
        134,
        468,
        375,
        36,
        22,
        "#26867a",
        600,
      ),
      equation(
        "Energy-density ratio",
        "\\alpha = \\frac{\\rho_{\\mathrm{vac}}}{\\rho_{\\mathrm{rad}}}",
        134,
        542,
        368,
        105,
        43,
      ),
      text(
        "Strength description",
        "How much energy is released\ninto the cosmic plasma?",
        134,
        677,
        370,
        66,
        24,
        "#657489",
      ),
      text(
        "Duration label",
        "02   DURATION",
        616,
        468,
        370,
        36,
        22,
        "#6d78c4",
        600,
      ),
      equation(
        "Inverse transition duration",
        "\\frac{\\beta}{H_*}",
        640,
        542,
        310,
        104,
        49,
      ),
      text(
        "Duration description",
        "How rapidly does the\ntransition complete?",
        616,
        677,
        370,
        66,
        24,
        "#657489",
      ),
      text(
        "Temperature label",
        "03   TEMPERATURE",
        1098,
        468,
        370,
        36,
        22,
        "#ae8047",
        600,
      ),
      equation(
        "Characteristic temperature",
        "T_* \\sim 100\\,\\mathrm{GeV}",
        1098,
        556,
        367,
        91,
        38,
      ),
      text(
        "Temperature description",
        "Which energy scale\nsets the characteristic peak?",
        1098,
        677,
        370,
        66,
        24,
        "#657489",
      ),
      text(
        "Footer",
        "SCISLIDE  /  SCIENTIFIC PRESENTATIONS",
        104,
        828,
        1100,
        28,
        17,
        "#8290a2",
        500,
      ),
    ],
  };
  const third: Slide = {
    id: newId(),
    title: "From source to a scientific story",
    background: "#f6f8fa",
    notes:
      "Use this slide to explore the editor. Double-click an equation to edit its LaTeX, choose a mathematical font, import your own scientific figure, then save and reopen a portable .scislide file.",
    objects: [
      shape("Teal accent", 100, 108, 52, 6, "#26867a"),
      text(
        "Section label",
        "YOUR NEXT SCIENTIFIC STORY",
        100,
        138,
        1200,
        35,
        22,
        "#26867a",
        600,
      ),
      text(
        "Title",
        "Keep the science editable.",
        100,
        212,
        1400,
        100,
        65,
        "#17263c",
        600,
      ),
      text(
        "Subtitle",
        "Compose visually. Refine the mathematics. Share a portable deck.",
        104,
        335,
        1380,
        74,
        32,
        "#657489",
      ),
      shape("Summary panel", 100, 465, 1400, 281, "#ffffff"),
      text(
        "Equations title",
        "Native equations",
        140,
        511,
        398,
        49,
        31,
        "#17263c",
        600,
      ),
      text(
        "Equations body",
        "LaTeX source stays editable.\nChoose STIX Two, Fira Math,\nor Latin Modern.",
        140,
        583,
        396,
        120,
        25,
        "#657489",
      ),
      text(
        "Figures title",
        "Scientific figures",
        602,
        511,
        398,
        49,
        31,
        "#17263c",
        600,
      ),
      text(
        "Figures body",
        "Import SVG, PNG, or JPEG.\nArrange figures freely\non your slide.",
        602,
        583,
        394,
        120,
        25,
        "#657489",
      ),
      text(
        "Portability title",
        "Portable by design",
        1064,
        511,
        398,
        49,
        31,
        "#17263c",
        600,
      ),
      text(
        "Portability body",
        "Save source and assets\nin one .scislide file.\nPresent and export PDF.",
        1064,
        583,
        394,
        120,
        25,
        "#657489",
      ),
      text(
        "Footer",
        "SCISLIDE  /  SCIENTIFIC PRESENTATIONS",
        104,
        828,
        1100,
        28,
        17,
        "#8290a2",
        500,
      ),
    ],
  };
  return {
    formatVersion: "0.5.0",
    pageNumbers: { ...DEFAULT_PAGE_NUMBERS },
    id: newId(),
    title: "Signals from the early Universe",
    slideSize: { width: 1600, height: 900, unit: "px96" },
    theme: {
      fontFamily: "Inter",
      equation: { fontSetId: "mathjax-stix2", fontSize: 48, color: "#17263c" },
    },
    slides: [first, second, third],
    assets: [asset],
  };
}
