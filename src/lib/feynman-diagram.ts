import { normal as stixGlyphs } from "@mathjax/mathjax-stix2-font/js/svg/normal.js";
import { italic as firaGlyphs } from "@mathjax/mathjax-fira-font/js/svg/italic.js";
import type { Point } from "./drawing";
import {
  FEYNMAN_HEIGHT,
  FEYNMAN_WIDTH,
  MIN_FEYNMAN_LINE_LENGTH,
  readFeynmanDiagram,
  type FeynmanDiagramDefinition,
  type FeynmanLine,
} from "./feynman-diagram-model";
import { escapeSvgText, normalizeSvgLabel } from "./svg-text";
import { exportTextFontFamily } from "./text-fonts";

export * from "./feynman-diagram-model";

function coord(value: number): string {
  return String(Number(value.toFixed(3)));
}

function coords(point: Point): string {
  return `${coord(point.x)} ${coord(point.y)}`;
}

function offset(point: Point, direction: Point, distance: number): Point {
  return {
    x: point.x + direction.x * distance,
    y: point.y + direction.y * distance,
  };
}

function perpendicular(direction: Point): Point {
  return { x: -direction.y, y: direction.x };
}

function unit(x: number, y: number): Point {
  const length = Math.hypot(x, y);
  return length > 0 ? { x: x / length, y: y / length } : { x: 1, y: 0 };
}

const raised = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾";
const lowered = "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎";
const scriptGlyphs = "0123456789+−=()";
const greekVariants = "ϵϑϰϕϱϖ";

function mathItalic(character: string): number {
  const code = character.codePointAt(0)!;
  // The math alphabet block keeps the missing h at its older Unicode slot.
  if (character === "h") return 0x210e;
  if (code >= 0x41 && code <= 0x5a) return 0x1d434 + code - 0x41;
  if (code >= 0x61 && code <= 0x7a) return 0x1d44e + code - 0x61;
  if (code >= 0x391 && code <= 0x3a9) return 0x1d6e2 + code - 0x391;
  if (code >= 0x3b1 && code <= 0x3c9) return 0x1d6fc + code - 0x3b1;
  const variant = greekVariants.indexOf(character);
  return variant < 0 ? code : 0x1d716 + variant;
}

function labelSvg(
  value: string,
  center: Point,
  fontSize: number,
  ink: string,
): string {
  const label = normalizeSvgLabel(value);
  if (!label) return "";

  let labelWidth = 0;
  const glyphs = Array.from(label, (character) => {
    const top = raised.indexOf(character);
    const bottom = lowered.indexOf(character);
    const isScript = top !== -1 || bottom !== -1;
    const glyph = isScript ? scriptGlyphs[Math.max(top, bottom)] : character;
    const code = glyph.codePointAt(0)!;
    const font = [
      stixGlyphs[mathItalic(glyph)],
      stixGlyphs[code],
      firaGlyphs[code],
    ].find(Array.isArray);
    const scale = isScript ? 0.68 : 1;
    const x = labelWidth;
    const y = top !== -1 ? -0.4 : bottom !== -1 ? 0.23 : 0;
    const [, , advance = 1, options] = Array.isArray(font) ? font : [];
    const outline = options?.p;
    // Fall back to the existing SVG text font selection for scripts outside STIX.
    labelWidth += advance * scale;
    return { glyph, outline, scale, x, y };
  });
  const size = Math.min(
    fontSize,
    (FEYNMAN_WIDTH - 24) / Math.max(1, labelWidth),
  );
  const width = size * labelWidth;
  const left = Math.max(
    12,
    Math.min(FEYNMAN_WIDTH - width - 12, center.x - width / 2),
  );
  const baseline = Math.max(
    size,
    Math.min(FEYNMAN_HEIGHT - size * 0.5, center.y + size * 0.25),
  );
  const paths = glyphs.map(({ glyph, outline, scale, x, y }) => {
    const position = `${coord(left + x * size)} ${coord(baseline + y * size)}`;
    if (outline === "") return "";
    if (outline === undefined) {
      const family = exportTextFontFamily(glyph, "Inter");
      return `<text x="${coord(left + x * size)}" y="${coord(baseline + y * size)}" font-family="${family}, sans-serif" font-size="${coord(size * scale)}" font-weight="400">${escapeSvgText(glyph)}</text>`;
    }
    const factor = Number(((size * scale) / 1000).toFixed(5));
    return `<path d="${/^[A-Za-z]/.test(outline) ? outline : `M${outline}`}" transform="translate(${position}) scale(${factor} -${factor})"/>`;
  });
  return `<g fill="${ink}"><title>${escapeSvgText(label)}</title>${paths.join("")}</g>`;
}

/** Interpolate the sampled wave and coil into smooth cubic joins. */
function smoothPath(points: Point[]): string {
  return `M${coords(points[0])} ${points
    .slice(1)
    .map((to, index) => {
      const from = points[index];
      const before = points[index - 1] ?? from;
      const after = points[index + 2] ?? to;
      const control1 = {
        x: from.x + (to.x - before.x) / 6,
        y: from.y + (to.y - before.y) / 6,
      };
      const control2 = {
        x: to.x - (after.x - from.x) / 6,
        y: to.y - (after.y - from.y) / 6,
      };
      return `C${coords(control1)} ${coords(control2)} ${coords(to)}`;
    })
    .join(" ")}`;
}

type CurveSample = { point: Point; tangent: Point; side: Point };

function momentumArrowSvg(
  line: FeynmanLine,
  sample: (t: number) => CurveSample,
  distance: number,
  offsetDistance: number,
  ink: string,
): string {
  const direction = line.momentumArrow === "forward" ? 1 : -1;
  // Shorten the annotation independently of the propagator, including on tight curves.
  const span = Math.min(
    0.27,
    54 / distance,
    distance / (6 * Math.abs(line.bend)),
  );
  const annotationPoint = (t: number) => {
    const { point, side } = sample(t);
    return offset(point, side, offsetDistance);
  };
  const from = annotationPoint(0.5 - direction * span);
  const middle = annotationPoint(0.5);
  const to = annotationPoint(0.5 + direction * span);
  const control = {
    x: 2 * middle.x - (from.x + to.x) / 2,
    y: 2 * middle.y - (from.y + to.y) / 2,
  };
  const tangent = unit(to.x - control.x, to.y - control.y);
  const side = perpendicular(tangent);
  const head = Math.min(8, Math.hypot(to.x - from.x, to.y - from.y) * 0.25);
  const base = offset(to, tangent, -head);
  const left = offset(base, side, head * 0.48);
  const right = offset(base, side, -head * 0.48);
  const path = `M${coords(from)} Q${coords(control)} ${coords(to)} M${coords(left)} L${coords(to)} ${coords(right)}`;
  return `<g data-feynman-momentum="${line.id}"><path d="${path}" fill="none" stroke="${ink}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"/></g>`;
}

function renderLine(line: FeynmanLine, from: Point, to: Point, ink: string) {
  const distance = Math.hypot(to.x - from.x, to.y - from.y);
  // Two vertices can overlap temporarily during a drag.
  if (distance < MIN_FEYNMAN_LINE_LENGTH) return { geometry: "", labels: "" };
  const normal = perpendicular(unit(to.x - from.x, to.y - from.y));
  const control = offset(
    { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 },
    normal,
    line.bend * 2,
  );
  const sample = (t: number): CurveSample => {
    const u = 1 - t;
    const point = {
      x: u * u * from.x + 2 * u * t * control.x + t * t * to.x,
      y: u * u * from.y + 2 * u * t * control.y + t * t * to.y,
    };
    const tangent = unit(
      u * (control.x - from.x) + t * (to.x - control.x),
      u * (control.y - from.y) + t * (to.y - control.y),
    );
    return { point, tangent, side: perpendicular(tangent) };
  };

  const coiled = line.kind === "gluon";
  const wavy = line.kind === "photon";
  const arcLength = (distance + Math.hypot(distance, line.bend * 4)) / 2;
  const cycles = Math.max(1, Math.round(arcLength / (coiled ? 27 : 34)));
  const amplitude = Math.min(coiled ? 5.4 : 6.3, distance / 6);
  const coilRadius = Math.min(8, (arcLength / cycles) * 0.29);
  const pathPoint = (t: number) => {
    const { point, tangent, side } = sample(t);
    const phase = t * cycles * Math.PI * 2;
    const taper = Math.min(1, t * cycles * 5, (1 - t) * cycles * 5);
    if (coiled) {
      const coil = offset(
        point,
        tangent,
        -coilRadius * taper * Math.sin(phase),
      );
      return offset(coil, side, amplitude * taper * (1 - Math.cos(phase)));
    }
    return wavy
      ? offset(point, side, amplitude * taper * Math.sin(phase))
      : point;
  };
  let path = `M${coords(from)} Q${coords(control)} ${coords(to)}`;
  if (coiled || wavy) {
    const steps = cycles * (coiled ? 12 : 8);
    path = smoothPath(
      Array.from({ length: steps + 1 }, (_, index) => pathPoint(index / steps)),
    );
  }

  const dash =
    line.kind === "scalar"
      ? ' stroke-dasharray="12 8"'
      : line.kind === "ghost"
        ? ' stroke-dasharray="0.5 7.5"'
        : "";
  const { point: middle, tangent, side } = sample(0.5);
  const geometry = [
    `<path d="${path}" fill="none" stroke="${ink}" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round"${dash}/>`,
  ];
  if (line.arrow !== "none") {
    const pivot = pathPoint(0.5);
    const direction = line.arrow === "forward" ? 1 : -1;
    const length = Math.min(8, distance / 4);
    const tip = offset(pivot, tangent, direction * length);
    const base = offset(pivot, tangent, -direction * length);
    const points = [
      tip,
      offset(base, side, length * 0.56),
      offset(base, side, -length * 0.56),
    ];
    geometry.push(
      `<polygon points="${points.map(coords).join(" ")}" fill="${ink}"/>`,
    );
  }

  const labelSide = Math.sign(line.bend) || (tangent.x >= 0 ? -1 : 1);
  const hasMomentumArrow =
    line.momentumArrow === "forward" || line.momentumArrow === "reverse";
  const decorationSpace = (sign: number) =>
    wavy ? amplitude : coiled && sign > 0 ? 2 * amplitude : 0;
  // On a tight bend the inner offset can fold back; put the arrow outside instead.
  const innerOffset = 16 + decorationSpace(-labelSide);
  const momentumSide =
    hasMomentumArrow &&
    distance * distance <= 8 * Math.abs(line.bend) * (innerOffset + 4)
      ? labelSide
      : -labelSide;
  const arrowOffset = 16 + decorationSpace(momentumSide);
  const momentumOffset = arrowOffset + (hasMomentumArrow ? 15 : 5);
  const particleOffset =
    momentumSide === labelSide
      ? momentumOffset + 22
      : 21 + decorationSpace(labelSide);
  const annotation = hasMomentumArrow
    ? momentumArrowSvg(line, sample, distance, momentumSide * arrowOffset, ink)
    : "";
  return {
    geometry: `<g data-feynman-line="${line.id}" data-particle="${line.kind}">${geometry.join("")}</g>`,
    labels:
      annotation +
      labelSvg(
        line.label,
        offset(middle, side, labelSide * particleOffset),
        29,
        ink,
      ) +
      labelSvg(
        line.momentum,
        offset(middle, side, momentumSide * momentumOffset),
        23,
        ink,
      ),
  };
}

/** Vector strokes and outline labels on a transparent field. */
export function renderFeynmanSvg(value: FeynmanDiagramDefinition): string {
  const definition = readFeynmanDiagram(value);
  const ink = definition.ink === "light" ? "#f5f5f5" : "#252525";
  const vertices = new Map(
    definition.vertices.map((vertex) => [vertex.id, vertex]),
  );
  const lines = definition.lines.map((line) =>
    renderLine(line, vertices.get(line.from)!, vertices.get(line.to)!, ink),
  );
  const dots = definition.vertices
    .filter((vertex) => vertex.dot)
    .map(
      (vertex) =>
        `<circle cx="${coord(vertex.x)}" cy="${coord(vertex.y)}" r="4.6" fill="${ink}"/>`,
    );
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${FEYNMAN_WIDTH}" height="${FEYNMAN_HEIGHT}" viewBox="0 0 ${FEYNMAN_WIDTH} ${FEYNMAN_HEIGHT}">`,
    "<title>Feynman diagram</title>",
    ...lines.map(({ geometry }) => geometry),
    ...dots,
    ...lines.map(({ labels }) => labels),
    "</svg>",
  ].join("\n");
}
