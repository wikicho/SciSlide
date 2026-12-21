// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "../src/App";
import type {
  DesktopApi,
  DesktopCommand,
  TexCapabilities,
  TexRequest,
  TexResult,
} from "../src/lib/desktop";
import { shapeFromDrag } from "../src/lib/drawing";
import { exportDeckPdf, exportSlideSvg } from "../src/lib/export";
import { exportDeckPptx } from "../src/lib/export-pptx";
import { createBlankSlide, createDemoDeck } from "../src/lib/model";
import type { Deck } from "../src/lib/model";
import type { PresenterMessage } from "../src/lib/presenter";
import {
  buildDeckArchive,
  downloadBlob,
  loadRecovery,
  readDeckArchive,
} from "../src/lib/persistence";
import {
  loadWorkspaceRecovery,
  saveWorkspaceRecovery,
} from "../src/lib/workspace-recovery";

// Exercise the real App keyboard routing, selection, history and help dialog.
// Replace only persistence/export boundaries and unavailable canvas APIs.
const nativeBridge = vi.hoisted(() => ({
  api: undefined as DesktopApi | undefined,
  command: undefined as ((command: DesktopCommand) => void) | undefined,
  document: undefined as (() => void) | undefined,
}));
vi.mock("../src/lib/desktop", async (original) => ({
  ...(await original<typeof import("../src/lib/desktop")>()),
  get desktop() {
    return nativeBridge.api;
  },
}));
vi.mock("../src/lib/persistence", async (original) => ({
  ...(await original<typeof import("../src/lib/persistence")>()),
  loadRecovery: vi.fn(),
  buildDeckArchive: vi.fn(),
  downloadBlob: vi.fn(),
  readDeckArchive: vi.fn(),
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
vi.mock("../src/lib/export-pptx", () => ({
  exportDeckPptx: vi.fn(),
}));

function existingDeck(): Deck {
  const shape = {
    ...shapeFromDrag("rect", { x: 100, y: 150 }, { x: 300, y: 250 }),
    name: "Research panel",
  };
  return {
    ...createDemoDeck(),
    title: "Keyboard integration",
    slides: [
      {
        ...createBlankSlide(),
        title: "First slide",
        objects: [shape],
        notes: "Preserve native text commands",
      },
    ],
    assets: [],
    pageNumbers: undefined,
  };
}

const compiledEquation: TexResult = {
  svg: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 80"><path d="M0 0H160V80" /></svg>',
  width: 160,
  height: 80,
  fingerprint: "compiled-equation",
  profile: {
    engine: "latex",
    engineVersion: "test",
    converterVersion: "test",
    dependencies: [],
  },
  warnings: [],
};

describe("OS-specific keyboard commands in the editor", () => {
  let host: HTMLDivElement;
  let root: Root;
  let saved: Deck | undefined;
  let deck: Deck;

  beforeEach(() => {
    nativeBridge.api = undefined;
    nativeBridge.command = undefined;
    nativeBridge.document = undefined;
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
    deck = existingDeck();
    vi.mocked(loadRecovery).mockReset().mockReturnValue(deck);
    vi.mocked(loadWorkspaceRecovery).mockReset().mockResolvedValue(null);
    vi.mocked(saveWorkspaceRecovery)
      .mockReset()
      .mockImplementation(async (value) => {
        saved = structuredClone(value);
        return "localStorage";
      });
    vi.mocked(buildDeckArchive)
      .mockReset()
      .mockResolvedValue(new Blob(["deck archive"]));
    vi.mocked(downloadBlob).mockReset();
    vi.mocked(readDeckArchive).mockReset();
    vi.mocked(exportDeckPdf)
      .mockReset()
      .mockResolvedValue(new Blob(["PDF"], { type: "application/pdf" }));
    vi.mocked(exportSlideSvg)
      .mockReset()
      .mockResolvedValue(new Blob(["SVG"], { type: "image/svg+xml" }));
    const powerpoint = new Blob([new Uint8Array([0x50, 0x4b, 3, 4])], {
      type: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    });
    Object.defineProperty(powerpoint, "arrayBuffer", {
      value: async () => new Uint8Array([0x50, 0x4b, 3, 4]).buffer,
    });
    vi.mocked(exportDeckPptx).mockReset().mockResolvedValue(powerpoint);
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
        element.textContent?.trim() === label ||
        element.getAttribute("aria-label")?.startsWith(`${label} · `),
    );
    if (!found) throw new Error(`Missing button: ${label}`);
    return found;
  }

  async function click(label: string) {
    await act(async () => button(label).click());
  }

  async function render(platform: string, resume = true) {
    vi.spyOn(navigator, "platform", "get").mockReturnValue(platform);
    await act(async () => root.render(createElement(App)));
    if (resume) {
      await click("Resume previous work");
      await persist();
    }
  }

  async function persist() {
    await act(async () => vi.advanceTimersByTimeAsync(710));
    return saved!;
  }

  async function key(
    value: string,
    options: KeyboardEventInit = {},
    target: EventTarget = window,
  ) {
    const event = new KeyboardEvent("keydown", {
      key: value,
      bubbles: true,
      cancelable: true,
      ...options,
    });
    await act(async () => target.dispatchEvent(event));
    return event;
  }

  function enableDesktop(platform = "darwin") {
    let clipboardContent = { text: "", html: "" };
    const bridge = {
      writeClipboard: vi.fn(async (value: { text: string; html: string }) => {
        clipboardContent = value;
      }),
      readClipboard: vi.fn(async () => clipboardContent),
      platform,
      setCommandAvailability: vi.fn().mockResolvedValue(undefined),
      detectTex: vi.fn<() => Promise<TexCapabilities>>().mockResolvedValue({
        available: false,
        engines: [],
        sandbox: { available: false },
      }),
      compileTex: vi
        .fn<(request: TexRequest) => Promise<TexResult>>()
        .mockResolvedValue(compiledEquation),
      cancelCompile: vi.fn().mockResolvedValue(undefined),
      openDocument: vi.fn().mockResolvedValue(null),
      takeOpenDocument: vi.fn().mockResolvedValue(null),
      acceptOpenDocument: vi.fn().mockResolvedValue(undefined),
      clearDocument: vi.fn().mockResolvedValue(undefined),
      chooseTexDirectory: vi
        .fn<() => Promise<TexCapabilities | null>>()
        .mockResolvedValue(null),
      onOpenDocument: (callback: () => void) => {
        nativeBridge.document = callback;
        return () => {
          nativeBridge.document = undefined;
        };
      },
      saveDocument: vi.fn().mockResolvedValue(null),
      saveExport: vi.fn().mockResolvedValue(null),
      onCommand: (callback: (command: DesktopCommand) => void) => {
        nativeBridge.command = callback;
        return () => {
          nativeBridge.command = undefined;
        };
      },
    };
    nativeBridge.api = bridge as unknown as DesktopApi;
    return bridge;
  }

  function enableLocalLatex() {
    const bridge = enableDesktop("linux");
    bridge.detectTex.mockResolvedValue({
      available: true,
      engines: [{ id: "latex", label: "LaTeX", version: "test" }],
      sandbox: { available: true },
    });
    return bridge;
  }

  it("opens a launch document after recovery and explicit discard of the recovered work", async () => {
    const bridge = enableDesktop("linux");
    const loaded = { ...existingDeck(), title: "Opened from the file manager" };
    let finishRecovery!: (value: null) => void;
    vi.mocked(loadWorkspaceRecovery).mockReturnValue(
      new Promise((resolve) => {
        finishRecovery = resolve;
      }),
    );
    bridge.takeOpenDocument.mockResolvedValueOnce({
      bytes: new Uint8Array([0x50, 0x4b]),
      name: "Research.scislide",
      path: "/tmp/Research.scislide",
    });
    vi.mocked(readDeckArchive).mockResolvedValue(loaded);
    await render("Linux x86_64", false);
    expect(bridge.takeOpenDocument).not.toHaveBeenCalled();
    await act(async () => finishRecovery(null));
    expect(vi.mocked(readDeckArchive)).toHaveBeenCalledOnce();
    expect(bridge.openDocument).not.toHaveBeenCalled();
    expect(bridge.acceptOpenDocument).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alertdialog"]')).toBeTruthy();
    await click("Discard changes");
    expect(bridge.acceptOpenDocument).toHaveBeenCalledExactlyOnceWith(
      "/tmp/Research.scislide",
    );
    expect(host.querySelector(".theme-chooser")).toBeNull();
    expect(
      host.querySelector<HTMLInputElement>('[aria-label="Presentation title"]')
        ?.value,
    ).toBe(loaded.title);
    expect(host.textContent).toContain("Research.scislide");
    expect(await persist()).toEqual(loaded);
  });

  it("opens file-manager notifications while running and continues after an invalid archive", async () => {
    const bridge = enableDesktop("darwin");
    await render("MacIntel");
    const loaded = { ...existingDeck(), title: "Finder document" };
    bridge.takeOpenDocument
      .mockResolvedValueOnce({
        bytes: new Uint8Array([0x50, 0x4b]),
        name: "Broken.scislide",
        path: "/tmp/Broken.scislide",
      })
      .mockResolvedValueOnce({
        bytes: new Uint8Array([0x50, 0x4b]),
        name: "Valid.scislide",
        path: "/tmp/Valid.scislide",
      });
    vi.mocked(readDeckArchive)
      .mockRejectedValueOnce(new Error("Invalid archive"))
      .mockResolvedValueOnce(loaded);
    await act(async () => nativeBridge.document?.());
    expect(bridge.clearDocument).not.toHaveBeenCalled();
    expect(vi.mocked(readDeckArchive)).toHaveBeenCalledTimes(2);
    expect(bridge.openDocument).not.toHaveBeenCalled();
    expect(bridge.acceptOpenDocument).not.toHaveBeenCalled();
    await click("Discard changes");
    expect(bridge.acceptOpenDocument).toHaveBeenCalledExactlyOnceWith(
      "/tmp/Valid.scislide",
    );
    expect(host.textContent).toContain("Valid.scislide");
    expect(await persist()).toEqual(loaded);
  });

  it("blocks saving while an external document is still being read", async () => {
    const bridge = enableDesktop("linux");
    await render("Linux x86_64");
    let finishRead!: (value: { bytes: Uint8Array; name: string }) => void;
    bridge.takeOpenDocument.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishRead = resolve;
        }),
    );
    const loaded = { ...existingDeck(), title: "Read from disk" };
    vi.mocked(readDeckArchive).mockResolvedValue(loaded);
    await act(async () => nativeBridge.document?.());
    expect(button("Save .scislide").matches(":disabled")).toBe(true);
    expect(button("Save").disabled).toBe(true);
    await command("save");
    expect(bridge.saveDocument).not.toHaveBeenCalled();
    await act(async () =>
      finishRead({
        bytes: new Uint8Array([0x50, 0x4b]),
        name: "Read.scislide",
      }),
    );
    expect(host.querySelector('[role="alertdialog"]')).toBeTruthy();
    await click("Discard changes");
    expect(button("Save .scislide").matches(":disabled")).toBe(false);
    expect(button("Save").disabled).toBe(false);
    expect(await persist()).toEqual(loaded);
  });

  it("retains a file-manager request while a dialog is open", async () => {
    const bridge = enableDesktop("linux");
    await render("Linux x86_64");
    await command("showShortcuts");
    const calls = bridge.takeOpenDocument.mock.calls.length;
    const loaded = { ...existingDeck(), title: "Queued behind the dialog" };
    bridge.takeOpenDocument.mockResolvedValueOnce({
      bytes: new Uint8Array([0x50, 0x4b]),
      name: "Queued.scislide",
    });
    vi.mocked(readDeckArchive).mockResolvedValue(loaded);
    await act(async () => nativeBridge.document?.());
    expect(bridge.takeOpenDocument).toHaveBeenCalledTimes(calls);
    await act(() => vi.dynamicImportSettled());
    await click("Close keyboard shortcuts");
    expect(host.querySelector('[role="alertdialog"]')).toBeTruthy();
    await click("Discard changes");
    expect(host.textContent).toContain("Queued.scislide");
    expect(await persist()).toEqual(loaded);
  });

  it("refreshes the detected Ubuntu TeX path after choosing a custom folder", async () => {
    const bridge = enableDesktop("linux");
    addEquation();
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    bridge.chooseTexDirectory.mockResolvedValue({
      available: true,
      engines: [{ id: "latex", label: "LaTeX", version: "custom" }],
      sandbox: { available: true },
      paths: { latex: "/opt/custom tex/bin/latex" },
    });
    await click("Choose TeX folder…");
    expect(host.textContent).toContain("/opt/custom tex/bin/latex");
    expect(button("Compile with LaTeX").disabled).toBe(false);
    await click("Check again");
    expect(bridge.detectTex).toHaveBeenCalledTimes(2);
  });

  function addEquation(renderer: "mathjax" | "local-latex" = "local-latex") {
    const equation = structuredClone(
      createDemoDeck().slides[0].objects.find(
        (object) => object.type === "equation",
      )!,
    );
    if (equation.type !== "equation")
      throw new Error("Expected equation fixture");
    equation.name = "Local equation";
    equation.renderer = renderer;
    equation.latex = String.raw`\chi = 1`;
    equation.localTex = {
      engine: "latex",
      preamble: String.raw`\usepackage{amsmath,amsfonts,amssymb}`,
    };
    deck.slides[0].objects.push(equation);
    return equation;
  }

  function equationField(label = "LaTeX source") {
    const field = host.querySelector<HTMLTextAreaElement>(
      `textarea[aria-label="${label}"]`,
    );
    if (!field) throw new Error(`Missing equation field: ${label}`);
    return field;
  }

  async function changeField(
    field: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement,
    value: string,
  ) {
    await act(async () => {
      Object.getOwnPropertyDescriptor(
        Object.getPrototypeOf(field),
        "value",
      )!.set!.call(field, value);
      field.dispatchEvent(
        new Event(field instanceof HTMLSelectElement ? "change" : "input", {
          bubbles: true,
        }),
      );
    });
  }

  async function command(value: DesktopCommand) {
    expect(nativeBridge.command).toBeTypeOf("function");
    await act(async () => nativeBridge.command!(value));
  }

  it("uses Command on macOS and leaves Control commands alone", async () => {
    await render("MacIntel");
    expect(button("Undo").getAttribute("aria-label")).toBe("Undo · ⌘+Z");
    await click("Select Research panel");
    expect((await key("d", { ctrlKey: true })).defaultPrevented).toBe(false);
    expect(await persist()).toEqual(deck);
    expect((await key("d", { metaKey: true })).defaultPrevented).toBe(true);
    expect((await persist()).slides[0].objects).toHaveLength(2);
    expect((await key("z", { ctrlKey: true })).defaultPrevented).toBe(false);
    expect((await persist()).slides[0].objects).toHaveLength(2);
    await key("z", { metaKey: true });
    expect(await persist()).toEqual(deck);
    await key("Z", { metaKey: true, shiftKey: true });
    expect((await persist()).slides[0].objects).toHaveLength(2);
  });

  it.each([
    ["Win32", "y", false, "Ctrl+Y"],
    ["Linux x86_64", "y", false, "Ctrl+Y"],
  ] as const)(
    "uses the %s redo convention through real history",
    async (platform, redoKey, shiftKey, label) => {
      await render(platform);
      expect(button("Redo").getAttribute("aria-label")).toBe(`Redo · ${label}`);
      await click("Select Research panel");
      expect((await key("d", { metaKey: true })).defaultPrevented).toBe(false);
      expect(await persist()).toEqual(deck);
      await key("d", { ctrlKey: true });
      const changed = await persist();
      expect(changed.slides[0].objects).toHaveLength(2);
      await key("z", { ctrlKey: true });
      expect(await persist()).toEqual(deck);
      expect(
        (await key(redoKey, { ctrlKey: true, shiftKey })).defaultPrevented,
      ).toBe(true);
      expect(await persist()).toEqual(changed);
      await key("z", { ctrlKey: true });
      await key("Z", { ctrlKey: true, shiftKey: true });
      expect(await persist()).toEqual(changed);
    },
  );

  it("opens shortcut help at startup and keeps preview tabs separate from active bindings", async () => {
    await render("Linux x86_64", false);
    expect(
      (await key("?", { ctrlKey: true, shiftKey: true, code: "Slash" }))
        .defaultPrevented,
    ).toBe(true);
    await act(() => vi.dynamicImportSettled());
    const dialog = host.querySelector<HTMLElement>('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    expect(
      dialog.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toContain("Ubuntu / Linux");
    await click("macOS");
    expect(
      dialog.querySelector('[role="tab"][aria-selected="true"]')?.textContent,
    ).toBe("macOS");
    expect(dialog.textContent).toContain("⌘+S");
    expect(saveWorkspaceRecovery).not.toHaveBeenCalled();
    await click("Close keyboard shortcuts");
    await click("Resume previous work");
    await persist();
    expect(button("Undo").getAttribute("aria-label")).toBe("Undo · Ctrl+Z");
    await click("Select Research panel");
    expect((await key("d", { metaKey: true })).defaultPrevented).toBe(false);
    expect(await persist()).toEqual(deck);
    await key("d", { ctrlKey: true });
    expect((await persist()).slides[0].objects).toHaveLength(2);
  });

  it.each([
    ["MacIntel", "metaKey"],
    ["Win32", "ctrlKey"],
    ["Linux x86_64", "ctrlKey"],
  ] as const)(
    "routes PDF and SVG export on %s without invoking Save",
    async (platform, modifier) => {
      await render(platform);
      expect(
        (
          await key("p", {
            [modifier]: true,
            altKey: true,
            shiftKey: platform === "MacIntel",
            code: "KeyP",
          })
        ).defaultPrevented,
      ).toBe(true);
      expect(exportDeckPdf).toHaveBeenCalledExactlyOnceWith(deck);
      expect(exportSlideSvg).not.toHaveBeenCalled();
      expect(buildDeckArchive).not.toHaveBeenCalled();
      expect(downloadBlob).toHaveBeenLastCalledWith(
        expect.any(Blob),
        "Keyboard integration.pdf",
      );
      expect(
        (
          await key(platform === "MacIntel" ? "ß" : "s", {
            [modifier]: true,
            altKey: true,
            code: "KeyS",
          })
        ).defaultPrevented,
      ).toBe(true);
      expect(exportSlideSvg).toHaveBeenCalledExactlyOnceWith(
        deck,
        deck.slides[0],
      );
      expect(buildDeckArchive).not.toHaveBeenCalled();
      expect(downloadBlob).toHaveBeenLastCalledWith(
        expect.any(Blob),
        "Keyboard integration-1.svg",
      );
      await key("s", { [modifier]: true });
      expect(buildDeckArchive).toHaveBeenCalledExactlyOnceWith(deck);
    },
  );

  it("downloads every slide as PowerPoint and captures pending inline text", async () => {
    deck.slides.push({ ...createBlankSlide(), title: "Second slide" });
    await render("Linux x86_64");
    await click("Text");
    const editor = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Edit text on slide"]',
    )!;
    await changeField(editor, "Pending scientific text 한글");
    await click("Export");
    await click("PowerPoint (.pptx)All slides · editable text and shapes");
    expect(exportDeckPptx).toHaveBeenCalledOnce();
    const snapshot = vi.mocked(exportDeckPptx).mock.calls[0][0];
    expect(snapshot.slides).toHaveLength(2);
    expect(snapshot.slides[0].objects.at(-1)).toMatchObject({
      type: "text",
      text: "Pending scientific text 한글",
    });
    expect(host.querySelector(".inline-text-editor")).toBeNull();
    expect(host.querySelector(".dropdown:not([hidden])")).toBeNull();
    expect(downloadBlob).toHaveBeenCalledExactlyOnceWith(
      expect.any(Blob),
      "Keyboard integration.pptx",
    );
    expect(host.textContent).toContain("PPTX download started.");
    expect(buildDeckArchive).not.toHaveBeenCalled();
    expect(exportDeckPdf).not.toHaveBeenCalled();
    expect(exportSlideSvg).not.toHaveBeenCalled();
  });

  it.each([true, false])(
    "saves PowerPoint through the native dialog and reports success only after writing (saved: %s)",
    async (saved) => {
      const bridge = enableDesktop();
      let finish!: (result: { path: string; name: string } | null) => void;
      bridge.saveExport.mockImplementationOnce(
        () => new Promise((resolve) => (finish = resolve)),
      );
      await render("MacIntel");
      await command("exportPptx");
      expect(exportDeckPptx).toHaveBeenCalledExactlyOnceWith(deck);
      expect(bridge.saveExport).toHaveBeenCalledExactlyOnceWith({
        bytes: new Uint8Array([0x50, 0x4b, 3, 4]),
        suggestedName: "Keyboard integration.pptx",
        kind: "pptx",
      });
      expect(button("Export").disabled).toBe(true);
      expect(host.textContent).not.toContain("PPTX file saved.");
      await act(async () =>
        finish(saved ? { path: "/tmp/deck.pptx", name: "deck.pptx" } : null),
      );
      expect(host.textContent?.includes("PPTX file saved.")).toBe(
        saved,
      );
      expect(button("Export").disabled).toBe(false);
      expect(downloadBlob).not.toHaveBeenCalled();
      expect(await persist()).toEqual(deck);
    },
  );

  it("blocks duplicate PowerPoint work and restores export after a failure", async () => {
    const bridge = enableDesktop();
    let reject!: (error: Error) => void;
    vi.mocked(exportDeckPptx).mockImplementationOnce(
      () => new Promise((_resolve, rejectExport) => (reject = rejectExport)),
    );
    await render("MacIntel");
    await command("exportPptx");
    expect(host.textContent).toContain("Preparing PowerPoint");
    expect(bridge.setCommandAvailability.mock.calls.at(-1)?.[0]).toMatchObject({
      exportPptx: false,
      exportPdf: false,
      save: false,
    });
    await command("exportPptx");
    expect(exportDeckPptx).toHaveBeenCalledOnce();
    await act(async () => reject(new Error("Slide 1: missing figure")));
    expect(host.textContent).toContain("Slide 1: missing figure");
    expect(bridge.saveExport).not.toHaveBeenCalled();
    expect(button("Export").disabled).toBe(false);
    expect(bridge.setCommandAvailability.mock.calls.at(-1)?.[0]).toMatchObject({
      exportPptx: true,
      exportPdf: true,
    });
  });

  it("duplicates the current slide when nothing is selected, with one undo step", async () => {
    await render("Linux x86_64");
    await key("d", { ctrlKey: true });
    const changed = await persist();
    expect(changed.slides).toHaveLength(2);
    expect(changed.slides[1].id).not.toBe(deck.slides[0].id);
    expect(changed.slides[1].objects[0].id).not.toBe(
      deck.slides[0].objects[0].id,
    );
    expect(changed.slides[1].objects[0].transform).toEqual(
      deck.slides[0].objects[0].transform,
    );
    await key("z", { ctrlKey: true });
    expect(await persist()).toEqual(deck);
  });

  it("keeps canvas commands active from focused layer buttons, checkboxes and color controls", async () => {
    await render("Linux x86_64");
    const layer = button("Select Research panel");
    await click("Select Research panel");
    await act(async () => layer.focus());
    expect(
      (await key("d", { ctrlKey: true }, document.activeElement!))
        .defaultPrevented,
    ).toBe(true);
    expect((await persist()).slides[0].objects).toHaveLength(2);
    const checkbox = host.querySelector<HTMLInputElement>(
      'input[aria-label="No shape fill"]',
    )!;
    await act(async () => checkbox.focus());
    const contents = new Map<string, string>();
    const data = {
      files: [],
      setData: (type: string, value: string) => contents.set(type, value),
      getData: (type: string) => contents.get(type) ?? "",
    };
    for (const [keyName, type] of [
      ["c", "copy"],
      ["v", "paste"],
    ]) {
      expect(
        (await key(keyName, { ctrlKey: true }, document.activeElement!))
          .defaultPrevented,
      ).toBe(false);
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: data });
      await act(async () => document.activeElement!.dispatchEvent(event));
      expect(event.defaultPrevented).toBe(true);
    }
    expect((await persist()).slides[0].objects).toHaveLength(3);
    await key("z", { ctrlKey: true }, document.activeElement!);
    await key("z", { ctrlKey: true }, document.activeElement!);
    expect(await persist()).toEqual(deck);
    const zoom = host.querySelector<HTMLInputElement>(
      'input[aria-label="Canvas zoom"]',
    )!;
    await act(async () => zoom.focus());
    expect(
      (await key("ArrowRight", {}, document.activeElement!)).defaultPrevented,
    ).toBe(false);
    expect(await persist()).toEqual(deck);
    await click("Text");
    const text = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Edit text on slide"]',
    )!;
    await key("Enter", { ctrlKey: true }, text);
    const color = host.querySelector<HTMLInputElement>(
      'input[aria-label="Text color"]',
    )!;
    await act(async () => color.focus());
    expect(
      (await key("Enter", {}, document.activeElement!)).defaultPrevented,
    ).toBe(false);
    expect(
      host.querySelector('textarea[aria-label="Edit text on slide"]'),
    ).toBeNull();
    await act(async () => color.blur());
    expect(
      (await key("Enter", {}, document.activeElement!)).defaultPrevented,
    ).toBe(true);
    expect(
      host.querySelector('textarea[aria-label="Edit text on slide"]'),
    ).toBe(document.activeElement);
  });

  it("preserves native text editing commands while allowing Save from a focused text field", async () => {
    await render("MacIntel");
    await click("Select Research panel");
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await act(async () => notes.focus());
    for (const value of ["a", "c", "x", "v", "z", "d", "g"]) {
      expect(
        (await key(value, { metaKey: true }, notes)).defaultPrevented,
      ).toBe(false);
    }
    expect(await persist()).toEqual(deck);
    expect((await key("s", { metaKey: true }, notes)).defaultPrevented).toBe(
      true,
    );
    expect(buildDeckArchive).toHaveBeenCalledExactlyOnceWith(deck);
  });

  it("routes native menu commands to focused text or real object history", async () => {
    const executeTextCommand = vi.fn(() => true);
    const previousExecCommand = Object.getOwnPropertyDescriptor(
      document,
      "execCommand",
    );
    Object.defineProperty(document, "execCommand", {
      configurable: true,
      value: executeTextCommand,
    });
    enableDesktop();
    try {
      // Electron's host platform takes priority over the browser metadata.
      await render("Linux x86_64");
      expect(button("Undo").getAttribute("aria-label")).toBe("Undo · ⌘+Z");
      await click("Select Research panel");
      const notes = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Speaker notes"]',
      )!;
      await act(async () => notes.focus());
      await command("copy");
      await command("undo");
      await command("duplicate");
      await command("present");
      expect(executeTextCommand.mock.calls).toEqual([["copy"], ["undo"]]);
      expect(await persist()).toEqual(deck);
      expect(host.querySelector(".presentation-view")).toBeNull();
      await act(async () => notes.blur());
      await command("duplicate");
      expect((await persist()).slides[0].objects).toHaveLength(2);
      await command("undo");
      expect(await persist()).toEqual(deck);
      expect(executeTextCommand).toHaveBeenCalledTimes(2);
      await click("Text");
      const text = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Edit text on slide"]',
      )!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(
          HTMLTextAreaElement.prototype,
          "value",
        )!.set!.call(text, "Native menu applies pending text 한글");
        text.dispatchEvent(new Event("input", { bubbles: true }));
      });
      expect(document.activeElement).toBe(text);
      await command("present");
      expect(
        host.querySelector('textarea[aria-label="Edit text on slide"]'),
      ).toBeNull();
      expect(host.querySelector(".presentation-view")).toBeNull();
      expect((await persist()).slides[0].objects[1]).toMatchObject({
        type: "text",
        text: "Native menu applies pending text 한글",
      });
    } finally {
      if (previousExecCommand)
        Object.defineProperty(document, "execCommand", previousExecCommand);
      else Reflect.deleteProperty(document, "execCommand");
    }
  });

  it("saves a portable file from the header without opening the File menu", async () => {
    await render("Linux x86_64");
    expect(
      host.querySelector(".header-actions")?.contains(button("Save")),
    ).toBe(true);
    await click("Save");
    expect(buildDeckArchive).toHaveBeenCalledExactlyOnceWith(deck);
    expect(downloadBlob).toHaveBeenCalledExactlyOnceWith(
      expect.any(Blob),
      "Keyboard integration.scislide",
    );
    expect(
      host.querySelector('[aria-label="Document save status"]')?.textContent,
    ).toBe("Downloaded .scislide");
  });

  it("separates downloaded files from local recovery and marks later edits as unsaved", async () => {
    await render("Linux x86_64");
    const status = () =>
      host.querySelector('[aria-label="Document save status"]')?.textContent;
    expect(status()).toBe("Unsaved changes");
    await key("s", { ctrlKey: true });
    expect(downloadBlob).toHaveBeenCalledOnce();
    expect(status()).toBe("Downloaded .scislide");
    await click("Toggle speaker notes");
    await changeField(
      host.querySelector<HTMLTextAreaElement>('[aria-label="Speaker notes"]')!,
      "An edit after download",
    );
    expect(status()).toBe("Unsaved changes");
  });

  it("recognizes an undo back to the saved file without confusing it with recovery", async () => {
    const bridge = enableDesktop();
    const archive = new Blob(["archive"]);
    Object.defineProperty(archive, "arrayBuffer", {
      value: async () => new Uint8Array([1]).buffer,
    });
    vi.mocked(buildDeckArchive).mockResolvedValue(archive);
    bridge.saveDocument.mockResolvedValue({ name: "Saved.scislide" });
    await render("MacIntel");
    await command("save");
    const status = () =>
      host.querySelector('[aria-label="Document save status"]')?.textContent;
    expect(status()).toBe("Saved to file");
    await click("Toggle speaker notes");
    await changeField(
      host.querySelector<HTMLTextAreaElement>('[aria-label="Speaker notes"]')!,
      "An edit after save",
    );
    expect(status()).toBe("Unsaved changes");
    await key("z", { metaKey: true });
    expect(await persist()).toEqual(deck);
    expect(status()).toBe("Saved to file");
  });

  it("keeps changes made during file packaging marked as unsaved", async () => {
    const bridge = enableDesktop();
    let finish!: (archive: Blob) => void;
    vi.mocked(buildDeckArchive).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    bridge.saveDocument.mockResolvedValue({ name: "Saved.scislide" });
    await render("MacIntel");
    await click("Toggle speaker notes");
    await command("save");
    await changeField(
      host.querySelector<HTMLTextAreaElement>('[aria-label="Speaker notes"]')!,
      "Edited while saving",
    );
    const archive = new Blob(["archive"]);
    Object.defineProperty(archive, "arrayBuffer", {
      value: async () => new Uint8Array([1]).buffer,
    });
    await act(async () => finish(archive));
    expect(
      host.querySelector('[aria-label="Document save status"]')?.textContent,
    ).toBe("Unsaved changes");
    expect((await persist()).slides[0].notes).toBe("Edited while saving");
  });

  it("routes native New, Open and Save As without replacing a deck on cancellation", async () => {
    const bridge = enableDesktop();
    const archive = new Blob(["native archive"]);
    Object.defineProperty(archive, "arrayBuffer", {
      value: async () => new Uint8Array([1, 2, 3]).buffer,
    });
    vi.mocked(buildDeckArchive).mockResolvedValue(archive);
    await render("Win32");
    await command("new");
    expect(host.textContent).toContain("Choose your theme.");
    await click("Cancel");
    expect(await persist()).toEqual(deck);
    await command("open");
    expect(bridge.openDocument).toHaveBeenCalledTimes(1);
    expect(await persist()).toEqual(deck);
    await command("saveAs");
    expect(bridge.saveDocument).toHaveBeenCalledExactlyOnceWith({
      bytes: new Uint8Array([1, 2, 3]),
      suggestedName: "Keyboard integration.scislide",
      saveAs: true,
    });
    expect(downloadBlob).not.toHaveBeenCalled();
    expect(await persist()).toEqual(deck);
  });

  it("uses Keynote Play without exporting PDF, keeps the legacy alias and exits with Q", async () => {
    await render("MacIntel");
    await key("π", { metaKey: true, altKey: true, code: "KeyP" });
    expect(host.querySelector(".presentation-view")).toBeTruthy();
    expect(exportDeckPdf).not.toHaveBeenCalled();
    await key("q");
    expect(host.querySelector(".presentation-view")).toBeNull();
    await key("Enter", { metaKey: true });
    expect(host.querySelector(".presentation-view")).toBeTruthy();
    await key("Escape");
    await key("P", { metaKey: true, altKey: true, shiftKey: true });
    expect(exportDeckPdf).toHaveBeenCalledExactlyOnceWith(deck);
  });

  it("opens the slide layout and figure pickers and inserts an equation with Mac shortcuts", async () => {
    const equations = await import("../src/lib/equations");
    vi.spyOn(equations, "renderEquation").mockResolvedValue({
      svg: "<svg></svg>",
      width: 160,
      height: 80,
    });
    await render("MacIntel");
    await key("N", { metaKey: true, shiftKey: true });
    expect(host.querySelector('[role="dialog"]')?.textContent).toContain(
      "Choose a slide layout",
    );
    await key("l", { metaKey: true });
    expect(await persist()).toEqual(deck);
    await click("Close slide templates");
    const figure = [
      ...host.querySelectorAll<HTMLInputElement>('input[type="file"]'),
    ].find((input) => input.accept.includes(".svg"))!;
    expect(figure).toBeTruthy();
    const choose = vi.spyOn(figure, "click");
    await key("V", { metaKey: true, shiftKey: true });
    expect(choose).toHaveBeenCalledOnce();
    await key("´", { metaKey: true, altKey: true, code: "KeyE" });
    expect((await persist()).slides[0].objects.at(-1)).toMatchObject({
      type: "equation",
      latex: "E = mc^2",
      transform: { width: 160, height: 80 },
    });
    await click("Close equation editor");
    await key("z", { metaKey: true });
    expect(await persist()).toEqual(deck);
  });

  it("moves grouped layers by one step or to the ends without splitting their order", async () => {
    const objects = deck.slides[0].objects;
    objects[0].groupId = "research-group";
    for (const name of ["Group mate", "Middle", "Front"])
      objects.push({
        ...shapeFromDrag("rect", { x: 100, y: 150 }, { x: 300, y: 250 }),
        name,
        ...(name === "Group mate" ? { groupId: "research-group" } : {}),
      });
    await render("MacIntel");
    await click("Select Research panel");
    const names = async () =>
      (await persist()).slides[0].objects.map((o) => o.name);
    await key("F", { metaKey: true, altKey: true, shiftKey: true });
    expect(await names()).toEqual([
      "Middle",
      "Research panel",
      "Group mate",
      "Front",
    ]);
    await key("F", { metaKey: true, shiftKey: true });
    expect(await names()).toEqual([
      "Middle",
      "Front",
      "Research panel",
      "Group mate",
    ]);
    await key("B", { metaKey: true, altKey: true, shiftKey: true });
    expect(await names()).toEqual([
      "Middle",
      "Research panel",
      "Group mate",
      "Front",
    ]);
    await key("B", { metaKey: true, shiftKey: true });
    expect(await names()).toEqual([
      "Research panel",
      "Group mate",
      "Middle",
      "Front",
    ]);
    await key("z", { metaKey: true });
    expect(await names()).toEqual([
      "Middle",
      "Research panel",
      "Group mate",
      "Front",
    ]);
  });

  it("locks and unlocks groups with one undo step and ignores repeated no-op locks", async () => {
    deck.slides[0].objects[0].groupId = "g";
    deck.slides[0].objects.push({
      ...shapeFromDrag("ellipse", { x: 300, y: 150 }, { x: 400, y: 250 }),
      name: "Group mate",
      groupId: "g",
    });
    await render("MacIntel");
    await click("Select Research panel");
    await key("l", { metaKey: true });
    await key("l", { metaKey: true });
    expect((await persist()).slides[0].objects.every((o) => o.locked)).toBe(
      true,
    );
    await key("d", { metaKey: true });
    expect((await persist()).slides[0].objects).toHaveLength(2);
    await key("z", { metaKey: true });
    expect(await persist()).toEqual(deck);
    await key("Z", { metaKey: true, shiftKey: true });
    await click("Select Research panel");
    await key("¬", { metaKey: true, altKey: true, code: "KeyL" });
    expect((await persist()).slides[0].objects.every((o) => !o.locked)).toBe(
      true,
    );
    await key("z", { metaKey: true });
    expect((await persist()).slides[0].objects.every((o) => o.locked)).toBe(
      true,
    );
  });

  it("formats whole selected text objects and preserves native editing and locked objects", async () => {
    const text = structuredClone(
      createDemoDeck().slides[0].objects.find((o) => o.type === "text")!,
    );
    if (text.type !== "text") throw new Error("Expected text fixture");
    Object.assign(text, {
      name: "Body",
      text: "Text with $\\chi$",
      fontSize: 40,
      fontWeight: 400,
      align: "left",
    });
    deck.slides[0].objects.push(text);
    await render("MacIntel");
    await click("Select Body");
    await key("b", { metaKey: true });
    await key("+", { metaKey: true, shiftKey: true, code: "Equal" });
    await key("|", { metaKey: true, shiftKey: true, code: "Backslash" });
    expect((await persist()).slides[0].objects[1]).toMatchObject({
      fontWeight: 700,
      fontSize: 41,
      align: "center",
      text: text.text,
    });
    expect((await persist()).slides[0].objects[0]).toEqual(
      deck.slides[0].objects[0],
    );
    await key("}", { metaKey: true, shiftKey: true, code: "BracketRight" });
    await key("-", { metaKey: true, code: "Minus" });
    await key("{", { metaKey: true, shiftKey: true, code: "BracketLeft" });
    await key("b", { metaKey: true });
    expect((await persist()).slides[0].objects[1]).toMatchObject({
      fontWeight: 400,
      fontSize: 40,
      align: "left",
    });
    const content = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Text content"]',
    )!;
    await act(async () => content.focus());
    for (const value of ["b", "+", "-", "{"])
      expect(
        (await key(value, { metaKey: true, shiftKey: value === "{" }, content))
          .defaultPrevented,
      ).toBe(false);
    await act(async () => content.blur());
    await key("l", { metaKey: true });
    await key("b", { metaKey: true });
    expect((await persist()).slides[0].objects[1]).toMatchObject({
      fontWeight: 400,
      locked: true,
    });
  });

  it("zooms and fits without changing document history, preserving range control keys", async () => {
    await render("MacIntel");
    const zoom = host.querySelector<HTMLInputElement>(
      'input[aria-label="Canvas zoom"]',
    )!;
    await key(">", { metaKey: true, shiftKey: true, code: "Period" });
    expect(zoom.value).toBe("110");
    for (let i = 0; i < 8; i++)
      await key(">", { metaKey: true, shiftKey: true, code: "Period" });
    expect(zoom.value).toBe("150");
    await key("<", { metaKey: true, shiftKey: true, code: "Comma" });
    expect(zoom.value).toBe("140");
    await key("º", { metaKey: true, altKey: true, code: "Digit0" });
    expect(zoom.value).toBe("100");
    expect((await key("End", {}, zoom)).defaultPrevented).toBe(false);
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it.each(["MacIntel", "Win32", "Linux x86_64"])(
    "navigates slides and scopes arrow and delete keys to the focused thumbnail on %s",
    async (platform) => {
      deck.slides.push(
        { ...createBlankSlide(), title: "Second" },
        { ...createBlankSlide(), title: "Third" },
      );
      await render(platform);
      const current = () =>
        host
          .querySelector('.slide-card[aria-current="true"]')
          ?.getAttribute("data-slide-id");
      await key("PageDown");
      expect(current()).toBe(deck.slides[1].id);
      await key("End");
      expect(current()).toBe(deck.slides[2].id);
      await key("Home");
      expect(current()).toBe(deck.slides[0].id);
      await key("PageUp");
      expect(current()).toBe(deck.slides[0].id);
      const notes = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Speaker notes"]',
      )!;
      expect((await key("End", {}, notes)).defaultPrevented).toBe(false);
      expect(current()).toBe(deck.slides[0].id);
      const third = button("Slide 3: Third");
      await act(async () => third.focus());
      await key("PageUp", {}, third);
      expect(current()).toBe(deck.slides[1].id);
      expect(document.activeElement).toBe(button("Slide 2: Second"));
      await key("Home", {}, document.activeElement!);
      expect(current()).toBe(deck.slides[0].id);
      expect(document.activeElement).toBe(button("Slide 1: First slide"));
      const second = button("Slide 2: Second");
      await act(async () => second.focus());
      await key("ArrowDown", {}, second);
      expect(current()).toBe(deck.slides[2].id);
      expect(document.activeElement).toBe(button("Slide 3: Third"));
      await key("Backspace", {}, document.activeElement!);
      expect((await persist()).slides.map((s) => s.title)).toEqual([
        "First slide",
        "Second",
      ]);
      expect(document.activeElement).toBe(button("Slide 2: Second"));
      await key("z", {
        metaKey: platform === "MacIntel",
        ctrlKey: platform !== "MacIntel",
      });
      expect(await persist()).toEqual(deck);
    },
  );

  it("preserves bare navigation in dialogs and blocks Mac commands during composition", async () => {
    await render("MacIntel", false);
    expect((await key("Home")).defaultPrevented).toBe(false);
    await click("Resume previous work");
    await click("Select Research panel");
    expect(
      (await key("l", { metaKey: true, isComposing: true })).defaultPrevented,
    ).toBe(false);
    expect(
      (await key("l", { metaKey: true, keyCode: 229 })).defaultPrevented,
    ).toBe(false);
    await key("N", { metaKey: true, shiftKey: true });
    const dialog = host.querySelector('[role="dialog"]')!;
    for (const value of ["Home", "End", "PageUp", "PageDown"])
      expect((await key(value, {}, dialog)).defaultPrevented).toBe(false);
    expect(await persist()).toEqual(deck);
  });

  it.each([
    [180, "+"],
    [8, "-"],
  ] as const)(
    "keeps text size at %s without an empty undo step",
    async (fontSize, value) => {
      const text = structuredClone(
        createDemoDeck().slides[0].objects.find((o) => o.type === "text")!,
      );
      if (text.type !== "text") throw new Error("Expected text fixture");
      Object.assign(text, { name: "Body", fontSize });
      deck.slides[0].objects.push(text);
      await render("MacIntel");
      await click("Select Body");
      await key(value, { metaKey: true });
      expect((await persist()).slides[0].objects[1]).toMatchObject({
        fontSize,
      });
      expect(button("Undo").disabled).toBe(true);
    },
  );

  it("deselects on Shift-Command-A without changing document history", async () => {
    await render("MacIntel");
    await click("Select Research panel");
    expect(button("Select Research panel").getAttribute("aria-pressed")).toBe(
      "true",
    );
    await key("A", { metaKey: true, shiftKey: true });
    expect(button("Select Research panel").getAttribute("aria-pressed")).toBe(
      "false",
    );
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
  });

  it.each(["Win32", "Linux x86_64"])(
    "starts from the first or current slide on %s without editing the deck",
    async (platform) => {
      deck.slides.push(
        { ...createBlankSlide(), title: "Second" },
        { ...createBlankSlide(), title: "Third" },
      );
      await render(platform);
      await key("End");
      await key("F5", { shiftKey: true });
      const counter = () =>
        host.querySelector(".presentation-controls > span")?.textContent;
      expect(counter()).toBe("3 / 3");
      await key("Escape");
      await key("F5");
      expect(counter()).toBe("1 / 3");
      await key(platform === "Win32" ? "n" : "Enter");
      expect(counter()).toBe("2 / 3");
      await key(platform === "Win32" ? "p" : "Backspace");
      expect(counter()).toBe("1 / 3");
      await key(platform === "Win32" ? "Escape" : "-");
      expect(host.querySelector(".presentation-view")).toBeNull();
      expect(await persist()).toEqual(deck);
    },
  );

  it.each([
    ["Win32", "=", { altKey: true, code: "Equal" }],
    ["Linux x86_64", "E", { altKey: true, shiftKey: true, code: "KeyE" }],
  ] as const)(
    "opens layouts and inserts equations with the %s conventions",
    async (platform, value, options) => {
      const equations = await import("../src/lib/equations");
      vi.spyOn(equations, "renderEquation").mockResolvedValue({
        svg: "<svg></svg>",
        width: 160,
        height: 80,
      });
      await render(platform);
      await key("m", { ctrlKey: true });
      expect(host.querySelector('[role="dialog"]')?.textContent).toContain(
        "Choose a slide layout",
      );
      await click("Close slide templates");
      await key(value, options);
      expect((await persist()).slides[0].objects.at(-1)).toMatchObject({
        type: "equation",
        latex: "E = mc^2",
      });
      await click("Close equation editor");
      await key("z", { ctrlKey: true });
      expect(await persist()).toEqual(deck);
    },
  );

  it.each(["Win32", "Linux x86_64"])(
    "groups and ungroups using %s keys with one undo step",
    async (platform) => {
      deck.slides[0].objects.push({
        ...shapeFromDrag("ellipse", { x: 400, y: 150 }, { x: 500, y: 250 }),
        name: "Peer",
      });
      await render(platform);
      await key("a", { ctrlKey: true });
      await key("g", { ctrlKey: true, shiftKey: platform !== "Win32" });
      const grouped = (await persist()).slides[0].objects;
      expect(grouped[0].groupId).toBeTruthy();
      expect(grouped[1].groupId).toBe(grouped[0].groupId);
      await key("g", {
        ctrlKey: true,
        shiftKey: true,
        altKey: platform !== "Win32",
      });
      expect((await persist()).slides[0].objects.every((o) => !o.groupId)).toBe(
        true,
      );
      await key("z", { ctrlKey: true });
      expect((await persist()).slides[0].objects).toEqual(grouped);
    },
  );

  it.each(["Win32", "Linux x86_64"])(
    "formats selected text on %s without locking it or stealing native typing",
    async (platform) => {
      const text = structuredClone(
        createDemoDeck().slides[0].objects.find((o) => o.type === "text")!,
      );
      Object.assign(text, {
        name: "Body",
        text: "Text with $\\chi$",
        fontSize: 40,
        fontWeight: 400,
        align: "right",
      });
      deck.slides[0].objects.push(text);
      await render(platform);
      await click("Select Body");
      await key("b", { ctrlKey: true });
      await key(platform === "Win32" ? ">" : "]", {
        ctrlKey: true,
        shiftKey: platform === "Win32",
        code: platform === "Win32" ? "Period" : "BracketRight",
      });
      await key("l", { ctrlKey: true });
      expect((await persist()).slides[0].objects[1]).toMatchObject({
        fontWeight: 700,
        fontSize: 41,
        align: "left",
        locked: false,
      });
      await key("e", { ctrlKey: true });
      expect((await persist()).slides[0].objects[1]).toMatchObject({
        align: "center",
      });
      await key("r", { ctrlKey: true });
      expect((await persist()).slides[0].objects[1]).toMatchObject({
        align: "right",
      });
      const notes = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Speaker notes"]',
      )!;
      await act(async () => notes.focus());
      const before = await persist();
      expect((await key("l", { ctrlKey: true }, notes)).defaultPrevented).toBe(
        false,
      );
      expect((await key("-", {}, notes)).defaultPrevented).toBe(false);
      expect((await key("F5", {}, notes)).defaultPrevented).toBe(true);
      expect(host.querySelector(".presentation-view")).toBeNull();
      expect(await persist()).toEqual(before);
    },
  );

  it("duplicates the whole slide on PowerPoint Ctrl-Shift-D even with an object selected", async () => {
    await render("Win32");
    await click("Select Research panel");
    await key("d", { ctrlKey: true, shiftKey: true });
    const after = await persist();
    expect(after.slides).toHaveLength(2);
    expect(after.slides[0].objects).toEqual(deck.slides[0].objects);
    expect(after.slides[1].objects).toHaveLength(1);
    expect(after.slides[1].objects[0].id).not.toBe(
      deck.slides[0].objects[0].id,
    );
    await key("z", { ctrlKey: true });
    expect(await persist()).toEqual(deck);
  });

  it.each(["Win32", "Linux x86_64"])(
    "reorders only focused thumbnails on %s and retains selection, focus and undo",
    async (platform) => {
      deck.slides.push(
        { ...createBlankSlide(), title: "Second" },
        { ...createBlankSlide(), title: "Third" },
      );
      await render(platform);
      const moveKey = platform === "Win32" ? "ArrowUp" : "PageUp";
      const options =
        platform === "Win32"
          ? { ctrlKey: true }
          : { altKey: true, shiftKey: true };
      const notes = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Speaker notes"]',
      )!;
      expect((await key(moveKey, options, notes)).defaultPrevented).toBe(false);
      expect((await key(moveKey, options)).defaultPrevented).toBe(false);
      expect(await persist()).toEqual(deck);
      const second = button("Slide 2: Second");
      await act(async () => second.focus());
      await key(moveKey, options, second);
      expect((await persist()).slides.map((s) => s.title)).toEqual([
        "Second",
        "First slide",
        "Third",
      ]);
      expect(document.activeElement).toBe(button("Slide 1: Second"));
      const lastKey = platform === "Win32" ? "ArrowDown" : "End";
      await key(
        lastKey,
        platform === "Win32" ? { ctrlKey: true, shiftKey: true } : options,
        document.activeElement!,
      );
      expect((await persist()).slides.map((s) => s.title)).toEqual([
        "First slide",
        "Third",
        "Second",
      ]);
      expect(document.activeElement).toBe(button("Slide 3: Second"));
      await key("z", { ctrlKey: true });
      expect((await persist()).slides.map((s) => s.title)).toEqual([
        "Second",
        "First slide",
        "Third",
      ]);
      await key("z", { ctrlKey: true });
      expect(await persist()).toEqual(deck);
    },
  );

  it("keeps Impress zoom, layering and keypad fit separate and permits plus/minus in dialogs", async () => {
    for (const name of ["Middle", "Front"])
      deck.slides[0].objects.push({
        ...shapeFromDrag("rect", { x: 400, y: 150 }, { x: 500, y: 250 }),
        name,
      });
    await render("Linux x86_64");
    await click("Select Research panel");
    const zoom = host.querySelector<HTMLInputElement>(
      'input[aria-label="Canvas zoom"]',
    )!;
    await key("+", { shiftKey: true });
    expect(zoom.value).toBe("110");
    await key("=", { ctrlKey: true, code: "Equal" });
    expect((await persist()).slides[0].objects.map((o) => o.name)).toEqual([
      "Middle",
      "Research panel",
      "Front",
    ]);
    expect(zoom.value).toBe("110");
    await key("+", { ctrlKey: true, shiftKey: true, code: "NumpadAdd" });
    expect((await persist()).slides[0].objects.map((o) => o.name)).toEqual([
      "Middle",
      "Front",
      "Research panel",
    ]);
    await key("*", { code: "NumpadMultiply" });
    expect(zoom.value).toBe("100");
    await key("*", { code: "Digit8", shiftKey: true });
    expect(zoom.value).toBe("100");
    const video = document.createElement("video");
    host.append(video);
    for (const value of ["+", "-", "Home", "End"])
      expect((await key(value, {}, video)).defaultPrevented).toBe(false);
    await key("m", { ctrlKey: true });
    const dialog = host.querySelector('[role="dialog"]')!;
    expect((await key("+", { shiftKey: true }, dialog)).defaultPrevented).toBe(
      false,
    );
    expect((await key("-", {}, dialog)).defaultPrevented).toBe(false);
  });

  it.each(["win32", "linux"])(
    "routes new native %s slide commands with the same input guards",
    async (platform) => {
      enableDesktop(platform);
      deck.slides.push({ ...createBlankSlide(), title: "Second" });
      await render("MacIntel");
      await key("End");
      await command("present");
      expect(
        host.querySelector(".presentation-controls > span")?.textContent,
      ).toBe("2 / 2");
      await key("Escape");
      await command("presentFromStart");
      expect(
        host.querySelector(".presentation-controls > span")?.textContent,
      ).toBe("1 / 2");
      await key("Escape");
      const notes = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="Speaker notes"]',
      )!;
      await act(async () => notes.focus());
      await command("presentFromStart");
      await command("duplicateSlide");
      expect(host.querySelector(".presentation-view")).toBeNull();
      expect(await persist()).toEqual(deck);
    },
  );

  it("opens the presenter display on Windows Alt-F5 and mirrors its pointer during local playback", async () => {
    const close = vi.fn();
    const channel = {
      postMessage: vi.fn(),
      close: vi.fn(),
      onmessage: null as ((event: { data: PresenterMessage }) => void) | null,
    };
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        constructor() {
          return channel;
        }
      },
    );
    const open = vi.spyOn(window, "open").mockReturnValue({
      closed: false,
      close,
      focus: vi.fn(),
    } as unknown as Window);
    await render("Win32");
    await key("F5", { altKey: true });
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][0]).toContain("#presenter=");
    expect(host.querySelector(".presentation-view")).toBeTruthy();
    const receive = (pointer: Extract<PresenterMessage, { type: "pointer" }>["pointer"]) =>
      act(async () => channel.onmessage!({ data: { type: "pointer", pointer } }));
    await receive({ slideId: deck.slides[0].id, x: 0.2, y: 0.8 });
    expect(host.querySelector("[data-presenter-pointer]")).not.toBeNull();
    await receive(null);
    expect(host.querySelector("[data-presenter-pointer]")).toBeNull();
    await key("Escape");
    expect(close).toHaveBeenCalledOnce();
    expect(channel.close).toHaveBeenCalledOnce();
    expect(await persist()).toEqual(deck);
  });

  it("presents from the beginning on a second display and synchronizes builds and navigation", async () => {
    enableDesktop("win32");
    const display = Promise.withResolvers<boolean>();
    const probe = vi.fn(() => display.promise);
    nativeBridge.api!.hasAudienceDisplay = probe;
    deck.slides[0].objects[0].build = {
      step: 1,
      effect: "appear",
      durationMs: 200,
    };
    deck.slides.push({ ...createBlankSlide(), title: "Second slide" });
    const popup = { closed: false, close: vi.fn() };
    const open = vi
      .spyOn(window, "open")
      .mockReturnValue(popup as unknown as Window);
    let channel!: Channel;
    class Channel {
      postMessage = vi.fn();
      close = vi.fn();
      onmessage?: (event: { data: PresenterMessage }) => void;
      constructor() {
        channel = this;
      }
    }
    vi.stubGlobal("BroadcastChannel", Channel);
    await render("Win32");
    await key("End");
    await command("presentFromStart");
    await command("present");
    await click("Present");
    expect(probe).toHaveBeenCalledOnce();
    expect(open).not.toHaveBeenCalled();
    await act(async () => display.resolve(true));
    expect(open).toHaveBeenCalledOnce();
    expect(open.mock.calls[0][0]).toContain("#audience=");
    await act(() => vi.dynamicImportSettled());
    expect(host.querySelector(".presenter-notes")?.textContent).toContain(
      deck.slides[0].notes,
    );
    expect(host.querySelector(".presentation-view")).toBeNull();
    const receive = (data: PresenterMessage) =>
      act(async () => channel.onmessage!({ data }));
    await receive({ type: "ready", needsDeck: true });
    expect(channel.postMessage.mock.lastCall?.[0].deck.slides[0].notes).toBe(
      "",
    );
    expect(channel.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "deck",
        state: expect.objectContaining({ slideId: deck.slides[0].id, step: 0 }),
      }),
    );
    await click("Next step / slide");
    expect(channel.postMessage).toHaveBeenLastCalledWith(
      expect.objectContaining({
        type: "state",
        state: expect.objectContaining({ slideId: deck.slides[0].id, step: 1 }),
      }),
    );
    await receive({ type: "action", action: "next" });
    expect(host.querySelector(".presenter-navigation")?.textContent).toContain(
      "Second slide",
    );
    await key("Escape");
    expect(popup.close).toHaveBeenCalledOnce();
    expect(channel.close).toHaveBeenCalledOnce();
    expect(host.querySelector(".app-shell")).toBeTruthy();
  });

  it("places the browser audience on the extended screen and ends playback on disconnect", async () => {
    const local = { left: 0, top: 0, isInternal: true };
    const target = {
      left: -1600,
      top: 100,
      availLeft: -1600,
      availTop: 100,
      availWidth: 1600,
      availHeight: 870,
      isInternal: false,
    };
    const details = Object.assign(new EventTarget(), {
      currentScreen: local,
      screens: [local, target],
    });
    vi.stubGlobal("screen", { isExtended: true });
    vi.stubGlobal("getScreenDetails", vi.fn().mockResolvedValue(details));
    const popup = { closed: false, close: vi.fn() };
    const open = vi
      .spyOn(window, "open")
      .mockReturnValue(popup as unknown as Window);
    const channel = { postMessage: vi.fn(), close: vi.fn() };
    vi.stubGlobal(
      "BroadcastChannel",
      class {
        constructor() {
          return channel;
        }
      },
    );
    await render("Linux");
    await click("Present");
    expect(open.mock.calls[0][2]).toContain(
      "left=-1600,top=100,width=1600,height=870",
    );
    await act(() => vi.dynamicImportSettled());
    expect(host.querySelector(".presenter-shell")).toBeTruthy();
    details.screens = [local];
    await act(async () => details.dispatchEvent(new Event("screenschange")));
    expect(popup.close).toHaveBeenCalledOnce();
    expect(channel.close).toHaveBeenCalledOnce();
    expect(host.querySelector(".app-shell")).toBeTruthy();
  });

  it("uses single-screen playback when screen access is declined", async () => {
    vi.stubGlobal("screen", { isExtended: true });
    vi.stubGlobal(
      "getScreenDetails",
      vi
        .fn()
        .mockRejectedValue(
          new DOMException("Permission denied", "NotAllowedError"),
        ),
    );
    const open = vi.spyOn(window, "open");
    await render("Linux");
    await click("Present");
    expect(open).not.toHaveBeenCalled();
    expect(host.querySelector(".presentation-view")).toBeTruthy();
  });

  it.each(["the display is unavailable", "the display query fails"])(
    "starts one local presentation after repeated requests when %s",
    async (result) => {
      enableDesktop("linux");
      const display = Promise.withResolvers<boolean>();
      const probe = vi.fn(() => display.promise);
      nativeBridge.api!.hasAudienceDisplay = probe;
      const open = vi.spyOn(window, "open");
      const fullscreen = vi.fn().mockResolvedValue(undefined);
      const original = Object.getOwnPropertyDescriptor(
        document.documentElement,
        "requestFullscreen",
      );
      Object.defineProperty(document.documentElement, "requestFullscreen", {
        configurable: true,
        value: fullscreen,
      });
      try {
        await render("Linux x86_64");
        await click("Present");
        await click("Present");
        await command("present");
        expect(probe).toHaveBeenCalledOnce();
        expect(fullscreen).not.toHaveBeenCalled();
        expect(host.querySelector(".presentation-view")).toBeNull();
        await act(async () => {
          if (result === "the display is unavailable") display.resolve(false);
          else display.reject(new Error("The display query was rejected."));
        });
        expect(open).not.toHaveBeenCalled();
        expect(fullscreen).toHaveBeenCalledOnce();
        expect(host.querySelector(".presentation-view")).toBeTruthy();
        await key("Escape");
        expect(host.querySelector(".app-shell")).toBeTruthy();
      } finally {
        if (original)
          Object.defineProperty(
            document.documentElement,
            "requestFullscreen",
            original,
          );
        else
          Reflect.deleteProperty(document.documentElement, "requestFullscreen");
      }
    },
  );

  it("ignores an audience display result for a document that was replaced", async () => {
    const bridge = enableDesktop("linux");
    const display = Promise.withResolvers<boolean>();
    nativeBridge.api!.hasAudienceDisplay = () => display.promise;
    const open = vi.spyOn(window, "open");
    await render("Linux x86_64");
    await click("Present");
    const loaded = { ...existingDeck(), title: "Opened while probing" };
    bridge.takeOpenDocument.mockResolvedValueOnce({
      bytes: new Uint8Array([0x50, 0x4b]),
      name: "Opened.scislide",
    });
    vi.mocked(readDeckArchive).mockResolvedValue(loaded);
    await act(async () => nativeBridge.document?.());
    await click("Discard changes");
    expect(await persist()).toEqual(loaded);
    await act(async () => display.resolve(true));
    expect(open).not.toHaveBeenCalled();
    expect(host.querySelector(".app-shell")).toBeTruthy();
  });

  it("keeps the editor usable if the audience popup is blocked or closed", async () => {
    vi.useRealTimers();
    vi.useFakeTimers({
      toFake: ["setInterval", "clearInterval", "setTimeout", "clearTimeout"],
    });
    enableDesktop("linux");
    nativeBridge.api!.hasAudienceDisplay = async () => true;
    const popup = { closed: false, close: vi.fn() };
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    await render("Linux");
    await click("Present");
    expect(host.querySelector(".app-shell")).toBeTruthy();
    expect(host.textContent).toContain("The audience display is unavailable");
    open.mockReturnValue(popup as unknown as Window);
    await click("Present");
    await act(() => vi.dynamicImportSettled());
    expect(host.querySelector(".presenter-shell")).toBeTruthy();
    popup.closed = true;
    await act(async () => vi.advanceTimersByTimeAsync(501));
    expect(host.querySelector(".app-shell")).toBeTruthy();
  });

  it("guards new native object commands in text fields and applies legacy native text editing", async () => {
    enableDesktop();
    await render("MacIntel");
    await click("Select Research panel");
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await act(async () => notes.focus());
    for (const action of [
      "lock",
      "unlock",
      "bold",
      "addSlide",
      "insertEquation",
      "insertFigure",
      "bringToFront",
      "bringForward",
      "fitSlide",
      "deselectAll",
      "finishTextEditing",
    ] as const)
      await command(action);
    expect(await persist()).toEqual(deck);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(host.querySelector(".presentation-view")).toBeNull();
    await act(async () => notes.blur());
    await command("lock");
    expect((await persist()).slides[0].objects[0].locked).toBe(true);
    await command("unlock");
    await click("Text");
    await command("finishTextEditing");
    expect(
      host.querySelector('textarea[aria-label="Edit text on slide"]'),
    ).toBeNull();
    expect(host.querySelector(".presentation-view")).toBeNull();
    await command("finishTextEditing");
    expect(host.querySelector(".presentation-view")).toBeTruthy();
  });

  it.each(["MacIntel", "Win32", "Linux x86_64"])(
    "duplicates the focused inactive thumbnail on %s despite a lingering canvas selection",
    async (platform) => {
      const second = {
        ...createBlankSlide(),
        title: "Second",
        notes: "The focused slide must be copied",
        objects: [
          {
            ...shapeFromDrag("ellipse", { x: 400, y: 100 }, { x: 550, y: 220 }),
            name: "Second-slide figure",
          },
        ],
      };
      deck.slides.push(second, { ...createBlankSlide(), title: "Third" });
      await render(platform);
      await click("Select Research panel");
      const card = button("Slide 2: Second");
      await act(async () => card.focus());
      expect(
        host
          .querySelector('.slide-card[aria-current="true"]')
          ?.getAttribute("data-slide-id"),
      ).toBe(deck.slides[0].id);
      expect(button("Select Research panel").getAttribute("aria-pressed")).toBe(
        "true",
      );
      expect(
        (
          await key(
            "d",
            {
              metaKey: platform === "MacIntel",
              ctrlKey: platform !== "MacIntel",
            },
            card,
          )
        ).defaultPrevented,
      ).toBe(true);
      const changed = await persist();
      expect(changed.slides.map((slide) => slide.title)).toEqual([
        "First slide",
        "Second",
        "Second · copy",
        "Third",
      ]);
      expect(changed.slides[0].objects).toEqual(deck.slides[0].objects);
      expect(changed.slides[2]).toMatchObject({ notes: second.notes });
      expect(changed.slides[2].objects[0]).toMatchObject({
        name: "Second-slide figure",
        transform: second.objects[0].transform,
      });
      expect(changed.slides[2].objects[0].id).not.toBe(second.objects[0].id);
      expect(document.activeElement).toBe(button("Slide 3: Second · copy"));
      await key(
        "z",
        {
          metaKey: platform === "MacIntel",
          ctrlKey: platform !== "MacIntel",
        },
        document.activeElement!,
      );
      expect(await persist()).toEqual(deck);
      expect(document.activeElement?.closest(".slide-list")).toBeTruthy();
      expect(host.contains(document.activeElement)).toBe(true);
      expect(button("Undo").disabled).toBe(true);
    },
  );

  it("copies, pastes and cuts focused slides through native menus despite a lingering object selection", async () => {
    const bridge = enableDesktop("linux");
    const second = {
      ...createBlankSlide(),
      title: "Second",
      notes: "Copy these notes",
    };
    deck.slides.push(second);
    await render("Linux x86_64");
    await click("Select Research panel");
    await act(async () => button("Slide 2: Second").focus());
    const states = () => bridge.setCommandAvailability.mock.calls.at(-1)?.[0];
    expect(states()).toMatchObject({ copy: true, cut: true, paste: true });
    await command("copy");
    expect(states()).toMatchObject({ paste: true });
    await command("paste");
    let current = await persist();
    expect(current.slides.map((slide) => slide.title)).toEqual([
      "First slide",
      "Second",
      "Second",
    ]);
    expect(current.slides[2].notes).toBe(second.notes);
    expect(current.slides[0].objects).toEqual(deck.slides[0].objects);
    await command("undo");
    expect(await persist()).toEqual(deck);
    await act(async () => button("Slide 2: Second").focus());
    await command("cut");
    current = await persist();
    expect(current.slides).toHaveLength(1);
    expect(states()).toMatchObject({ copy: true, cut: false, paste: true });
    await command("cut");
    expect(await persist()).toEqual(current);
    await command("paste");
    expect((await persist()).slides.map((slide) => slide.title)).toEqual([
      "First slide",
      "Second",
    ]);
  });

  it("reorders Mac thumbnails by one step or to either end without stealing text or canvas keys", async () => {
    deck.slides.push(
      { ...createBlankSlide(), title: "Second" },
      { ...createBlankSlide(), title: "Third" },
    );
    await render("MacIntel");
    await click("Select Research panel");
    const options = { metaKey: true, altKey: true };
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    expect((await key("ArrowUp", options, notes)).defaultPrevented).toBe(false);
    expect((await key("ArrowUp", options)).defaultPrevented).toBe(false);
    expect(await persist()).toEqual(deck);
    const second = button("Slide 2: Second");
    await act(async () => second.focus());
    expect((await key("ArrowUp", options, second)).defaultPrevented).toBe(true);
    expect((await persist()).slides.map((slide) => slide.title)).toEqual([
      "Second",
      "First slide",
      "Third",
    ]);
    expect(document.activeElement).toBe(button("Slide 1: Second"));
    await key("ArrowDown", options, document.activeElement!);
    expect(await persist()).toEqual(deck);
    expect(document.activeElement).toBe(button("Slide 2: Second"));
    await key(
      "ArrowDown",
      { ...options, shiftKey: true },
      document.activeElement!,
    );
    expect((await persist()).slides.map((slide) => slide.title)).toEqual([
      "First slide",
      "Third",
      "Second",
    ]);
    expect(document.activeElement).toBe(button("Slide 3: Second"));
    await key(
      "ArrowUp",
      { ...options, shiftKey: true },
      document.activeElement!,
    );
    expect((await persist()).slides.map((slide) => slide.title)).toEqual([
      "Second",
      "First slide",
      "Third",
    ]);
    expect(document.activeElement).toBe(button("Slide 1: Second"));
    const undoCount = 4;
    await key("ArrowUp", options, document.activeElement!);
    await key(
      "ArrowDown",
      { ...options, shiftKey: true, repeat: true },
      document.activeElement!,
    );
    for (let index = 0; index < undoCount; index++)
      await key("z", { metaKey: true });
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
  });

  it("traverses canvas objects back to front, treats groups as one stop, and lets Tab leave either boundary", async () => {
    const objects = deck.slides[0].objects;
    for (const [name, flags] of [
      ["Hidden", { visible: false }],
      ["Group first", { groupId: "traversal-group" }],
      ["Hidden group member", { groupId: "traversal-group", visible: false }],
      ["Locked", { locked: true }],
      ["Group mate", { groupId: "traversal-group" }],
      ["Group lock", { groupId: "locked-group", locked: true }],
      ["Locked by group", { groupId: "locked-group" }],
      ["Front", {}],
    ] as const)
      objects.push({
        ...shapeFromDrag("rect", { x: 400, y: 150 }, { x: 500, y: 250 }),
        name,
        ...flags,
      });
    await render("MacIntel");
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await act(async () => canvas.focus());
    const selectedNames = () =>
      [
        ...host.querySelectorAll<HTMLButtonElement>(
          '.object-layer-row:not(.hidden) .object-layer-select[aria-pressed="true"]',
        ),
      ]
        .map((element) =>
          element.getAttribute("aria-label")!.replace("Select ", ""),
        )
        .sort();
    const announcement = () =>
      host.querySelector('.canvas-footer [role="status"]')?.textContent;
    expect((await key("Tab", {}, canvas)).defaultPrevented).toBe(true);
    expect(selectedNames()).toEqual(["Research panel"]);
    expect(announcement()).toBe("Selected: Research panel (1 object)");
    expect(document.activeElement).toBe(canvas);
    expect((await key("Tab", { repeat: true }, canvas)).defaultPrevented).toBe(
      true,
    );
    expect(selectedNames()).toEqual(["Research panel"]);
    await key("Tab", {}, canvas);
    expect(selectedNames()).toEqual(["Group first", "Group mate"]);
    expect(announcement()).toBe(
      "Selected: Group first, Group mate (2 objects)",
    );
    expect(announcement()).not.toContain("Hidden");
    await key("Tab", {}, canvas);
    expect(selectedNames()).toEqual(["Front"]);
    expect((await key("Tab", {}, canvas)).defaultPrevented).toBe(false);
    expect(selectedNames()).toEqual(["Front"]);
    await key("Tab", { shiftKey: true }, canvas);
    expect(selectedNames()).toEqual(["Group first", "Group mate"]);
    await key("Tab", { shiftKey: true }, canvas);
    expect(selectedNames()).toEqual(["Research panel"]);
    expect(
      (await key("Tab", { shiftKey: true }, canvas)).defaultPrevented,
    ).toBe(false);
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    expect((await key("Tab", {}, notes)).defaultPrevented).toBe(false);
    expect(selectedNames()).toEqual(["Research panel"]);
    await key("N", { metaKey: true, shiftKey: true });
    const dialog = host.querySelector('[role="dialog"]')!;
    expect((await key("Tab", {}, dialog)).defaultPrevented).toBe(false);
    expect(selectedNames()).toEqual(["Research panel"]);
    await click("Close slide templates");
    await key("A", { metaKey: true, shiftKey: true });
    await act(async () => canvas.focus());
    await key("Tab", { shiftKey: true }, canvas);
    expect(selectedNames()).toEqual(["Front"]);
  });

  it("opens the equation popup with focused LaTeX source while the Inspector stays hidden when an equation is double-clicked on the canvas", async () => {
    const equation = structuredClone(
      createDemoDeck().slides[0].objects.find(
        (object) => object.type === "equation",
      )!,
    );
    if (equation.type !== "equation")
      throw new Error("Expected equation fixture");
    const equations = await import("../src/lib/equations");
    vi.spyOn(equations, "renderEquation").mockResolvedValue({
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H20" /></svg>',
      width: equation.transform.width,
      height: equation.transform.height,
    });
    deck.slides[0].objects.push(equation);
    await render("MacIntel");
    await key("i", { metaKey: true, altKey: true });
    const inspector = host.querySelector<HTMLElement>(
      '[aria-label="Inspector panel"]',
    )!;
    expect(inspector.hidden).toBe(true);
    const equationView = [
      ...host.querySelectorAll<SVGGElement>(".slide-paper svg g[aria-label]"),
    ].find(
      (element) => element.getAttribute("aria-label") === equation.description,
    )!;
    expect(equationView).toBeTruthy();
    await act(async () =>
      equationView.dispatchEvent(
        new MouseEvent("dblclick", { bubbles: true, cancelable: true }),
      ),
    );
    expect(inspector.hidden).toBe(true);
    expect(host.querySelector(".equation-editor-dialog")).toBeTruthy();
    await act(async () => vi.advanceTimersByTimeAsync(0));
    const source = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="LaTeX source"]',
    )!;
    expect(source.value).toBe(equation.latex);
    expect(document.activeElement).toBe(source);
    expect(button(`Select ${equation.name}`).getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("switches Format and Layers by keyboard, toolbar and native menu with usable focus", async () => {
    enableDesktop();
    await render("Linux x86_64");
    const inspector = host.querySelector<HTMLElement>(
      '[aria-label="Inspector panel"]',
    )!;
    const objects = host.querySelector<HTMLElement>(
      '[aria-label="Objects and layers panel"]',
    )!;
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    expect(inspector.hidden).toBe(false);
    expect(objects.hidden).toBe(true);
    expect(
      (await key("i", { metaKey: true, altKey: true })).defaultPrevented,
    ).toBe(true);
    expect(inspector.hidden).toBe(true);
    expect(objects.hidden).toBe(true);
    expect(document.activeElement).toBe(canvas);
    await key("L", { metaKey: true, shiftKey: true }, canvas);
    expect(objects.hidden).toBe(false);
    expect(inspector.hidden).toBe(true);
    expect(document.activeElement).toBe(objects);
    await key("L", { metaKey: true, shiftKey: true }, objects);
    expect(objects.hidden).toBe(true);
    expect(host.querySelector<HTMLElement>("aside.inspector")?.hidden).toBe(
      true,
    );
    await click("Toggle Inspector");
    expect(inspector.hidden).toBe(false);
    expect(objects.hidden).toBe(true);
    expect(document.activeElement).toBe(inspector);
    await command("toggleObjectList");
    expect(objects.hidden).toBe(false);
    expect(inspector.hidden).toBe(true);
    expect(document.activeElement).toBe(objects);
    await command("toggleInspector");
    expect(inspector.hidden).toBe(false);
    expect(objects.hidden).toBe(true);
    expect(document.activeElement).toBe(inspector);
    await key("i", { metaKey: true, altKey: true }, canvas);
    expect(inspector.hidden).toBe(true);
    expect(document.activeElement).toBe(canvas);
    await key("i", { metaKey: true, altKey: true }, canvas);
    expect(inspector.hidden).toBe(false);
    expect(document.activeElement).toBe(inspector);
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("suppresses pane toggles in text, modal and busy contexts", async () => {
    enableDesktop();
    await render("MacIntel");
    const inspector = host.querySelector<HTMLElement>(
      '[aria-label="Inspector panel"]',
    )!;
    const objects = host.querySelector<HTMLElement>(
      '[aria-label="Objects and layers panel"]',
    )!;
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await click("Toggle speaker notes");
    await act(async () => notes.focus());
    expect(
      (await key("i", { metaKey: true, altKey: true }, notes)).defaultPrevented,
    ).toBe(false);
    expect(
      (await key("L", { metaKey: true, shiftKey: true }, notes))
        .defaultPrevented,
    ).toBe(false);
    await command("toggleInspector");
    await command("toggleObjectList");
    expect(inspector.hidden).toBe(false);
    expect(objects.hidden).toBe(true);
    await act(async () => notes.blur());
    await key("N", { metaKey: true, shiftKey: true });
    const dialog = host.querySelector('[role="dialog"]')!;
    await key("i", { metaKey: true, altKey: true }, dialog);
    await key("L", { metaKey: true, shiftKey: true }, dialog);
    await command("toggleInspector");
    expect(inspector.hidden).toBe(false);
    expect(objects.hidden).toBe(true);
    expect(button("Toggle Inspector").disabled).toBe(true);
    expect(button("Toggle objects and layers").disabled).toBe(true);
    await click("Close slide templates");
    let finish!: (value: Blob) => void;
    vi.mocked(buildDeckArchive).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await key("s", { metaKey: true });
    expect(host.querySelector(".app-shell")?.getAttribute("aria-busy")).toBe(
      "true",
    );
    expect(button("Toggle Inspector").disabled).toBe(true);
    expect(button("Toggle objects and layers").disabled).toBe(true);
    await key("i", { metaKey: true, altKey: true });
    await key("L", { metaKey: true, shiftKey: true });
    await command("toggleInspector");
    await command("toggleObjectList");
    expect(inspector.hidden).toBe(false);
    expect(objects.hidden).toBe(true);
    await act(async () => finish(new Blob(["archive"])));
    expect(host.querySelector(".app-shell")?.getAttribute("aria-busy")).toBe(
      "false",
    );
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("uses the shared playback Escape and repeat policy in the audience window", async () => {
    deck.slides.push(
      { ...createBlankSlide(), title: "Second" },
      { ...createBlankSlide(), title: "Third" },
    );
    await render("MacIntel");
    await key("p", { metaKey: true, altKey: true });
    const view = host.querySelector<HTMLElement>(".presentation-view")!;
    const counter = () =>
      host.querySelector(".presentation-controls > span")?.textContent;
    expect(counter()).toBe("1 / 3");
    for (const value of [" ", "PageDown", "Home", "End", "Escape", "q"])
      expect((await key(value, { repeat: true }, view)).defaultPrevented).toBe(
        true,
      );
    expect(counter()).toBe("1 / 3");
    expect(host.querySelector(".presentation-view")).toBe(view);
    for (const value of ["Escape", "Q", "Home", "PageDown"])
      expect(
        (await key(value, { shiftKey: true }, view)).defaultPrevented,
      ).toBe(false);
    expect(host.querySelector(".presentation-view")).toBe(view);
    const input = document.createElement("input");
    const video = document.createElement("video");
    const audio = document.createElement("audio");
    const media = document.createElement("div");
    media.className = "video-player";
    const mediaButton = document.createElement("button");
    media.append(mediaButton);
    view.append(input, video, audio, media);
    for (const control of [input, video, audio, mediaButton])
      for (const value of ["Escape", "ArrowRight", " ", "Enter"])
        expect((await key(value, {}, control)).defaultPrevented).toBe(false);
    expect(counter()).toBe("1 / 3");
    expect(host.querySelector(".presentation-view")).toBe(view);
    const next = button("Next step or slide");
    expect((await key(" ", {}, next)).defaultPrevented).toBe(false);
    expect((await key("Enter", {}, next)).defaultPrevented).toBe(false);
    await key("ArrowRight", { shiftKey: true }, view);
    expect(counter()).toBe("2 / 3");
    expect(
      (await key("ArrowRight", { shiftKey: true, repeat: true }, view))
        .defaultPrevented,
    ).toBe(true);
    expect(counter()).toBe("3 / 3");
    await key("ArrowRight", { repeat: true }, view);
    expect(counter()).toBe("3 / 3");
    await key("ArrowLeft", {}, view);
    await key("ArrowLeft", { repeat: true }, view);
    expect(counter()).toBe("1 / 3");
    expect((await key("Escape", {}, next)).defaultPrevented).toBe(true);
    expect(host.querySelector(".presentation-view")).toBeNull();
    expect(await persist()).toEqual(deck);
  });

  it("recovers edited slide transitions and bypasses them for held navigation keys", async () => {
    deck.slides.push(
      { ...createBlankSlide(), title: "Second" },
      {
        ...createBlankSlide(),
        title: "Third",
        transition: { effect: "fade", durationMs: 400, direction: "left" },
      },
    );
    await render("MacIntel");
    await click("Slide 2: Second");
    await click("Document");
    const field = <T extends HTMLInputElement | HTMLSelectElement>(
      label: string,
    ) =>
      [...host.querySelectorAll<HTMLLabelElement>("label.field")].find(
        (item) => item.firstElementChild?.textContent === label,
      )!.control as T;
    const transition = () => field<HTMLSelectElement>("Slide transition");
    const direction = () => field<HTMLSelectElement>("Push direction");
    const duration = () => field<HTMLInputElement>("Transition duration (ms)");
    expect(transition().value).toBe("none");
    await changeField(transition(), "push");
    await changeField(duration(), "750");
    await key("Enter", {}, duration());
    await changeField(direction(), "up");
    expect((await persist()).slides[1].transition).toEqual({
      effect: "push",
      durationMs: 750,
      direction: "up",
    });
    await click("Undo");
    expect(direction().value).toBe("left");
    expect(duration().value).toBe("750");
    await click("Redo");
    const recovered = await persist();
    expect(recovered.slides[1].transition?.direction).toBe("up");

    await act(async () => root.unmount());
    root = createRoot(host);
    vi.mocked(loadRecovery).mockReturnValue(null);
    vi.mocked(loadWorkspaceRecovery).mockResolvedValue({
      deck: recovered,
      savedAt: new Date().toISOString(),
      equationDrafts: [],
    });
    await render("MacIntel");
    await key("p", { metaKey: true, altKey: true });
    const view = host.querySelector<HTMLElement>(".presentation-view")!;
    const running = () => view.querySelector("[data-slide-transition]");
    const counter = () =>
      view.querySelector(".presentation-controls > span")?.textContent;
    expect(counter()).toBe("1 / 3");
    expect(running()).toBeNull();
    await key("ArrowRight", {}, view);
    expect(counter()).toBe("2 / 3");
    expect(running()?.getAttribute("data-slide-transition")).toBe("push");
    await key("ArrowRight", { repeat: true }, view);
    expect(counter()).toBe("3 / 3");
    expect(running()).toBeNull();
  });

  it("ignores repeated canvas deletion and locked nudges without adding undo entries", async () => {
    await render("MacIntel");
    await click("Select Research panel");
    for (const value of ["Delete", "Backspace"])
      expect((await key(value, { repeat: true })).defaultPrevented).toBe(true);
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
    await key("l", { metaKey: true });
    const locked = await persist();
    for (const value of ["ArrowRight", "ArrowDown", "Delete", "Backspace"])
      await key(value);
    expect(await persist()).toEqual(locked);
    await key("z", { metaKey: true });
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
  });

  it("repeats thumbnail arrow navigation and still ignores repeated deletion", async () => {
    deck.slides.push(
      { ...createBlankSlide(), title: "Second" },
      { ...createBlankSlide(), title: "Third" },
    );
    await render("MacIntel");
    const first = host.querySelector<HTMLButtonElement>(".slide-card")!;
    const second = button("Slide 2: Second"),
      third = button("Slide 3: Third");
    const active = () => host.querySelector('.slide-card[aria-current="true"]');
    await act(async () => first.focus());
    await key("ArrowDown", {}, first);
    expect(active()).toBe(second);
    expect(document.activeElement).toBe(second);
    expect(
      (await key("ArrowDown", { repeat: true }, second)).defaultPrevented,
    ).toBe(true);
    expect(active()).toBe(third);
    expect(document.activeElement).toBe(third);
    await key("ArrowDown", { repeat: true }, third);
    for (const value of ["Delete", "Backspace"])
      expect(
        (await key(value, { repeat: true }, third)).defaultPrevented,
      ).toBe(true);
    expect(active()).toBe(third);
    await key("ArrowUp", {}, third);
    await key("ArrowUp", { repeat: true }, second);
    expect(active()).toBe(first);
    expect(document.activeElement).toBe(first);
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
  });

  it("keeps native menu availability synchronized with text focus, selection, thumbnail focus, dialogs, busy work and playback", async () => {
    const bridge = enableDesktop();
    deck.slides.push({ ...createBlankSlide(), title: "Second" });
    const states = (): Partial<Record<DesktopCommand, boolean>> =>
      bridge.setCommandAvailability.mock.calls.at(-1)?.[0] ?? {};
    await render("Linux x86_64", false);
    expect(bridge.setCommandAvailability).toHaveBeenCalled();
    expect(states()).toMatchObject({
      new: true,
      open: true,
      showShortcuts: true,
      save: false,
      exportPptx: false,
      present: false,
      toggleInspector: false,
      toggleObjectList: false,
    });
    await click("Resume previous work");
    expect(states()).toMatchObject({
      save: true,
      exportPptx: true,
      copy: false,
      undo: false,
      lock: false,
      toggleInspector: true,
      toggleObjectList: true,
    });
    await click("Select Research panel");
    expect(states()).toMatchObject({
      copy: true,
      lock: true,
      undo: false,
      bold: false,
    });
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await act(async () => notes.focus());
    expect(states()).toMatchObject({
      copy: true,
      cut: true,
      paste: true,
      undo: true,
      redo: true,
      selectAll: true,
      save: true,
      present: false,
      toggleInspector: false,
      toggleObjectList: false,
    });
    const second = button("Slide 2: Second");
    await act(async () => second.focus());
    expect(states()).toMatchObject({ duplicate: true });
    await key("N", { metaKey: true, shiftKey: true }, second);
    expect(states()).toMatchObject({
      new: false,
      open: false,
      save: false,
      copy: false,
      present: false,
      exportPptx: false,
      toggleInspector: false,
    });
    await click("Close slide templates");
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await act(async () => canvas.focus());
    let finish!: (value: Blob) => void;
    vi.mocked(buildDeckArchive).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await key("s", { metaKey: true }, canvas);
    expect(states()).toMatchObject({
      save: false,
      copy: false,
      undo: false,
      present: false,
      exportPptx: false,
      toggleInspector: false,
      toggleObjectList: false,
      showShortcuts: true,
    });
    const archive = new Blob(["archive"]);
    Object.defineProperty(archive, "arrayBuffer", {
      value: async () => new Uint8Array([1]).buffer,
    });
    await act(async () => finish(archive));
    await key("p", { metaKey: true, altKey: true }, canvas);
    expect(host.querySelector(".presentation-view")).toBeTruthy();
    expect(states()).toMatchObject({
      save: false,
      copy: false,
      undo: false,
      present: false,
      exportPptx: false,
      toggleInspector: false,
      toggleObjectList: false,
    });
    await key("Escape");
    expect(states()).toMatchObject({
      save: true,
      toggleInspector: true,
      toggleObjectList: true,
    });
    expect(await persist()).toEqual(deck);
  });

  it.each([
    ["Alt+Shift+E", "E", { altKey: true, shiftKey: true, code: "KeyE" }],
    ["Ctrl+Alt+=", "=", { ctrlKey: true, altKey: true, code: "Equal" }],
  ] as const)(
    "opens the popup and focuses LaTeX source after Linux equation insertion with %s",
    async (_label, value, options) => {
      enableLocalLatex();
      const equations = await import("../src/lib/equations");
      vi.spyOn(equations, "renderEquation").mockResolvedValue({
        svg: "<svg></svg>",
        width: 160,
        height: 80,
      });
      // The desktop Linux profile overrides misleading browser metadata.
      await render("MacIntel");
      await click("Toggle Inspector");
      const inspector = host.querySelector<HTMLElement>(
        '[aria-label="Inspector panel"]',
      )!;
      const canvas = host.querySelector<HTMLElement>(
        '[aria-label="Slide canvas"]',
      )!;
      expect(inspector.hidden).toBe(true);
      await act(async () => canvas.focus());
      expect((await key(value, options, canvas)).defaultPrevented).toBe(true);
      await act(async () => vi.advanceTimersByTimeAsync(0));
      expect(inspector.hidden).toBe(true);
      expect(document.activeElement).toBe(equationField());
      expect(equationField().value).toBe("E = mc^2");
      expect((await persist()).slides[0].objects.at(-1)).toMatchObject({
        type: "equation",
        latex: "E = mc^2",
      });
      await click("Close equation editor");
      await act(async () => canvas.focus());
      await key("z", { ctrlKey: true }, canvas);
      expect(await persist()).toEqual(deck);
    },
  );

  it.each(["MacIntel", "Win32", "Linux x86_64"])(
    "keeps popup drafts on close and applies with one undo step on %s",
    async (platform) => {
      const equation = addEquation("mathjax");
      const equations = await import("../src/lib/equations");
      vi.spyOn(equations, "renderEquation").mockResolvedValue({
        svg: '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0H20" /></svg>',
        width: 160,
        height: 80,
      });
      await render(platform);
      await click("Select Local equation");
      expect(host.querySelector('[aria-label="LaTeX source"]')).toBeNull();
      await click("Edit equation");
      const source = equationField();
      expect(document.activeElement).toBe(source);
      expect(source.closest('[role="dialog"]')).toBeTruthy();
      const nextSource = String.raw`x = \frac{1}{2}`;
      await changeField(source, nextSource);
      await key("Escape", {}, source);
      expect(host.querySelector(".equation-editor-dialog")).toBeNull();
      expect(await persist()).toEqual(deck);
      await click("Edit equation");
      expect(equationField().value).toBe(nextSource);
      await act(async () => vi.advanceTimersByTimeAsync(230));
      expect(button("Apply equation").disabled).toBe(false);
      await key(
        "Enter",
        { metaKey: platform === "MacIntel", ctrlKey: platform !== "MacIntel" },
        equationField(),
      );
      expect(host.querySelector(".equation-editor-dialog")).toBeNull();
      expect(
        (await persist()).slides[0].objects.find(
          (object) => object.id === equation.id,
        ),
      ).toMatchObject({ latex: nextSource });
      await key("z", {
        metaKey: platform === "MacIntel",
        ctrlKey: platform !== "MacIntel",
      });
      expect(await persist()).toEqual(deck);
    },
  );

  it("cancels a pending local compile on popup close and ignores its late result", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    let finishCompile!: (result: TexResult) => void;
    bridge.compileTex.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishCompile = resolve;
        }),
    );
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    await command("compileEquation");
    const jobId = bridge.compileTex.mock.calls[0][0].jobId;
    await click("Close equation editor");
    expect(bridge.cancelCompile).toHaveBeenCalledWith(jobId);
    await act(async () => finishCompile(compiledEquation));
    await click("Edit equation");
    expect(button("Apply equation").disabled).toBe(true);
    expect(host.querySelector(".equation-preview path")).toBeNull();
    expect(await persist()).toEqual(deck);
  });

  it("keeps native text clipboard commands inside the equation popup and blocks canvas commands", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    Object.defineProperty(document, "execCommand", {
      value: vi.fn().mockReturnValue(true),
      configurable: true,
    });
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    for (const action of [
      "copy",
      "cut",
      "paste",
      "undo",
      "redo",
      "selectAll",
    ] as const)
      await command(action);
    expect(
      vi.mocked(document.execCommand).mock.calls.map(([action]) => action),
    ).toEqual(["copy", "cut", "paste", "undo", "redo", "selectAll"]);
    await command("save");
    await key("F5", {}, equationField());
    expect(bridge.saveDocument).not.toHaveBeenCalled();
    expect(host.querySelector(".presentation-view")).toBeNull();
    expect(await persist()).toEqual(deck);
  });

  it("compiles the Linux equation draft with Ctrl+Shift+Enter and changes the deck only after Apply", async () => {
    const bridge = enableLocalLatex();
    const equation = addEquation();
    await render("MacIntel");
    await click("Select Local equation");
    await click("Edit equation");
    const source = equationField();
    const preamble = equationField("LaTeX preamble");
    const nextSource = String.raw`\chi = \mathbb{R}`;
    const nextPreamble = String.raw`\usepackage{amsmath,amsfonts,amssymb}
\newcommand{\field}{\mathbb{R}}`;
    await changeField(source, nextSource);
    await changeField(preamble, nextPreamble);
    await act(async () => source.focus());
    expect(button("Undo").disabled).toBe(true);
    expect(button("Apply equation").disabled).toBe(true);
    expect(
      (await key("Enter", { ctrlKey: true, shiftKey: true }, source))
        .defaultPrevented,
    ).toBe(true);
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    expect(bridge.compileTex.mock.calls[0][0]).toMatchObject({
      jobId: expect.any(String),
      source: nextSource,
      preamble: nextPreamble,
      engine: "latex",
      displayMode: equation.displayMode,
      fontSize: equation.style.fontSize ?? deck.theme.equation.fontSize,
      color: equation.style.color ?? deck.theme.equation.color,
    });
    expect(host.querySelector(".equation-preview path")).toBeTruthy();
    expect(button("Apply equation").disabled).toBe(false);
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
    await click("Apply equation");
    const applied = await persist();
    expect(applied.slides[0].objects.at(-1)).toMatchObject({
      latex: nextSource,
      renderer: "local-latex",
      localTex: {
        preamble: nextPreamble,
        render: { width: 160, height: 80 },
      },
      transform: { width: 160, height: 80 },
    });
    expect(button("Undo").disabled).toBe(false);
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await act(async () => canvas.focus());
    await key("z", { ctrlKey: true }, canvas);
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
  });

  it("shares Linux native compile availability with the equation source and preamble", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    const states = (): Partial<Record<DesktopCommand, boolean>> =>
      bridge.setCommandAvailability.mock.calls.at(-1)?.[0] ?? {};
    const source = equationField();
    await act(async () => source.focus());
    expect(states()).toMatchObject({ compileEquation: true });
    await command("compileEquation");
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    const preamble = equationField("LaTeX preamble");
    await changeField(
      preamble,
      String.raw`\usepackage{amsmath}\newcommand{\x}{x}`,
    );
    await act(async () => preamble.focus());
    expect(states()).toMatchObject({ compileEquation: true });
    await key("Enter", { ctrlKey: true, shiftKey: true }, preamble);
    expect(bridge.compileTex).toHaveBeenCalledTimes(2);
    expect(bridge.compileTex.mock.calls[1][0]).toMatchObject({
      preamble: preamble.value,
      source: source.value,
    });
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await act(async () => notes.focus());
    expect(states()).toMatchObject({ compileEquation: false });
    await command("compileEquation");
    expect(bridge.compileTex).toHaveBeenCalledTimes(2);
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("compiles the selected Linux equation from the canvas and opens the equation popup through keyboard or native menu", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    await render("Linux x86_64");
    await click("Select Local equation");
    const inspector = host.querySelector<HTMLElement>(
      '[aria-label="Inspector panel"]',
    )!;
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await click("Toggle Inspector");
    expect(inspector.hidden).toBe(true);
    expect(document.activeElement).toBe(canvas);
    await key("Enter", { ctrlKey: true, shiftKey: true }, canvas);
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    expect(inspector.hidden).toBe(true);
    expect(host.querySelector(".equation-editor-dialog")).toBeTruthy();
    await click("Close equation editor");
    expect(inspector.hidden).toBe(true);
    await command("compileEquation");
    expect(bridge.compileTex).toHaveBeenCalledTimes(2);
    expect(inspector.hidden).toBe(true);
    expect(host.querySelector(".equation-editor-dialog")).toBeTruthy();
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("keeps failed or unsafe Linux compile results out of the preview and deck", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    bridge.compileTex.mockRejectedValueOnce(
      new Error("LaTeX exited with code 1"),
    );
    bridge.compileTex.mockResolvedValueOnce({
      ...compiledEquation,
      svg: '<svg xmlns="http://www.w3.org/2000/svg"><script>window.injected = true</script></svg>',
    });
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    const source = equationField();
    await act(async () => source.focus());
    await key("Enter", { ctrlKey: true, shiftKey: true }, source);
    expect(host.querySelector(".equation-preview")?.textContent).toContain(
      "LaTeX exited with code 1",
    );
    expect(button("Apply equation").disabled).toBe(true);
    await key("Enter", { ctrlKey: true, shiftKey: true }, source);
    expect(bridge.compileTex).toHaveBeenCalledTimes(2);
    expect(host.querySelector(".equation-preview script")).toBeNull();
    expect(host.querySelector(".equation-preview svg")).toBeNull();
    expect(button("Apply equation").disabled).toBe(true);
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("does not compile on repeated, composing, legacy IME, AltGraph or consumed Linux events", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    const source = equationField();
    await act(async () => source.focus());
    for (const options of [
      { repeat: true },
      { isComposing: true },
      { keyCode: 229 },
    ])
      await key("Enter", { ctrlKey: true, shiftKey: true, ...options }, source);
    const altGraph = new KeyboardEvent("keydown", {
      key: "Enter",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    Object.defineProperty(altGraph, "getModifierState", {
      value: (name: string) => name === "AltGraph",
    });
    await act(async () => source.dispatchEvent(altGraph));
    expect(altGraph.defaultPrevented).toBe(false);
    const consumed = new KeyboardEvent("keydown", {
      key: "Enter",
      ctrlKey: true,
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    consumed.preventDefault();
    await act(async () => source.dispatchEvent(consumed));
    expect(bridge.compileTex).not.toHaveBeenCalled();
    await key("Enter", { ctrlKey: true, shiftKey: true }, source);
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    expect(await persist()).toEqual(deck);
  });

  it.each([
    "browser",
    "unavailable TeX",
    "unavailable engine",
    "MathJax",
    "no selection",
    "locked equation",
    "locked group",
    "multiple selected objects",
  ] as const)(
    "disables Linux compile for %s without starting a job or adding history",
    async (condition) => {
      const bridge = condition === "browser" ? undefined : enableLocalLatex();
      const equation = addEquation(
        condition === "MathJax" ? "mathjax" : "local-latex",
      );
      if (condition === "unavailable TeX")
        bridge!.detectTex.mockResolvedValue({
          available: false,
          engines: [],
          sandbox: { available: false },
        });
      if (condition === "unavailable engine")
        equation.localTex!.engine = "xelatex";
      if (condition === "locked equation") equation.locked = true;
      if (condition === "locked group") {
        equation.groupId = "locked-equation-group";
        deck.slides[0].objects[0].groupId = equation.groupId;
        deck.slides[0].objects[0].locked = true;
      }
      await render("Linux x86_64");
      if (condition !== "no selection") await click("Select Local equation");
      if (condition === "multiple selected objects")
        await key("a", { ctrlKey: true });
      const source = host.querySelector<HTMLTextAreaElement>(
        'textarea[aria-label="LaTeX source"]',
      );
      if (source) await act(async () => source.focus());
      await key("Enter", { ctrlKey: true, shiftKey: true }, source ?? window);
      if (bridge) {
        await command("compileEquation");
        expect(bridge.compileTex).not.toHaveBeenCalled();
        expect(
          bridge.setCommandAvailability.mock.calls.at(-1)?.[0],
        ).toMatchObject({
          compileEquation: false,
        });
      }
      expect(host.querySelector(".presentation-view")).toBeNull();
      expect(button("Undo").disabled).toBe(true);
      expect(await persist()).toEqual(deck);
    },
  );

  it("blocks additional Linux compile jobs while a compile or save is pending", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    let finishCompile!: (result: TexResult) => void;
    bridge.compileTex.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishCompile = resolve;
        }),
    );
    await render("Linux x86_64");
    await click("Select Local equation");
    await click("Edit equation");
    const source = equationField();
    await act(async () => source.focus());
    // Both dispatches arrive before React updates compileBusy. The active job
    // guard must still start one process when native and renderer routes race.
    await act(async () => {
      source.dispatchEvent(
        new KeyboardEvent("keydown", {
          key: "Enter",
          ctrlKey: true,
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      );
      nativeBridge.command!("compileEquation");
    });
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    expect(button("Compiling…").disabled).toBe(true);
    expect(bridge.setCommandAvailability.mock.calls.at(-1)?.[0]).toMatchObject({
      compileEquation: false,
    });
    await key("Enter", { ctrlKey: true, shiftKey: true }, source);
    await command("compileEquation");
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    await act(async () => finishCompile(compiledEquation));
    let finishSave!: (value: Blob) => void;
    vi.mocked(buildDeckArchive).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishSave = resolve;
        }),
    );
    await click("Close equation editor");
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await key("s", { ctrlKey: true }, canvas);
    expect(host.querySelector(".app-shell")?.getAttribute("aria-busy")).toBe(
      "true",
    );
    await key("Enter", { ctrlKey: true, shiftKey: true }, source);
    await command("compileEquation");
    expect(bridge.compileTex).toHaveBeenCalledOnce();
    expect(bridge.setCommandAvailability.mock.calls.at(-1)?.[0]).toMatchObject({
      compileEquation: false,
    });
    const archive = new Blob(["archive"]);
    Object.defineProperty(archive, "arrayBuffer", {
      value: async () => new Uint8Array([1]).buffer,
    });
    await act(async () => finishSave(archive));
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
  });

  it("leaves Linux notes, thumbnails, dialogs, inline text and playback in charge of Ctrl+Shift+Enter", async () => {
    const bridge = enableLocalLatex();
    addEquation();
    await render("Linux x86_64");
    await click("Select Local equation");
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await act(async () => notes.focus());
    expect(
      (await key("Enter", { ctrlKey: true, shiftKey: true }, notes))
        .defaultPrevented,
    ).toBe(false);
    await command("compileEquation");
    const thumbnail = button("Slide 1: First slide");
    await act(async () => thumbnail.focus());
    await key("Enter", { ctrlKey: true, shiftKey: true }, thumbnail);
    await command("compileEquation");
    await key("m", { ctrlKey: true }, thumbnail);
    const dialog = host.querySelector('[role="dialog"]')!;
    expect(dialog).toBeTruthy();
    await key("Enter", { ctrlKey: true, shiftKey: true }, dialog);
    await command("compileEquation");
    await click("Close slide templates");
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await act(async () => canvas.focus());
    // Ctrl+Enter keeps its existing presentation alias outside equation editing.
    await key("Enter", { ctrlKey: true }, canvas);
    const view = host.querySelector<HTMLElement>(".presentation-view")!;
    expect(view).toBeTruthy();
    await key("Enter", { ctrlKey: true, shiftKey: true }, view);
    await command("compileEquation");
    expect(host.querySelector(".presentation-view")).toBeTruthy();
    await key("Escape", {}, view);
    await click("Text");
    const inline = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Edit text on slide"]',
    )!;
    expect(document.activeElement).toBe(inline);
    expect(
      (await key("Enter", { ctrlKey: true, shiftKey: true }, inline))
        .defaultPrevented,
    ).toBe(false);
    await command("compileEquation");
    expect(document.activeElement).toBe(inline);
    expect(bridge.compileTex).not.toHaveBeenCalled();
  });

  it.each(["darwin", "win32"])(
    "does not activate the Linux compile binding on the %s desktop host",
    async (platform) => {
      const bridge = enableLocalLatex();
      bridge.platform = platform;
      addEquation();
      await render("Linux x86_64");
      await click("Select Local equation");
      await click("Edit equation");
      const source = equationField();
      await act(async () => source.focus());
      expect(
        (await key("Enter", { ctrlKey: true, shiftKey: true }, source))
          .defaultPrevented,
      ).toBe(false);
      await command("compileEquation");
      expect(bridge.compileTex).not.toHaveBeenCalled();
      expect(await persist()).toEqual(deck);
    },
  );

  it("returns focus to the visible File trigger after dismissing help opened from its menu", async () => {
    await render("Linux x86_64");
    const trigger = host.querySelector<HTMLElement>(
      '[aria-label="File menu"]',
    )!;
    await act(async () => trigger.focus());
    await key("ArrowDown", {}, trigger);
    await act(async () => button("Keyboard shortcuts").focus());
    await click("Keyboard shortcuts");
    await act(() => vi.dynamicImportSettled());
    expect(
      host.querySelector('[role="dialog"]')?.contains(document.activeElement),
    ).toBe(true);
    await key("Escape", {}, document.activeElement!);
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(trigger.closest("details")?.open).toBe(false);
    expect(document.activeElement).toBe(trigger);
    expect(await persist()).toEqual(deck);
  });

  it("keeps Delete and Backspace on a pointer-opened menu trigger from deleting selected canvas objects", async () => {
    await render("Linux x86_64");
    await click("Select Research panel");
    const trigger = host.querySelector<HTMLElement>(
      '[aria-label="File menu"]',
    )!;
    await act(async () => {
      trigger.focus();
      trigger.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          detail: 1,
        }),
      );
    });
    expect(trigger.closest("details")?.open).toBe(true);
    expect(document.activeElement).toBe(trigger);
    for (const value of ["Delete", "Backspace"]) {
      await key(value, {}, trigger);
      expect(await persist()).toEqual(deck);
      expect(button("Undo").disabled).toBe(true);
      expect(button("Select Research panel").getAttribute("aria-pressed")).toBe(
        "true",
      );
    }
  });

  it("routes F5 from a focused menu trigger to presentation and prevents browser reload", async () => {
    await render("Linux x86_64");
    const trigger = host.querySelector<HTMLElement>(
      '[aria-label="File menu"]',
    )!;
    await act(async () => {
      trigger.focus();
      trigger.dispatchEvent(
        new MouseEvent("click", {
          bubbles: true,
          cancelable: true,
          detail: 1,
        }),
      );
    });
    const event = await key("F5", {}, trigger);
    expect(event.defaultPrevented).toBe(true);
    expect(host.querySelector(".presentation-view")).toBeTruthy();
    expect(trigger.closest("details")?.open).toBe(false);
    expect(await persist()).toEqual(deck);
  });

  it("closes Export with Escape while preserving the canvas selection and its existing Undo step", async () => {
    await render("Linux x86_64");
    await click("Select Research panel");
    const canvas = host.querySelector<HTMLElement>(
      '[aria-label="Slide canvas"]',
    )!;
    await key("ArrowRight", {}, canvas);
    const edited = await persist();
    expect(edited).not.toEqual(deck);
    expect(button("Undo").disabled).toBe(false);
    const trigger = button("Export");
    await act(async () => trigger.focus());
    expect((await key("ArrowDown", {}, trigger)).defaultPrevented).toBe(true);
    const action = host.querySelector<HTMLButtonElement>(
      ".dropdown:not([hidden]) button",
    )!;
    expect(document.activeElement).toBe(action);
    expect((await key("Escape", {}, action)).defaultPrevented).toBe(true);
    expect(host.querySelector(".dropdown:not([hidden])")).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(button("Select Research panel").getAttribute("aria-pressed")).toBe(
      "true",
    );
    expect(button("Undo").disabled).toBe(false);
    expect(await persist()).toEqual(edited);
    await key("z", { ctrlKey: true }, trigger);
    expect(await persist()).toEqual(deck);
    expect(button("Undo").disabled).toBe(true);
    expect(exportDeckPptx).not.toHaveBeenCalled();
    expect(exportDeckPdf).not.toHaveBeenCalled();
    expect(exportSlideSvg).not.toHaveBeenCalled();
  });

  it("keeps edited text when Export yields to File, outside focus and a canvas click without overlapping menus", async () => {
    await render("Linux x86_64");
    await click("Text");
    const editor = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Edit text on slide"]',
    )!;
    await changeField(editor, "Keep scientific prose 한글 $x^2$");
    await click("Export");
    expect(host.querySelector(".inline-text-editor")).toBeNull();
    const edited = await persist();
    expect(edited.slides[0].objects).toContainEqual(
      expect.objectContaining({
        type: "text",
        text: "Keep scientific prose 한글 $x^2$",
      }),
    );
    const file = host.querySelector<HTMLElement>('[aria-label="File menu"]')!;
    await act(async () => file.click());
    expect(file.closest("details")?.open).toBe(true);
    expect(host.querySelectorAll("details.toolbar-menu[open]")).toHaveLength(1);
    expect(host.querySelector(".dropdown:not([hidden])")).toBeNull();
    await click("Export");
    expect(file.closest("details")?.open).toBe(false);
    expect(host.querySelectorAll("details.toolbar-menu[open]")).toHaveLength(0);
    expect(host.querySelector(".dropdown:not([hidden])")).toBeTruthy();
    const notes = host.querySelector<HTMLTextAreaElement>(
      'textarea[aria-label="Speaker notes"]',
    )!;
    await act(async () => notes.focus());
    expect(host.querySelector(".dropdown:not([hidden])")).toBeNull();
    expect(document.activeElement).toBe(notes);
    expect(await persist()).toEqual(edited);
    await click("Export");
    const background = host.querySelector<Element>(
      '[aria-label="Slide canvas"] svg.slide-scene > rect',
    )!;
    await act(async () =>
      background.dispatchEvent(
        new MouseEvent("pointerdown", { bubbles: true, cancelable: true }),
      ),
    );
    expect(host.querySelector(".dropdown:not([hidden])")).toBeNull();
    expect(host.querySelectorAll("details.toolbar-menu[open]")).toHaveLength(0);
    expect(await persist()).toEqual(edited);
    expect(exportDeckPptx).not.toHaveBeenCalled();
    expect(exportDeckPdf).not.toHaveBeenCalled();
    expect(exportSlideSvg).not.toHaveBeenCalled();
  });

  it("routes F5 from an open Export action to presentation without reload, export or a canvas edit", async () => {
    await render("Linux x86_64");
    await click("Select Research panel");
    await click("Export");
    const action = host.querySelector<HTMLButtonElement>(
      ".dropdown:not([hidden]) button",
    )!;
    expect(document.activeElement).toBe(action);
    expect((await key("F5", {}, action)).defaultPrevented).toBe(true);
    const view = host.querySelector<HTMLElement>(".presentation-view")!;
    expect(view).toBeTruthy();
    expect(host.querySelector(".dropdown:not([hidden])")).toBeNull();
    expect(await persist()).toEqual(deck);
    await key("Escape", {}, view);
    expect(host.querySelector(".presentation-view")).toBeNull();
    expect(button("Undo").disabled).toBe(true);
    expect(await persist()).toEqual(deck);
    expect(exportDeckPptx).not.toHaveBeenCalled();
    expect(exportDeckPdf).not.toHaveBeenCalled();
    expect(exportSlideSvg).not.toHaveBeenCalled();
  });
});
