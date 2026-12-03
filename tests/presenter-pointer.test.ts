import { describe, expect, it } from "vitest";
import { readPresenterPointer } from "../src/lib/presenter";

describe("presenter pointer wire format", () => {
  it("accepts edge coordinates and strips unrelated fields from a packet", () => {
    expect(
      readPresenterPointer({ slideId: "slide-1", x: 0, y: 1, other: true }),
    ).toEqual({ slideId: "slide-1", x: 0, y: 1 });
    expect(readPresenterPointer(null)).toBeNull();
  });

  it.each([
    undefined,
    false,
    [],
    { x: 0.5, y: 0.5 },
    { slideId: "contains a space", x: 0.5, y: 0.5 },
    { slideId: "x".repeat(129), x: 0.5, y: 0.5 },
    { slideId: "slide-1", x: 0.5, y: -0.001 },
    { slideId: "slide-1", x: 1.001, y: 0.5 },
    { slideId: "slide-1", x: Number.NaN, y: 0.5 },
    { slideId: "slide-1", x: 0.5, y: Number.POSITIVE_INFINITY },
    { slideId: "slide-1", x: "0.5", y: 0.5 },
  ])("ignores malformed pointer packets (%#)", (value) => {
    expect(readPresenterPointer(value)).toBeUndefined();
  });
});
