// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ChartDialog } from "../src/components/ChartDialog";

describe("scientific chart dialog", () => {
  let host: HTMLDivElement;
  let opener: HTMLButtonElement;
  let root: Root;
  const onApply = vi.fn();
  const onClose = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    onApply.mockReset();
    onClose.mockReset();
    host = document.createElement("div");
    opener = document.createElement("button");
    document.body.append(opener, host);
    opener.focus();
    root = createRoot(host);
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    opener.remove();
    vi.unstubAllGlobals();
  });

  async function choose(label: string, value: string) {
    const field = [...host.querySelectorAll("label")]
      .find((item) => item.firstChild?.textContent?.trim() === label)!
      .querySelector("select")!;
    await act(async () => {
      field.value = value;
      field.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  it("reads local TSV data, previews the chart and reports invalid logarithmic error bars", async () => {
    await act(async () =>
      root.render(createElement(ChartDialog, { onApply, onClose })),
    );
    const submit = host.querySelector<HTMLButtonElement>(
      'button[type="submit"]',
    )!;
    const source = "time (s)\tsignal (V)\terror (V)\n1\t2\t3\n2\t10\t2";
    expect(submit.disabled).toBe(true);
    expect(document.activeElement).toBe(host.querySelector("textarea"));
    const file = new File([source], "measurements.tsv");
    Object.defineProperty(file, "text", { value: async () => source });
    const input = host.querySelector('input[type="file"]')!;
    Object.defineProperty(input, "files", { value: [file] });
    await act(async () =>
      input.dispatchEvent(new Event("change", { bubbles: true })),
    );
    const preview = host.querySelector<HTMLImageElement>(
      'img[alt="Chart preview"]',
    );
    expect(preview?.src).toMatch(/^data:image\/svg\+xml;charset=utf-8,/);
    expect(host.querySelector("textarea")?.value).toBe(source);
    await choose("Y error column", "2");
    await choose("Y scale", "log");
    expect(submit.disabled).toBe(true);
    expect(host.querySelector('[role="status"]')?.textContent).toContain(
      "lower error bound",
    );
    await choose("Y scale", "linear");
    await act(async () => submit.click());
    expect(onApply).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        kind: "scatter",
        source,
        xColumn: 0,
        yColumn: 1,
        errorColumn: 2,
        yScale: "linear",
      }),
    );
  });

  it("edits independent series and submits the mixed plot with shared axes", async () => {
    const initial = {
      kind: "scatter",
      source: "Wavelength,Signal,Fit,Sigma\n1,2,2.5,0.1\n2,3,3.5,0.2",
      xColumn: 0,
      yColumn: 1,
      errorColumn: null,
      xLabel: "Wavelength",
      yLabel: "Signal (V)",
      xScale: "linear",
      yScale: "linear",
    } as const;
    await act(async () =>
      root.render(createElement(ChartDialog, { initial, onApply, onClose })),
    );
    const add = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
      (button) => button.textContent === "Add series",
    )!;
    const findSelect = (name: string) =>
      host.querySelector<HTMLSelectElement>(`select[aria-label="${name}"]`)!;
    const findInput = (name: string) =>
      host.querySelector<HTMLInputElement>(`input[aria-label="${name}"]`)!;
    const select = async (name: string, value: string) =>
      act(async () => {
        const field = findSelect(name);
        field.value = value;
        field.dispatchEvent(new Event("change", { bubbles: true }));
      });
    const edit = async (name: string, value: string) =>
      act(async () => {
        const field = findInput(name);
        Object.getOwnPropertyDescriptor(
          HTMLInputElement.prototype,
          "value",
        )!.set!.call(field, value);
        field.dispatchEvent(new Event("input", { bubbles: true }));
      });
    await act(async () => add.click());
    expect(findSelect("Series 2 Y column").value).toBe("2");
    await act(async () =>
      host
        .querySelector<HTMLButtonElement>('[aria-label="Remove series 2"]')!
        .click(),
    );
    expect(host.querySelectorAll(".chart-dialog-series")).toHaveLength(1);
    await act(async () => add.click());
    await select("Series 2 chart type", "line");
    await select("Series 2 Y error column", "3");
    await edit("Series 2 name", "Quoted fit");
    await edit("Series 2 color", "#224466");
    const preview = host.querySelector<HTMLImageElement>(
      'img[alt="Chart preview"]',
    )!;
    expect(decodeURIComponent(preview.src)).toContain("Quoted fit");
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[type="submit"]')!.click(),
    );
    expect(onApply).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        ...initial,
        series: [
          expect.objectContaining({
            name: "",
            kind: "scatter",
            yColumn: 1,
            errorColumn: null,
          }),
          {
            name: "Quoted fit",
            color: "#224466",
            kind: "line",
            yColumn: 2,
            errorColumn: 3,
          },
        ],
      }),
    );
  });

  it("handles Escape and restores focus to the opener", async () => {
    await act(async () =>
      root.render(createElement(ChartDialog, { onApply, onClose })),
    );
    const field = host.querySelector("textarea")!;
    const event = new KeyboardEvent("keydown", {
      key: "Escape",
      bubbles: true,
      cancelable: true,
    });
    await act(async () => field.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledOnce();
    await act(async () => root.render(null));
    expect(document.activeElement).toBe(opener);
  });
});
