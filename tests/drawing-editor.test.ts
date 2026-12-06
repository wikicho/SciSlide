// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { createBlankSlide, createDemoDeck } from "../src/lib/model";
import type {
  Deck,
  ShapeObject,
  SlideObject,
  FigureObject,
} from "../src/lib/model";
import { lineWorldEndpoints, shapeFromDrag } from "../src/lib/drawing";
import { loadRecovery } from "../src/lib/persistence";
import {
  loadWorkspaceRecovery,
  saveWorkspaceRecovery,
} from "../src/lib/workspace-recovery";

// Exercise real App state, history, pointer dispatch, SlideScene and ShapeView.
// Recovery and unrelated export entrypoints are mocked; blank decks need no typesetting.
vi.mock("../src/lib/persistence", async (original) => ({
  ...(await original<typeof import("../src/lib/persistence")>()),
  loadRecovery: vi.fn(),
}));
vi.mock("../src/lib/workspace-recovery", () => ({
  loadWorkspaceRecovery: vi.fn(),
  saveWorkspaceRecovery: vi.fn(),
}));
vi.mock("../src/lib/export", () => ({
  exportDeckPdf: vi.fn(),
  exportSlideSvg: vi.fn(),
}));

class TestPointerEvent extends MouseEvent {
  readonly pointerId: number;
  readonly pointerType = "mouse";
  readonly isPrimary = true;

  constructor(type: string, options: PointerEventInit = {}) {
    super(type, options);
    this.pointerId = options.pointerId ?? 7;
  }
}

function rectangle(x: number, y: number, width = 100, height = 80) {
  return shapeFromDrag("rect", { x, y }, { x: x + width, y: y + height });
}

function blankDeck(objects: SlideObject[] = []): Deck {
  const demo = createDemoDeck();
  return {
    ...demo,
    title: "Gesture test",
    slides: [{ ...createBlankSlide(), title: "Gesture slide", objects }],
    assets: [],
    pageNumbers: undefined,
  };
}

describe("drawing editor gestures and history", () => {
  let host: HTMLDivElement;
  let root: Root;
  let saved: Deck;
  let captures: WeakMap<Element, number>;

  beforeEach(() => {
    // Keep shortcut labels deterministic across CI operating systems.
    vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: [...text].length * 10 }),
    } as CanvasRenderingContext2D);
    vi.stubGlobal("PointerEvent", TestPointerEvent);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
        unobserve() {}
      },
    );
    vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 1600,
      bottom: 900,
      width: 1600,
      height: 900,
      toJSON: () => ({}),
    });
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      paddingLeft: "0",
      paddingRight: "0",
      paddingTop: "0",
      paddingBottom: "0",
    } as CSSStyleDeclaration);
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1600);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(900);
    captures = new WeakMap();
    Object.defineProperties(SVGElement.prototype, {
      setPointerCapture: {
        configurable: true,
        value(this: Element, id: number) {
          captures.set(this, id);
        },
      },
      hasPointerCapture: {
        configurable: true,
        value(this: Element, id: number) {
          return captures.get(this) === id;
        },
      },
      releasePointerCapture: {
        configurable: true,
        value(this: Element) {
          captures.delete(this);
        },
      },
    });
    vi.mocked(loadRecovery).mockReset();
    vi.mocked(loadWorkspaceRecovery).mockReset().mockResolvedValue(null);
    vi.mocked(saveWorkspaceRecovery).mockReset();
    vi.mocked(saveWorkspaceRecovery).mockImplementation(async (deck) => {
      saved = structuredClone(deck);
      return "localStorage";
    });
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    delete (SVGElement.prototype as unknown as Record<string, unknown>)
      .setPointerCapture;
    delete (SVGElement.prototype as unknown as Record<string, unknown>)
      .hasPointerCapture;
    delete (SVGElement.prototype as unknown as Record<string, unknown>)
      .releasePointerCapture;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  function button(label: string): HTMLButtonElement {
    const found = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (element) =>
        element.getAttribute("aria-label") === label ||
        element.textContent?.trim() === label,
    );
    if (!found) throw new Error(`Missing editor button: ${label}`);
    return found;
  }

  function canvas(): SVGSVGElement {
    return host.querySelector<SVGSVGElement>(".slide-paper > .slide-scene")!;
  }

  function objectElement(index: number): SVGGElement {
    const found = canvas().querySelectorAll<SVGGElement>(
      ":scope > .canvas-object",
    )[index];
    if (!found) throw new Error(`Missing canvas object at ${index}`);
    return found;
  }

  async function persist() {
    await act(async () => {
      await vi.advanceTimersByTimeAsync(710);
    });
    return saved.slides[0].objects as ShapeObject[];
  }

  async function render(deck: Deck) {
    vi.mocked(loadRecovery).mockReturnValue(deck);
    vi.mocked(loadWorkspaceRecovery).mockResolvedValue({
      deck,
      equationDrafts: [],
      savedAt: "2026-11-14T00:00:00.000Z",
    });
    await act(async () => root.render(createElement(App)));
    await click("Resume previous work");
    await persist();
  }

  async function click(label: string) {
    await act(async () => button(label).click());
  }

  async function pointer(
    target: EventTarget,
    type: string,
    x: number,
    y: number,
    options: PointerEventInit = {},
  ) {
    await act(async () => {
      target.dispatchEvent(
        new TestPointerEvent(type, {
          bubbles: true,
          cancelable: true,
          button: 0,
          buttons: type === "pointerup" ? 0 : 1,
          clientX: x,
          clientY: y,
          ...options,
        }),
      );
    });
  }

  async function key(value: string, options: KeyboardEventInit = {}) {
    await act(async () =>
      window.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: value,
          bubbles: true,
          cancelable: true,
          ...options,
        }),
      ),
    );
  }

  async function drag(
    index: number,
    from: { x: number; y: number },
    to: { x: number; y: number },
    options: PointerEventInit = {},
  ) {
    await pointer(objectElement(index), "pointerdown", from.x, from.y, options);
    await pointer(window, "pointermove", to.x, to.y, options);
    await pointer(window, "pointerup", to.x, to.y, options);
  }

  it("draws a directed reverse arrow starting over an existing shape and commits one undoable edit", async () => {
    const rect = rectangle(300, 200, 500, 300);
    await render(blankDeck([rect]));
    await click("Draw arrow");
    await pointer(
      objectElement(0).querySelector("rect")!,
      "pointerdown",
      700,
      450,
    );
    expect(captures.get(canvas())).toBe(7);
    await pointer(window, "pointermove", 200, 150);
    expect(canvas().querySelector("[data-drawing-preview]")).not.toBeNull();
    expect(await persist()).toHaveLength(1);
    await pointer(window, "pointerup", 200, 150);
    const objects = await persist();
    expect(objects).toHaveLength(2);
    expect(objects[0]).toEqual(rect);
    expect(objects[1].shape).toBe("arrow");
    expect(lineWorldEndpoints(objects[1])).toEqual({
      start: { x: 700, y: 450 },
      end: { x: 200, y: 150 },
    });
    expect(canvas().querySelector("[data-drawing-preview]")).toBeNull();
    expect(captures.get(canvas())).toBeUndefined();
    expect(button("Select objects · Escape").classList.contains("active")).toBe(
      true,
    );
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual([rect]);
    expect(button("Undo · Ctrl+Z").disabled).toBe(true);
    await click("Redo · Ctrl+Y");
    expect(await persist()).toHaveLength(2);
  });

  it.each(["pointercancel", "Escape"])(
    "discards a %s draft without recording history or recovery content",
    async (cancel) => {
      await render(blankDeck());
      await click("Draw line");
      await pointer(canvas(), "pointerdown", 100, 100);
      await pointer(window, "pointermove", 500, 220);
      expect(canvas().querySelector("[data-drawing-preview]")).not.toBeNull();
      if (cancel === "Escape") await key("Escape");
      else await pointer(window, "pointercancel", 500, 220);
      expect(canvas().querySelector("[data-drawing-preview]")).toBeNull();
      await pointer(window, "pointerup", 500, 220);
      expect(await persist()).toEqual([]);
      expect(button("Undo · Ctrl+Z").disabled).toBe(true);
      expect(captures.get(canvas())).toBeUndefined();
    },
  );

  it("edits a rotated line endpoint while the opposite endpoint stays fixed and undo restores rotation", async () => {
    const arrow = shapeFromDrag(
      "arrow",
      { x: 300, y: 200 },
      { x: 600, y: 380 },
    );
    arrow.transform.rotation = 35;
    const before = lineWorldEndpoints(arrow);
    await render(blankDeck([arrow]));
    await pointer(
      objectElement(0),
      "pointerdown",
      before.start.x,
      before.start.y,
    );
    await pointer(window, "pointerup", before.start.x, before.start.y);
    const endpoint = canvas().querySelector<SVGCircleElement>(
      '[aria-label="Move start endpoint"]',
    )!;
    expect(endpoint).not.toBeNull();
    await pointer(endpoint, "pointerdown", before.start.x, before.start.y);
    await pointer(window, "pointermove", 750, 220);
    await pointer(window, "pointerup", 750, 220);
    const moved = (await persist())[0];
    const after = lineWorldEndpoints(moved);
    expect(after.start.x).toBeCloseTo(750, 8);
    expect(after.start.y).toBeCloseTo(220, 8);
    expect(after.end.x).toBeCloseTo(before.end.x, 8);
    expect(after.end.y).toBeCloseTo(before.end.y, 8);
    expect(moved.transform.rotation).toBe(0);
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual([arrow]);
  });

  it("cancels a live draft when presentation starts and cannot commit it from a later pointerup", async () => {
    const rect = rectangle(100, 100);
    await render(blankDeck([rect]));
    await click("Draw ellipse");
    await pointer(canvas(), "pointerdown", 300, 150);
    await pointer(window, "pointermove", 600, 350);
    const editingCanvas = canvas();
    expect(
      editingCanvas.querySelector("[data-drawing-preview]"),
    ).not.toBeNull();
    await click("Present");
    expect(host.querySelector(".presentation-view")).not.toBeNull();
    expect(host.querySelector("[data-drawing-preview]")).toBeNull();
    expect(captures.get(editingCanvas)).toBeUndefined();
    await pointer(window, "pointerup", 600, 350);
    await click("Exit");
    expect(await persist()).toEqual([rect]);
    expect(button("Undo · Ctrl+Z").disabled).toBe(true);
  });

  it("groups Shift-selected objects, moves the group as one unit, duplicates independent groups and undoes deletion", async () => {
    const first = rectangle(100, 100);
    const second = rectangle(360, 250);
    await render(blankDeck([first, second]));
    await click("Smart alignment guides · Alt to bypass");
    await pointer(objectElement(0), "pointerdown", 110, 110, {
      shiftKey: true,
    });
    await pointer(objectElement(1), "pointerdown", 370, 260, {
      shiftKey: true,
    });
    expect(canvas().querySelectorAll(".selection")).toHaveLength(2);
    await click("Group objects · Ctrl+Shift+G");
    const grouped = await persist();
    const groupId = grouped[0].groupId;
    expect(groupId).toBeTruthy();
    expect(grouped[1].groupId).toBe(groupId);
    await drag(0, { x: 110, y: 110 }, { x: 185, y: 165 });
    const moved = await persist();
    expect(
      moved.map((object) => ({ x: object.transform.x, y: object.transform.y })),
    ).toEqual([
      { x: 175, y: 155 },
      { x: 435, y: 305 },
    ]);
    await key("d", { ctrlKey: true });
    const duplicated = await persist();
    expect(duplicated).toHaveLength(4);
    expect(duplicated[2].groupId).toBe(duplicated[3].groupId);
    expect(duplicated[2].groupId).not.toBe(groupId);
    expect(duplicated[2].id).not.toBe(first.id);
    expect(duplicated[2].transform.x).toBe(207);
    expect(duplicated[3].transform.x).toBe(467);
    await key("Delete");
    expect(await persist()).toEqual(moved);
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual(duplicated);
  });

  it("scales all members uniformly from a fixed top-left corner in one undoable gesture", async () => {
    const first = rectangle(100, 100, 100, 80);
    const second = rectangle(300, 200, 160, 100);
    first.groupId = second.groupId = "resize-group";
    const unrelated = rectangle(700, 500);
    await render(blankDeck([first, second, unrelated]));
    await pointer(objectElement(0), "pointerdown", 110, 110);
    await pointer(window, "pointerup", 110, 110);
    const handle = canvas().querySelector('[aria-label="Resize group"]')!;
    expect(handle).not.toBeNull();
    await pointer(handle, "pointerdown", 460, 300);
    await pointer(window, "pointermove", 640, 400);
    expect(await persist()).toEqual([first, second, unrelated]);
    await pointer(window, "pointerup", 640, 400);
    const [scaledFirst, scaledSecond, other] = await persist();
    expect(scaledFirst).toMatchObject({
      groupId: first.groupId,
      transform: { x: 100, y: 100, width: 150, height: 120, rotation: 0 },
    });
    expect(scaledSecond).toMatchObject({
      groupId: second.groupId,
      transform: { x: 400, y: 250, width: 240, height: 150, rotation: 0 },
    });
    expect(other).toEqual(unrelated);
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual([first, second, unrelated]);
    expect(button("Undo · Ctrl+Z").disabled).toBe(true);
  });

  it("rotates all members around the group center and discards a cancelled preview", async () => {
    const first = rectangle(100, 100, 100, 80);
    const second = rectangle(300, 200, 160, 100);
    first.groupId = second.groupId = "rotate-group";
    await render(blankDeck([first, second]));
    await pointer(objectElement(0), "pointerdown", 110, 110);
    await pointer(window, "pointerup", 110, 110);
    const handle = canvas().querySelector('[aria-label="Rotate group"]')!;
    expect(handle).not.toBeNull();
    const x = Number(handle.getAttribute("cx"));
    const y = Number(handle.getAttribute("cy"));
    const end = { x: 280 + 200 - y, y: 200 };
    expect(x).toBe(280);
    expect(y).toBeLessThan(200);

    await pointer(handle, "pointerdown", x, y);
    await pointer(window, "pointermove", end.x, end.y);
    expect(objectElement(0).getAttribute("transform")).toContain("rotate(90 ");
    await pointer(window, "pointercancel", end.x, end.y);
    await pointer(window, "pointerup", end.x, end.y);
    expect(await persist()).toEqual([first, second]);
    expect(objectElement(0).getAttribute("transform")).toContain("rotate(0 ");
    expect(button("Undo · Ctrl+Z").disabled).toBe(true);

    await pointer(handle, "pointerdown", x, y);
    await pointer(window, "pointermove", end.x, end.y);
    await pointer(window, "pointerup", end.x, end.y);
    const [rotatedFirst, rotatedSecond] = await persist();
    expect(rotatedFirst.transform).toMatchObject({
      width: 100,
      height: 80,
      rotation: 90,
    });
    expect(rotatedFirst.transform.x).toBeCloseTo(290);
    expect(rotatedFirst.transform.y).toBeCloseTo(30);
    expect(rotatedSecond.transform).toMatchObject({
      width: 160,
      height: 100,
      rotation: 90,
    });
    expect(rotatedSecond.transform.x).toBeCloseTo(150);
    expect(rotatedSecond.transform.y).toBeCloseTo(250);
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual([first, second]);
  });

  it("shows and applies an alignment guide, while Alt preserves the unsnapped position", async () => {
    const first = rectangle(100, 100, 100, 80);
    const target = rectangle(400, 400, 100, 80);
    await render(blankDeck([first, target]));
    await pointer(objectElement(0), "pointerdown", 110, 110);
    await pointer(window, "pointermove", 307, 141);
    expect(
      canvas().querySelector(
        '[data-guide-kind="alignment"][data-guide-axis="x"]',
      ),
    ).not.toBeNull();
    await pointer(window, "pointerup", 307, 141);
    const snapped = await persist();
    expect(snapped[0].transform.x).toBe(300);
    expect(snapped[0].transform.y).toBe(131);
    await click("Undo · Ctrl+Z");
    await drag(0, { x: 110, y: 110 }, { x: 307, y: 141 }, { altKey: true });
    const bypassed = await persist();
    expect(bypassed[0].transform.x).toBe(297);
    expect(bypassed[0].transform.y).toBe(131);
    expect(canvas().querySelector("[data-alignment-guides]")).toBeNull();
  });

  it("snaps both dimensions while resizing and commits one undoable edit without saving guides", async () => {
    const first = rectangle(100, 100, 140, 80);
    const target = rectangle(700, 500, 300, 150);
    await render(blankDeck([first, target]));
    await pointer(objectElement(0), "pointerdown", 110, 110);
    await pointer(window, "pointerup", 110, 110);
    await pointer(
      canvas().querySelector(".resize-handle")!,
      "pointerdown",
      240,
      180,
    );
    await pointer(window, "pointermove", 398, 248);
    expect(canvas().querySelectorAll('[data-guide-kind="size"]')).toHaveLength(
      4,
    );
    expect(canvas().textContent).toContain("300 px");
    expect(canvas().textContent).toContain("150 px");
    expect((await persist())[0].transform.width).toBe(140);
    await pointer(window, "pointerup", 398, 248);
    const resized = await persist();
    expect(resized[0].transform).toMatchObject({
      x: 100,
      y: 100,
      width: 300,
      height: 150,
    });
    expect(canvas().querySelector("[data-alignment-guides]")).toBeNull();
    expect(JSON.stringify(saved)).not.toContain("guides");
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual([first, target]);
  });

  it.each([
    ["top-left", 400, 300, -40, -25, 360, 275],
    ["top-right", 620, 300, 40, -25, 400, 275],
    ["bottom-left", 400, 450, -40, 25, 360, 300],
  ] as const)(
    "resizes from the %s corner and keeps the opposite corner fixed",
    async (corner, x, y, dx, dy, left, top) => {
      const original = rectangle(400, 300, 220, 150);
      await render(blankDeck([original]));
      await pointer(objectElement(0), "pointerdown", 410, 310);
      await pointer(window, "pointerup", 410, 310);
      const handle = canvas().querySelector(
        `[data-resize-corner="${corner}"]`,
      )!;
      await pointer(handle, "pointerdown", x, y);
      await pointer(window, "pointermove", x + dx, y + dy);
      await pointer(window, "pointerup", x + dx, y + dy);
      expect((await persist())[0].transform).toMatchObject({
        x: left,
        y: top,
        width: 260,
        height: 175,
      });
      await click("Undo · Ctrl+Z");
      expect(await persist()).toEqual([original]);
    },
  );

  it("keeps the opposite world-space corner fixed when resizing a rotated shape", async () => {
    const original = rectangle(200, 120, 160, 100);
    original.transform.rotation = 90;
    await render(blankDeck([original]));
    await pointer(objectElement(0), "pointerdown", 280, 170);
    await pointer(window, "pointerup", 280, 170);
    const handle = canvas().querySelector('[data-resize-corner="top-left"]')!;
    await pointer(handle, "pointerdown", 330, 90);
    await pointer(window, "pointermove", 350, 60);
    await pointer(window, "pointerup", 350, 60);
    const { x, y, width, height, rotation } = (await persist())[0].transform;
    expect(x).toBeCloseTo(195);
    expect(y).toBeCloseTo(95);
    expect(width).toBeCloseTo(190);
    expect(height).toBeCloseTo(120);
    expect(rotation).toBe(90);
  });

  it("snaps a dragged top-left corner without moving the opposite corner", async () => {
    const original = rectangle(400, 300, 220, 150);
    const reference = rectangle(900, 600, 260, 175);
    await render(blankDeck([original, reference]));
    await pointer(objectElement(0), "pointerdown", 410, 310);
    await pointer(window, "pointerup", 410, 310);
    const handle = canvas().querySelector('[data-resize-corner="top-left"]')!;
    await pointer(handle, "pointerdown", 400, 300);
    await pointer(window, "pointermove", 363, 278);
    expect(canvas().querySelectorAll('[data-guide-kind="size"]')).toHaveLength(4);
    await pointer(window, "pointerup", 363, 278);
    const [resized, unchanged] = await persist();
    expect(resized.transform).toMatchObject({
      x: 360,
      y: 275,
      width: 260,
      height: 175,
    });
    expect(unchanged).toEqual(reference);
  });

  it("rotates a single object about its rendered center and undoes the committed edit", async () => {
    const original = rectangle(200, 150, 160, 100);
    await render(blankDeck([original]));
    await pointer(objectElement(0), "pointerdown", 280, 200);
    await pointer(window, "pointerup", 280, 200);
    const handle = canvas().querySelector('[data-rotate-object="true"]')!;
    expect(handle).not.toBeNull();
    const x = Number(handle.getAttribute("cx"));
    const y = Number(handle.getAttribute("cy"));
    expect(x).toBe(280);
    expect(y).toBeLessThan(150);
    const outer = 280 + 200 - y;

    await pointer(handle, "pointerdown", x, y);
    await pointer(window, "pointermove", outer, 200);
    expect(objectElement(0).getAttribute("transform")).toContain("rotate(90 ");
    expect(await persist()).toEqual([original]);
    await pointer(window, "pointercancel", outer, 200);
    expect(objectElement(0).getAttribute("transform")).toContain("rotate(0 ");
    expect(button("Undo · Ctrl+Z").disabled).toBe(true);

    await pointer(handle, "pointerdown", x, y);
    const angle = (24 * Math.PI) / 180;
    const radius = 200 - y;
    const end = {
      x: 280 + radius * Math.sin(angle),
      y: 200 - radius * Math.cos(angle),
    };
    await pointer(window, "pointerup", end.x, end.y, { shiftKey: true });
    expect((await persist())[0].transform).toEqual({
      ...original.transform,
      rotation: 30,
    });
    await click("Undo · Ctrl+Z");
    expect(await persist()).toEqual([original]);
  });

  it("matches photo widths without stretching and allows Alt and the guide toggle to bypass resize snapping", async () => {
    const asset = createDemoDeck().assets[0];
    const photo: FigureObject = {
      ...rectangle(100, 100, 200, 100),
      type: "figure",
      assetId: asset.id,
      alt: "Test photo",
    };
    const target = rectangle(700, 500, 300, 220);
    const deck = blankDeck([photo, target]);
    deck.assets = [asset];
    await render(deck);
    async function resize(options: PointerEventInit = {}) {
      await pointer(objectElement(0), "pointerdown", 110, 110);
      await pointer(window, "pointerup", 110, 110);
      await pointer(
        canvas().querySelector(".resize-handle")!,
        "pointerdown",
        300,
        200,
        options,
      );
      await pointer(window, "pointermove", 398, 600, options);
      await pointer(window, "pointerup", 398, 600, options);
      return (await persist())[0].transform;
    }
    expect(await resize()).toMatchObject({ width: 300, height: 150 });
    await click("Undo · Ctrl+Z");
    expect(await resize({ altKey: true })).toMatchObject({
      width: 298,
      height: 149,
    });
    await click("Undo · Ctrl+Z");
    await click("Smart alignment guides · Alt to bypass");
    expect(await resize()).toMatchObject({ width: 298, height: 149 });
  });

  it("shows two equal gaps between different-width objects and keeps grid snapping in control", async () => {
    const moving = rectangle(350, 250, 200, 80);
    const left = rectangle(100, 100, 100, 80);
    const right = rectangle(600, 100, 140, 80);
    await render(blankDeck([moving, left, right]));
    await pointer(objectElement(0), "pointerdown", 360, 260);
    await pointer(window, "pointermove", 307, 110);
    expect(
      canvas().querySelectorAll('[data-guide-kind="spacing"]'),
    ).toHaveLength(2);
    expect(canvas().textContent?.match(/100 px/g)).toHaveLength(2);
    await pointer(window, "pointerup", 307, 110);
    expect((await persist())[0].transform).toMatchObject({ x: 300, y: 100 });
    await click("Undo · Ctrl+Z");
    await click("Snap to 20 px grid");
    await pointer(objectElement(0), "pointerdown", 360, 260);
    await pointer(window, "pointermove", 307, 110);
    expect(canvas().querySelector("[data-alignment-guides]")).toBeNull();
    await pointer(window, "pointerup", 307, 110);
    expect((await persist())[0].transform).toMatchObject({ x: 300, y: 100 });
  });

  it("keeps a partly locked group atomic across pointer dragging, keyboard movement, duplication and deletion", async () => {
    const first = rectangle(100, 100);
    const second = rectangle(360, 250);
    first.groupId = second.groupId = "locked-group";
    second.locked = true;
    await render(blankDeck([first, second]));
    await drag(0, { x: 110, y: 110 }, { x: 250, y: 300 });
    expect(canvas().querySelectorAll(".selection")).toHaveLength(2);
    await key("ArrowRight");
    await key("d", { ctrlKey: true });
    await key("Delete");
    expect(await persist()).toEqual([first, second]);
    expect(button("Group objects · Ctrl+Shift+G").disabled).toBe(true);
    expect(button("Ungroup objects · Ctrl+Alt+Shift+G").disabled).toBe(true);
  });

  it("uses visible group bounds for guides while translating hidden members with the group", async () => {
    const visible = rectangle(100, 100);
    const hidden = rectangle(500, 100);
    visible.groupId = hidden.groupId = "with-hidden-member";
    hidden.visible = false;
    const target = rectangle(400, 400);
    const ignored = rectangle(297, 250);
    ignored.visible = false;
    await render(blankDeck([visible, hidden, target, ignored]));
    await drag(0, { x: 110, y: 110 }, { x: 307, y: 141 });
    const moved = await persist();
    expect(moved[0].transform).toMatchObject({ x: 300, y: 131 });
    expect(moved[1].transform).toMatchObject({ x: 700, y: 131 });
    expect(moved[2]).toEqual(target);
    expect(moved[3]).toEqual(ignored);
  });
});
