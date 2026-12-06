import type { Bounds, Point } from "./drawing";
import type { SlideObject } from "./model";
import { snapResize, type SmartGuide } from "./smart-guides";

export type ObjectResizeCorner =
  "top-left" | "top-right" | "bottom-left" | "bottom-right";

type AnchoredResizeCorner = Exclude<ObjectResizeCorner, "bottom-right">;
type Dimensions = Pick<Bounds, "width" | "height">;

type ResizeGuideContext = {
  slideSize: Dimensions;
  targets: readonly Bounds[];
  tolerance: number;
};

type CornerResizeOptions = {
  measured?: Dimensions;
  preserveRatio: boolean;
  equationFontSize: number;
  snap?: ResizeGuideContext;
};

const MIN_HANDLE_DIMENSION = 24;
const MAX_MODEL_COORDINATE = 1_000_000;
const RESIZE_EPSILON = 1e-7;

function paintedFrame(object: SlideObject, measured?: Dimensions) {
  const transform = object.transform;
  if (object.type === "text" && object.autoFit !== "content") {
    return {
      width: transform.width,
      height: Math.max(transform.height, measured?.height ?? 0),
      pivotHeight: transform.height,
    };
  }
  const useMeasurement = object.type === "equation" || object.type === "text";
  const width =
    (useMeasurement ? measured?.width : undefined) ?? transform.width;
  const height =
    (useMeasurement ? measured?.height : undefined) ?? transform.height;
  return { width, height, pivotHeight: height };
}

/** Reorient the existing right/bottom snap solver to follow the dragged edges. */
function snapCorner(
  origin: Bounds,
  proposed: Dimensions,
  left: boolean,
  top: boolean,
  guideContext: ResizeGuideContext,
  limits: { aspectRatio?: number; minWidth: number; minHeight: number },
) {
  const { slideSize, targets, tolerance } = guideContext;
  const mirror = (value: number, axis: "x" | "y") => {
    if (axis === "x" && left) return slideSize.width - value;
    if (axis === "y" && top) return slideSize.height - value;
    return value;
  };
  const mirrorBounds = (bounds: Bounds): Bounds => ({
    ...bounds,
    x: mirror(bounds.x + (left ? bounds.width : 0), "x"),
    y: mirror(bounds.y + (top ? bounds.height : 0), "y"),
  });
  const result = snapResize(
    mirrorBounds(origin),
    proposed,
    targets.map(mirrorBounds),
    slideSize,
    tolerance,
    limits,
  );
  return {
    width: result.width,
    height: result.height,
    guides: result.guides.map((guide): SmartGuide => {
      const cross = guide.axis === "x" ? "y" : "x";
      const aligned = guide.kind === "alignment";
      const from = mirror(guide.from, aligned ? cross : guide.axis);
      const to = mirror(guide.to, aligned ? cross : guide.axis);
      return {
        ...guide,
        position: mirror(guide.position, aligned ? guide.axis : cross),
        from: Math.min(from, to),
        to: Math.max(from, to),
      };
    }),
  };
}

/** Keep the opposite painted corner fixed in slide coordinates. */
export function resizeObjectFromCorner(
  object: SlideObject,
  corner: AnchoredResizeCorner,
  delta: Point,
  options: CornerResizeOptions,
): { object: SlideObject; guides: SmartGuide[] } | null {
  const frame = paintedFrame(object, options.measured);
  const transform = object.transform;
  if (![delta.x, delta.y, frame.width, frame.height].every(Number.isFinite))
    return null;
  if (frame.width <= 0 || frame.height <= 0) return null;

  const left = corner.endsWith("-left");
  const top = corner.startsWith("top-");
  const angle = (transform.rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const localX = delta.x * cos + delta.y * sin;
  const localY = delta.y * cos - delta.x * sin;
  const requestedWidth = frame.width + (left ? -localX : localX);
  const requestedHeight = frame.height + (top ? -localY : localY);
  let guides: SmartGuide[] = [];
  let dimensions: Dimensions;
  let fontSize: number | undefined;

  if (object.type === "equation") {
    const base = object.style.fontSize ?? options.equationFontSize;
    const ratio = Math.max(0.1, requestedWidth / frame.width);
    fontSize = Math.max(12, Math.min(180, base * ratio));
    if (fontSize === base) return { object, guides };
    const scale = fontSize / base;
    // Intrinsic MathJax metrics scale with the font size. Keep its renderScale.
    dimensions = { width: frame.width * scale, height: frame.height * scale };
  } else {
    const preserveRatio =
      options.preserveRatio ||
      object.type === "figure" ||
      object.type === "video";
    const ratio = frame.width / frame.height;
    const maxWidth = preserveRatio
      ? Math.min(MAX_MODEL_COORDINATE, MAX_MODEL_COORDINATE * ratio)
      : MAX_MODEL_COORDINATE;
    const minWidth = preserveRatio
      ? Math.min(
          frame.width,
          Math.max(MIN_HANDLE_DIMENSION, MIN_HANDLE_DIMENSION * ratio),
        )
      : Math.min(frame.width, MIN_HANDLE_DIMENSION);
    const minHeight = preserveRatio
      ? minWidth / ratio
      : Math.min(frame.height, MIN_HANDLE_DIMENSION);
    const width = Math.max(minWidth, Math.min(maxWidth, requestedWidth));
    dimensions = {
      width,
      height: preserveRatio
        ? width / ratio
        : Math.max(minHeight, Math.min(MAX_MODEL_COORDINATE, requestedHeight)),
    };
    if (options.snap && transform.rotation === 0) {
      const snapped = snapCorner(
        {
          x: transform.x,
          y: transform.y,
          width: frame.width,
          height: frame.height,
        },
        dimensions,
        left,
        top,
        options.snap,
        { aspectRatio: preserveRatio ? ratio : undefined, minWidth, minHeight },
      );
      if (snapped.width <= maxWidth && snapped.height <= MAX_MODEL_COORDINATE) {
        dimensions = { width: snapped.width, height: snapped.height };
        guides = snapped.guides;
      }
    }
  }

  if (
    Math.abs(dimensions.width - frame.width) <= RESIZE_EPSILON &&
    Math.abs(dimensions.height - frame.height) <= RESIZE_EPSILON
  )
    return { object, guides };
  const oppositeOffset = (size: Dimensions, pivotHeight: number): Point => {
    const pivotX = size.width / 2;
    const pivotY = pivotHeight / 2;
    const x = (left ? size.width : 0) - pivotX;
    const y = (top ? size.height : 0) - pivotY;
    return { x: pivotX + x * cos - y * sin, y: pivotY + x * sin + y * cos };
  };
  const before = oppositeOffset(frame, frame.pivotHeight);
  const after = oppositeOffset(dimensions, dimensions.height);
  const nextTransform = {
    ...transform,
    x: transform.x + before.x - after.x,
    y: transform.y + before.y - after.y,
    width: Math.max(0.01, dimensions.width),
    height: Math.max(0.01, dimensions.height),
  };
  if (
    ![
      nextTransform.x,
      nextTransform.y,
      nextTransform.width,
      nextTransform.height,
    ].every(
      (value) =>
        Number.isFinite(value) && Math.abs(value) <= MAX_MODEL_COORDINATE,
    )
  )
    return null;

  const result = { ...object, transform: nextTransform };
  if (result.type === "text" && result.autoFit === "content")
    delete result.autoFit;
  if (result.type === "equation" && fontSize !== undefined)
    result.style = { ...result.style, fontSize };
  return { object: result, guides };
}
