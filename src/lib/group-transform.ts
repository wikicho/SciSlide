import { isLineShape, selectionBounds } from "./drawing";
import type { Bounds, Point } from "./drawing";
import { MAX_EQUATION_RENDER_SCALE, MIN_EQUATION_RENDER_SCALE } from "./model";
import type { SlideObject, Transform } from "./model";

type MemberMetrics = Readonly<
  Record<string, { width: number; height: number }>
>;

export interface GroupTransformSelection {
  groupId: string;
  members: SlideObject[];
  bounds: Bounds;
  metrics?: MemberMetrics;
}

/** Canvas selection includes hidden group members; keyboard traversal lists visible ones. */
export function getGroupTransformSelection(
  objects: readonly SlideObject[],
  ids: readonly string[],
  metrics?: MemberMetrics,
): GroupTransformSelection | null {
  const selected = new Set(ids);
  const groupId = objects.find((object) => selected.has(object.id))?.groupId;
  if (!groupId) return null;
  const members = objects.filter((object) => object.groupId === groupId);
  const selectedMembers = members.filter((object) => selected.has(object.id));
  if (
    members.length < 2 ||
    selectedMembers.length !== selected.size ||
    members.some(
      (object) => object.locked || (object.visible && !selected.has(object.id)),
    )
  )
    return null;
  const bounds = selectionBounds(
    members,
    members.map((object) => object.id),
    metrics,
  )!;
  return { groupId, members, bounds, metrics };
}

function center(bounds: Bounds): Point {
  return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
}

const MIN_FRAME_SIZE = 0.01;
const MAX_GEOMETRY = 1_000_000;
const MIN_TEXT_SIZE = 4;
const MAX_TEXT_SIZE = 500;
const MAX_STROKE_WIDTH = 1000;
const DEFAULT_CORNER_RADIUS = 12;

function checkedModelNumber(
  value: number,
  min: number,
  max: number,
  reason: string,
): number {
  // Reconstructing a boundary value from its factor can produce one extra ULP.
  if (value < min && min - value <= Number.EPSILON * Math.max(1, Math.abs(min)))
    return min;
  if (value > max && value - max <= Number.EPSILON * Math.max(1, Math.abs(max)))
    return max;
  if (!Number.isFinite(value) || value < min || value > max)
    throw new Error(
      `A group member's ${reason} would be outside its supported range.`,
    );
  return value;
}

function checkedTransform(transform: Transform): Transform {
  return {
    x: checkedModelNumber(
      transform.x,
      -MAX_GEOMETRY,
      MAX_GEOMETRY,
      "horizontal position",
    ),
    y: checkedModelNumber(
      transform.y,
      -MAX_GEOMETRY,
      MAX_GEOMETRY,
      "vertical position",
    ),
    width: checkedModelNumber(
      transform.width,
      MIN_FRAME_SIZE,
      MAX_GEOMETRY,
      "width",
    ),
    height: checkedModelNumber(
      transform.height,
      MIN_FRAME_SIZE,
      MAX_GEOMETRY,
      "height",
    ),
    rotation: transform.rotation,
  };
}

function coordinateLimits(
  position: number,
  pivot: number,
  lineFrameSize?: number,
) {
  const movement = position - pivot;
  function interval(origin: number, slope: number) {
    if (!slope) return { min: -Infinity, max: Infinity };
    const start = (-MAX_GEOMETRY - origin) / slope;
    const end = (MAX_GEOMETRY - origin) / slope;
    return { min: Math.min(start, end), max: Math.max(start, end) };
  }
  const range = interval(pivot, movement);
  if (
    lineFrameSize !== undefined &&
    MIN_FRAME_SIZE / lineFrameSize >= range.min
  ) {
    // Below the threshold, a padded line's position is a different linear function.
    range.min = interval(
      pivot - MIN_FRAME_SIZE / 2,
      movement + lineFrameSize / 2,
    ).min;
  }
  return range;
}

/** Return the scale interval that fits every member into the native model. */
export function groupScaleLimits(
  group: GroupTransformSelection,
  pivot: Point = center(group.bounds),
): { min: number; max: number } {
  let min = Number.MIN_VALUE;
  let max = Infinity;
  for (const object of group.members) {
    const { x, y, width, height } = object.transform;
    const line = isLineShape(object);
    const xLimits = coordinateLimits(x, pivot.x, line ? width : undefined);
    const yLimits = coordinateLimits(y, pivot.y, line ? height : undefined);
    min = Math.max(min, xLimits.min, yLimits.min);
    max = Math.min(
      max,
      xLimits.max,
      yLimits.max,
      MAX_GEOMETRY / Math.max(width, height),
    );
    if (!line) min = Math.max(min, MIN_FRAME_SIZE / Math.min(width, height));

    if (object.type === "text") {
      min = Math.max(min, MIN_TEXT_SIZE / object.fontSize);
      max = Math.min(max, MAX_TEXT_SIZE / object.fontSize);
    } else if (object.type === "equation") {
      const scale = object.renderScale ?? 1;
      min = Math.max(min, MIN_EQUATION_RENDER_SCALE / scale);
      max = Math.min(max, MAX_EQUATION_RENDER_SCALE / scale);
    } else if (object.type === "shape") {
      if (object.strokeWidth)
        max = Math.min(max, MAX_STROKE_WIDTH / object.strokeWidth);
      if (object.shape === "rect") {
        const radius = object.cornerRadius ?? DEFAULT_CORNER_RADIUS;
        if (radius) max = Math.min(max, MAX_GEOMETRY / radius);
      }
    }
  }
  return { min, max };
}

/** Scale every member around the same slide-space pivot, preserving its source. */
export function scaleGroupSelection(
  group: GroupTransformSelection,
  factor: number,
  pivot: Point = center(group.bounds),
): SlideObject[] {
  if (!Number.isFinite(factor) || factor <= 0)
    throw new Error("Enter a positive group scale.");
  if (Math.abs(factor - 1) <= 1e-9) return group.members;
  return group.members.map((object) => {
    const original = object.transform;
    const scaled = {
      x: pivot.x + (original.x - pivot.x) * factor,
      y: pivot.y + (original.y - pivot.y) * factor,
      width: original.width * factor,
      height: original.height * factor,
      rotation: original.rotation,
    };
    const line = isLineShape(object);
    // A horizontal or vertical line may use a minimum-sized storage frame.
    // Widen that frame symmetrically and remap endpoints to preserve its geometry.
    const padding = line
      ? {
          x: Math.max(0, MIN_FRAME_SIZE - scaled.width) / 2,
          y: Math.max(0, MIN_FRAME_SIZE - scaled.height) / 2,
        }
      : { x: 0, y: 0 };
    const transform = checkedTransform({
      ...scaled,
      x: scaled.x - padding.x,
      y: scaled.y - padding.y,
      width: scaled.width + 2 * padding.x,
      height: scaled.height + 2 * padding.y,
    });

    if (object.type === "text") {
      const fontSize = checkedModelNumber(
        object.fontSize * factor,
        MIN_TEXT_SIZE,
        MAX_TEXT_SIZE,
        "font size",
      );
      return { ...object, transform, fontSize };
    }
    if (object.type === "equation") {
      const renderScale = checkedModelNumber(
        (object.renderScale ?? 1) * factor,
        MIN_EQUATION_RENDER_SCALE,
        MAX_EQUATION_RENDER_SCALE,
        "equation scale",
      );
      return {
        ...object,
        transform,
        renderScale: renderScale === 1 ? undefined : renderScale,
      };
    }
    if (object.type !== "shape") return { ...object, transform };

    const strokeWidth = checkedModelNumber(
      object.strokeWidth * factor,
      0,
      MAX_STROKE_WIDTH,
      "stroke width",
    );
    const shape = { ...object, transform, strokeWidth };
    if (object.shape === "rect") {
      shape.cornerRadius = checkedModelNumber(
        (object.cornerRadius ?? DEFAULT_CORNER_RADIUS) * factor,
        0,
        MAX_GEOMETRY,
        "corner radius",
      );
    }
    if (line && (padding.x || padding.y)) {
      const endpoints = object.line ?? {
        start: { x: 0, y: 0 },
        end: { x: 1, y: 1 },
      };
      const remap = (point: Point) => ({
        x: (point.x * scaled.width + padding.x) / transform.width,
        y: (point.y * scaled.height + padding.y) / transform.height,
      });
      shape.line = { start: remap(endpoints.start), end: remap(endpoints.end) };
    }
    return shape;
  });
}

/** Positive degrees rotate clockwise in the slide's downward-y coordinate system. */
export function rotateGroupSelection(
  group: GroupTransformSelection,
  degrees: number,
): SlideObject[] {
  if (!Number.isFinite(degrees))
    throw new Error("Enter a finite rotation angle.");
  const angle = degrees % 360;
  if (!angle) return group.members;
  const pivot = center(group.bounds);
  const radians = (angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  return group.members.map((object) => {
    const transform = object.transform;
    const measured =
      object.type === "equation" ||
      (object.type === "text" && object.autoFit === "content")
        ? group.metrics?.[object.id]
        : undefined;
    const offsetX =
      transform.x + (measured?.width ?? transform.width) / 2 - pivot.x;
    const offsetY =
      transform.y + (measured?.height ?? transform.height) / 2 - pivot.y;
    return {
      ...object,
      transform: checkedTransform({
        ...transform,
        x: transform.x + offsetX * (cos - 1) - offsetY * sin,
        y: transform.y + offsetX * sin + offsetY * (cos - 1),
        rotation: (transform.rotation + angle) % 360 || 0,
      }),
    };
  });
}
