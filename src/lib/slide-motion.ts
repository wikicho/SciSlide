import type { Slide, SlideObject } from "./model";
import { isVisibleInOutput } from "./presentation";

export function objectMotionKey(object: SlideObject): string {
  const key = object.metadata.motionLink ?? object.metadata.motionOrigin;
  return typeof key === "string" && key.length > 0 && key.length <= 128
    ? key
    : object.id;
}

function uniqueVisibleObjects(slide: Slide, step: number) {
  const keys = new Map<string, SlideObject | null>();
  for (const object of slide.objects) {
    if (!isVisibleInOutput(object, step) || object.opacity <= 0) continue;
    const key = objectMotionKey(object);
    keys.set(key, keys.has(key) ? null : object);
  }
  return keys;
}

export function matchSlideMotion(
  from: Slide,
  fromStep: number,
  to: Slide,
  toStep: number,
) {
  const sources = uniqueVisibleObjects(from, fromStep);
  const targets = uniqueVisibleObjects(to, toStep);
  const matches = new Map<string, SlideObject>();
  for (const [key, target] of targets) {
    const source = sources.get(key);
    if (source && target?.type === source.type) matches.set(target.id, source);
  }
  return matches;
}
