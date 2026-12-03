// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlaybackScene } from "../src/components/PlaybackScene";
import { createDemoDeck, type Deck, type Slide } from "../src/lib/model";

vi.mock("../src/components/SlideScene", () => ({
  SlideScene: ({
    slide,
    presentationStep,
    playMedia,
    animateBuilds,
  }: {
    slide: Slide;
    presentationStep: number;
    playMedia: boolean;
    animateBuilds?: boolean;
  }) =>
    createElement("svg", {
      className: "slide-scene",
      "data-playback-slide": slide.id,
      "data-step": presentationStep,
      "data-media": String(playMedia),
      "data-build-motion": String(animateBuilds ?? true),
    }),
}));

describe("slide playback transitions", () => {
  let deck: Deck;
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    deck = createDemoDeck();
    deck.slides[0].transition = {
      effect: "fade",
      direction: "left",
      durationMs: 150,
    };
    deck.slides[1].transition = {
      effect: "fade",
      direction: "left",
      durationMs: 300,
    };
    deck.slides[2].transition = {
      effect: "push",
      direction: "up",
      durationMs: 350,
    };
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  async function render(
    slideIndex: number,
    presentationStep = 0,
    skipTransition = false,
    pointerProps: Pick<
      Parameters<typeof PlaybackScene>[0],
      "pointer" | "onPointerPosition"
    > = {},
  ) {
    await act(async () =>
      root.render(
        createElement(PlaybackScene, {
          deck,
          slide: deck.slides[slideIndex],
          slideIndex,
          presentationStep,
          skipTransition,
          ...pointerProps,
        }),
      ),
    );
  }

  const scene = () => host.querySelector<HTMLElement>(".playback-scene")!;

  it("animates slide entry with a passive outgoing frame and replaces an interrupted transition", async () => {
    await render(0);
    expect(scene().dataset.slideTransition).toBeUndefined();
    await render(0, 2);
    expect(scene().dataset.slideTransition).toBeUndefined();
    await render(1);
    expect(scene().dataset.slideTransition).toBe("fade");
    const outgoing = scene().querySelector<HTMLElement>(
      ".playback-scene-outgoing",
    )!;
    expect(outgoing.hasAttribute("inert")).toBe(true);
    expect(outgoing.getAttribute("aria-hidden")).toBe("true");
    expect(
      outgoing.querySelector<HTMLElement>("[data-playback-slide]")?.dataset,
    ).toMatchObject({
      step: "2",
      playbackSlide: deck.slides[0].id,
      media: "false",
      buildMotion: "false",
    });
    await render(2);
    expect(scene().dataset.slideTransition).toBe("push");
    expect(scene().style.getPropertyValue("--playback-push-y")).toBe("-100%");
    expect(scene().querySelectorAll(".playback-scene-outgoing")).toHaveLength(
      1,
    );
    expect(
      scene().querySelector(
        `.playback-scene-outgoing [data-playback-slide="${deck.slides[1].id}"]`,
      ),
    ).not.toBeNull();
    const current = scene().querySelector<HTMLElement>(
      ".playback-scene-current",
    )!;
    expect(
      current.querySelector<HTMLElement>("[data-playback-slide]")?.dataset
        .media,
    ).toBe("true");
    await act(async () =>
      current.dispatchEvent(new Event("animationend", { bubbles: true })),
    );
    expect(scene().dataset.slideTransition).toBeUndefined();
    expect(scene().querySelector(".playback-scene-current")).toBe(current);
  });

  it("cancels an active transition on a skip update and does not replay it", async () => {
    await render(0);
    await render(1);
    expect(scene().dataset.slideTransition).toBe("fade");
    await render(1, 1, true);
    expect(scene().dataset.slideTransition).toBeUndefined();
    await render(1, 1);
    expect(scene().dataset.slideTransition).toBeUndefined();
    await render(2, 0, true);
    expect(scene().querySelector(".playback-scene-outgoing")).toBeNull();
    await render(0);
    expect(scene().dataset.slideTransition).toBe("fade");
    await act(async () => vi.advanceTimersByTimeAsync(200));
    expect(scene().dataset.slideTransition).toBeUndefined();
  });

  it("cuts between slides when the OS requests reduced motion", async () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true }));
    await render(0);
    await render(1);
    expect(scene().dataset.slideTransition).toBeUndefined();
    expect(scene().querySelectorAll("[data-playback-slide]")).toHaveLength(1);
  });

  it("coalesces pointer samples, accounts for the SVG matte and translation, and clears promptly", async () => {
    const request = vi.fn();
    const frames = new Map<number, FrameRequestCallback>();
    let nextFrame = 0;
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) => {
      request();
      const id = ++nextFrame;
      frames.set(id, callback);
      return id;
    });
    vi.stubGlobal("cancelAnimationFrame", (id: number) => frames.delete(id));
    async function flushFrame() {
      const pending = [...frames.values()];
      frames.clear();
      await act(async () => pending.forEach((callback) => callback(0)));
    }
    const send = vi.fn();
    const slideId = deck.slides[0].id;
    await render(0, 0, false, { onPointerPosition: send });
    const svg = scene().querySelector<SVGSVGElement>(
      ".playback-scene-current svg",
    )!;
    svg.getBoundingClientRect = () => new DOMRect(-100, 20, 760, 360);
    async function move(...points: Array<[number, number]>) {
      await act(async () =>
        points.forEach(([clientX, clientY]) =>
          svg.dispatchEvent(
            new MouseEvent("pointermove", { bubbles: true, clientX, clientY }),
          ),
        ),
      );
    }
    await move([120, 110], [280, 110]);
    expect(request).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    await flushFrame();
    expect(send).toHaveBeenCalledExactlyOnceWith({ slideId, x: 0.5, y: 0.25 });
    await move([-50, 110]);
    await flushFrame();
    expect(send).toHaveBeenLastCalledWith(null);

    await move([280, 110]);
    await flushFrame();
    await move([360, 110]);
    await act(async () =>
      svg.dispatchEvent(
        new MouseEvent("pointerout", {
          bubbles: true,
          relatedTarget: document.body,
        }),
      ),
    );
    expect(send).toHaveBeenLastCalledWith(null);
    expect(frames.size).toBe(0);

    await move([280, 110]);
    await flushFrame();
    await move([360, 110]);
    await act(async () => window.dispatchEvent(new Event("blur")));
    expect(send).toHaveBeenLastCalledWith(null);
    expect(frames.size).toBe(0);

    await move([280, 110]);
    const replacement = vi.fn();
    await render(0, 0, false, { onPointerPosition: replacement });
    await flushFrame();
    expect(replacement).toHaveBeenCalledExactlyOnceWith({
      slideId,
      x: 0.5,
      y: 0.25,
    });
    await render(1, 0, false, { onPointerPosition: replacement });
    expect(replacement).toHaveBeenLastCalledWith(null);
    const newSlide = scene().querySelector<SVGSVGElement>(
      ".playback-scene-current svg",
    )!;
    newSlide.getBoundingClientRect = svg.getBoundingClientRect;
    // Browsers redispatch hover when a slide changes under a stationary cursor.
    await act(async () =>
      newSlide.dispatchEvent(
        new MouseEvent("pointerover", {
          bubbles: true,
          clientX: 280,
          clientY: 110,
        }),
      ),
    );
    await flushFrame();
    expect(replacement).toHaveBeenCalledTimes(2);
  });

  it("places the cursor tip at normalized coordinates on the current slide only", async () => {
    const pointer = { slideId: deck.slides[0].id, x: 0.25, y: 0.8 };
    await render(0, 0, false, { pointer });
    expect(
      scene()
        .querySelector(".playback-scene-current [data-presenter-pointer]")
        ?.getAttribute("transform"),
    ).toBe("translate(400 720) scale(1 1)");
    await render(1, 0, false, { pointer });
    expect(scene().querySelector("[data-presenter-pointer]")).toBeNull();
    await render(1, 0, false, {
      pointer: { ...pointer, slideId: deck.slides[1].id },
    });
    expect(
      scene().querySelector(".playback-scene-current [data-presenter-pointer]"),
    ).not.toBeNull();
    expect(
      scene().querySelector(
        ".playback-scene-outgoing [data-presenter-pointer]",
      ),
    ).toBeNull();
  });
});
