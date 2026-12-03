// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DiagramDialog } from "../src/components/DiagramDialog";

describe("diagram layout editor", () => {
  let host: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  async function pointer(
    target: HTMLElement,
    type: string,
    clientX: number,
    clientY: number,
  ) {
    const event = new MouseEvent(type, {
      bubbles: true,
      cancelable: true,
      clientX,
      clientY,
    });
    Object.defineProperty(event, "pointerId", { value: 5 });
    await act(async () => target.dispatchEvent(event));
  }

  it("updates the live image and stored coordinates on drag, moves with arrows, and resets on reorder", async () => {
    const onApply = vi.fn();
    await act(async () =>
      root.render(createElement(DiagramDialog, { onApply, onClose: vi.fn() })),
    );
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Diagram layout"]',
    )!;
    canvas.getBoundingClientRect = () => new DOMRect(0, 0, 450, 270);
    const node = host.querySelector<HTMLButtonElement>(
      '[aria-label="Move node 1 on canvas"]',
    )!;
    const image = canvas.querySelector<HTMLImageElement>("img")!;
    const initial = image.src;
    await pointer(node, "pointerdown", 100, 130);
    await pointer(node, "pointermove", 150, 110);
    expect(image.src).not.toBe(initial);
    await pointer(node, "pointercancel", 150, 110);
    expect(image.src).toBe(initial);
    await pointer(node, "pointerdown", 100, 130);
    await pointer(node, "pointermove", 150, 110);
    await pointer(node, "pointerup", 150, 110);
    await act(async () =>
      node.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "ArrowRight",
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    const submit = host.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    )!;
    await act(async () => submit.click());
    expect(onApply.mock.calls[0][0].positions[0]).toEqual({ x: 222, y: 181 });
    const reorder = host.querySelector<HTMLButtonElement>(
      '[aria-label="Move node 2 up"]',
    )!;
    await act(async () => reorder.click());
    expect(
      host.querySelector<HTMLInputElement>('[aria-label="Node 1 label"]')
        ?.value,
    ).toBe("Step 2");
    expect(
      host.querySelector<HTMLInputElement>('[aria-label="Node 2 label"]')
        ?.value,
    ).toBe("Step 1");
    await act(async () => submit.click());
    expect(onApply.mock.calls[1][0].positions).toBeUndefined();
  });
});
