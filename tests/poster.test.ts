import { describe, expect, it } from "vitest";
import { createDemoDeck, validateDeck } from "../src/lib/model";
import type { PosterSettings } from "../src/lib/model";
import {
  createPosterDeck,
  createPosterSlide,
  isPosterDeck,
  POSTER_LAYOUTS,
  POSTER_PAPER_SIZES,
  posterDimensionsLabel,
  posterSize,
} from "../src/lib/poster";

const settings: PosterSettings = {
  paperSize: "A0",
  orientation: "portrait",
  columns: 2,
};

describe("scientific posters", () => {
  it.each(POSTER_PAPER_SIZES)(
    "keeps exact $id physical dimensions in either orientation",
    (paper) => {
      const portrait = posterSize({ ...settings, paperSize: paper.id });
      const landscape = posterSize({
        ...settings,
        paperSize: paper.id,
        orientation: "landscape",
      });
      expect((portrait.width * 25.4) / 96).toBeCloseTo(paper.widthMm, 10);
      expect((portrait.height * 25.4) / 96).toBeCloseTo(paper.heightMm, 10);
      expect(landscape).toEqual({
        width: portrait.height,
        height: portrait.width,
        unit: "px96",
      });
    },
  );

  it.each(
    POSTER_PAPER_SIZES.flatMap((paper) =>
      (["portrait", "landscape"] as const).flatMap((orientation) =>
        ([2, 3] as const).map((columns) => ({
          paperSize: paper.id,
          orientation,
          columns,
        })),
      ),
    ),
  )(
    "creates an editable $paperSize $orientation poster with $columns columns",
    (options) => {
      const deck = validateDeck(createPosterDeck(options));
      expect(isPosterDeck(deck)).toBe(true);
      expect(deck.poster).toEqual(options);
      expect(deck.slides).toHaveLength(1);
      expect(deck.assets).toEqual([]);
      expect(deck.pageNumbers?.enabled).toBe(false);
      const slide = deck.slides[0];
      expect(
        slide.objects.every((object) => object.visible && !object.locked),
      ).toBe(true);
      expect(
        slide.objects.every(
          (object) => object.type === "text" || object.type === "shape",
        ),
      ).toBe(true);
      for (const name of [
        "Poster title",
        "Authors",
        "Affiliations",
        "Introduction heading",
        "Methods heading",
        "Results heading",
        "Conclusions heading",
        "Main figure area",
      ]) {
        expect(slide.objects.some((object) => object.name === name)).toBe(true);
      }
      for (const object of slide.objects) {
        const { x, y, width, height } = object.transform;
        expect(x, object.name).toBeGreaterThanOrEqual(0);
        expect(y, object.name).toBeGreaterThanOrEqual(0);
        expect(x + width, object.name).toBeLessThanOrEqual(
          deck.slideSize.width + 0.001,
        );
        expect(y + height, object.name).toBeLessThanOrEqual(
          deck.slideSize.height + 0.001,
        );
      }
    },
  );

  it("creates fresh objects and settings for every poster and inserted layout", () => {
    const first = createPosterDeck(settings);
    const second = createPosterDeck(settings);
    const extra = POSTER_LAYOUTS.map((layout) =>
      createPosterSlide(layout.id, first),
    );
    const all = [first, second].flatMap((deck) => [
      deck.id,
      ...deck.slides.flatMap((slide) => [
        slide.id,
        ...slide.objects.map((object) => object.id),
      ]),
    ]);
    all.push(
      ...extra.flatMap((slide) => [
        slide.id,
        ...slide.objects.map((object) => object.id),
      ]),
    );
    expect(new Set(all).size).toBe(all.length);
    first.poster!.columns = 3;
    first.slides[0].objects[0].metadata.changed = true;
    expect(second.poster?.columns).toBe(2);
    expect(settings.columns).toBe(2);
    expect(second.slides[0].objects[0].metadata.changed).toBeUndefined();
  });

  it("preserves poster markers in native files while accepting older presentations", () => {
    const saved = JSON.parse(JSON.stringify(createPosterDeck(settings)));
    const poster = validateDeck(saved);
    expect(poster.documentType).toBe("poster");
    expect(poster.poster).toEqual(settings);
    const legacy = createDemoDeck();
    expect(
      validateDeck(JSON.parse(JSON.stringify(legacy))).documentType,
    ).toBeUndefined();
    expect(isPosterDeck(legacy)).toBe(false);
    expect(
      validateDeck({ ...legacy, documentType: "presentation" }).documentType,
    ).toBe("presentation");
  });

  it.each([
    { documentType: "book" },
    { documentType: null },
    { documentType: "poster" },
    { poster: null },
    { poster: { ...settings, paperSize: "A2" } },
    { poster: { ...settings, orientation: "sideways" } },
    { poster: { ...settings, columns: 4 } },
    { poster: { ...settings, columns: "2" } },
  ])("rejects malformed supplied document metadata: %j", (invalid) => {
    expect(() => validateDeck({ ...createDemoDeck(), ...invalid })).toThrow();
  });

  it("allows later size edits and labels their actual physical dimensions", () => {
    const poster = createPosterDeck(settings);
    expect(posterDimensionsLabel(poster)).toBe("A0 · 841 × 1189 mm");
    poster.slideSize.width = (800 * 96) / 25.4;
    expect(() => validateDeck(poster)).not.toThrow();
    expect(posterDimensionsLabel(poster)).toBe("800 × 1189 mm");
    const landscape = createPosterDeck({
      ...settings,
      paperSize: "A1",
      orientation: "landscape",
    });
    expect(posterDimensionsLabel(landscape)).toBe("A1 · 841 × 594 mm");
  });
});
