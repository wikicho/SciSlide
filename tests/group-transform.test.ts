import { describe, expect, it } from "vitest";
import { lineWorldEndpoints, shapeFromDrag } from "../src/lib/drawing";
import {
  getGroupTransformSelection,
  groupScaleLimits,
  rotateGroupSelection,
  scaleGroupSelection,
} from "../src/lib/group-transform";
import type {
  EquationObject,
  FigureObject,
  TextObject,
  Transform,
} from "../src/lib/model";

function member(id: string, frame: Partial<Transform> = {}) {
  return {
    id,
    name: id,
    groupId: "research-group",
    visible: true,
    locked: false,
    opacity: 1,
    metadata: {},
    transform: { x: 20, y: 20, width: 50, height: 30, rotation: 0, ...frame },
  };
}

function text(frame?: Partial<Transform>): TextObject {
  return {
    ...member("content", frame),
    type: "text",
    text: "Series $A$",
    textStyles: [{ start: 0, end: 6, color: "#102030" }],
    fontFamily: "Inter",
    fontSize: 20,
    fontWeight: 400,
    color: "#202020",
    align: "left",
  };
}

function equation(frame?: Partial<Transform>): EquationObject {
  return {
    ...member("formula", frame),
    type: "equation",
    latex: "a+b",
    style: { fontSize: 36 },
    renderer: "local-latex",
    displayMode: true,
    description: "Example equation",
    localTex: { engine: "xelatex", preamble: "" },
  };
}

describe("whole-group transforms", () => {
  it("requires one complete unlocked group and includes hidden members", () => {
    const caption = text();
    const formula = { ...equation(), visible: false };
    const graph = { ...text(), id: "free", groupId: undefined };
    const objects = [caption, graph, formula];
    expect(getGroupTransformSelection(objects, [caption.id])?.members).toEqual([
      caption,
      formula,
    ]);
    expect(getGroupTransformSelection(objects, [formula.id])).toBeNull();
    expect(
      getGroupTransformSelection(objects, [caption.id, graph.id]),
    ).toBeNull();
    formula.visible = true;
    expect(getGroupTransformSelection(objects, [caption.id])).toBeNull();
    expect(
      getGroupTransformSelection(objects, [caption.id, formula.id])?.groupId,
    ).toBe(caption.groupId);
    formula.locked = true;
    formula.visible = false;
    expect(
      getGroupTransformSelection(objects, [caption.id, formula.id]),
    ).toBeNull();
  });

  it("scales stored geometry and styling about a fixed pivot without changing source or crops", () => {
    const caption = text({ rotation: 20 });
    const formula = { ...equation(), renderScale: 0.75 };
    const figure: FigureObject = {
      ...member("figure", { x: 30 }),
      type: "figure",
      assetId: "plot",
      alt: "Fit residuals",
      crop: { x: 0.2, y: 0.1, width: 0.5, height: 0.5 },
    };
    const rect = {
      ...shapeFromDrag("rect", { x: 10, y: 19 }, { x: 60, y: 39 }),
      groupId: caption.groupId,
    };
    const objects = [caption, formula, figure, rect];
    const group = getGroupTransformSelection(
      objects,
      objects.map((object) => object.id),
    )!;
    const scaled = scaleGroupSelection(group, 2, { x: 10, y: 10 });
    expect(scaled.map((object) => object.id)).toEqual(
      objects.map((object) => object.id),
    );
    expect(scaled.every((object) => object.groupId === caption.groupId)).toBe(
      true,
    );
    expect(scaled[0]).toMatchObject({
      transform: { x: 30, y: 30, width: 100, height: 60, rotation: 20 },
      text: caption.text,
      textStyles: caption.textStyles,
      fontSize: 40,
    });
    expect(scaled[1]).toMatchObject({
      renderScale: 1.5,
      latex: formula.latex,
      style: formula.style,
      localTex: formula.localTex,
    });
    expect(scaled[2]).toMatchObject({
      crop: figure.crop,
      assetId: figure.assetId,
    });
    expect(scaled[3]).toMatchObject({ strokeWidth: 6, cornerRadius: 24 });
    expect(caption.fontSize).toBe(20);
    expect(scaleGroupSelection(group, 1 + 1e-11)).toBe(group.members);
  });

  it("keeps the world endpoints of rotated horizontal lines proportional when scaled down", () => {
    const arrow = {
      ...shapeFromDrag("arrow", { x: 10, y: 20 }, { x: 60, y: 20 }),
      groupId: "research-group",
    };
    arrow.transform.rotation = 25;
    const caption = text();
    const group = getGroupTransformSelection(
      [caption, arrow],
      [caption.id, arrow.id],
    )!;
    const endpoints = lineWorldEndpoints(arrow);
    const pivot = { x: 100, y: 100 };
    const [, scaled] = scaleGroupSelection(group, 0.5, pivot);
    if (scaled.type !== "shape") throw new Error("Expected the scaled arrow.");
    expect(scaled.transform.height).toBe(0.01);
    expect(scaled.endArrow).toBe(true);
    const actual = lineWorldEndpoints(scaled);
    for (const end of ["start", "end"] as const) {
      expect(actual[end].x).toBeCloseTo((endpoints[end].x + pivot.x) / 2);
      expect(actual[end].y).toBeCloseTo((endpoints[end].y + pivot.y) / 2);
    }
  });

  it("rotates native members around the group's visual center using measured metrics", () => {
    const formula = equation({ width: 25, height: 10 });
    const caption = { ...text({ x: 100 }), autoFit: "content" } as const;
    const objects = [formula, caption];
    const group = getGroupTransformSelection(
      objects,
      objects.map((object) => object.id),
      {
        [formula.id]: { width: 60, height: 30 },
        [caption.id]: { width: 80, height: 40 },
      },
    )!;
    expect(group.bounds).toEqual({ x: 20, y: 20, width: 160, height: 40 });
    const [rotatedFormula, rotatedCaption] = rotateGroupSelection(group, 90);
    expect(rotatedFormula.transform).toMatchObject({
      width: 25,
      height: 10,
      rotation: 90,
    });
    expect(rotatedFormula.transform.x).toBeCloseTo(75);
    expect(rotatedFormula.transform.y).toBeCloseTo(-25);
    expect(rotatedCaption.transform.x).toBeCloseTo(60);
    expect(rotatedCaption.transform.y).toBeCloseTo(60);
    expect(rotatedCaption.transform.rotation).toBe(90);
    expect(rotateGroupSelection(group, 720)).toBe(group.members);
  });

  it("reports the common scale limits and rejects changes outside them without partial edits", () => {
    const caption = { ...text(), fontSize: 100 };
    const shape = {
      ...shapeFromDrag("rect", { x: 400_000, y: 100 }, { x: 400_050, y: 130 }),
      groupId: caption.groupId,
      strokeWidth: 250,
    };
    const objects = [caption, shape];
    const group = getGroupTransformSelection(
      objects,
      objects.map((object) => object.id),
    )!;
    expect(groupScaleLimits(group)).toEqual({ min: 0.04, max: 4 });
    const pivot = { x: 0, y: 0 };
    const limits = groupScaleLimits(group, pivot);
    expect(limits).toEqual({ min: 0.04, max: 2.5 });
    expect(scaleGroupSelection(group, limits.min, pivot)[0]).toMatchObject({
      fontSize: 4,
    });
    expect(scaleGroupSelection(group, limits.max, pivot)[1].transform.x).toBe(
      1_000_000,
    );
    expect(() => scaleGroupSelection(group, 2.6, pivot)).toThrow(
      /horizontal position/,
    );
    expect(() => scaleGroupSelection(group, 0.03, pivot)).toThrow(/font size/);
    expect(caption.fontSize).toBe(100);
    expect(shape.transform.x).toBe(400_000);
  });
});
