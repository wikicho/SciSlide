import { useLayoutEffect, useRef, type RefObject } from "react";
import type { Slide, SlideObject } from "../lib/model";
import { matchSlideMotion } from "../lib/slide-motion";

interface MotionSource {
  from: { slide: Slide; presentationStep: number };
  transition: { effect: string; durationMs: number };
}

function objects(layer: Element | null) {
  return [
    ...(layer?.querySelectorAll<SVGGElement>(
      ":scope > .slide-scene > [data-motion-object]",
    ) ?? []),
  ];
}

function frame(element: SVGGElement) {
  const width = Number(element.dataset.motionWidth);
  const height = Number(element.dataset.motionHeight);
  const centerY = Number(element.dataset.motionCenterY);
  if (width > 0 && height > 0 && Number.isFinite(centerY))
    return { width, height, centerY };
}

function cssGeometry(
  object: SlideObject,
  element: ReturnType<typeof frame>,
  relativeTo: ReturnType<typeof frame>,
  angle: number,
) {
  if (!element || !relativeTo) return;
  return `translate(${object.transform.x + element.width / 2}px, ${object.transform.y + element.centerY}px) rotate(${angle}deg) scale(${element.width / relativeTo.width}, ${element.height / relativeTo.height}) translate(${-relativeTo.width / 2}px, ${-relativeTo.centerY}px)`;
}

/** Animate object layers once per transition, independently of cursor and ink updates. */
export function useSlideMotion(
  root: RefObject<HTMLDivElement | null>,
  animation: MotionSource | null,
  slide: Slide,
  step: number,
) {
  const target = useRef({ slide, step });
  target.current = { slide, step };
  useLayoutEffect(() => {
    if (animation?.transition.effect !== "morph" || !root.current) return;
    const from = animation.from;
    const to = target.current;
    const pairs = matchSlideMotion(
      from.slide,
      from.presentationStep,
      to.slide,
      to.step,
    );
    const left = objects(
      root.current.querySelector(".playback-scene-outgoing"),
    );
    const right = objects(
      root.current.querySelector(".playback-scene-current"),
    );
    const oldElements = new Map(
      left.map((element) => [element.dataset.motionObject, element]),
    );
    const newObjects = new Map(
      to.slide.objects.map((object) => [object.id, object]),
    );
    const options = {
      duration: animation.transition.durationMs,
      easing: "ease-in-out",
    };
    const animations: Animation[] = [];
    for (const entering of right) {
      if (!entering.animate) continue;
      const id = entering.dataset.motionObject!;
      const old = pairs.get(id);
      const incoming = newObjects.get(id);
      const leaving = old && oldElements.get(old.id);
      const targetFrame = frame(entering);
      if (old && incoming && leaving && targetFrame) {
        const turn =
          ((((incoming.transform.rotation - old.transform.rotation) % 360) +
            540) %
            360) -
          180;
        const first = cssGeometry(
          old,
          frame(leaving),
          targetFrame,
          old.transform.rotation,
        );
        const last = cssGeometry(
          incoming,
          targetFrame,
          targetFrame,
          old.transform.rotation + turn,
        );
        if (first && last) {
          animations.push(
            entering.animate(
              [
                {
                  transform: first,
                  transformOrigin: "0 0",
                  opacity: old.opacity,
                },
                {
                  transform: last,
                  transformOrigin: "0 0",
                  opacity: incoming.opacity,
                },
              ],
              options,
            ),
          );
          continue;
        }
      }
      animations.push(
        entering.animate(
          [{ opacity: 0 }, { opacity: incoming?.opacity ?? 1 }],
          options,
        ),
      );
    }
    return () => {
      animations.forEach((item) => item.cancel());
    };
  }, [root, animation]);
}
