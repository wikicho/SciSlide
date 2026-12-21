// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeChooser } from "../src/components/ThemeChooser";
import type { PosterSettings } from "../src/lib/model";

describe("poster creation chooser", () => {
  let host: HTMLDivElement;
  let root: Root;
  let onChoose: ReturnType<typeof vi.fn>;
  let onChoosePoster: ReturnType<
    typeof vi.fn<(settings: PosterSettings) => void>
  >;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: [...text].length * 10 }),
    } as CanvasRenderingContext2D);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    onChoose = vi.fn();
    onChoosePoster = vi.fn();
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function render(busy = false) {
    await act(async () =>
      root.render(
        createElement(ThemeChooser, {
          onChoose,
          onChoosePoster,
          onOpen: vi.fn(),
          busy,
        }),
      ),
    );
  }

  function button(label: string) {
    const found = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (element) =>
        element.getAttribute("aria-label") === label ||
        element.textContent?.trim() === label,
    );
    if (!found) throw new Error(`Missing button: ${label}`);
    return found;
  }

  async function click(label: string) {
    await act(async () => button(label).click());
  }

  async function choose(label: string, value: string) {
    const select = host.querySelector<HTMLSelectElement>(
      `select[aria-label="${label}"]`,
    );
    if (!select) throw new Error(`Missing select: ${label}`);
    await act(async () => {
      select.value = value;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  it("creates the chosen paper size, orientation and columns while retaining separate presentation choices", async () => {
    await render();
    expect(host.querySelectorAll('[role="radio"]')).toHaveLength(8);
    await click("Minimal White");
    await click("Poster");
    expect(button("Poster").getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelectorAll('[role="radio"]')).toHaveLength(2);
    expect(button("3-column poster").getAttribute("aria-checked")).toBe("true");
    expect(host.textContent).toContain("841 × 1189 mm");

    await choose("Poster size", "A1");
    await choose("Poster orientation", "landscape");
    await click("2-column poster");
    expect(
      host.querySelector('select[aria-label="Poster size"] option:checked')
        ?.textContent,
    ).toContain("841 × 594 mm");
    expect(host.querySelector("footer")?.textContent).toContain("841 × 594 mm");
    const previews = host.querySelectorAll("svg.slide-scene");
    expect(previews).toHaveLength(2);
    const viewBox = previews[0].getAttribute("viewBox")!.split(" ").map(Number);
    expect(viewBox[2]).toBeCloseTo((841 * 96) / 25.4);
    expect(viewBox[3]).toBeCloseTo((594 * 96) / 25.4);

    await click("Presentation");
    expect(button("Minimal White").getAttribute("aria-checked")).toBe("true");
    await click("Create presentation");
    expect(onChoose).toHaveBeenCalledWith("minimal-white");
    expect(onChoosePoster).not.toHaveBeenCalled();

    await click("Poster");
    expect(button("2-column poster").getAttribute("aria-checked")).toBe("true");
    await click("Create poster");
    expect(onChoosePoster).toHaveBeenCalledExactlyOnceWith({
      paperSize: "A1",
      orientation: "landscape",
      columns: 2,
    });
  });

  it("supports keyboard selection with one tab stop in the poster layout group", async () => {
    await render();
    await click("Poster");
    const threeColumns = button("3-column poster");
    threeColumns.focus();
    const key = new KeyboardEvent("keydown", {
      key: "ArrowLeft",
      bubbles: true,
      cancelable: true,
    });
    await act(async () => threeColumns.dispatchEvent(key));
    expect(key.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(button("2-column poster"));
    expect(button("2-column poster").tabIndex).toBe(0);
    expect(button("3-column poster").tabIndex).toBe(-1);

    await act(async () =>
      button("2-column poster").dispatchEvent(
        new KeyboardEvent("keydown", { key: "End", bubbles: true }),
      ),
    );
    expect(document.activeElement).toBe(button("3-column poster"));
    await click("Create poster");
    expect(onChoosePoster).toHaveBeenCalledWith({
      paperSize: "A0",
      orientation: "portrait",
      columns: 3,
    });
  });

  it("disables poster settings and creation during document switching", async () => {
    await render();
    await click("Poster");
    await click("2-column poster");
    await render(true);
    expect(button("Opening poster…").disabled).toBe(true);
    expect(button("Poster").disabled).toBe(true);
    for (const select of host.querySelectorAll("select"))
      expect(select.disabled).toBe(true);
    await click("2-column poster");
    expect(onChoosePoster).not.toHaveBeenCalled();
    await render(false);
    expect(document.activeElement).toBe(button("2-column poster"));
  });
});
