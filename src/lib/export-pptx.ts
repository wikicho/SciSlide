import type PptxGenJS from "pptxgenjs";
import JSZip from "jszip";
import type {
  Deck,
  ShapeObject,
  SlideTransition,
  TextObject,
  Transform,
} from "./model";
import { resolvePageNumber } from "./model";
import { renderSlideSvg } from "./export";
import { renderObjectEquation } from "./equation-renderer";
import {
  hasInlineMath,
  inlinePlainText,
  layoutInlineText,
  needsInlineTextLayout,
} from "./inline-math";
import { wrapText } from "./layout";
import { shapeGeometry } from "./shape-geometry";
import { isVisibleInOutput } from "./presentation";
import {
  exportTextFontFamily,
  effectiveTextFontFamily,
  exportTextFontWeight,
  firstFontFamily,
  normalizeRenderedText,
} from "./text-fonts";

const PPTX_MIME =
  "application/vnd.openxmlformats-officedocument.presentationml.presentation";
const SVG_NS = "http://www.w3.org/2000/svg";
const DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const PRESENTATION_NS =
  "http://schemas.openxmlformats.org/presentationml/2006/main";
const COMPATIBILITY_NS =
  "http://schemas.openxmlformats.org/markup-compatibility/2006";
const POWERPOINT_2010_NS =
  "http://schemas.microsoft.com/office/powerpoint/2010/main";
const POWERPOINT_MORPH_NS =
  "http://schemas.microsoft.com/office/powerpoint/2015/09/main";
const XMLNS_NS = "http://www.w3.org/2000/xmlns/";
const EMU_PER_PIXEL = 9525;
const MIN_SLIDE_PX = 96;
const MAX_SLIDE_PX = 56 * 96;
const CUSTOM_GEOMETRY = "custGeom" as PptxGenJS.ShapeType;
const inches = (pixels: number) => pixels / 96;
// PptxGenJS treats numeric coordinates >=100 as EMU instead of inches.
// Switch explicitly at that threshold so oversized/off-canvas objects retain
// their geometry instead of producing fractional or unexpectedly tiny extents.
const coordinate = (pixels: number) =>
  inches(pixels) >= 100 ? Math.round(pixels * EMU_PER_PIXEL) : inches(pixels);
const transparency = (opacity: number) => (1 - opacity) * 100;
const rotation = (degrees: number) => ((degrees % 360) + 360) % 360;
const colors = new Map<string, { color: string; alpha: number }>();

/** Resolve the same CSS paints accepted by the native deck to DrawingML RGB. */
function paint(value: string, opacity = 1) {
  let resolved = colors.get(value);
  if (!resolved) {
    if (value === "none" || value === "transparent") {
      resolved = { color: "000000", alpha: 0 };
    } else if (/^#[\da-f]{6}$/i.test(value)) {
      resolved = { color: value.slice(1).toUpperCase(), alpha: 1 };
    } else {
      const probe = document.createElement("span");
      probe.style.color = value;
      if (!probe.style.color) throw new Error(`Unsupported color “${value}”.`);
      probe.style.visibility = "hidden";
      document.body.append(probe);
      let normalized: string;
      try {
        normalized = getComputedStyle(probe).color;
      } finally {
        probe.remove();
      }
      const rgb =
        /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i.exec(
          normalized,
        );
      if (!rgb) throw new Error(`Unsupported color “${value}”.`);
      resolved = {
        color: rgb
          .slice(1, 4)
          .map((channel) =>
            Math.round(Number(channel)).toString(16).padStart(2, "0"),
          )
          .join("")
          .toUpperCase(),
        alpha: rgb[4] === undefined ? 1 : Number(rgb[4]),
      };
    }
    colors.set(value, resolved);
  }
  return {
    color: resolved.color,
    transparency: transparency(opacity * resolved.alpha),
  };
}

function pptxGeometry(slideSize: Deck["slideSize"]) {
  const scale = Math.min(
    1,
    MAX_SLIDE_PX / Math.max(slideSize.width, slideSize.height),
  );
  const contentWidth = slideSize.width * scale;
  const contentHeight = slideSize.height * scale;
  // PowerPoint requires both sides to be at least one inch. Center very
  // long and thin slides on the minimum canvas without stretching content.
  const width = Math.max(MIN_SLIDE_PX, contentWidth);
  const height = Math.max(MIN_SLIDE_PX, contentHeight);
  const padX = (width - contentWidth) / 2;
  const padY = (height - contentHeight) / 2;
  const localCoordinate = (pixels: number) => coordinate(pixels * scale);
  const points = (pixels: number) => pixels * scale * 0.75;
  return {
    scale,
    width,
    height,
    coordinate: localCoordinate,
    points,
    // DrawingML's smallest native text size is one point.
    fontSize: (pixels: number) => Math.max(1, points(pixels)),
    position: (t: Transform) => ({
      x: coordinate(t.x * scale + padX),
      y: coordinate(t.y * scale + padY),
      w: localCoordinate(t.width),
      h: localCoordinate(t.height),
      rotate: rotation(t.rotation),
    }),
  };
}

type PptxGeometry = ReturnType<typeof pptxGeometry>;

/** Rotate each inline fragment around its parent's center, just as SVG does. */
function fragmentTransform(
  parent: Transform,
  x: number,
  y: number,
  width: number,
  height: number,
): Transform {
  const angle = (parent.rotation * Math.PI) / 180;
  const dx = x + width / 2 - parent.width / 2;
  const dy = y + height / 2 - parent.height / 2;
  return {
    x:
      parent.x +
      parent.width / 2 +
      dx * Math.cos(angle) -
      dy * Math.sin(angle) -
      width / 2,
    y:
      parent.y +
      parent.height / 2 +
      dx * Math.sin(angle) +
      dy * Math.cos(angle) -
      height / 2,
    width,
    height,
    rotation: parent.rotation,
  };
}

function textOptions(
  object: TextObject,
  family: string,
  weight: number,
  geometry: PptxGeometry,
): PptxGenJS.TextPropsOptions {
  return {
    // DrawingML exact line spacing adds leading above the first baseline.
    // Compensate in local coordinates so text stays aligned with SVG, even
    // when its source frame is rotated. Inline fragments override this below.
    ...geometry.position(
      fragmentTransform(
        object.transform,
        0,
        -object.fontSize * 0.1,
        object.transform.width,
        object.transform.height,
      ),
    ),
    objectName: object.name,
    fontFace: firstFontFamily(family),
    fontSize: geometry.fontSize(object.fontSize),
    bold: weight >= 600,
    ...paint(object.color, object.opacity),
    align: object.align,
    valign: "top",
    margin: 0,
    paraSpaceBefore: 0,
    paraSpaceAfter: 0,
    lineSpacing: geometry.points(object.fontSize * 1.3),
    // SciSlide supplies its measured line breaks. PowerPoint must not wrap a
    // second time, shrink text, or resize the frame and its rotation center.
    wrap: false,
    fit: "none",
    isTextBox: true,
  };
}

/** Unicode SVG data must be UTF-8, including Korean figure labels and alt text. */
function svgData(svg: SVGSVGElement): string {
  const bytes = new TextEncoder().encode(
    new XMLSerializer().serializeToString(svg),
  );
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 8192)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  return `data:image/svg+xml;base64,${btoa(binary)}`;
}

function imageSvg(width: number, height: number): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, "svg");
  // PptxGenJS uses these intrinsic dimensions for its PNG fallback canvas.
  // Bound that allocation even when an imported object is huge or subpixel.
  // The logical viewBox and PowerPoint frame retain the original dimensions.
  const scale = Math.min(1, 4096 / Math.max(width, height));
  svg.setAttribute("width", String(Math.max(1, Math.ceil(width * scale))));
  svg.setAttribute("height", String(Math.max(1, Math.ceil(height * scale))));
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("preserveAspectRatio", "none");
  return svg;
}

async function addText(
  target: PptxGenJS.Slide,
  object: TextObject,
  deck: Deck,
  geometry: PptxGeometry,
) {
  if (!needsInlineTextLayout(object)) {
    const text = normalizeRenderedText(inlinePlainText(object.text));
    const requestedFamily = effectiveTextFontFamily(deck, object);
    const family = exportTextFontFamily(text, requestedFamily);
    const weight = exportTextFontWeight(
      text,
      requestedFamily,
      object.fontWeight,
    );
    target.addText(
      wrapText(
        text,
        object.transform.width,
        object.fontSize,
        family,
        weight,
      ).join("\n"),
      textOptions(object, family, weight, geometry),
    );
    return;
  }

  const layout = await layoutInlineText(object, deck);
  const laidOutObject: TextObject =
    object.autoFit === "content"
      ? {
          ...object,
          transform: {
            ...object.transform,
            width: layout.width,
            height: layout.height,
          },
        }
      : object;
  const options = textOptions(
    laidOutObject,
    layout.fontFamily,
    layout.fontWeight,
    geometry,
  );
  if (!hasInlineMath(object.text)) {
    // Preserve one editable native paragraph shape, including measured line
    // breaks and per-range colors, when no equation needs a separate SVG.
    const runs: PptxGenJS.TextProps[] = [];
    for (const [lineIndex, line] of layout.lines.entries()) {
      const textRuns = line.runs.filter((run) => run.type === "text");
      if (!textRuns.length) {
        runs.push({
          text: "",
          options: {
            ...paint(object.color, object.opacity),
            breakLine: lineIndex < layout.lines.length - 1,
          },
        });
        continue;
      }
      for (const [runIndex, run] of textRuns.entries()) {
        runs.push({
          text: normalizeRenderedText(run.text),
          options: {
            ...paint(run.color ?? object.color, object.opacity),
            breakLine:
              runIndex === textRuns.length - 1 &&
              lineIndex < layout.lines.length - 1,
          },
        });
      }
    }
    target.addText(runs, options);
    return;
  }
  for (const [lineIndex, line] of layout.lines.entries()) {
    for (const [runIndex, run] of line.runs.entries()) {
      const objectName = `${object.name} (${lineIndex + 1}.${runIndex + 1})`;
      if (run.type === "text") {
        target.addText(normalizeRenderedText(run.text), {
          ...options,
          ...geometry.position(
            fragmentTransform(
              laidOutObject.transform,
              run.x,
              line.baseline - object.fontSize,
              Math.max(0.01, run.width),
              object.fontSize * 1.3,
            ),
          ),
          align: "left",
          ...paint(run.color ?? object.color, object.opacity),
          // Each fragment has one line. Exact paragraph leading would push
          // its baseline down relative to the neighboring SVG equation.
          lineSpacing: undefined,
          objectName,
        });
      } else {
        const svg = imageSvg(run.width, run.height);
        const parsed = new DOMParser().parseFromString(
          run.svg,
          "image/svg+xml",
        );
        svg.append(document.importNode(parsed.documentElement, true));
        target.addImage({
          data: svgData(svg),
          ...geometry.position(
            fragmentTransform(
              laidOutObject.transform,
              run.x,
              run.y,
              run.width,
              run.height,
            ),
          ),
          transparency: transparency(object.opacity),
          altText: run.latex,
          objectName,
        });
      }
    }
  }
}

function shapePaint(value: string, opacity: number): PptxGenJS.ShapeFillProps {
  return paint(value, opacity);
}

function roundedRectPoints(
  width: number,
  height: number,
  rx: number,
  ry: number,
  coordinate: PptxGeometry["coordinate"],
): PptxGenJS.ShapeProps["points"] {
  const point = (x: number, y: number) => ({
    x: coordinate(x),
    y: coordinate(y),
  });
  const arc = (x: number, y: number, stAng: number) => ({
    ...point(x, y),
    curve: {
      type: "arc" as const,
      wR: coordinate(rx),
      hR: coordinate(ry),
      stAng,
      swAng: 90,
    },
  });
  return [
    point(rx, 0),
    point(width - rx, 0),
    arc(width, ry, 270),
    point(width, height - ry),
    arc(width - rx, height, 0),
    point(rx, height),
    arc(0, height - ry, 90),
    point(0, ry),
    arc(rx, 0, 180),
    { close: true },
  ];
}

function addShape(
  pptx: PptxGenJS,
  target: PptxGenJS.Slide,
  object: ShapeObject,
  geometry: PptxGeometry,
  roundCaps: boolean[],
) {
  for (const [index, primitive] of shapeGeometry(object).entries()) {
    const a = primitive.attributes;
    roundCaps.push(
      a["stroke-linecap"] === "round" &&
        object.strokeWidth > 0 &&
        a.stroke !== "none",
    );
    const options: PptxGenJS.ShapeProps = {
      ...geometry.position(object.transform),
      objectName: index ? `${object.name} (arrowhead ${index})` : object.name,
      fill: shapePaint(String(a.fill), object.opacity),
      line: {
        ...shapePaint(String(a.stroke), object.opacity),
        width: geometry.points(Number(a["stroke-width"]) || 0),
        dashType:
          a["stroke-dasharray"] && object.strokeStyle === "dashed"
            ? "dash"
            : a["stroke-dasharray"] && object.strokeStyle === "dotted"
              ? "sysDot"
              : "solid",
      },
    };
    if (object.strokeWidth <= 0) options.line!.transparency = 100;
    if (primitive.tag === "rect") {
      const { width, height } = object.transform;
      const rx = Math.min(Number(a.rx), width / 2);
      const ry = Math.min(Number(a.rx), height / 2);
      if (rx !== ry) {
        // SVG clamps each radius against its own axis. PowerPoint's preset
        // roundRect uses a single radius, so use editable elliptical arcs.
        options.points = roundedRectPoints(
          width,
          height,
          rx,
          ry,
          geometry.coordinate,
        );
        target.addShape(CUSTOM_GEOMETRY, options);
      } else {
        if (rx) options.rectRadius = inches(rx * geometry.scale);
        target.addShape(
          rx ? pptx.ShapeType.roundRect : pptx.ShapeType.rect,
          options,
        );
      }
    } else if (primitive.tag === "ellipse") {
      target.addShape(pptx.ShapeType.ellipse, options);
    } else {
      // Native custom paths retain SciSlide's exact shortened arrow shaft and
      // solid tips, including reversed, axial and rotated line endpoints.
      const coordinates = String(primitive.tag === "path" ? a.d : a.points)
        .match(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)!
        .map(Number);
      const vertices: { x: number; y: number }[] = [];
      for (let i = 0; i < coordinates.length; i += 2)
        vertices.push({ x: coordinates[i], y: coordinates[i + 1] });
      let left = 0;
      let top = 0;
      if (primitive.tag === "polygon") {
        // Arrow tips extend outside a thin shaft's frame. Give each tip its
        // own path bounds and keep its position relative to the shaft's pivot.
        const xs = vertices.map(({ x }) => x);
        const ys = vertices.map(({ y }) => y);
        left = Math.min(...xs);
        top = Math.min(...ys);
        const minExtent = 1 / (EMU_PER_PIXEL * geometry.scale);
        const width = Math.max(minExtent, Math.max(...xs) - left);
        const height = Math.max(minExtent, Math.max(...ys) - top);
        Object.assign(
          options,
          geometry.position(
            fragmentTransform(object.transform, left, top, width, height),
          ),
        );
      }
      options.points = vertices.map(({ x, y }) => ({
        x: geometry.coordinate(x - left),
        y: geometry.coordinate(y - top),
      }));
      if (primitive.tag === "polygon") options.points.push({ close: true });
      target.addShape(CUSTOM_GEOMETRY, options);
    }
  }
}

/** PptxGenJS does not expose a cap option for native shape outlines. */
function restoreRoundCaps(
  slide: Document,
  number: number,
  caps: readonly boolean[],
) {
  const tree = slide.getElementsByTagNameNS(PRESENTATION_NS, "spTree")[0];
  // Each addShape call emits one p:sp without p:txBody, in export order.
  const shapes = Array.from(tree?.children ?? []).filter(
    (element) =>
      element.namespaceURI === PRESENTATION_NS &&
      element.localName === "sp" &&
      !element.getElementsByTagNameNS(PRESENTATION_NS, "txBody").length,
  );
  if (shapes.length !== caps.length)
    throw new Error(
      `PowerPoint slide ${number} has an unexpected shape count.`,
    );
  for (const [index, shape] of shapes.entries()) {
    if (!caps[index]) continue;
    const line = shape.getElementsByTagNameNS(DRAWING_NS, "ln")[0];
    if (!line)
      throw new Error(
        `A rounded outline is missing from PowerPoint slide ${number}.`,
      );
    line.setAttribute("cap", "rnd");
  }
}

const pushDirection = { left: "l", right: "r", up: "u", down: "d" } as const;

function appendTransition(slide: Document, settings: SlideTransition) {
  const { effect, direction, durationMs } = settings;
  const root = slide.documentElement;
  const alternate = slide.createElementNS(
    COMPATIBILITY_NS,
    "mc:AlternateContent",
  );
  alternate.setAttributeNS(XMLNS_NS, "xmlns:p14", POWERPOINT_2010_NS);
  const choice = slide.createElementNS(COMPATIBILITY_NS, "mc:Choice");
  choice.setAttribute("Requires", effect === "morph" ? "p14 p159" : "p14");
  if (effect === "morph")
    alternate.setAttributeNS(XMLNS_NS, "xmlns:p159", POWERPOINT_MORPH_NS);
  const fallback = slide.createElementNS(COMPATIBILITY_NS, "mc:Fallback");

  const transition = (exact: boolean) => {
    const node = slide.createElementNS(PRESENTATION_NS, "p:transition");
    node.setAttribute(
      "spd",
      durationMs <= 350 ? "fast" : durationMs <= 750 ? "med" : "slow",
    );
    if (exact)
      node.setAttributeNS(
        POWERPOINT_2010_NS,
        "p14:dur",
        String(Math.round(durationMs)),
      );

    if (exact && effect === "morph") {
      const morph = slide.createElementNS(POWERPOINT_MORPH_NS, "p159:morph");
      morph.setAttribute("option", "byObject");
      node.append(morph);
    } else if (effect === "push") {
      const push = slide.createElementNS(PRESENTATION_NS, "p:push");
      push.setAttribute("dir", pushDirection[direction]);
      node.append(push);
    } else {
      node.append(slide.createElementNS(PRESENTATION_NS, "p:fade"));
    }
    return node;
  };

  choice.append(transition(true));
  fallback.append(transition(false));
  alternate.append(choice, fallback);
  root.insertBefore(
    alternate,
    Array.from(root.children).find(
      (child) =>
        child.namespaceURI === PRESENTATION_NS &&
        (child.localName === "timing" || child.localName === "extLst"),
    ) ?? null,
  );
}

interface SlideXmlPatch {
  roundCaps?: readonly boolean[];
  transition?: SlideTransition;
}

async function patchPptxSlides(
  data: ArrayBuffer,
  slides: ReadonlyMap<number, SlideXmlPatch>,
): Promise<ArrayBuffer> {
  if (!slides.size) return data;
  const zip = await JSZip.loadAsync(data);
  const parser = new DOMParser();
  const serializer = new XMLSerializer();
  for (const [number, patch] of slides) {
    const path = `ppt/slides/slide${number}.xml`;
    const part = zip.file(path);
    if (!part) throw new Error(`PowerPoint slide ${number} is missing.`);
    const slide = parser.parseFromString(
      await part.async("string"),
      "application/xml",
    );
    if (patch.roundCaps) restoreRoundCaps(slide, number, patch.roundCaps);
    if (patch.transition) appendTransition(slide, patch.transition);
    zip.file(path, serializer.serializeToString(slide));
  }
  return zip.generateAsync({ type: "arraybuffer", compression: "DEFLATE" });
}

/**
 * Editable PowerPoint text and shapes, with individual SVG graphics and PNG
 * compatibility previews. Static exports show the final build and passive
 * video frames. Native equations, playback and font embedding are not emitted.
 */
export async function exportDeckPptx(deck: Deck): Promise<Blob> {
  const { default: PptxGenJS } = await import("pptxgenjs");
  if (!deck.slides.length)
    throw new Error("Add a slide before exporting PowerPoint.");
  const geometry = pptxGeometry(deck.slideSize);
  const pptx = new PptxGenJS();
  pptx.defineLayout({
    name: "SCISLIDE",
    width: inches(geometry.width),
    height: inches(geometry.height),
  });
  pptx.layout = "SCISLIDE";
  pptx.title = deck.title;
  pptx.subject = "Scientific presentation";
  pptx.author = "SciSlide";
  pptx.company = "SciSlide";
  pptx.theme = {
    headFontFace: firstFontFamily(deck.theme.fontFamily),
    bodyFontFace: firstFontFamily(deck.theme.fontFamily),
  };
  const slidePatches = new Map<number, SlideXmlPatch>();

  // Work sequentially to limit peak media memory on decks with large figures.
  // No downloadable file is created until all equations/assets have passed the
  // same validation and crop/layout rendering as the SVG exporter.
  for (const [index, slide] of deck.slides.entries()) {
    try {
      const scene = await renderSlideSvg(deck, slide, index);
      const groups = [...scene.children].filter(
        (node) => node.localName === "g",
      );
      const target = pptx.addSlide();
      target.background = paint(slide.background);
      target.hidden = slide.audienceUse !== undefined;
      if (slide.notes) target.addNotes(slide.notes);
      const roundCaps: boolean[] = [];
      const objects = slide.objects.filter(
        (object) => isVisibleInOutput(object) && object.opacity > 0,
      );
      for (const [objectIndex, object] of objects.entries()) {
        if (object.type === "text") {
          await addText(target, object, deck, geometry);
        } else if (object.type === "shape") {
          addShape(pptx, target, object, geometry, roundCaps);
        } else {
          const bounds =
            object.type === "equation"
              ? await renderObjectEquation(object, deck)
              : object.transform;
          const svg = imageSvg(bounds.width, bounds.height);
          svg.setAttribute("font-family", deck.theme.fontFamily);
          const group = groups[objectIndex].cloneNode(true) as SVGGElement;
          group.removeAttribute("transform");
          svg.append(group);
          target.addImage({
            data: svgData(svg),
            ...geometry.position({
              ...object.transform,
              width: bounds.width,
              height: bounds.height,
            }),
            objectName: object.name,
            altText:
              object.type === "equation"
                ? object.description || object.latex
                : object.alt || object.name,
          });
        }
      }
      const hasRoundCaps = roundCaps.includes(true);
      if (hasRoundCaps || slide.transition)
        slidePatches.set(index + 1, {
          roundCaps: hasRoundCaps ? roundCaps : undefined,
          transition: slide.transition,
        });
      const number = resolvePageNumber(deck, index, "main");
      if (number) {
        target.addText(number.text, {
          ...geometry.position({
            x: 32,
            y: number.y - number.fontSize,
            width: deck.slideSize.width - 64,
            height: number.fontSize * 1.3,
            rotation: 0,
          }),
          fontFace: firstFontFamily(deck.theme.fontFamily),
          fontSize: geometry.fontSize(number.fontSize),
          ...paint(number.color),
          align:
            number.anchor === "middle"
              ? "center"
              : number.anchor === "end"
                ? "right"
                : "left",
          valign: "top",
          margin: 0,
          wrap: false,
          fit: "none",
          objectName: "Page number",
        });
      }
    } catch (error) {
      throw new Error(
        `Slide “${slide.title}” cannot be exported to PowerPoint: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  const data = await pptx.write({
    outputType: "arraybuffer",
    compression: true,
  });
  return new Blob([await patchPptxSlides(data as ArrayBuffer, slidePatches)], {
    type: PPTX_MIME,
  });
}
