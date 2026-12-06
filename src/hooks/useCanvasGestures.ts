import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent, RefObject } from "react";
import {
  editableSelection,
  expandSelection,
  isLineShape,
  isObjectLocked,
  lineWorldEndpoints,
  moveLineEndpoint,
  objectBounds,
  selectionBounds,
  shapeFromDrag,
  type Point,
} from "../lib/drawing";
import { canvasPosition } from "../lib/editor-input";
import {
  getGroupTransformSelection,
  groupScaleLimits,
  rotateGroupSelection,
  scaleGroupSelection,
  type GroupTransformSelection,
} from "../lib/group-transform";
import type { Deck, ShapeObject, Slide, SlideObject } from "../lib/model";
import {
  resizeObjectFromCorner,
  type ObjectResizeCorner,
} from "../lib/object-resize";
import type { KeyboardPlatform } from "../lib/shortcuts";
import { snapMove, snapResize, type SmartGuide } from "../lib/smart-guides";

interface CanvasGestureOptions {
  deck: Deck;
  deckRef: RefObject<Deck>;
  slide: Slide;
  selected: string[];
  setSelected: (ids: string[]) => void;
  metrics: Record<string, { width: number; height: number }>;
  grid: boolean;
  smartGuides: boolean;
  keyboardPlatform: KeyboardPlatform;
  blocked: boolean;
  change: (mutate: (deck: Deck) => void) => void;
  notify: (message: string) => void;
}

function pointerRotationDelta(
  start: Point,
  end: Point,
  center: Point,
  snap: boolean,
) {
  const angle = (point: Point) =>
    Math.atan2(point.y - center.y, point.x - center.x);
  const degrees =
    ((((angle(end) - angle(start)) * 180) / Math.PI + 540) % 360) - 180;
  return snap ? Math.round(degrees / 15) * 15 : degrees;
}

export function useCanvasGestures({
  deck,
  deckRef,
  slide,
  selected,
  setSelected,
  metrics,
  grid,
  smartGuides,
  keyboardPlatform,
  blocked,
  change,
  notify,
}: CanvasGestureOptions) {
  const [preview, setPreview] = useState<Record<string, SlideObject>>({});
  const [drawingTool, setDrawingTool] = useState<ShapeObject["shape"] | null>(
    null,
  );
  const [draftShape, setDraftShape] = useState<ShapeObject | undefined>();
  const [guides, setGuides] = useState<SmartGuide[]>([]);
  const activeGroup = useMemo(
    () => getGroupTransformSelection(slide.objects, selected, metrics),
    [slide.objects, selected, metrics],
  );
  const gesture = useRef<{
    mode:
      | "drag"
      | "resize"
      | "draw"
      | "endpoint"
      | "rotate"
      | "group-scale"
      | "group-rotate";
    kind?: ShapeObject["shape"];
    endpoint?: "start" | "end";
    corner?: ObjectResizeCorner;
    rotationCenter?: Point;
    group?: GroupTransformSelection;
    slideId: string;
    deckId: string;
    start: { x: number; y: number };
    objects: SlideObject[];
    metrics?: Record<string, { width: number; height: number }>;
    current: Record<string, SlideObject>;
    svg: SVGSVGElement;
    pointerId: number;
  } | null>(null);
  const cancelGesture = useCallback(() => {
    const g = gesture.current;
    gesture.current = null;
    setPreview({});
    setDraftShape(undefined);
    setGuides([]);
    if (g?.svg.hasPointerCapture(g.pointerId))
      g.svg.releasePointerCapture(g.pointerId);
  }, []);
  useEffect(() => {
    cancelGesture();
    setDrawingTool(null);
  }, [slide.id, deck.id, cancelGesture]);
  const position = useCallback(
    (event: { clientX: number; clientY: number }, svg: SVGSVGElement) =>
      canvasPosition(event, svg, deckRef.current.slideSize),
    [deckRef],
  );
  const chooseDrawingTool = (kind: ShapeObject["shape"] | null) => {
    cancelGesture();
    setDrawingTool(kind);
    setSelected([]);
  };
  const startDrawing = (e: PointerEvent<SVGSVGElement>) => {
    if (!drawingTool || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    cancelGesture();
    const svg = e.currentTarget;
    const start = position(e, svg);
    const initial = shapeFromDrag(drawingTool, start, start);
    gesture.current = {
      mode: "draw",
      kind: drawingTool,
      slideId: slide.id,
      deckId: deck.id,
      start,
      objects: [initial],
      current: {},
      svg,
      pointerId: e.pointerId,
    };
    setSelected([]);
    setDraftShape(initial);
    svg.setPointerCapture(e.pointerId);
  };
  const startGesture = (
    e: PointerEvent<SVGGElement | SVGRectElement | SVGCircleElement>,
    o: SlideObject,
    handle:
      | { mode: "drag" }
      | { mode: "resize"; corner: ObjectResizeCorner }
      | { mode: "endpoint"; endpoint: "start" | "end" },
  ) => {
    const { mode } = handle;
    e.stopPropagation();
    if (
      mode === "resize" &&
      (isLineShape(o) ||
        (o.type === "equation" && o.renderer === "local-latex"))
    )
      return;
    if (e.button !== 0 || blocked) return;
    const svg = e.currentTarget.ownerSVGElement!;
    if (mode !== "drag" && o.groupId) return;
    const clicked = expandSelection(slide.objects, [o.id]);
    let ids = selected.includes(o.id)
      ? expandSelection(slide.objects, selected)
      : clicked;
    if (
      mode === "drag" &&
      (e.shiftKey ||
        (keyboardPlatform === "mac" && e.metaKey && !e.ctrlKey && !e.altKey))
    ) {
      ids = selected.includes(o.id)
        ? selected.filter((id) => !clicked.includes(id))
        : expandSelection(slide.objects, [...selected, ...clicked]);
      setSelected(ids);
      return;
    }
    setSelected(ids);
    if (isObjectLocked(o, slide.objects)) return;
    const editable = editableSelection(slide.objects, ids);
    const measureTransform =
      mode !== "resize" || handle.corner === "bottom-right";
    const objects = slide.objects
      .filter(
        (v) =>
          (mode !== "drag" ? v.id === o.id : editable.includes(v.id)) &&
          !isObjectLocked(v, slide.objects),
      )
      .map((v) => {
        const c = structuredClone(v),
          m = metrics[v.id];
        if (
          measureTransform &&
          m &&
          (v.type === "equation" ||
            (v.type === "text" && v.autoFit === "content"))
        ) {
          c.transform.width = m.width;
          c.transform.height = m.height;
        }
        return c;
      });
    gesture.current = {
      ...handle,
      slideId: slide.id,
      deckId: deck.id,
      start: position(e, svg),
      objects,
      metrics,
      current: {},
      svg,
      pointerId: e.pointerId,
    };
    // Capturing a simple click on the SVG redirects its double-click away
    // from the object. Capture object drags only once the pointer moves.
    if (mode !== "drag") svg.setPointerCapture(e.pointerId);
  };
  const startObjectRotation = (
    e: PointerEvent<SVGCircleElement>,
    object: SlideObject,
    center: Point,
  ) => {
    e.stopPropagation();
    const svg = e.currentTarget.ownerSVGElement;
    const original = slide.objects.find(({ id }) => id === object.id);
    if (
      e.button !== 0 ||
      !svg ||
      blocked ||
      drawingTool ||
      !original ||
      original.groupId ||
      isObjectLocked(original, slide.objects)
    )
      return;
    e.preventDefault();
    cancelGesture();
    gesture.current = {
      mode: "rotate",
      rotationCenter: center,
      slideId: slide.id,
      deckId: deck.id,
      start: position(e, svg),
      objects: [original],
      current: {},
      svg,
      pointerId: e.pointerId,
    };
    svg.setPointerCapture(e.pointerId);
  };
  const startGroupGesture = (
    e: PointerEvent<SVGRectElement | SVGCircleElement>,
    mode: "group-scale" | "group-rotate",
  ) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (e.button !== 0 || !svg || !activeGroup || blocked) return;
    e.preventDefault();
    cancelGesture();
    gesture.current = {
      mode,
      group: activeGroup,
      slideId: slide.id,
      deckId: deck.id,
      start: position(e, svg),
      objects: [...activeGroup.members],
      current: {},
      svg,
      pointerId: e.pointerId,
    };
    svg.setPointerCapture(e.pointerId);
  };
  const commitGroupTransform = (
    operation: (group: GroupTransformSelection) => SlideObject[],
  ) => {
    if (!activeGroup || blocked) return;
    try {
      const members = operation(activeGroup);
      if (members === activeGroup.members) return;
      const replacements = new Map(
        members.map((member) => [member.id, member]),
      );
      change((next) => {
        const target = next.slides.find((item) => item.id === slide.id)!;
        target.objects = target.objects.map(
          (item) => replacements.get(item.id) ?? item,
        );
      });
    } catch (error) {
      notify((error as Error).message);
    }
  };
  const groupPreview = gesture.current?.group ?? activeGroup;
  const groupBounds = useMemo(() => {
    const bounds = activeGroup?.bounds;
    if (!groupPreview || !bounds || !Object.keys(preview).length) return bounds;
    const transformed = groupPreview.members.map(
      (member) => preview[member.id] ?? member,
    );
    const transformedMetrics = Object.fromEntries(
      groupPreview.members.flatMap((member) => {
        const size = groupPreview.metrics?.[member.id];
        if (!size) return [];
        const current = preview[member.id] ?? member;
        const scale = current.transform.width / member.transform.width;
        return [
          [
            member.id,
            { width: size.width * scale, height: size.height * scale },
          ],
        ];
      }),
    );
    return (
      selectionBounds(
        transformed,
        transformed.map((member) => member.id),
        transformedMetrics,
      ) ?? bounds
    );
  }, [activeGroup?.bounds, groupPreview, preview]);
  const groupLimits = activeGroup ? groupScaleLimits(activeGroup) : null;
  useEffect(() => {
    const move = (e: globalThis.PointerEvent) => {
      const g = gesture.current;
      if (!g || e.pointerId !== g.pointerId) return;
      if (!g.svg.isConnected || !g.svg.getBoundingClientRect().width) {
        cancelGesture();
        return;
      }
      const p = position(e, g.svg);
      let dx = p.x - g.start.x,
        dy = p.y - g.start.y;
      if (g.mode === "drag" && !g.svg.hasPointerCapture(g.pointerId)) {
        const pixels =
          (Math.hypot(dx, dy) * g.svg.getBoundingClientRect().width) /
          deck.slideSize.width;
        if (pixels < 3) return;
        if (e.type === "pointermove") g.svg.setPointerCapture(g.pointerId);
      }
      const next: Record<string, SlideObject> = {};
      if (g.group) {
        const { bounds } = g.group;
        const pivot = { x: bounds.x, y: bounds.y };
        const center = {
          x: bounds.x + bounds.width / 2,
          y: bounds.y + bounds.height / 2,
        };
        try {
          let members: SlideObject[];
          if (g.mode === "group-scale") {
            const diagonal = bounds.width ** 2 + bounds.height ** 2;
            const factor = diagonal
              ? 1 + (dx * bounds.width + dy * bounds.height) / diagonal
              : 1;
            const { min, max } = groupScaleLimits(g.group, pivot);
            members = scaleGroupSelection(
              g.group,
              Math.max(min, Math.min(max, factor)),
              pivot,
            );
          } else {
            members = rotateGroupSelection(
              g.group,
              pointerRotationDelta(g.start, p, center, e.shiftKey),
            );
          }
          g.current = Object.fromEntries(
            members.map((member) => [member.id, member]),
          );
          setPreview(g.current);
        } catch {
          // Keep the last valid preview if an extreme rotation exceeds model coordinates.
        }
        return;
      }
      if (g.mode === "rotate" && g.rotationCenter) {
        const [object] = g.objects;
        const center = g.rotationCenter;
        if (Math.hypot(p.x - center.x, p.y - center.y) < 0.001) return;
        const delta = pointerRotationDelta(g.start, p, center, e.shiftKey);
        if (Math.abs(delta) >= 0.001) {
          const rotation = (object.transform.rotation + delta) % 360;
          next[object.id] = {
            ...object,
            transform: { ...object.transform, rotation },
          };
        }
        g.current = next;
        setPreview(next);
        return;
      }
      if (g.mode === "draw") {
        let end = {
          x: Math.max(0, Math.min(deck.slideSize.width, p.x)),
          y: Math.max(0, Math.min(deck.slideSize.height, p.y)),
        };
        if (grid)
          end = {
            x: Math.round(end.x / 20) * 20,
            y: Math.round(end.y / 20) * 20,
          };
        if (e.shiftKey) {
          const x = end.x - g.start.x,
            y = end.y - g.start.y;
          if (g.kind === "line" || g.kind === "arrow") {
            const angle =
              Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
            const length = Math.hypot(x, y);
            end = {
              x: g.start.x + Math.cos(angle) * length,
              y: g.start.y + Math.sin(angle) * length,
            };
          } else {
            const size = Math.max(Math.abs(x), Math.abs(y));
            end = {
              x: g.start.x + (x < 0 ? -size : size),
              y: g.start.y + (y < 0 ? -size : size),
            };
          }
        }
        const shape = shapeFromDrag(g.kind!, g.start, end);
        shape.id = g.objects[0].id;
        g.current = { [shape.id]: shape };
        setDraftShape(shape);
        return;
      }
      if (g.mode === "endpoint") {
        const o = g.objects[0];
        if (!isLineShape(o)) return;
        let end = grid
          ? { x: Math.round(p.x / 20) * 20, y: Math.round(p.y / 20) * 20 }
          : p;
        if (e.shiftKey) {
          const points = lineWorldEndpoints(o);
          const fixed = g.endpoint === "start" ? points.end : points.start;
          const x = end.x - fixed.x,
            y = end.y - fixed.y;
          const angle =
            Math.round(Math.atan2(y, x) / (Math.PI / 4)) * (Math.PI / 4);
          const length = Math.hypot(x, y);
          end = {
            x: fixed.x + Math.cos(angle) * length,
            y: fixed.y + Math.sin(angle) * length,
          };
        }
        g.current = { [o.id]: moveLineEndpoint(o, g.endpoint!, end) };
        setPreview(g.current);
        return;
      }
      const initialMetrics = g.metrics ?? metrics;
      const resizeGuideTargets = (id: string) =>
        slide.objects
          .filter(
            (target) =>
              target.visible &&
              target.id !== id &&
              !target.groupId &&
              target.transform.rotation === 0 &&
              target.type !== "equation" &&
              !isLineShape(target),
          )
          .map((target) => objectBounds(target, initialMetrics[target.id]));
      if (g.mode === "resize" && g.corner && g.corner !== "bottom-right") {
        const [object] = g.objects;
        if (!object) return;
        const shouldSnap =
          smartGuides &&
          !grid &&
          !e.altKey &&
          object.transform.rotation === 0 &&
          object.type !== "equation";
        const resized = resizeObjectFromCorner(
          object,
          g.corner,
          { x: dx, y: dy },
          {
            measured: initialMetrics[object.id],
            preserveRatio: e.shiftKey,
            equationFontSize: deck.theme.equation.fontSize,
            ...(shouldSnap && {
              snap: {
                targets: resizeGuideTargets(object.id),
                slideSize: deck.slideSize,
                tolerance:
                  (6 * deck.slideSize.width) /
                  g.svg.getBoundingClientRect().width,
              },
            }),
          },
        );
        if (!resized) return;
        g.current =
          resized.object === object ? {} : { [object.id]: resized.object };
        setPreview(g.current);
        setGuides(resized.guides);
        return;
      }
      if (g.mode === "drag") {
        if (grid) {
          // Snap the selection as a unit so grouped members keep their offsets.
          const origin = selectionBounds(
            g.objects,
            g.objects.map((o) => o.id),
            initialMetrics,
          );
          if (origin) {
            dx = Math.round((origin.x + dx) / 20) * 20 - origin.x;
            dy = Math.round((origin.y + dy) / 20) * 20 - origin.y;
          }
          setGuides([]);
        } else if (smartGuides && !e.altKey) {
          const origin = selectionBounds(
            g.objects.filter((o) => o.visible),
            g.objects.map((o) => o.id),
            initialMetrics,
          );
          if (origin) {
            const ids = new Set(g.objects.map((o) => o.id));
            const stationary = slide.objects.filter(
              (o) => o.visible && !ids.has(o.id),
            );
            // Treat a group as one reference so spacing measures its outer box.
            const units = new Map<string, SlideObject[]>();
            for (const o of stationary) {
              const key = o.groupId ? `group:${o.groupId}` : `object:${o.id}`;
              units.set(key, [...(units.get(key) ?? []), o]);
            }
            const targets = [...units.values()].map((objects) =>
              selectionBounds(
                objects,
                objects.map((o) => o.id),
                initialMetrics,
              )!,
            );
            const snap = snapMove(
              origin,
              { x: dx, y: dy },
              targets,
              deck.slideSize,
              (6 * deck.slideSize.width) / g.svg.getBoundingClientRect().width,
            );
            dx = snap.dx;
            dy = snap.dy;
            setGuides(snap.guides);
          } else setGuides([]);
        } else setGuides([]);
      } else setGuides([]);
      for (const o of g.objects) {
        const n = structuredClone(o);
        if (g.mode === "drag") {
          n.transform.x = o.transform.x + dx;
          n.transform.y = o.transform.y + dy;
        } else {
          if (n.type === "text" && n.autoFit === "content") delete n.autoFit;
          const w = o.transform.width,
            h =
              o.type === "text"
                ? Math.max(
                    o.transform.height,
                    initialMetrics[o.id]?.height ?? 0,
                  )
                : o.transform.height,
            ratio = Math.max(0.1, (w + dx) / w);
          if (o.type === "equation" && n.type === "equation")
            n.style.fontSize = Math.max(
              12,
              Math.min(
                180,
                (o.style.fontSize ?? deck.theme.equation.fontSize) * ratio,
              ),
            );
          else {
            if (o.type === "text") {
              // Materializing an automatic frame must keep rotated text in place.
              const extraCenter = (h - o.transform.height) / 2;
              const angle = (o.transform.rotation * Math.PI) / 180;
              n.transform.x -= Math.sin(angle) * extraCenter;
              n.transform.y += (Math.cos(angle) - 1) * extraCenter;
            }
            const preserveRatio =
              o.type === "figure" || o.type === "video" || e.shiftKey;
            const minWidth = preserveRatio ? Math.max(24, (24 * w) / h) : 24;
            const width = Math.max(minWidth, w + dx);
            const proposed = {
              width,
              height: preserveRatio ? (width * h) / w : Math.max(24, h + dy),
            };
            if (
              smartGuides &&
              !grid &&
              !e.altKey &&
              o.transform.rotation === 0
            ) {
              const snap = snapResize(
                objectBounds(o, initialMetrics[o.id]),
                proposed,
                resizeGuideTargets(o.id),
                deck.slideSize,
                (6 * deck.slideSize.width) /
                  g.svg.getBoundingClientRect().width,
                {
                  aspectRatio: preserveRatio ? w / h : undefined,
                  minWidth,
                  minHeight: 24,
                },
              );
              n.transform.width = snap.width;
              n.transform.height = snap.height;
              setGuides(snap.guides);
            } else {
              n.transform.width = proposed.width;
              n.transform.height = proposed.height;
            }
          }
        }
        next[o.id] = n;
      }
      g.current = next;
      setPreview(next);
    };
    const end = (e: globalThis.PointerEvent) => {
      const g = gesture.current;
      if (!g || e.pointerId !== g.pointerId) return;
      if (!g.svg.isConnected || !g.svg.getBoundingClientRect().width) {
        cancelGesture();
        return;
      }
      const distance = Math.hypot(
        position(e, g.svg).x - g.start.x,
        position(e, g.svg).y - g.start.y,
      );
      if (g.mode === "draw" || Object.keys(g.current).length || distance > 0)
        move(e);
      gesture.current = null;
      const currentSlide = deckRef.current.slides.find(
        (s) => s.id === g.slideId,
      );
      const validDocument =
        deckRef.current.id === g.deckId &&
        currentSlide &&
        (!g.group ||
          g.group.members.every((member) =>
            currentSlide.objects.includes(member),
          )) &&
        (g.mode !== "rotate" || currentSlide.objects.includes(g.objects[0]));
      if (g.mode === "draw") {
        const shape = Object.values(g.current)[0];
        if (
          validDocument &&
          shape &&
          distance >=
            (4 * deck.slideSize.width) / g.svg.getBoundingClientRect().width
        ) {
          change((d) =>
            d.slides.find((s) => s.id === g.slideId)!.objects.push(shape),
          );
          setSelected([shape.id]);
          setDrawingTool(null);
        }
      } else if (
        validDocument &&
        Object.keys(g.current).length &&
        g.objects.some(
          (o) => JSON.stringify(o) !== JSON.stringify(g.current[o.id] ?? o),
        )
      )
        change((d) => {
          const s = d.slides.find((s) => s.id === g.slideId)!;
          s.objects = s.objects.map((o) => g.current[o.id] ?? o);
        });
      setPreview({});
      setDraftShape(undefined);
      setGuides([]);
      if (g.svg.hasPointerCapture(g.pointerId))
        g.svg.releasePointerCapture(g.pointerId);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    const cancel = (e: globalThis.PointerEvent) => {
      if (gesture.current?.pointerId === e.pointerId) cancelGesture();
    };
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("lostpointercapture", cancel);
    window.addEventListener("blur", cancelGesture);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("lostpointercapture", cancel);
      window.removeEventListener("blur", cancelGesture);
    };
  }, [
    slide,
    deck.id,
    deck.slideSize,
    change,
    metrics,
    deck.theme.equation.fontSize,
    grid,
    smartGuides,
    cancelGesture,
    deckRef,
    position,
    setSelected,
  ]);

  return {
    activeGroup,
    groupBounds,
    groupLimits,
    preview,
    drawingTool,
    setDrawingTool,
    draftShape,
    guides,
    cancelGesture,
    chooseDrawingTool,
    startDrawing,
    startGesture,
    startObjectRotation,
    startGroupGesture,
    commitGroupTransform,
  };
}
