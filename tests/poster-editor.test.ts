// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import { createPosterDeck } from "../src/lib/poster";
import { loadRecovery } from "../src/lib/persistence";
import type { Deck } from "../src/lib/model";
import {
  loadWorkspaceRecovery,
  saveWorkspaceRecovery,
} from "../src/lib/workspace-recovery";

// Keep the real chooser, editor and layout picker. Mock storage so the tests
// can observe the completed document without browser IndexedDB availability.
vi.mock("../src/lib/persistence", async (original) => ({
  ...(await original<typeof import("../src/lib/persistence")>()),
  loadRecovery: vi.fn(),
}));
vi.mock("../src/lib/workspace-recovery", async (original) => ({
  ...(await original<typeof import("../src/lib/workspace-recovery")>()),
  loadWorkspaceRecovery: vi.fn(),
  saveWorkspaceRecovery: vi.fn(),
}));
vi.mock("../src/lib/export", () => ({
  exportDeckPdf: vi.fn(),
  exportSlideSvg: vi.fn(),
}));

describe("poster documents in the editor", () => {
  let host: HTMLDivElement;
  let root: Root;
  let saved: Deck | undefined;

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(navigator, "platform", "get").mockReturnValue("Linux x86_64");
    vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(1600);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(900);
    vi.spyOn(window, "getComputedStyle").mockReturnValue({
      paddingLeft: "0",
      paddingRight: "0",
      paddingTop: "0",
      paddingBottom: "0",
    } as CSSStyleDeclaration);
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
      font: "",
      measureText: (text: string) => ({ width: [...text].length * 10 }),
    } as CanvasRenderingContext2D);
    localStorage.clear();
    vi.mocked(loadRecovery).mockReset().mockReturnValue(null);
    vi.mocked(loadWorkspaceRecovery).mockReset().mockResolvedValue(null);
    vi.mocked(saveWorkspaceRecovery)
      .mockReset()
      .mockImplementation(async (deck) => {
        saved = structuredClone(deck);
        return "localStorage";
      });
    saved = undefined;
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

  async function select(label: string, value: string) {
    const control = host.querySelector<HTMLSelectElement>(
      `select[aria-label="${label}"]`,
    );
    if (!control) throw new Error(`Missing select: ${label}`);
    await act(async () => {
      control.value = value;
      control.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  async function persist() {
    await act(async () => vi.advanceTimersByTimeAsync(710));
    expect(saved).toBeDefined();
    return saved!;
  }

  it("creates an A1 landscape poster and adds another editable column layout at the same size", async () => {
    await act(async () => root.render(createElement(App)));
    await click("Poster");
    await select("Poster size", "A1");
    await select("Poster orientation", "landscape");
    await click("2-column poster");
    await click("Create poster");

    const first = structuredClone(await persist());
    expect(first.documentType).toBe("poster");
    expect(first.poster).toEqual({
      paperSize: "A1",
      orientation: "landscape",
      columns: 2,
    });
    expect(first.slides).toHaveLength(1);
    expect(host.querySelector('[aria-label="Poster canvas"]')).not.toBeNull();
    expect(host.querySelector('[aria-label="Posters"]')).not.toBeNull();
    expect(
      host.querySelector<HTMLElement>(".thumbnail")?.style.aspectRatio,
    ).toBe(`${first.slideSize.width} / ${first.slideSize.height}`);
    expect(host.textContent).toContain("Poster 1 of 1");
    expect(host.textContent).toContain("841 × 594 mm");
    expect(
      host.querySelector('[aria-label="Canvas zoom"]')?.getAttribute("max"),
    ).toBe("600");

    await click("Choose poster layout");
    const layouts = [
      ...host.querySelectorAll<HTMLButtonElement>(
        '[role="dialog"] .template-card',
      ),
    ];
    expect(layouts).toHaveLength(2);
    await act(async () => layouts[1].click());
    const added = await persist();
    expect(added.slides).toHaveLength(2);
    expect(added.slideSize).toEqual(first.slideSize);
    expect(added.slides[0]).toEqual(first.slides[0]);
    expect(
      added.slides[1].objects.some((object) => object.type === "text"),
    ).toBe(true);
    expect(
      new Set(
        added.slides.flatMap((slide) =>
          slide.objects.map((object) => object.id),
        ),
      ).size,
    ).toBe(
      added.slides.reduce((count, slide) => count + slide.objects.length, 0),
    );
    expect(host.textContent).toContain("Poster 2 of 2");
  });

  it("resumes a recovered portrait poster with its physical size, columns and editor mode intact", async () => {
    const recovered = createPosterDeck({
      paperSize: "A0",
      orientation: "portrait",
      columns: 3,
    });
    recovered.title = "Recovered research poster";
    vi.mocked(loadWorkspaceRecovery).mockResolvedValue({
      deck: recovered,
      equationDrafts: [],
      savedAt: "2026-11-16T00:00:00.000Z",
    });
    await act(async () => root.render(createElement(App)));
    await click("Resume previous work");

    expect(
      host.querySelector<HTMLInputElement>('[aria-label="Poster title"]')
        ?.value,
    ).toBe("Recovered research poster");
    expect(host.querySelector('[aria-label="Poster canvas"]')).not.toBeNull();
    expect(host.textContent).toContain("841 × 1189 mm");
    const restored = await persist();
    expect(restored.poster).toEqual(recovered.poster);
    expect(restored.slideSize).toEqual(recovered.slideSize);
    expect(restored.slides).toEqual(recovered.slides);
    expect(
      host.querySelector<HTMLElement>(".thumbnail")?.style.aspectRatio,
    ).toBe(`${recovered.slideSize.width} / ${recovered.slideSize.height}`);
  });
});
