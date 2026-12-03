// @vitest-environment node
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it, vi } from "vitest";
import {
  initializeHeadlessDom,
  renderAgentPdf,
  renderAgentSvg,
} from "../src/cli/render";
import { createPosterDeck } from "../src/lib/poster";
import { buildDeckArchive, readDeckArchive } from "../src/lib/persistence";
import type { PosterSettings } from "../src/lib/model";

// Exercise the actual SVG converter and PDF page units, including the same
// native archive used by the desktop and browser save/open paths.
vi.mock("svg2pdf.js", () => import("svg2pdf.js/dist/svg2pdf.es.js"));

const options = {
  fontsDir: fileURLToPath(new URL("../public/fonts/", import.meta.url)),
};

const cases: Array<{
  settings: PosterSettings;
  widthMm: number;
  heightMm: number;
}> = [
  {
    settings: { paperSize: "A0", orientation: "portrait", columns: 2 },
    widthMm: 841,
    heightMm: 1189,
  },
  {
    settings: { paperSize: "A0", orientation: "landscape", columns: 3 },
    widthMm: 1189,
    heightMm: 841,
  },
  {
    settings: { paperSize: "A1", orientation: "portrait", columns: 3 },
    widthMm: 594,
    heightMm: 841,
  },
  {
    settings: { paperSize: "A1", orientation: "landscape", columns: 2 },
    widthMm: 841,
    heightMm: 594,
  },
];

describe("native poster files and physical-size vector exports", () => {
  beforeAll(async () => {
    await initializeHeadlessDom(options);
  });

  it.each(cases)(
    "preserves $settings.paperSize $settings.orientation in a reopened file and PDF",
    async ({ settings, widthMm, heightMm }) => {
      const original = createPosterDeck(settings);
      const title = original.slides[0].objects.find(
        (object) => object.type === "text" && object.name === "Poster title",
      );
      expect(title?.type).toBe("text");
      if (title?.type !== "text") throw new Error("Missing editable title");
      title.text = "Edited research result";

      const restored = await readDeckArchive(await buildDeckArchive(original));
      expect(restored.documentType).toBe("poster");
      expect(restored.poster).toEqual(settings);
      expect(restored.slideSize).toEqual(original.slideSize);
      expect(restored.slides).toEqual(original.slides);
      expect(restored.pageNumbers?.enabled).toBeFalsy();

      const source = await renderAgentSvg(restored, 0, options);
      const svg = new DOMParser().parseFromString(source, "image/svg+xml");
      expect(svg.querySelector("parsererror")).toBeNull();
      expect(svg.documentElement.getAttribute("viewBox")).toBe(
        `0 0 ${restored.slideSize.width} ${restored.slideSize.height}`,
      );
      expect(svg.querySelector("image,foreignObject")).toBeNull();
      expect(svg.documentElement.textContent).toContain(
        "Edited research result",
      );

      const bytes = await renderAgentPdf(restored, options);
      const pdf = Buffer.from(bytes).toString("latin1");
      expect(pdf).toMatch(/^%PDF-/);
      const page = pdf.match(
        /\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/,
      );
      expect(page).not.toBeNull();
      // PDF points are 1/72 inch. A 0.01 mm tolerance catches page size,
      // orientation and px96 conversion errors without relying on rounding.
      expect((Number(page![1]) * 25.4) / 72).toBeCloseTo(widthMm, 2);
      expect((Number(page![2]) * 25.4) / 72).toBeCloseTo(heightMm, 2);
      expect(pdf).toContain("/FontFile2");
      expect(pdf).not.toContain("/Subtype /Image");
    },
  );
});
