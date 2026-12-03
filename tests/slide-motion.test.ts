import { describe, expect, it } from "vitest";
import { shapeFromDrag } from "../src/lib/drawing";
import { createBlankSlide } from "../src/lib/model";
import { matchSlideMotion, objectMotionKey } from "../src/lib/slide-motion";

describe("object motion pairs", () => {
  it("matches duplicate ancestry and explicit links while using the visible build", () => {
    const source = shapeFromDrag("rect", { x: 5, y: 5 }, { x: 55, y: 45 });
    const copy: typeof source = {
      ...source,
      id: "copy",
      metadata: { motionOrigin: objectMotionKey(source) },
    };
    const from = { ...createBlankSlide(), objects: [source] };
    const to = { ...createBlankSlide(), objects: [copy] };
    expect(matchSlideMotion(from, 0, to, 0).get(copy.id)).toBe(source);
    copy.metadata = { motionLink: "explicit" };
    source.metadata.motionLink = "explicit";
    source.build = { step: 3, effect: "appear", durationMs: 300 };
    expect(matchSlideMotion(from, 0, to, 0).size).toBe(0);
    expect(matchSlideMotion(from, 3, to, 0).get(copy.id)).toBe(source);
    to.objects.push({ ...copy, id: "ambiguous" });
    expect(matchSlideMotion(from, 3, to, 0).size).toBe(0);
  });
});
