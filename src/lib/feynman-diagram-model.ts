import type { Point } from "./drawing";
import type { SlideObject } from "./model";

export const FEYNMAN_WIDTH = 900;
export const FEYNMAN_HEIGHT = 540;
export const MAX_FEYNMAN_VERTICES = 32;
export const MAX_FEYNMAN_LINES = 48;
export const MAX_FEYNMAN_LABEL_LENGTH = 80;
export const MIN_FEYNMAN_LINE_LENGTH = 0.001;

const lineKinds = ["fermion", "photon", "gluon", "scalar", "ghost"] as const;
const lineArrows = ["none", "forward", "reverse"] as const;
export type FeynmanLineKind = (typeof lineKinds)[number];

export interface FeynmanVertex extends Point {
  id: string;
  dot: boolean;
}

export interface FeynmanLine {
  id: string;
  from: string;
  to: string;
  kind: FeynmanLineKind;
  arrow: (typeof lineArrows)[number];
  label: string;
  momentum: string;
  /** Direction of an offset momentum arrow, independent of particle flow. */
  momentumArrow?: (typeof lineArrows)[number];
  /** Signed perpendicular displacement of the curve midpoint, in SVG units. */
  bend: number;
}

export interface FeynmanDiagramDefinition {
  vertices: FeynmanVertex[];
  lines: FeynmanLine[];
  ink?: "dark" | "light";
}

export const FEYNMAN_PRESETS = [
  { id: "annihilation", label: "Electron–positron annihilation" },
  { id: "compton", label: "Compton scattering (s-channel)" },
  { id: "gluon-splitting", label: "Gluon splitting to a quark pair" },
  { id: "vacuum-polarization", label: "Photon vacuum polarization" },
  { id: "blank", label: "Blank diagram" },
] as const;
export type FeynmanPresetId = (typeof FEYNMAN_PRESETS)[number]["id"];

type PresetVertex = [x: number, y: number, dot?: boolean];
type PresetLine = [
  from: number,
  to: number,
  kind: FeynmanLineKind,
  arrow: FeynmanLine["arrow"],
  label?: string,
  momentum?: string,
  bend?: number,
  momentumArrow?: FeynmanLine["momentumArrow"],
];

const presets: Record<
  FeynmanPresetId,
  { vertices: PresetVertex[]; lines: PresetLine[] }
> = {
  annihilation: {
    vertices: [
      [112, 124],
      [112, 416],
      [310, 270, true],
      [590, 270, true],
      [788, 124],
      [788, 416],
    ],
    lines: [
      [1, 3, "fermion", "forward", "e⁻", "p₁"],
      [2, 3, "fermion", "reverse", "e⁺", "p₂"],
      [3, 4, "photon", "none", "γ*", "q", 0, "forward"],
      [4, 5, "fermion", "forward", "μ⁻", "p₃"],
      [4, 6, "fermion", "reverse", "μ⁺", "p₄"],
    ],
  },
  compton: {
    vertices: [
      [105, 377],
      [132, 128],
      [336, 377, true],
      [564, 377, true],
      [768, 128],
      [795, 377],
    ],
    lines: [
      [1, 3, "fermion", "forward", "e⁻", "p"],
      [2, 3, "photon", "none", "γ", "k"],
      [3, 4, "fermion", "forward", "e⁻", "p + k", 0, "forward"],
      [4, 5, "photon", "none", "γ", "k′"],
      [4, 6, "fermion", "forward", "e⁻", "p′"],
    ],
  },
  "gluon-splitting": {
    vertices: [
      [108, 270],
      [458, 270, true],
      [758, 124],
      [758, 416],
    ],
    lines: [
      [1, 2, "gluon", "none", "g", "k", 0, "forward"],
      [2, 3, "fermion", "forward", "q", "p₁"],
      [2, 4, "fermion", "reverse", "q̄", "p₂"],
    ],
  },
  "vacuum-polarization": {
    vertices: [
      [105, 270],
      [316, 270, true],
      [584, 270, true],
      [795, 270],
    ],
    lines: [
      [1, 2, "photon", "none", "γ", "q"],
      [2, 3, "fermion", "forward", "e⁻", "k + q", -103, "forward"],
      [2, 3, "fermion", "reverse", "e⁻", "k", 103, "reverse"],
      [3, 4, "photon", "none", "γ", "q"],
    ],
  },
  blank: { vertices: [], lines: [] },
};

export function createFeynmanPreset(
  id: FeynmanPresetId,
): FeynmanDiagramDefinition {
  const { vertices, lines } = presets[id];
  return {
    vertices: vertices.map(([x, y, dot = false], index) => ({
      id: `v${index + 1}`,
      x,
      y,
      dot,
    })),
    lines: lines.map(
      (
        [
          from,
          to,
          kind,
          arrow,
          label = "",
          momentum = "",
          bend = 0,
          momentumArrow,
        ],
        index,
      ) => ({
        id: `l${index + 1}`,
        from: `v${from}`,
        to: `v${to}`,
        kind,
        arrow,
        label,
        momentum,
        bend,
        ...(momentumArrow && { momentumArrow }),
      }),
    ),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function finiteInRange(
  value: unknown,
  min: number,
  max: number,
): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= min &&
    value <= max
  );
}

function isId(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}

function isChoice<T extends string>(
  value: unknown,
  choices: readonly T[],
): value is T {
  return (
    typeof value === "string" && (choices as readonly string[]).includes(value)
  );
}

function isLabel(value: unknown): value is string {
  return typeof value === "string" && value.length <= MAX_FEYNMAN_LABEL_LENGTH;
}

export function readFeynmanDiagram(value: unknown): FeynmanDiagramDefinition {
  if (!isRecord(value)) throw new Error("Invalid Feynman diagram settings.");
  const { vertices, lines, ink } = value;
  if (ink !== undefined && ink !== "dark" && ink !== "light")
    throw new Error("Choose a dark or light ink color.");
  if (!Array.isArray(vertices) || vertices.length > MAX_FEYNMAN_VERTICES)
    throw new Error(`Use up to ${MAX_FEYNMAN_VERTICES} vertices.`);
  if (!Array.isArray(lines) || lines.length > MAX_FEYNMAN_LINES)
    throw new Error(`Use up to ${MAX_FEYNMAN_LINES} particle lines.`);

  const vertexIds = new Set<string>();
  const cleanVertices = Array.from(
    vertices,
    (vertex: unknown, index): FeynmanVertex => {
      if (!isRecord(vertex)) throw new Error(`Invalid vertex ${index + 1}.`);
      const { id, x, y, dot } = vertex;
      if (!isId(id) || vertexIds.has(id) || typeof dot !== "boolean")
        throw new Error(`Invalid vertex ${index + 1}.`);
      if (
        !finiteInRange(x, 0, FEYNMAN_WIDTH) ||
        !finiteInRange(y, 0, FEYNMAN_HEIGHT)
      )
        throw new Error(
          `Vertex ${index + 1} needs to stay inside the diagram.`,
        );
      vertexIds.add(id);
      return { id, x, y, dot };
    },
  );

  const lineIds = new Set<string>();
  const cleanLines = Array.from(lines, (line: unknown, index): FeynmanLine => {
    if (!isRecord(line)) throw new Error(`Invalid particle line ${index + 1}.`);
    const { id, from, to, kind, arrow, label, momentum, momentumArrow, bend } =
      line;
    if (
      !isId(id) ||
      lineIds.has(id) ||
      !isChoice(kind, lineKinds) ||
      !isChoice(arrow, lineArrows)
    )
      throw new Error(`Invalid particle line ${index + 1}.`);
    if (momentumArrow !== undefined && !isChoice(momentumArrow, lineArrows))
      throw new Error(
        `Choose a momentum arrow direction for line ${index + 1}.`,
      );
    if (
      !isId(from) ||
      !isId(to) ||
      from === to ||
      !vertexIds.has(from) ||
      !vertexIds.has(to)
    )
      throw new Error(
        `Choose two distinct vertices for particle line ${index + 1}.`,
      );
    if (!isLabel(label) || !isLabel(momentum))
      throw new Error(
        `Particle and momentum labels can have at most ${MAX_FEYNMAN_LABEL_LENGTH} characters.`,
      );
    if (!finiteInRange(bend, -160, 160))
      throw new Error(
        `Keep the bend of particle line ${index + 1} between −160 and 160.`,
      );
    lineIds.add(id);
    return {
      id,
      from,
      to,
      kind,
      arrow,
      label,
      momentum,
      bend,
      ...(momentumArrow !== undefined && { momentumArrow }),
    };
  });
  return { vertices: cleanVertices, lines: cleanLines, ...(ink && { ink }) };
}

export function readFigureFeynmanDiagram(
  object: SlideObject,
): FeynmanDiagramDefinition | undefined {
  if (object.type !== "figure" || !object.metadata.feynmanDiagram) return;
  try {
    return readFeynmanDiagram(object.metadata.feynmanDiagram);
  } catch {
    return undefined;
  }
}
