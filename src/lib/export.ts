import type { jsPDF } from "jspdf";
import type {
  AnySlideObject,
  Asset,
  Deck,
  Slide,
  SlideNumberScope,
} from "./model";
import { figureViewport } from "./figure-editing";
import { renderObjectEquation } from "./equation-renderer";
import {
  inlinePlainText,
  layoutInlineText,
  needsInlineTextLayout,
} from "./inline-math";
import { wrapText } from "./layout";
import { isSlideInNumberScope, resolvePageNumber } from "./model";
import { isVisibleInOutput, nextBuildStep } from "./presentation";
import { shapeGeometry } from "./shape-geometry";
import { inlineSvgStyles } from "./persistence";
import {
  ACTIVE_SVG_TAGS,
  embeddedSvgFontFaces,
  hasUnsupportedPdfSvgEffect,
  isSelfContainedSvgHref,
  pdfEmbeddedSvgFontWeights,
  unsupportedPdfSvgElement,
  verifySvgCssReferences,
} from "./figure-export-compatibility";
import koreanFontLicense from "../../third-party-licenses/nanum-gothic/OFL.txt?raw";
import {
  fontDefinitions,
  loadInterFonts,
  loadKoreanFonts,
  type ExportFontFiles,
  type KoreanFontFiles,
} from "./export-fonts";
import {
  exportTextFontFamily,
  effectiveTextFontFamily,
  exportTextFontWeight,
  firstFontFamily,
  isKoreanFontFamily,
  KOREAN_FONT_FAMILY,
  nearestKoreanWeight,
  normalizeRenderedText,
  PDF_GENERIC_FONT_FAMILIES,
  TEXT_FONT_WEIGHTS,
  type TextFontWeight,
} from "./text-fonts";

const SVG_NS = "http://www.w3.org/2000/svg";

function svgElement<K extends keyof SVGElementTagNameMap>(
  tag: K,
  attributes: Record<string, string | number> = {},
) {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attributes))
    element.setAttribute(key, String(value));
  return element;
}

function fontStyle(weight: TextFontWeight): string {
  return weight === 400
    ? "normal"
    : weight === 700
      ? "bold"
      : `${weight}normal`;
}

function addPdfFonts(pdf: jsPDF, fonts: ExportFontFiles) {
  for (const weight of TEXT_FONT_WEIGHTS) {
    const name = `inter-${weight}.ttf`;
    pdf.addFileToVFS(name, fonts.inter[weight]);
    pdf.addFont(name, "Inter", fontStyle(weight));
  }
  if (fonts.korean) addKoreanPdfFonts(pdf, fonts.korean);
}

function addKoreanPdfFonts(pdf: jsPDF, fonts: KoreanFontFiles) {
  for (const weight of [400, 700] as const) {
    const name = `nanum-gothic-${weight}.ttf`;
    pdf.addFileToVFS(name, fonts[weight]);
    pdf.addFont(name, KOREAN_FONT_FAMILY, fontStyle(weight));
  }
}

function decodeSvg(asset: Asset): string {
  const comma = asset.dataUrl.indexOf(",");
  if (comma < 0)
    throw new Error(`Figure “${asset.name}” has an invalid data URL.`);
  const header = asset.dataUrl.slice(0, comma);
  const body = asset.dataUrl.slice(comma + 1);
  try {
    return /;base64$/i.test(header)
      ? new TextDecoder("utf-8", { fatal: true }).decode(
          Uint8Array.from(atob(body), (character) => character.charCodeAt(0)),
        )
      : decodeURIComponent(body);
  } catch {
    throw new Error(`Figure “${asset.name}” cannot be decoded as SVG.`);
  }
}

function parseSvg(source: string, label: string): SVGSVGElement {
  const parsed = new DOMParser().parseFromString(source, "image/svg+xml");
  if (
    parsed.querySelector("parsererror") ||
    parsed.documentElement.localName !== "svg"
  ) {
    throw new Error(`${label} is not valid SVG.`);
  }
  return document.importNode(
    parsed.documentElement,
    true,
  ) as unknown as SVGSVGElement;
}

/** Exported SVGs never depend on remote files or execute active SVG content. */
function verifySelfContained(svg: SVGSVGElement, label: string) {
  // Use the import policy for styles as well: flatten plot CSS, retain only
  // reconstructed embedded font rules, and reject unsupported declarations.
  const fonts = inlineSvgStyles(svg);
  if (fonts.length) {
    const style = svgElement("style");
    style.textContent = fonts.join("\n");
    svg.insertBefore(style, svg.firstChild);
  }
  for (const node of [svg, ...svg.querySelectorAll("*")]) {
    const tag = node.localName.toLowerCase();
    if (tag === "style") {
      verifySvgCssReferences(node.textContent ?? "", label);
    }
    if (ACTIVE_SVG_TAGS.includes(tag)) {
      throw new Error(
        `${label} contains unsupported active SVG content (${node.localName}).`,
      );
    }
    for (const attribute of [...node.attributes]) {
      if (attribute.name.toLowerCase().startsWith("on"))
        throw new Error(`${label} contains an SVG event handler.`);
      if (
        attribute.localName === "href" &&
        !isSelfContainedSvgHref(attribute.value)
      ) {
        throw new Error(
          `${label} links to an external resource. Embed its images before exporting.`,
        );
      }
      verifySvgCssReferences(attribute.value, label);
    }
  }
}

/** Font-face names are global even inside nested SVG elements. */
function prefixFontFamilies(svg: SVGSVGElement, prefix: string) {
  const families = new Map<string, string>();
  for (const style of svg.querySelectorAll("style")) {
    style.textContent = (style.textContent ?? "").replace(
      /font-family:"([^"]+)"/g,
      (_source, family: string) => {
        const scoped =
          families.get(family) ?? `${prefix}-font-${families.size}`;
        families.set(family, scoped);
        return `font-family:"${scoped}"`;
      },
    );
  }
  const rewrite = (value: string) =>
    value
      .split(",")
      .map((part) => {
        const family = part.trim().replace(/^['"]|['"]$/g, "");
        return families.has(family) ? `"${families.get(family)}"` : part;
      })
      .join(",");
  for (const node of [svg, ...svg.querySelectorAll<SVGElement>("*")]) {
    const family = node.getAttribute("font-family");
    if (family) node.setAttribute("font-family", rewrite(family));
    if (node.style.fontFamily)
      node.style.fontFamily = rewrite(node.style.fontFamily);
  }
}

/** jsPDF embeds TrueType sources accepted by the shared SVG import policy. */
export function addFigurePdfFonts(pdf: jsPDF, svg: SVGSVGElement) {
  const registered = new Map<string, number[]>();
  for (const face of embeddedSvgFontFaces(svg)) {
    const weights = pdfEmbeddedSvgFontWeights(face);
    if (!weights.length) continue;
    const filename = `${face.family}.ttf`;
    pdf.addFileToVFS(filename, face.source);
    for (const weight of weights)
      pdf.addFont(filename, face.family, fontStyle(weight as TextFontWeight));
    registered.set(face.family, [
      ...(registered.get(face.family) ?? []),
      ...weights,
    ]);
  }
  return registered;
}

/** Different figures may use the same gradient/clip IDs in one exported slide. */
function prefixIds(svg: SVGSVGElement, prefix: string) {
  const ids = new Map<string, string>();
  for (const node of [svg, ...svg.querySelectorAll("[id]")]) {
    const id = node.getAttribute("id");
    if (id) ids.set(id, `${prefix}-${id}`);
  }
  const rewrite = (value: string) => {
    let result = value.replace(
      /url\(\s*(['"]?)#([^)'"\s]+)\1\s*\)/g,
      (original, _quote: string, id: string) =>
        ids.has(id) ? `url(#${ids.get(id)})` : original,
    );
    for (const [id, replacement] of ids) {
      if (result === `#${id}`) result = `#${replacement}`;
    }
    return result;
  };
  for (const node of [svg, ...svg.querySelectorAll("*")]) {
    const id = node.getAttribute("id");
    if (id && ids.has(id)) node.setAttribute("id", ids.get(id)!);
    for (const attribute of [...node.attributes]) {
      if (attribute.name !== "id") attribute.value = rewrite(attribute.value);
    }
    if (node.localName === "style") {
      let css = rewrite(node.textContent ?? "");
      for (const [id, replacement] of ids) {
        const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        css = css.replace(
          new RegExp(`#${escaped}(?=[\\s>+~.:,\\[\\]{}]|$)`, "g"),
          `#${replacement}`,
        );
      }
      node.textContent = css;
    }
  }
}

async function verifyImage(dataUrl: string, label: string): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const image = new Image();
    image.onload = () =>
      image.naturalWidth && image.naturalHeight
        ? resolve()
        : reject(new Error(`${label} has no visible image content.`));
    image.onerror = () =>
      reject(
        new Error(
          `${label} could not be decoded. Replace the figure before exporting.`,
        ),
      );
    image.src = dataUrl;
  });
}

async function objectSvg(
  deck: Deck,
  object: AnySlideObject,
  prefix: string,
): Promise<SVGGElement> {
  const t = object.transform;
  let width = t.width;
  let height = t.height;
  const group = svgElement("g", { opacity: object.opacity });
  const title = svgElement("title");
  title.textContent = object.name;
  group.append(title);
  if (object.type === "text") {
    if (needsInlineTextLayout(object)) {
      try {
        const layout = await layoutInlineText(object, deck);
        if (object.autoFit === "content") {
          width = layout.width;
          height = layout.height;
        }
        if (isKoreanFontFamily(layout.fontFamily)) await loadKoreanFonts();
        for (const [lineIndex, line] of layout.lines.entries()) {
          for (const [runIndex, run] of line.runs.entries()) {
            if (run.type === "text") {
              const text = svgElement("text", {
                x: run.x,
                y: line.baseline,
                fill: run.color ?? object.color,
                "font-family": layout.fontFamily,
                "font-size": object.fontSize,
                "font-weight": layout.fontWeight,
                "font-style": "normal",
                "text-anchor": "start",
                "xml:space": "preserve",
              });
              text.textContent = normalizeRenderedText(run.text);
              group.append(text);
            } else {
              const nested = parseSvg(run.svg, "Inline equation");
              prefixIds(nested, `${prefix}-inline-${lineIndex}-${runIndex}`);
              nested.setAttribute("x", String(run.x));
              nested.setAttribute("y", String(run.y));
              nested.setAttribute("width", String(run.width));
              nested.setAttribute("height", String(run.height));
              nested.setAttribute("data-inline-math", "true");
              group.append(nested);
            }
          }
        }
      } catch (error) {
        throw new Error(
          `Text “${object.name}” cannot be exported: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    } else {
      const renderedText = normalizeRenderedText(inlinePlainText(object.text));
      const requestedFamily = effectiveTextFontFamily(deck, object);
      const family = exportTextFontFamily(renderedText, requestedFamily);
      const weight = exportTextFontWeight(
        renderedText,
        requestedFamily,
        object.fontWeight,
      );
      if (isKoreanFontFamily(family)) await loadKoreanFonts();
      const x =
        object.align === "center"
          ? width / 2
          : object.align === "right"
            ? width
            : 0;
      const text = svgElement("text", {
        fill: object.color,
        "font-family": family,
        "font-size": object.fontSize,
        "font-weight": weight,
        "font-style": "normal",
        "text-anchor":
          object.align === "center"
            ? "middle"
            : object.align === "right"
              ? "end"
              : "start",
      });
      wrapText(renderedText, width, object.fontSize, family, weight).forEach(
        (line, index) => {
          const span = svgElement("tspan", {
            x,
            y: object.fontSize + index * object.fontSize * 1.3,
          });
          span.textContent = line || " ";
          text.append(span);
        },
      );
      group.append(text);
    }
  } else if (object.type === "shape") {
    for (const primitive of shapeGeometry(object))
      group.append(svgElement(primitive.tag, primitive.attributes));
  } else if (object.type === "equation") {
    let equation;
    try {
      equation = await renderObjectEquation(object, deck);
    } catch (error) {
      throw new Error(
        `Equation “${object.name}” cannot be exported: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
    width = equation.width;
    height = equation.height;
    const nested = parseSvg(equation.svg, `Equation “${object.name}”`);
    prefixIds(nested, prefix);
    group.append(nested);
  } else if (object.type === "video") {
    const asset = deck.assets.find(
      (candidate) => candidate.id === object.assetId,
    );
    if (!asset || !["video/mp4", "video/webm"].includes(asset.mime))
      throw new Error(
        `Video “${object.name}” is missing its supported media asset.`,
      );
    // Static exports intentionally carry a passive frame, never playable media.
    const size = Math.max(4, Math.min(width, height) * 0.18);
    group.append(
      svgElement("rect", { width, height, rx: 12, fill: "#172033" }),
    );
    group.append(
      svgElement("path", {
        d: `M ${width / 2 - size / 3} ${height / 2 - size / 2} L ${width / 2 + size / 2} ${height / 2} L ${width / 2 - size / 3} ${height / 2 + size / 2} Z`,
        fill: "#e2e8f0",
      }),
    );
    const caption = svgElement("text", {
      x: width / 2,
      y: height * 0.82,
      "text-anchor": "middle",
      fill: "#cbd5e1",
      "font-family": "Inter",
      "font-size": Math.min(22, width / 18, height / 10),
    });
    caption.textContent = "Video (presentation only)";
    group.append(caption);
  } else {
    const asset = deck.assets.find(
      (candidate) => candidate.id === object.assetId,
    );
    if (!asset)
      throw new Error(`Figure “${object.name}” is missing its asset.`);
    const label = `Figure “${asset.name}”`;
    const geometry = figureViewport(object, asset);
    const viewport = svgElement("svg", {
      ...geometry.attributes,
      "data-figure-viewport": "true",
    });
    const clipId = `${prefix}-figure-region`;
    const definitions = svgElement("defs");
    const clip = svgElement("clipPath", {
      id: clipId,
      clipPathUnits: "userSpaceOnUse",
    });
    clip.append(svgElement("rect", geometry.region));
    definitions.append(clip);
    const content = svgElement("g", { "clip-path": `url(#${clipId})` });
    viewport.append(definitions, content);
    if (asset.mime === "image/svg+xml") {
      const nested = parseSvg(decodeSvg(asset), label);
      verifySelfContained(nested, label);
      prefixFontFamilies(nested, prefix);
      prefixIds(nested, prefix);
      // An SVG used as an image has its own default styles. Keep those defaults
      // when inlining it, rather than inheriting the slide's typography/paint.
      if (!nested.hasAttribute("font-family") && !nested.style.fontFamily)
        nested.setAttribute("font-family", "serif");
      if (!nested.hasAttribute("fill") && !nested.style.fill)
        nested.setAttribute("fill", "#000000");
      nested.setAttribute("x", "0");
      nested.setAttribute("y", "0");
      if (!nested.hasAttribute("viewBox"))
        nested.setAttribute("viewBox", `0 0 ${asset.width} ${asset.height}`);
      nested.setAttribute("width", String(geometry.sourceWidth));
      nested.setAttribute("height", String(geometry.sourceHeight));
      // Retain the source's own viewBox mapping (including none/slice). The
      // enclosing crop viewport handles fitting into the figure's slide frame.
      for (const image of nested.querySelectorAll("image")) {
        const href =
          image.getAttribute("href") ??
          image.getAttributeNS("http://www.w3.org/1999/xlink", "href");
        if (href && !href.startsWith("#")) await verifyImage(href, label);
      }
      content.append(nested);
    } else if (asset.mime === "image/png" || asset.mime === "image/jpeg") {
      await verifyImage(asset.dataUrl, label);
      const image = svgElement("image", {
        href: asset.dataUrl,
        width: geometry.sourceWidth,
        height: geometry.sourceHeight,
        preserveAspectRatio: "xMidYMid meet",
      });
      const description = svgElement("title");
      description.textContent = object.alt;
      image.append(description);
      content.append(image);
    } else {
      throw new Error(`${label} has an unsupported format.`);
    }
    group.append(viewport);
  }
  group.setAttribute(
    "transform",
    `translate(${t.x} ${t.y}) rotate(${t.rotation} ${width / 2} ${height / 2})`,
  );
  return group;
}

function directSvgText(node: Element): string {
  return [...node.childNodes]
    .filter((child) => child.nodeType === Node.TEXT_NODE)
    .map((child) => child.textContent ?? "")
    .join("");
}

function svgFontProperty(
  node: Element,
  property: string,
  fallback: string,
): string {
  const computed = getComputedStyle(node).getPropertyValue(property);
  if (computed && computed !== "inherit") return computed;
  // Presentation attributes are not inherited by jsdom's computed-style
  // implementation; this also makes inherited inline SVG defaults explicit.
  for (
    let ancestor: Element | null = node;
    ancestor;
    ancestor = ancestor.parentElement
  ) {
    const inline = (ancestor as SVGElement).style?.getPropertyValue(property);
    const value = inline || ancestor.getAttribute(property);
    if (value && value !== "inherit") return value;
  }
  return fallback;
}

function svgFontWeight(node: Element): number {
  const value = svgFontProperty(node, "font-weight", "400");
  return value === "bold"
    ? 700
    : value === "normal"
      ? 400
      : Number(value) || 400;
}

/** Snapshot styles first so selecting a parent run does not alter its children. */
async function normalizeSvgTextFonts(svg: SVGSVGElement): Promise<boolean> {
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-100000px;top:0;pointer-events:none;opacity:0";
  document.body.append(host);
  host.append(svg);
  try {
    const runs = [...svg.querySelectorAll("text,tspan")]
      .map((node) => {
        for (const child of node.childNodes) {
          if (child.nodeType === Node.TEXT_NODE && child.textContent)
            child.textContent = normalizeRenderedText(child.textContent);
        }
        const text = directSvgText(node);
        const requestedFamily = firstFontFamily(
          svgFontProperty(node, "font-family", "serif"),
        );
        const family = firstFontFamily(
          exportTextFontFamily(text, requestedFamily),
        );
        const weight = svgFontWeight(node);
        return { node: node as SVGElement, text, family, weight };
      })
      .filter((run) => run.text.trim());
    const needsKorean = runs.some((run) => isKoreanFontFamily(run.family));
    if (needsKorean) await loadKoreanFonts();
    for (const { node, family, weight } of runs) {
      const resolvedWeight = isKoreanFontFamily(family)
        ? nearestKoreanWeight(weight)
        : weight;
      // Inline styles take precedence over imported presentation attributes.
      // Keep Latin child runs in their original family if a Korean parent was
      // changed, and give svg2pdf exactly the same static master as the browser.
      node.style.setProperty("font-family", family);
      node.style.setProperty("font-weight", String(resolvedWeight));
      node.setAttribute("font-family", family);
      node.setAttribute("font-weight", String(resolvedWeight));
    }
    return needsKorean;
  } finally {
    svg.remove();
    host.remove();
  }
}

/** Shared export scene: final state by default, or a passive presentation step. */
export async function renderSlideSvg(
  deck: Deck,
  slide: Slide,
  index: number,
  fonts?: ExportFontFiles,
  options: {
    presentationStep?: number;
    pageNumberScope?: SlideNumberScope;
  } = {},
): Promise<SVGSVGElement> {
  await document.fonts.ready;
  const { width, height } = deck.slideSize;
  const svg = svgElement("svg", {
    width,
    height,
    viewBox: `0 0 ${width} ${height}`,
    overflow: "hidden",
    "font-family": deck.theme.fontFamily,
    "font-size": 16,
    "font-weight": 400,
  });
  const title = svgElement("title");
  title.textContent = slide.title;
  svg.append(title);
  svg.append(svgElement("rect", { width, height, fill: slide.background }));
  const objects = await Promise.all(
    slide.objects
      // Font namespaces must keep the same source object across build pages.
      .map((object, objectIndex) => ({ object, objectIndex }))
      .filter(
        ({ object }) =>
          isVisibleInOutput(object, options.presentationStep) &&
          object.opacity > 0,
      )
      .map(({ object, objectIndex }) =>
        objectSvg(deck, object, `slide-${index}-object-${objectIndex}`),
      ),
  );
  svg.append(...objects);
  const pageNumber = resolvePageNumber(deck, index, options.pageNumberScope);
  if (pageNumber) {
    const number = svgElement("text", {
      x: pageNumber.x,
      y: pageNumber.y,
      "text-anchor": pageNumber.anchor,
      fill: pageNumber.color,
      "font-family": deck.theme.fontFamily,
      "font-size": pageNumber.fontSize,
      "font-weight": 400,
      "data-page-number": "true",
    });
    number.textContent = pageNumber.text;
    svg.append(number);
  }
  const needsKorean = await normalizeSvgTextFonts(svg);
  if (fonts) {
    const embeddedFonts: ExportFontFiles = {
      ...fonts,
      korean: needsKorean ? await loadKoreanFonts() : undefined,
    };
    const style = svgElement("style");
    style.textContent = fontDefinitions(embeddedFonts);
    svg.insertBefore(style, svg.children[1]);
    if (embeddedFonts.korean) {
      const license = svgElement("metadata", {
        "data-font-license": KOREAN_FONT_FAMILY,
      });
      license.textContent = koreanFontLicense;
      svg.insertBefore(license, style);
    }
  }
  return svg;
}

function verifyPdfContent(svg: SVGSVGElement, pdf: jsPDF, slide: Slide) {
  const unsupported = unsupportedPdfSvgElement(svg);
  if (unsupported)
    throw new Error(
      `Slide “${slide.title}” uses SVG ${unsupported.localName}, which this PDF exporter cannot preserve. Export SVG or simplify that figure.`,
    );
  if (hasUnsupportedPdfSvgEffect(svg)) {
    throw new Error(
      `Slide “${slide.title}” uses an SVG effect this PDF exporter cannot preserve. Export SVG or simplify that figure.`,
    );
  }
  // Computed styles include styles embedded in imported figures. The hidden
  // SVG is attached only during validation/rendering and is always removed.
  for (const node of svg.querySelectorAll("text,tspan")) {
    const text = directSvgText(node);
    if (!text.trim()) continue;
    const family = firstFontFamily(
      svgFontProperty(node, "font-family", "serif"),
    );
    const weight = svgFontWeight(node);
    if (svgFontProperty(node, "font-style", "normal") !== "normal")
      throw new Error(
        `Slide “${slide.title}” contains italic SVG text. Outline that figure's text or export SVG.`,
      );
    let characterMap: Record<number, number> | undefined;
    const figureFont =
      /^slide-\d+-object-\d+-font-\d+$/.test(family) &&
      !!pdf
        .getFontList()
        [family]?.includes(fontStyle(weight as TextFontWeight));
    if (family === "Inter" || isKoreanFontFamily(family) || figureFont) {
      const korean = isKoreanFontFamily(family);
      const availableWeights = korean ? [400, 700] : TEXT_FONT_WEIGHTS;
      if (
        !figureFont &&
        !(availableWeights as readonly number[]).includes(weight)
      )
        throw new Error(
          `Slide “${slide.title}” uses text weight ${weight}. PDF export supports Inter 400, 500, 600, and 700, and Nanum Gothic 400 and 700 (500 maps to 400; 600 maps to 700).`,
        );
      pdf.setFont(
        korean ? KOREAN_FONT_FAMILY : family,
        fontStyle(weight as TextFontWeight),
      );
      characterMap = pdf.getFont().metadata?.cmap?.unicode?.codeMap as
        Record<number, number> | undefined;
      if (!characterMap)
        throw new Error(
          `The ${family} font could not be embedded into the PDF.`,
        );
    } else if (
      !(PDF_GENERIC_FONT_FAMILIES as readonly string[]).includes(family)
    ) {
      if (/^slide-\d+-object-\d+-font-\d+$/.test(family))
        throw new Error(
          `Slide “${slide.title}” contains an embedded SVG font that this PDF exporter cannot preserve at the requested weight. Use a normal TrueType font, outline figure text, or export SVG.`,
        );
      throw new Error(
        `Slide “${slide.title}” needs the unbundled font “${family}”. Use Inter or Nanum Gothic for slide text, outline the figure's text, or export SVG.`,
      );
    } else if (![400, 700].includes(weight)) {
      throw new Error(
        `Slide “${slide.title}” uses an unsupported SVG font weight. Outline the figure's text or export SVG.`,
      );
    }
    const unsupportedCharacters = new Set<string>();
    for (const character of text) {
      const code = character.codePointAt(0)!;
      if (
        characterMap
          ? !characterMap[code]
          : !(
              (code >= 32 && code <= 255) ||
              "€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ".includes(character)
            )
      ) {
        if (!/\s/.test(character)) unsupportedCharacters.add(character);
      }
    }
    if (unsupportedCharacters.size) {
      const characters = [...unsupportedCharacters].slice(0, 8).join(" ");
      throw new Error(
        `Slide “${slide.title}” contains text glyphs unavailable in its embedded PDF font “${family}” (${characters}). Nanum Gothic covers modern Korean syllables, but not every Jamo, Hanja, or other script. Use a native equation for mathematical symbols, outline figure text, or export SVG.`,
      );
    }
  }
}

/** Editable Unicode text, embedded Inter/Nanum Gothic fonts and vector equations. */
export async function exportSlideSvg(deck: Deck, slide: Slide): Promise<Blob> {
  const fonts: ExportFontFiles = { inter: await loadInterFonts() };
  const svg = await renderSlideSvg(
    deck,
    slide,
    Math.max(
      0,
      deck.slides.findIndex((candidate) => candidate.id === slide.id),
    ),
    fonts,
  );
  return new Blob([new XMLSerializer().serializeToString(svg)], {
    type: "image/svg+xml;charset=utf-8",
  });
}

export interface PdfExportOptions {
  /** One page per populated presentation step, including the initial step 0. */
  includeBuildSteps?: boolean;
  /** Include Main and Handout slides in original order. */
  handout?: boolean;
  prepareSvg?: (svg: SVGSVGElement) => void;
}

export interface PdfExportPage {
  slide: Slide;
  /** Original deck position, independent of the number of preceding PDF pages. */
  slideIndex: number;
  presentationStep?: number;
}

/** Keep original slide identity/order so build pages share its logical number. */
export function getPdfExportPages(
  deck: Deck,
  includeBuildSteps = false,
  scope: "all" | "handout" = "all",
): PdfExportPage[] {
  return deck.slides.flatMap((slide, slideIndex) => {
    if (!isSlideInNumberScope(slide, scope)) return [];
    if (!includeBuildSteps) return [{ slide, slideIndex }];
    const pages: PdfExportPage[] = [{ slide, slideIndex, presentationStep: 0 }];
    let step = nextBuildStep(slide, 0);
    while (step !== null) {
      pages.push({ slide, slideIndex, presentationStep: step });
      step = nextBuildStep(slide, step);
    }
    return pages;
  });
}

/** Render genuine PDF vectors; raster figures remain embedded raster images. */
export async function exportDeckPdf(
  deck: Deck,
  options: PdfExportOptions = {},
): Promise<Blob> {
  const scope = options.handout ? "handout" : "all";
  const pages = getPdfExportPages(deck, options.includeBuildSteps, scope);
  if (options.handout && !pages.length)
    throw new Error("No slides are included in the handout.");
  const [{ jsPDF }, { svg2pdf }, inter] = await Promise.all([
    import("jspdf"),
    import("svg2pdf.js"),
    loadInterFonts(),
  ]);
  const fonts: ExportFontFiles = { inter };
  const { width, height } = deck.slideSize;
  const pdf = new jsPDF({
    unit: "px",
    format: [width, height],
    orientation: width >= height ? "landscape" : "portrait",
    hotfixes: ["px_scaling"],
    compress: true,
  });
  addPdfFonts(pdf, fonts);
  pdf.setProperties({
    title: deck.title,
    creator: "SciSlide",
    subject: "Scientific presentation",
  });
  const host = document.createElement("div");
  host.style.cssText =
    "position:fixed;left:-100000px;top:0;pointer-events:none;opacity:0";
  document.body.append(host);
  try {
    // Prepare every slide before producing a downloadable document. An invalid
    // equation or missing figure aborts the export with its object/slide name.
    const slides = await Promise.all(
      pages.map(({ slide, slideIndex, presentationStep }) =>
        renderSlideSvg(deck, slide, slideIndex, undefined, {
          presentationStep,
          pageNumberScope: scope,
        }),
      ),
    );
    if (
      slides.some((svg) =>
        [...svg.querySelectorAll("text,tspan")].some((node) =>
          isKoreanFontFamily(node.getAttribute("font-family") ?? ""),
        ),
      )
    ) {
      addKoreanPdfFonts(pdf, await loadKoreanFonts());
    }
    for (let index = 0; index < slides.length; index++) {
      const svg = slides[index];
      addFigurePdfFonts(pdf, svg);
      host.append(svg);
      verifyPdfContent(svg, pdf, pages[index].slide);
      svg.remove();
    }
    for (let index = 0; index < slides.length; index++) {
      if (index)
        pdf.addPage(
          [width, height],
          width >= height ? "landscape" : "portrait",
        );
      const svg = slides[index];
      host.append(svg);
      // Headless measurement can register this validated slide's embedded
      // fonts without searching unrelated document or detached SVG content.
      options.prepareSvg?.(svg);
      await svg2pdf(svg, pdf, {
        width,
        height,
        loadExternalStyleSheets: false,
        loadImages: /^data:image\//i,
      });
      svg.remove();
    }
    return pdf.output("blob");
  } catch (error) {
    throw new Error(error instanceof Error ? error.message : String(error));
  } finally {
    host.remove();
  }
}
