// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { shapeFromDrag } from "../src/lib/drawing";
import { createBlankSlide, createDemoDeck, type Deck } from "../src/lib/model";
import { loadRecovery } from "../src/lib/persistence";
import {
  loadWorkspaceRecovery,
  saveWorkspaceRecovery,
} from "../src/lib/workspace-recovery";

vi.mock("../src/lib/persistence", async (original) => ({
  ...(await original<typeof import("../src/lib/persistence")>()),
  loadRecovery: vi.fn(),
}));
vi.mock("../src/lib/workspace-recovery", async (original) => ({
  ...(await original<typeof import("../src/lib/workspace-recovery")>()),
  loadWorkspaceRecovery: vi.fn(),
  saveWorkspaceRecovery: vi.fn(),
}));

describe("pen and backup slides in local presentation", () => {
  let deck: Deck;
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: [...text].length * 10 }),
    } as CanvasRenderingContext2D);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.stubGlobal("requestAnimationFrame", (callback: FrameRequestCallback) =>
      window.setTimeout(() => callback(0), 16),
    );
    vi.stubGlobal("cancelAnimationFrame", (handle: number) =>
      window.clearTimeout(handle),
    );
    const object = shapeFromDrag(
      "rect",
      { x: 100, y: 100 },
      { x: 300, y: 250 },
    );
    object.build = { step: 2, effect: "appear", durationMs: 300 };
    deck = {
      ...createDemoDeck(),
      assets: [],
      slides: [
        { ...createBlankSlide(), title: "First result", objects: [object] },
        {
          ...createBlankSlide(),
          title: "Systematic check",
          audienceUse: "backup",
        },
        { ...createBlankSlide(), title: "Conclusions" },
      ],
    };
    vi.mocked(loadRecovery).mockReset().mockReturnValue(deck);
    vi.mocked(loadWorkspaceRecovery).mockReset().mockResolvedValue({
      deck,
      equationDrafts: [],
      savedAt: "2026-11-20T00:00:00.000Z",
    });
    vi.mocked(saveWorkspaceRecovery)
      .mockReset()
      .mockResolvedValue("localStorage");
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function button(label: string) {
    const control = [
      ...host.querySelectorAll<HTMLButtonElement>("button"),
    ].find(
      (element) =>
        element.textContent?.trim() === label ||
        element.getAttribute("aria-label") === label,
    );
    if (!control) throw new Error(`Missing presentation button: ${label}`);
    return control;
  }

  function currentSlide() {
    return host.querySelector<SVGSVGElement>(
      ".presentation-view .playback-scene-current svg.slide-scene",
    )!;
  }

  async function press(key: string) {
    await act(async () =>
      window.dispatchEvent(
        new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }),
      ),
    );
  }

  async function draw(start: [number, number], end: [number, number]) {
    const scene = currentSlide();
    scene.getBoundingClientRect = () => new DOMRect(-100, 20, 760, 360);
    for (const [type, [clientX, clientY]] of [
      ["pointerdown", start],
      ["pointermove", end],
      ["pointerup", end],
    ] as const) {
      const event = new MouseEvent(type, {
        bubbles: true,
        cancelable: true,
        button: 0,
        clientX,
        clientY,
      });
      Object.defineProperty(event, "pointerId", { value: 12 });
      await act(async () => scene.dispatchEvent(event));
    }
  }

  it("draws and clears local ink, preserves it across builds, and returns from backup to the exact build", async () => {
    await act(async () => root.render(createElement(App)));
    await act(async () => button("Resume previous work").click());
    await act(async () => vi.advanceTimersByTimeAsync(710));
    await act(async () => button("Present").click());
    expect(currentSlide().getAttribute("aria-label")).toBe("First result");
    expect(button("Pen").getAttribute("aria-pressed")).toBe("false");
    await draw([120, 110], [280, 200]);
    expect(host.querySelector("[data-presenter-ink]")).toBeNull();
    await act(async () => button("Pen").click());
    await draw([120, 110], [280, 200]);
    await draw([280, 200], [440, 290]);
    expect(host.querySelectorAll("[data-ink-stroke]")).toHaveLength(2);
    expect(
      host.querySelector("[data-ink-stroke] path")?.getAttribute("d"),
    ).toBe("M 400 225 L 800 450");

    await press("ArrowRight");
    expect(host.querySelector(".presentation-step")?.textContent).toBe(
      "Step 2",
    );
    expect(host.querySelectorAll("[data-ink-stroke]")).toHaveLength(2);
    const backup = host.querySelector<HTMLSelectElement>(
      '[aria-label="Jump to backup slide"]',
    )!;
    await act(async () => {
      backup.value = deck.slides[1].id;
      backup.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(currentSlide().getAttribute("aria-label")).toBe("Systematic check");
    expect(host.querySelector("[data-presenter-ink]")).toBeNull();
    await act(async () => button("Return to main").click());
    expect(currentSlide().getAttribute("aria-label")).toBe("First result");
    expect(host.querySelector(".presentation-step")?.textContent).toBe(
      "Step 2",
    );
    expect(button("Pen").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector("[data-presenter-ink]")).toBeNull();

    await draw([120, 110], [280, 200]);
    await act(async () => button("Clear drawing").click());
    expect(button("Clear drawing").disabled).toBe(true);
    expect(host.querySelector("[data-presenter-ink]")).toBeNull();
    await press("ArrowRight");
    expect(currentSlide().getAttribute("aria-label")).toBe("Conclusions");
    await act(async () => button("Exit").click());
    await act(async () => vi.advanceTimersByTimeAsync(710));
    expect(vi.mocked(saveWorkspaceRecovery).mock.lastCall?.[0].slides).toEqual(
      deck.slides,
    );
  });
});
