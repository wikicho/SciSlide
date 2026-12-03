import type { Deck } from "./model";
import { maxBuildStep } from "./presentation";

export type PresenterAction = "next" | "previous" | "first" | "last" | "exit";
export interface PresenterState {
  slideId: string;
  step: number;
  startedAt: number;
  skipTransition?: boolean;
  resumeSlideId?: string;
}
export interface PresenterPointer {
  slideId: string;
  x: number;
  y: number;
}
export interface PresenterInkPoint {
  x: number;
  y: number;
}
export interface PresenterInk {
  slideId: string;
  strokes: PresenterInkPoint[][];
}
export const MAX_PRESENTER_INK_STROKES = 24;
export const MAX_PRESENTER_INK_POINTS = 256;
export type PresenterMessage =
  | { type: "ready"; needsDeck?: boolean }
  | { type: "deck"; deck: Deck; state: PresenterState }
  | { type: "state"; state: PresenterState }
  | { type: "action"; action: PresenterAction; skipTransition?: boolean }
  | { type: "pointer"; pointer: PresenterPointer | null }
  | { type: "ink"; ink: PresenterInk }
  | { type: "jump"; slideId: string | null }
  | { type: "ended" };

export function presenterToken(hash: string): string | null {
  const match = /^#presenter=([a-zA-Z0-9-]{20,100})$/.exec(hash);
  return match?.[1] ?? null;
}

export function audienceToken(hash: string): string | null {
  const match = /^#audience=([a-zA-Z0-9-]{20,100})$/.exec(hash);
  return match?.[1] ?? null;
}

export function isPresenterAction(value: unknown): value is PresenterAction {
  return ["next", "previous", "first", "last", "exit"].includes(
    value as string,
  );
}

export function presenterChannelName(token: string): string {
  return `scislide.presenter.${token}`;
}

function slideIdentifier(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,127}$/.test(value)
  );
}

function point(value: unknown): PresenterInkPoint | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { x, y } = value as Record<string, unknown>;
  if (
    typeof x !== "number" ||
    !Number.isFinite(x) ||
    x < 0 ||
    x > 1 ||
    typeof y !== "number" ||
    !Number.isFinite(y) ||
    y < 0 ||
    y > 1
  )
    return;
  return { x, y };
}

/** A null packet clears the shared pointer; malformed packets are ignored. */
export function readPresenterPointer(
  value: unknown,
): PresenterPointer | null | undefined {
  if (value === null) return null;
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const slideId = (value as Record<string, unknown>).slideId;
  const coordinate = point(value);
  if (coordinate && slideIdentifier(slideId)) return { slideId, ...coordinate };
}

export function readPresenterInk(value: unknown): PresenterInk | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const { slideId, strokes } = value as Record<string, unknown>;
  if (
    !slideIdentifier(slideId) ||
    !Array.isArray(strokes) ||
    strokes.length > MAX_PRESENTER_INK_STROKES
  )
    return;
  const validated: PresenterInkPoint[][] = [];
  for (const stroke of strokes) {
    if (
      !Array.isArray(stroke) ||
      !stroke.length ||
      stroke.length > MAX_PRESENTER_INK_POINTS
    )
      return;
    const samples: PresenterInkPoint[] = [];
    for (const value of stroke) {
      const coordinate = point(value);
      if (!coordinate) return;
      samples.push(coordinate);
    }
    validated.push(samples);
  }
  return { slideId, strokes: validated };
}

export function validatePresenterState(
  value: unknown,
  deck: Deck,
): PresenterState {
  if (!value || typeof value !== "object")
    throw new Error("Invalid presenter state.");
  const state = value as PresenterState;
  const slide = deck.slides.find((slide) => slide.id === state.slideId);
  if (
    !slide ||
    !Number.isInteger(state.step) ||
    state.step < 0 ||
    state.step > maxBuildStep(slide) ||
    !Number.isFinite(state.startedAt) ||
    state.startedAt < 0 ||
    state.startedAt > Date.now() + 60_000 ||
    (state.skipTransition !== undefined &&
      typeof state.skipTransition !== "boolean") ||
    (state.resumeSlideId !== undefined &&
      !deck.slides.some(
        (item) =>
          item.id === state.resumeSlideId && item.audienceUse === undefined,
      ))
  )
    throw new Error("Invalid presenter state.");
  return {
    slideId: state.slideId,
    step: state.step,
    startedAt: state.startedAt,
    ...(state.skipTransition ? { skipTransition: true } : {}),
    ...(state.resumeSlideId && { resumeSlideId: state.resumeSlideId }),
  };
}
