import { expect, it, vi } from "vitest";
import { mathjax } from "@mathjax/src/js/mathjax.js";
import { renderEquation } from "../src/lib/equations";

it("shares active failures without caching errors or leaking equation-local macros", async () => {
  await renderEquation("x+0.31237891", "mathjax-modern", 31, "#123456");
  const convert = vi.spyOn(mathjax, "document");
  try {
    const recursive = String.raw`\newcommand{\queueRetryMacro}{\queueRetryMacro}\queueRetryMacro`;
    const requests = await Promise.allSettled(
      Array.from({ length: 40 }, () =>
        renderEquation(recursive, "mathjax-modern", 31, "#123456"),
      ),
    );
    expect(requests.every((result) => result.status === "rejected")).toBe(true);
    expect(convert).toHaveBeenCalledTimes(1);
    await expect(
      renderEquation(recursive, "mathjax-modern", 31, "#123456"),
    ).rejects.toThrow();
    expect(convert).toHaveBeenCalledTimes(2);
    const defined = String.raw`\newcommand{\queueRetryMacro}{x^2}\queueRetryMacro`;
    const isolated = await Promise.allSettled([
      renderEquation(defined, "mathjax-modern", 31, "#123456"),
      renderEquation(defined, "mathjax-modern", 31, "#123456"),
      renderEquation(
        String.raw`\queueRetryMacro`,
        "mathjax-modern",
        31,
        "#123456",
      ),
    ]);
    expect(isolated.map((result) => result.status)).toEqual([
      "fulfilled",
      "fulfilled",
      "rejected",
    ]);
    expect(convert).toHaveBeenCalledTimes(4);
  } finally {
    convert.mockRestore();
  }
});

it("returns independent metadata to active callers and leaves cached output intact", async () => {
  const latex = String.raw`\Finv+\Game+\nleqslant+\mathbb{01}+\digamma+0.31237891`;
  const results = await Promise.all(
    Array.from({ length: 12 }, () =>
      renderEquation(latex, "mathjax-modern", 31, "#182736"),
    ),
  );
  const original = structuredClone(results[1]);
  expect(results[0]).not.toBe(results[1]);
  expect(results[0].fallbackGlyphs?.length).toBeGreaterThan(0);
  results[0].svg = "mutated";
  results[0].width = 0;
  results[0].fallbackGlyphs!.push(123456);
  expect(results[1]).toEqual(original);
  expect(await renderEquation(latex, "mathjax-modern", 31, "#182736")).toEqual(
    original,
  );
});

it("retries a failed font initialization while rendering requests for other fonts", async () => {
  const { MathJaxFiraFont } =
    await import("@mathjax/mathjax-fira-font/js/svg.js");
  const initialize = vi
    .spyOn(MathJaxFiraFont.prototype, "loadDynamicFiles")
    .mockRejectedValueOnce(new Error("Temporary font initialization failure"));
  const latex = String.raw`x^2+\Finv+\Game+\nleqslant+\mathbb{01}+\digamma`;
  try {
    await expect(
      renderEquation(latex, "mathjax-fira", 32, "#111111"),
    ).rejects.toThrow("Temporary font initialization failure");
    const [stix, fira, modern] = await Promise.all([
      renderEquation(latex, "mathjax-stix2", 32, "#111111"),
      renderEquation(latex, "mathjax-fira", 32, "#111111"),
      renderEquation(latex, "mathjax-modern", 32, "#111111"),
    ]);
    expect(initialize).toHaveBeenCalledTimes(2);
    expect(new Set([stix.svg, fira.svg, modern.svg]).size).toBe(3);
    expect(stix.fallbackGlyphs).toBeUndefined();
    expect(fira.fallbackGlyphs?.length).toBeGreaterThan(0);
    expect(modern.fallbackGlyphs?.length).toBeGreaterThan(0);
    for (const { svg } of [stix, fira, modern]) {
      expect(svg).toContain("<path");
      expect(svg).not.toMatch(/<(?:text|image|use)\b/);
    }
  } finally {
    initialize.mockRestore();
  }
});
