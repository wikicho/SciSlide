import type { Point } from "./drawing";

export function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const field = target.closest(
    "input,textarea,select,[contenteditable]:not([contenteditable='false'])",
  );
  if (field instanceof HTMLInputElement)
    return ![
      "checkbox",
      "radio",
      "range",
      "color",
      "file",
      "button",
      "image",
      "submit",
      "reset",
      "hidden",
    ].includes(field.type);
  return !!field;
}

export function canvasPosition(
  position: { clientX: number; clientY: number },
  svg: SVGSVGElement,
  slideSize: { width: number; height: number },
): Point {
  const bounds = svg.getBoundingClientRect();
  return {
    x: ((position.clientX - bounds.left) * slideSize.width) / bounds.width,
    y: ((position.clientY - bounds.top) * slideSize.height) / bounds.height,
  };
}
