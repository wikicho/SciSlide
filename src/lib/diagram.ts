import type { Point } from "./drawing";
import type { SlideObject } from "./model";
import { exportTextFontFamily, exportTextFontWeight } from "./text-fonts";
import { escapeSvgText, normalizeSvgLabel } from "./svg-text";

export const DIAGRAM_WIDTH = 900;
export const DIAGRAM_HEIGHT = 540;
export const MIN_DIAGRAM_NODES = 2;
export const MAX_DIAGRAM_NODES = 8;
export const MAX_DIAGRAM_LABEL_LENGTH = 100;

export interface DiagramDefinition {
  kind: "process" | "hierarchy" | "cycle";
  labels: string[];
  /** A manual position is the node's top-left corner in SVG coordinates. */
  positions?: Point[];
}

interface DiagramNode extends Point {
  width: number;
  height: number;
  label: string;
}

function defaultNodes(
  kind: DiagramDefinition["kind"],
  labels: string[],
): DiagramNode[] {
  const count = labels.length;
  if (kind === "hierarchy") {
    const gap = 17;
    const branches = count - 1;
    const width = Math.min(
      182,
      (DIAGRAM_WIDTH - 72 - gap * (branches - 1)) / branches,
    );
    const left = (DIAGRAM_WIDTH - width * branches - gap * (branches - 1)) / 2;
    return labels.map((label, index) =>
      index === 0
        ? { x: DIAGRAM_WIDTH / 2 - 110, y: 57, width: 220, height: 100, label }
        : {
            x: left + (index - 1) * (width + gap),
            y: 324,
            width,
            height: 119,
            label,
          },
    );
  }
  if (kind === "cycle") {
    const width = 154;
    const height = 82;
    return labels.map((label, index) => {
      const angle = (index * Math.PI * 2) / count - Math.PI / 2;
      return {
        x: (DIAGRAM_WIDTH - width) / 2 + 322 * Math.cos(angle),
        y: (DIAGRAM_HEIGHT - height) / 2 + 179 * Math.sin(angle),
        width,
        height,
        label,
      };
    });
  }

  const columns = Math.min(4, count);
  const gap = columns < 4 ? 45 : 29;
  const width = Math.min(
    190,
    (DIAGRAM_WIDTH - 72 - gap * (columns - 1)) / columns,
  );
  const left = (DIAGRAM_WIDTH - columns * width - gap * (columns - 1)) / 2;
  return labels.map((label, index) => ({
    x: left + (index < 4 ? index : 7 - index) * (width + gap),
    y: count <= 4 ? 221 : index < 4 ? 105 : 333,
    width,
    height: 98,
    label,
  }));
}

function readDiagram(value: unknown): {
  definition: DiagramDefinition;
  nodes: DiagramNode[];
} {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid diagram settings.");
  const { kind, labels, positions } = value as Record<string, unknown>;
  if (kind !== "process" && kind !== "hierarchy" && kind !== "cycle")
    throw new Error("Choose Process, Hierarchy, or Cycle.");
  if (
    !Array.isArray(labels) ||
    labels.length < MIN_DIAGRAM_NODES ||
    labels.length > MAX_DIAGRAM_NODES
  )
    throw new Error(`Add ${MIN_DIAGRAM_NODES}–${MAX_DIAGRAM_NODES} nodes.`);
  const cleanedLabels = Array.from(labels, (label, index): string => {
    if (
      typeof label !== "string" ||
      label.length > MAX_DIAGRAM_LABEL_LENGTH ||
      !normalizeSvgLabel(label)
    )
      throw new Error(
        `Enter a label of 1–${MAX_DIAGRAM_LABEL_LENGTH} characters for node ${index + 1}.`,
      );
    return label;
  });
  const definition: DiagramDefinition = { kind, labels: cleanedLabels };
  const nodes = defaultNodes(kind, cleanedLabels);
  if (positions !== undefined) {
    if (!Array.isArray(positions) || positions.length !== nodes.length)
      throw new Error("Diagram positions must match the node list.");
    definition.positions = nodes.map((node, index) => {
      const position: unknown = positions[index];
      if (!position || typeof position !== "object" || Array.isArray(position))
        throw new Error(`Invalid position for diagram node ${index + 1}.`);
      const { x, y } = position as Record<string, unknown>;
      if (
        typeof x !== "number" ||
        typeof y !== "number" ||
        !Number.isFinite(x) ||
        !Number.isFinite(y) ||
        x < 0 ||
        x > DIAGRAM_WIDTH - node.width ||
        y < 0 ||
        y > DIAGRAM_HEIGHT - node.height
      )
        throw new Error(
          `Diagram node ${index + 1} needs to stay inside the diagram.`,
        );
      node.x = x;
      node.y = y;
      return { x, y };
    });
  }
  return { definition, nodes };
}

export function layoutDiagramNodes(
  definition: DiagramDefinition,
): DiagramNode[] {
  return readDiagram(definition).nodes;
}

export function readFigureDiagram(
  object: SlideObject,
): DiagramDefinition | undefined {
  if (object.type !== "figure" || !object.metadata.diagram) return;
  try {
    return readDiagram(object.metadata.diagram).definition;
  } catch {
    return undefined;
  }
}

function coord(value: number): string {
  return String(Number(value.toFixed(3)));
}

function coordinates(point: Point): string {
  return `${coord(point.x)} ${coord(point.y)}`;
}

function center(node: DiagramNode): Point {
  return { x: node.x + node.width / 2, y: node.y + node.height / 2 };
}

function perimeter(node: DiagramNode, target: Point): Point {
  const pivot = center(node);
  const dx = target.x - pivot.x;
  const dy = target.y - pivot.y;
  const ratio = Math.max(
    (2 * Math.abs(dx)) / node.width,
    (2 * Math.abs(dy)) / node.height,
  );
  return ratio ? { x: pivot.x + dx / ratio, y: pivot.y + dy / ratio } : pivot;
}

function arrowhead(tip: Point, from: Point): string {
  const dx = tip.x - from.x;
  const dy = tip.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!length) return "";
  const arrowLength = Math.min(12, length);
  const width = arrowLength * 0.43;
  const ux = dx / length;
  const uy = dy / length;
  const base = { x: tip.x - ux * arrowLength, y: tip.y - uy * arrowLength };
  const wings = [
    { x: base.x - uy * width, y: base.y + ux * width },
    { x: base.x + uy * width, y: base.y - ux * width },
  ];
  return `<polygon points="${[tip, ...wings].map(coordinates).join(" ")}" fill="#476477"/>`;
}

function diagramEdge(
  from: DiagramNode,
  to: DiagramNode,
  curved: boolean,
): string {
  const fromCenter = center(from);
  const toCenter = center(to);
  const dx = toCenter.x - fromCenter.x;
  const dy = toCenter.y - fromCenter.y;
  const distance = Math.hypot(dx, dy);
  if (!distance) return "";
  if (curved) {
    // Both ways around a two-node cycle need their own visible connector.
    const bend = Math.min(104, distance * 0.32);
    const control = {
      x: Math.max(
        14,
        Math.min(
          DIAGRAM_WIDTH - 14,
          (fromCenter.x + toCenter.x) / 2 - (dy * bend) / distance,
        ),
      ),
      y: Math.max(
        14,
        Math.min(
          DIAGRAM_HEIGHT - 14,
          (fromCenter.y + toCenter.y) / 2 + (dx * bend) / distance,
        ),
      ),
    };
    const start = perimeter(from, control);
    const end = perimeter(to, control);
    const path = `<path d="M ${coordinates(start)} Q ${coordinates(control)} ${coordinates(end)}" fill="none" stroke="#476477" stroke-width="2.5"/>`;
    return path + arrowhead(end, control);
  }
  const start = perimeter(from, toCenter);
  const end = perimeter(to, fromCenter);
  if ((end.x - start.x) * dx + (end.y - start.y) * dy <= 0) return "";
  const path = `<path d="M ${coordinates(start)} L ${coordinates(end)}" fill="none" stroke="#476477" stroke-width="2.5"/>`;
  return path + arrowhead(end, start);
}

function textWidth(character: string): number {
  if (character === " ") return 0.35;
  return /[^\u0020-\u024f]/u.test(character) ? 1 : 0.68;
}

function labelLines(label: string, maxWidth: number): string[] {
  const lines: string[] = [];
  let line = "";
  let width = 0;
  for (const word of label.split(" ")) {
    const letters = [...word];
    const wordWidth = letters.reduce(
      (total, letter) => total + textWidth(letter),
      0,
    );
    if (line && width + 0.35 + wordWidth > maxWidth) {
      lines.push(line);
      line = "";
      width = 0;
    }
    if (line) {
      line += " ";
      width += 0.35;
    }
    for (const letter of letters) {
      const measure = textWidth(letter);
      if (line && width + measure > maxWidth) {
        lines.push(line);
        line = "";
        width = 0;
      }
      line += letter;
      width += measure;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function labelSvg(node: DiagramNode, prominent: boolean): string {
  const label = normalizeSvgLabel(node.label);
  let size = prominent ? 25 : 22;
  let lines = labelLines(label, (node.width - 20) / size);
  while (size > 7 && lines.length * size * 1.23 > node.height - 16) {
    size--;
    lines = labelLines(label, (node.width - 20) / size);
  }
  const pivot = center(node);
  const family = exportTextFontFamily(label, "Inter");
  const weight = exportTextFontWeight(label, family, 600);
  const fill = prominent ? "#ffffff" : "#162b39";
  return lines
    .map((line, index) => {
      const y =
        pivot.y + (index - (lines.length - 1) / 2) * size * 1.23 + size * 0.35;
      return `<text x="${coord(pivot.x)}" y="${coord(y)}" font-family="${family}, sans-serif" font-size="${size}" font-weight="${weight}" text-anchor="middle" fill="${fill}">${escapeSvgText(line)}</text>`;
    })
    .join("\n");
}

/** Generate only self-contained vector primitives for the native figure pipelines. */
export function renderDiagramSvg(value: DiagramDefinition): string {
  const { definition, nodes } = readDiagram(value);
  const { kind } = definition;
  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${DIAGRAM_WIDTH}" height="${DIAGRAM_HEIGHT}" viewBox="0 0 ${DIAGRAM_WIDTH} ${DIAGRAM_HEIGHT}">`,
    `<title>${kind === "process" ? "Process diagram" : kind === "hierarchy" ? "Hierarchy diagram" : "Cycle diagram"}</title>`,
    `<rect width="${DIAGRAM_WIDTH}" height="${DIAGRAM_HEIGHT}" fill="#ffffff"/>`,
  ];
  if (kind === "hierarchy") {
    for (const branch of nodes.slice(1))
      svg.push(diagramEdge(nodes[0], branch, false));
  } else {
    const edges = kind === "cycle" ? nodes.length : nodes.length - 1;
    for (let index = 0; index < edges; index++) {
      svg.push(
        diagramEdge(
          nodes[index],
          nodes[(index + 1) % nodes.length],
          kind === "cycle" && nodes.length === 2,
        ),
      );
    }
  }
  nodes.forEach((node, index) => {
    const prominent = kind === "hierarchy" && index === 0;
    const fill = prominent ? "#1e5369" : "#edf5f6";
    svg.push(
      `<rect x="${coord(node.x)}" y="${coord(node.y)}" width="${coord(node.width)}" height="${coord(node.height)}" fill="${fill}" stroke="#346678" stroke-width="2"/>`,
    );
    svg.push(labelSvg(node, prominent));
  });
  svg.push("</svg>");
  return svg.join("\n");
}
