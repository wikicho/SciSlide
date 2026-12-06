import { isUnfilledLayoutPlaceholder } from "./media-placeholders";
import { isSlideInNumberScope, resolveSlidePosition } from "./model";
import type { BaseSlideObject, Slide, SlideObject } from "./model";

/** Hidden objects never extend the live presentation's build sequence. */
export function maxBuildStep(slide: Slide): number {
  return slide.objects.reduce(
    (last, object) =>
      isVisibleInOutput(object)
        ? Math.max(last, object.build?.step ?? 0)
        : last,
    0,
  );
}

export const lastBuildStep = maxBuildStep;

export function adjacentMainSlide(
  slides: readonly Slide[],
  index: number,
  direction: 1 | -1,
): Slide | undefined {
  for (
    let next = index + direction;
    next >= 0 && next < slides.length;
    next += direction
  )
    if (isSlideInNumberScope(slides[next], "main")) return slides[next];
}

export function presentationPositionLabel(
  slides: readonly Slide[],
  index: number,
): string {
  const role = slides[index]?.audienceUse;
  if (role === "backup") return "Backup slide";
  if (role === "handout") return "Handout slide";
  const position = resolveSlidePosition(slides, index, "main");
  return position ? `${position.current} / ${position.total}` : "";
}

/** Editors show the final build state; playback passes the current step. */
export function isVisibleAtStep(
  object: BaseSlideObject,
  step?: number,
): boolean {
  return (
    object.visible && (step === undefined || (object.build?.step ?? 0) <= step)
  );
}

export function isVisibleInOutput(object: SlideObject, step?: number): boolean {
  return isVisibleAtStep(object, step) && !isUnfilledLayoutPlaceholder(object);
}

function buildSteps(slide: Slide): number[] {
  return [
    ...new Set([
      0,
      ...slide.objects
        .filter((object) => isVisibleInOutput(object))
        .map((object) => object.build?.step ?? 0),
    ]),
  ].sort((a, b) => a - b);
}

/** Navigate populated steps only, so a build numbered 100 still needs one click. */
export function nextBuildStep(slide: Slide, current: number): number | null {
  return buildSteps(slide).find((step) => step > current) ?? null;
}

export function previousBuildStep(
  slide: Slide,
  current: number,
): number | null {
  return (
    buildSteps(slide)
      .reverse()
      .find((step) => step < current) ?? null
  );
}
