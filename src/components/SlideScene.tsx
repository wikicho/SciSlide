import {
  memo,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties, PointerEvent } from "react";
import type {
  Deck,
  Slide,
  SlideNumberScope,
  SlideObject,
  EquationObject,
  ShapeObject,
  TextObject,
} from "../lib/model";
import { renderObjectEquation } from "../lib/equation-renderer";
import type { Bounds, Point } from "../lib/drawing";
import type { RenderedEquation } from "../lib/equations";
import { wrapText } from "../lib/layout";
import {
  inlinePlainText,
  inlineTextLayoutKey,
  needsInlineTextLayout,
} from "../lib/inline-math";
import { InlineMathText } from "./InlineMathText";
import { resolvePageNumber } from "../lib/model";
import { isVisibleAtStep, isVisibleInOutput } from "../lib/presentation";
import { VideoPlaceholder, VideoView } from "./VideoView";
import { ShapeView } from "./ShapeView";
import { FigureView } from "./FigureView";
import { SmartGuideOverlay } from "./SmartGuideOverlay";
import { InlineTextEditor } from "./InlineTextEditor";
import type { CanvasTextEditing } from "./InlineTextEditor";
import type { SceneGuide } from "./SmartGuideOverlay";
import { isLineShape, lineEndpoints } from "../lib/shape-geometry";
import type { ObjectResizeCorner } from "../lib/object-resize";
import { layoutPlaceholderPrompt } from "../lib/media-placeholders";
import {
  exportTextFontFamily,
  effectiveTextFontFamily,
  exportTextFontWeight,
  isKoreanFontFamily,
  KOREAN_FONT_FAMILY,
} from "../lib/text-fonts";

export function EquationView({
  object,
  deck,
  onMetrics,
}: {
  object: EquationObject;
  deck: Deck;
  onMetrics?: (id: string, w: number, h: number) => void;
}) {
  const font = object.style.fontSetId ?? deck.theme.equation.fontSetId;
  const size = object.style.fontSize ?? deck.theme.equation.fontSize;
  const color = object.style.color ?? deck.theme.equation.color;
  const [result, setResult] = useState<RenderedEquation | null>(null);
  const scale = object.renderScale ?? 1;
  const [error, setError] = useState("");
  const renderInputs = useRef({ object, deck });
  useLayoutEffect(() => {
    renderInputs.current = { object, deck };
  }, [object, deck]);
  useEffect(() => {
    // The intrinsic render depends on source and typography, not object movement.
    const { object, deck } = renderInputs.current;
    let active = true;
    setError("");
    renderObjectEquation({ ...object, renderScale: undefined }, deck)
      .then((r) => {
        if (active) setResult(r);
      })
      .catch((e) => {
        if (active) {
          setResult(null);
          setError(String(e.message));
        }
      });
    return () => {
      active = false;
    };
  }, [
    object.latex,
    font,
    size,
    color,
    object.displayMode,
    object.id,
    object.renderer,
    object.localTex?.engine,
    object.localTex?.preamble,
    object.localTex?.render?.inputFingerprint,
    object.localTex?.render?.svg,
    object.localTex?.render?.width,
    object.localTex?.render?.height,
  ]);
  useLayoutEffect(() => {
    if (result)
      onMetrics?.(object.id, result.width * scale, result.height * scale);
  }, [result, scale, object.id, onMetrics]);
  if (error)
    return (
      <g>
        <rect
          width={object.transform.width}
          height={object.transform.height}
          fill="#fff1f2"
        />
        <text x="12" y="28" fill="#be123c" fontSize="20">
          {object.renderer === "local-latex"
            ? "Recompile equation"
            : "Invalid equation"}
        </text>
        <title>{error}</title>
      </g>
    );
  if (!result)
    return (
      <text y="30" fill="#8b94a5" fontSize="20">
        Typesetting…
      </text>
    );
  return (
    <g
      aria-label={object.description || object.latex}
      transform={scale === 1 ? undefined : `scale(${scale})`}
      dangerouslySetInnerHTML={{
        __html:
          (result.fallbackGlyphs?.length
            ? "<title>Some symbols use STIX Two vector glyphs.</title>"
            : "") + result.svg,
      }}
    />
  );
}

interface TextFrame {
  width: number;
  height: number;
  lines: string[];
}

interface TextMeasurement {
  text: string;
  width: number;
  fontSize: number;
  family: string;
  weight: number;
  formatted: boolean;
  revision: number;
  inline: boolean;
  lines: string[];
}

interface GroupHandles {
  bounds: Bounds;
  canResize: boolean;
  onResize: (event: PointerEvent<SVGRectElement>) => void;
  onRotate: (event: PointerEvent<SVGCircleElement>) => void;
}

type ObjectRotationHandler = (
  event: PointerEvent<SVGCircleElement>,
  object: SlideObject,
  center: Point,
) => void;

type ObjectFrame = { width: number; height: number; pivotY: number };

const resizeCorners = [
  { corner: "top-left", x: 0, y: 0, cursor: "nwse-resize" },
  { corner: "top-right", x: 1, y: 0, cursor: "nesw-resize" },
  { corner: "bottom-left", x: 0, y: 1, cursor: "nesw-resize" },
  { corner: "bottom-right", x: 1, y: 1, cursor: "nwse-resize" },
] as const;

function ObjectRotationHandle({
  object,
  frame: { width, height, pivotY },
  unit,
  slideSize,
  onRotate,
}: {
  object: SlideObject;
  frame: ObjectFrame;
  unit: number;
  slideSize: Deck["slideSize"];
  onRotate: ObjectRotationHandler;
}) {
  const { x, y, rotation } = object.transform;
  const pivotX = width / 2;
  const center = { x: x + pivotX, y: y + pivotY };
  const angle = (rotation * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const toSlide = (point: Point): Point => {
    const dx = point.x - pivotX;
    const dy = point.y - pivotY;
    return {
      x: center.x + dx * cos - dy * sin,
      y: center.y + dx * sin + dy * cos,
    };
  };
  const radius = 7 * unit;
  const gap = 23 * unit;
  const insetX = Math.min(radius + unit, slideSize.width / 2);
  const insetY = Math.min(radius + unit, slideSize.height / 2);
  const maxX = slideSize.width - insetX;
  const maxY = slideSize.height - insetY;
  const placements = [
    { anchor: { x: pivotX, y: 0 }, knob: { x: pivotX, y: -gap } },
    { anchor: { x: pivotX, y: height }, knob: { x: pivotX, y: height + gap } },
    {
      anchor: { x: width, y: height / 2 },
      knob: { x: width + gap, y: height / 2 },
    },
    { anchor: { x: 0, y: height / 2 }, knob: { x: -gap, y: height / 2 } },
  ];
  const available = placements.find(({ knob }) => {
    const point = toSlide(knob);
    return (
      point.x >= insetX &&
      point.x <= maxX &&
      point.y >= insetY &&
      point.y <= maxY
    );
  });
  const chosen = available ?? placements[0];
  const knob = toSlide(chosen.knob);
  const handle = {
    x: Math.min(maxX, Math.max(insetX, knob.x)),
    y: Math.min(maxY, Math.max(insetY, knob.y)),
  };
  let anchor = chosen.anchor;
  if (object.type === "shape" && isLineShape(object)) {
    const { start, end } = lineEndpoints(object);
    anchor = { x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 };
  }
  const stem = toSlide(anchor);

  return (
    <g
      fill="none"
      stroke="var(--ui-accent, #5268c8)"
      strokeWidth="2"
      pointerEvents="none"
    >
      <line
        x1={stem.x}
        y1={stem.y}
        x2={handle.x}
        y2={handle.y}
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={handle.x}
        cy={handle.y}
        r={radius}
        fill="white"
        pointerEvents="all"
        vectorEffect="non-scaling-stroke"
        style={{ cursor: "grab", touchAction: "none" }}
        role="button"
        aria-label="Rotate object"
        data-rotate-object="true"
        onPointerDown={(event) => {
          event.stopPropagation();
          onRotate(event, object, center);
        }}
      />
    </g>
  );
}

function GroupSelection({
  handles: { bounds, canResize, onResize, onRotate },
  unit,
  slideSize,
}: {
  handles: GroupHandles;
  unit: number;
  slideSize: Deck["slideSize"];
}) {
  const radius = 7 * unit;
  const gap = 23 * unit;
  const { x, y, width, height } = bounds;
  const keepOnSlide = (value: number, extent: number) => {
    const inset = Math.min(radius, extent / 2);
    return Math.max(inset, Math.min(extent - inset, value));
  };
  const rotateX = keepOnSlide(x + width / 2, slideSize.width);
  const rotateY = keepOnSlide(
    y - gap >= radius ? y - gap : y + gap,
    slideSize.height,
  );
  const resizeX = keepOnSlide(x + width, slideSize.width);
  const resizeY = keepOnSlide(y + height, slideSize.height);

  return (
    <g
      data-group-selection="true"
      fill="none"
      stroke="var(--ui-accent, #5268c8)"
      strokeWidth="2"
      pointerEvents="none"
    >
      <rect {...bounds} vectorEffect="non-scaling-stroke" />
      <line
        x1={x + width / 2}
        y1={y}
        x2={rotateX}
        y2={rotateY}
        vectorEffect="non-scaling-stroke"
      />
      <circle
        cx={rotateX}
        cy={rotateY}
        r={radius}
        fill="white"
        pointerEvents="all"
        vectorEffect="non-scaling-stroke"
        style={{ cursor: "grab", touchAction: "none" }}
        role="button"
        aria-label="Rotate group"
        onPointerDown={(event) => {
          event.stopPropagation();
          onRotate(event);
        }}
      />
      {canResize && (
        <rect
          x={resizeX - radius}
          y={resizeY - radius}
          width={radius * 2}
          height={radius * 2}
          fill="white"
          pointerEvents="all"
          vectorEffect="non-scaling-stroke"
          style={{ cursor: "nwse-resize", touchAction: "none" }}
          role="button"
          aria-label="Resize group"
          onPointerDown={(event) => {
            event.stopPropagation();
            onResize(event);
          }}
        />
      )}
    </g>
  );
}

export const SlideScene = memo(function SlideScene({
  deck,
  slide,
  selected = [],
  preview = {},
  onPointer,
  onResize,
  onRotate,
  onEdit,
  onEditInlineEquation,
  onBackground,
  onEndpoint,
  onDrawStart,
  drawing = false,
  guides = [],
  guideScale = 1,
  groupHandles,
  draftShape,
  onMetrics,
  metrics = {},
  slideIndex = deck.slides.findIndex((candidate) => candidate.id === slide.id),
  presentationStep,
  playback = false,
  pageNumberScope = playback ? "main" : "all",
  animateBuilds = true,
  playMedia = true,
  textEditing,
}: {
  deck: Deck;
  slide: Slide;
  selected?: string[];
  preview?: Record<string, SlideObject>;
  onPointer?: (e: PointerEvent<SVGGElement>, o: SlideObject) => void;
  onResize?: (
    e: PointerEvent<SVGRectElement>,
    o: SlideObject,
    corner: ObjectResizeCorner,
  ) => void;
  onRotate?: ObjectRotationHandler;
  onEdit?: (o: SlideObject) => void;
  onEditInlineEquation?: (o: TextObject, start: number, end: number) => void;
  onBackground?: () => void;
  onEndpoint?: (
    e: PointerEvent<SVGCircleElement>,
    o: ShapeObject,
    endpoint: "start" | "end",
  ) => void;
  onDrawStart?: (e: PointerEvent<SVGSVGElement>) => void;
  drawing?: boolean;
  guides?: SceneGuide[];
  guideScale?: number;
  groupHandles?: GroupHandles;
  draftShape?: ShapeObject;
  onMetrics?: (id: string, w: number, h: number) => void;
  metrics?: Record<string, { width: number; height: number }>;
  slideIndex?: number;
  presentationStep?: number;
  playback?: boolean;
  pageNumberScope?: SlideNumberScope;
  animateBuilds?: boolean;
  /** Presenter previews follow builds without starting a second media player. */
  playMedia?: boolean;
  textEditing?: CanvasTextEditing;
}) {
  const editingObject =
    !playback && textEditing
      ? slide.objects.find(
          (object) =>
            object.id === textEditing.objectId &&
            object.type === "text" &&
            object.visible,
        )
      : undefined;
  const groupSelection =
    !playback && !drawing && !editingObject ? groupHandles : undefined;
  const unit =
    1 / (Number.isFinite(guideScale) && guideScale > 0 ? guideScale : 1);
  const cornerHalfSize = 6 * unit;
  const pageNumber = resolvePageNumber(deck, slideIndex, pageNumberScope);
  const [localMetrics, setLocalMetrics] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [textFontRevision, refreshTextMetrics] = useState(0);
  const textMeasurements = useRef(new Map<string, TextMeasurement>());
  const previousTextFrames = useRef<Record<string, TextFrame>>({});
  const [inlineMetrics, setInlineMetrics] = useState<
    Record<string, { key: string; height: number; width?: number }>
  >({});
  const [editingMetrics, setEditingMetrics] = useState<{
    key: string;
    height: number;
    width?: number;
  }>();
  useEffect(() => {
    const fonts = document.fonts;
    if (!fonts) return;
    let active = true;
    const fontsLoaded = () => {
      if (active) refreshTextMetrics((revision) => revision + 1);
    };
    fonts.addEventListener?.("loadingdone", fontsLoaded);
    if (fonts.status !== "loaded")
      void fonts.ready?.then(fontsLoaded).catch(() => undefined);
    return () => {
      active = false;
      fonts.removeEventListener?.("loadingdone", fontsLoaded);
    };
  }, []);
  const koreanWeights = new Set<number>();
  for (const original of slide.objects) {
    const object = preview[original.id] ?? original;
    if (
      object.type === "text" &&
      object.visible &&
      isKoreanFontFamily(
        exportTextFontFamily(
          object.text,
          effectiveTextFontFamily(deck, object),
        ),
      )
    ) {
      koreanWeights.add(
        exportTextFontWeight(
          object.text,
          effectiveTextFontFamily(deck, object),
          object.fontWeight,
        ),
      );
    }
  }
  if (pageNumber && isKoreanFontFamily(deck.theme.fontFamily))
    koreanWeights.add(400);
  const koreanFontKey = [...koreanWeights].sort().join(",");
  useEffect(() => {
    if (!koreanFontKey || !document.fonts?.load) return;
    let active = true;
    const pending = koreanFontKey
      .split(",")
      .filter(
        (weight) =>
          !document.fonts.check?.(
            `${weight} 16px "${KOREAN_FONT_FAMILY}"`,
            "한글",
          ),
      );
    if (!pending.length) return;
    void Promise.all(
      pending.map((weight) =>
        document.fonts.load(`${weight} 16px "${KOREAN_FONT_FAMILY}"`, "한글"),
      ),
    )
      .then(() => {
        // A real FontFaceSet reports loadingdone once for all mounted scenes.
        if (active && !document.fonts.addEventListener)
          refreshTextMetrics((revision) => revision + 1);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [koreanFontKey]);
  const reportMetrics = useCallback(
    (id: string, width: number, height: number) => {
      setLocalMetrics((m) =>
        m[id]?.width === width && m[id]?.height === height
          ? m
          : { ...m, [id]: { width, height } },
      );
      onMetrics?.(id, width, height);
    },
    [onMetrics],
  );
  const reportInlineMetrics = useCallback(
    (id: string, key: string, height: number, width?: number) => {
      setInlineMetrics((current) =>
        current[id]?.key === key &&
        current[id]?.height === height &&
        current[id]?.width === width
          ? current
          : { ...current, [id]: { key, height, width } },
      );
    },
    [],
  );
  const textFrames = useMemo(() => {
    const frames: Record<string, TextFrame> = {};
    const nextMeasurements = new Map<string, TextMeasurement>();
    for (const original of slide.objects) {
      const object = preview[original.id] ?? original;
      if (object.type !== "text" || !object.visible) continue;
      const family = effectiveTextFontFamily(deck, object);
      const formatted =
        !!object.textStyles?.length || object.autoFit === "content";
      let measurement = textMeasurements.current.get(object.id);
      if (
        !measurement ||
        measurement.text !== object.text ||
        measurement.width !== object.transform.width ||
        measurement.fontSize !== object.fontSize ||
        measurement.family !== family ||
        measurement.weight !== object.fontWeight ||
        measurement.formatted !== formatted ||
        measurement.revision !== textFontRevision
      ) {
        const inline = needsInlineTextLayout(object);
        measurement = {
          text: object.text,
          width: object.transform.width,
          fontSize: object.fontSize,
          family,
          weight: object.fontWeight,
          formatted,
          revision: textFontRevision,
          inline,
          lines: wrapText(
            inline ? object.text : inlinePlainText(object.text),
            object.transform.width,
            object.fontSize,
            family,
            object.fontWeight,
          ),
        };
      }
      nextMeasurements.set(object.id, measurement);
      const { inline, lines } = measurement;
      const measured = inlineMetrics[object.id];
      const current =
        inline && measured?.key === inlineTextLayoutKey(object, deck)
          ? measured
          : undefined;
      const contentHeight =
        current?.height ?? lines.length * object.fontSize * 1.3;
      frames[object.id] = {
        width:
          object.autoFit === "content" && current
            ? (current.width ?? object.transform.width)
            : object.transform.width,
        height:
          object.autoFit === "content" && current
            ? contentHeight
            : Math.max(object.transform.height, contentHeight),
        lines,
      };
      const previous = previousTextFrames.current[object.id];
      if (
        previous?.width === frames[object.id].width &&
        previous.height === frames[object.id].height &&
        previous.lines === lines
      )
        frames[object.id] = previous;
    }
    textMeasurements.current = nextMeasurements;
    const previous = previousTextFrames.current;
    if (
      Object.keys(previous).length === Object.keys(frames).length &&
      Object.keys(frames).every((id) => frames[id] === previous[id])
    )
      return previous;
    previousTextFrames.current = frames;
    return frames;
  }, [slide.objects, preview, inlineMetrics, deck, textFontRevision]);
  const editingKey =
    editingObject?.type === "text" && textEditing
      ? JSON.stringify([
          editingObject.id,
          inlineTextLayoutKey(
            {
              ...editingObject,
              text: textEditing.value,
              textStyles: textEditing.styles ?? editingObject.textStyles,
            },
            deck,
          ),
          editingObject.autoFit === "content"
            ? undefined
            : editingObject.transform.height,
        ])
      : "";
  const reportEditingHeight = useCallback(
    (height: number, width?: number) =>
      setEditingMetrics((current) =>
        current?.key === editingKey &&
        current.height === height &&
        current.width === width
          ? current
          : { key: editingKey, height, width },
      ),
    [editingKey],
  );
  const contentFitEditor =
    editingObject?.type === "text" && editingObject.autoFit === "content";
  useEffect(() => {
    if (!onMetrics) return;
    for (const [id, frame] of Object.entries(textFrames)) {
      if (id === editingObject?.id) {
        if (editingMetrics?.key !== editingKey) continue;
        onMetrics(
          id,
          contentFitEditor
            ? (editingMetrics.width ?? frame.width)
            : frame.width,
          editingMetrics.height,
        );
      } else onMetrics(id, frame.width, frame.height);
    }
  }, [
    textFrames,
    onMetrics,
    deck,
    editingKey,
    editingMetrics,
    editingObject?.id,
    contentFitEditor,
  ]);
  function objectFrame(object: SlideObject): ObjectFrame {
    const transform = object.transform;
    const measuredEquation =
      object.type === "equation"
        ? (localMetrics[object.id] ?? metrics[object.id])
        : undefined;
    const textFrame = textFrames[object.id];
    const editing =
      editingObject?.id === object.id && editingMetrics?.key === editingKey
        ? editingMetrics
        : undefined;
    const contentFit = object.type === "text" && object.autoFit === "content";
    const width =
      (contentFit ? editing?.width : undefined) ??
      textFrame?.width ??
      measuredEquation?.width ??
      transform.width;
    const height =
      editing?.height ??
      textFrame?.height ??
      measuredEquation?.height ??
      transform.height;
    return {
      width,
      height,
      pivotY:
        (object.type === "text" && !contentFit ? transform.height : height) / 2,
    };
  }

  const rotationTarget =
    onRotate &&
    !playback &&
    !drawing &&
    !editingObject &&
    !groupSelection &&
    selected.length === 1
      ? slide.objects.find(
          (object) => object.id === selected[0] && isVisibleAtStep(object),
        )
      : undefined;
  const rotationObject = rotationTarget
    ? (preview[rotationTarget.id] ?? rotationTarget)
    : undefined;
  return (
    <svg
      className={drawing && !playback ? "slide-scene drawing" : "slide-scene"}
      viewBox={`0 0 ${deck.slideSize.width} ${deck.slideSize.height}`}
      xmlns="http://www.w3.org/2000/svg"
      role={playback || onEdit ? "group" : "img"}
      aria-label={slide.title}
      onPointerDownCapture={(e) => {
        if (!drawing || playback) return;
        e.preventDefault();
        e.stopPropagation();
        onDrawStart?.(e);
      }}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onBackground?.();
      }}
    >
      <rect
        width={deck.slideSize.width}
        height={deck.slideSize.height}
        fill={slide.background}
        onPointerDown={() => onBackground?.()}
      />
      {slide.objects
        .filter((o) =>
          playback
            ? isVisibleInOutput(o, presentationStep)
            : isVisibleAtStep(o),
        )
        .map((original) => {
          const o = preview[original.id] ?? original,
            t = o.transform;
          const placeholderPrompt = playback
            ? undefined
            : layoutPlaceholderPrompt(o);
          const blankTextPrompt =
            placeholderPrompt && o.type === "text" && !o.text.trim()
              ? placeholderPrompt
              : undefined;
          const line = o.type === "shape" && isLineShape(o);
          const fade =
            playback &&
            animateBuilds &&
            o.build?.step &&
            o.build.effect === "fade"
              ? o.build
              : undefined;
          const editable = !o.locked && !o.groupId;
          const selectionColor =
            o.type === "text"
              ? "rgb(107 114 128 / 45%)"
              : "var(--ui-accent, #5268c8)";
          const { width: w, height: h, pivotY } = objectFrame(o);
          return (
            <g
              key={`${slide.id}:${o.id}`}
              data-motion-object={playback ? o.id : undefined}
              data-motion-width={playback ? w : undefined}
              data-motion-height={playback ? h : undefined}
              data-motion-center-y={playback ? pivotY : undefined}
              transform={`translate(${t.x} ${t.y}) rotate(${t.rotation} ${w / 2} ${pivotY})`}
              opacity={o.opacity}
              className={[
                onPointer && !o.locked ? "canvas-object" : "",
                fade ? "build-fade" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              style={
                fade
                  ? ({
                      animationDuration: `${fade.durationMs}ms`,
                      "--build-opacity": o.opacity,
                    } as CSSProperties)
                  : undefined
              }
              onPointerDown={(e) => onPointer?.(e, o)}
              onDoubleClick={() => onEdit?.(o)}
            >
              {onPointer && editingObject?.id !== o.id && o.type === "text" && (
                <rect
                  width={w}
                  height={h}
                  fill="transparent"
                  pointerEvents="all"
                />
              )}
              {o.type === "text" &&
                editingObject?.id !== o.id &&
                (!blankTextPrompt && needsInlineTextLayout(o) ? (
                  <InlineMathText
                    object={o}
                    deck={deck}
                    onMetrics={reportInlineMetrics}
                    onEditEquation={
                      !playback && onEditInlineEquation
                        ? (start, end) => onEditInlineEquation(o, start, end)
                        : undefined
                    }
                  />
                ) : (
                  <text
                    fill={o.color}
                    opacity={blankTextPrompt ? 0.58 : undefined}
                    fontSize={o.fontSize}
                    fontWeight={exportTextFontWeight(
                      inlinePlainText(o.text),
                      effectiveTextFontFamily(deck, o),
                      o.fontWeight,
                    )}
                    fontFamily={exportTextFontFamily(
                      inlinePlainText(o.text),
                      effectiveTextFontFamily(deck, o),
                    )}
                    textAnchor={
                      o.align === "center"
                        ? "middle"
                        : o.align === "right"
                          ? "end"
                          : "start"
                    }
                  >
                    {(blankTextPrompt
                      ? [blankTextPrompt]
                      : textFrames[o.id].lines
                    ).map((line, i) => (
                      <tspan
                        key={i}
                        x={
                          o.align === "center"
                            ? t.width / 2
                            : o.align === "right"
                              ? t.width
                              : 0
                        }
                        y={o.fontSize + i * o.fontSize * 1.3}
                      >
                        {line || " "}
                      </tspan>
                    ))}
                  </text>
                ))}
              {o.type === "shape" && <ShapeView object={o} />}
              {o.type === "shape" && placeholderPrompt && (
                <text
                  x={w / 2}
                  y={h / 2}
                  fill={o.stroke === "none" ? "#657489" : o.stroke}
                  fontFamily={deck.theme.fontFamily}
                  fontSize={Math.min(
                    w / 9,
                    h / 4,
                    deck.slideSize.height * 0.026,
                  )}
                  textAnchor="middle"
                  dominantBaseline="central"
                  pointerEvents="none"
                >
                  {placeholderPrompt}
                </text>
              )}
              {o.type === "figure" && (
                <FigureView
                  object={o}
                  asset={deck.assets.find((a) => a.id === o.assetId)}
                />
              )}
              {o.type === "equation" && (
                <EquationView
                  object={o}
                  deck={deck}
                  onMetrics={reportMetrics}
                />
              )}
              {o.type === "video" &&
                (() => {
                  const asset = deck.assets.find(
                    (candidate) => candidate.id === o.assetId,
                  );
                  return playback && playMedia && asset ? (
                    <VideoView object={o} asset={asset} />
                  ) : (
                    <VideoPlaceholder object={o} missing={!asset} />
                  );
                })()}
              {onPointer &&
                editingObject?.id !== o.id &&
                o.type !== "text" &&
                (line && o.type === "shape" ? (
                  <path
                    data-line-hit="true"
                    d={(() => {
                      const { start, end } = lineEndpoints(o);
                      return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
                    })()}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={Math.max(16, o.strokeWidth)}
                    pointerEvents="stroke"
                  />
                ) : (
                  <rect
                    width={w}
                    height={h}
                    fill="transparent"
                    pointerEvents="all"
                  />
                ))}
              {!playback && !groupSelection && selected.includes(o.id) && (
                <g className="selection">
                  {line && o.type === "shape" ? (
                    <>
                      <path
                        d={(() => {
                          const { start, end } = lineEndpoints(o);
                          return `M ${start.x} ${start.y} L ${end.x} ${end.y}`;
                        })()}
                        fill="none"
                        stroke={selectionColor}
                        strokeWidth="1"
                        vectorEffect="non-scaling-stroke"
                        pointerEvents="none"
                      />
                      {editable &&
                        onEndpoint &&
                        Object.entries(lineEndpoints(o)).map(([end, point]) => (
                          <circle
                            key={end}
                            cx={point.x}
                            cy={point.y}
                            r={7 * unit}
                            fill="white"
                            stroke={selectionColor}
                            strokeWidth="2"
                            vectorEffect="non-scaling-stroke"
                            className="endpoint-handle"
                            role="button"
                            aria-label={`Move ${end} endpoint`}
                            onPointerDown={(e) => {
                              e.stopPropagation();
                              onEndpoint(e, o, end as "start" | "end");
                            }}
                          />
                        ))}
                    </>
                  ) : (
                    <rect
                      width={w}
                      height={h}
                      fill="none"
                      stroke={selectionColor}
                      strokeWidth="2"
                      vectorEffect="non-scaling-stroke"
                      pointerEvents="none"
                    />
                  )}
                  {!line &&
                    editingObject?.id !== o.id &&
                    editable &&
                    !(o.type === "equation" && o.renderer === "local-latex") &&
                    resizeCorners.map(({ corner, x, y, cursor }) => (
                      <rect
                        key={corner}
                        x={x * w - cornerHalfSize}
                        y={y * h - cornerHalfSize}
                        width={2 * cornerHalfSize}
                        height={2 * cornerHalfSize}
                        fill="white"
                        stroke={selectionColor}
                        strokeWidth="2"
                        vectorEffect="non-scaling-stroke"
                        className={
                          corner === "bottom-right" ? "resize-handle" : ""
                        }
                        data-resize-corner={corner}
                        style={{ cursor, touchAction: "none" }}
                        role="button"
                        aria-label={"Resize " + corner + " corner"}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onResize?.(e, o, corner);
                        }}
                      />
                    ))}
                </g>
              )}
            </g>
          );
        })}
      {!playback && draftShape && (
        <g
          data-drawing-preview="true"
          pointerEvents="none"
          opacity={draftShape.opacity}
          transform={`translate(${draftShape.transform.x} ${draftShape.transform.y}) rotate(${draftShape.transform.rotation} ${draftShape.transform.width / 2} ${draftShape.transform.height / 2})`}
        >
          <ShapeView object={draftShape} />
        </g>
      )}
      {!playback && guides.length > 0 && (
        <SmartGuideOverlay
          guides={guides}
          slideSize={deck.slideSize}
          scale={guideScale}
        />
      )}
      {groupSelection && (
        <GroupSelection
          handles={groupSelection}
          unit={unit}
          slideSize={deck.slideSize}
        />
      )}
      {pageNumber && (
        <text
          className="slide-page-number"
          x={pageNumber.x}
          y={pageNumber.y}
          textAnchor={pageNumber.anchor}
          fontSize={pageNumber.fontSize}
          fill={pageNumber.color}
          fontFamily={deck.theme.fontFamily}
          fontWeight="400"
          pointerEvents="none"
          aria-label={`Slide ${pageNumber.text}`}
        >
          {pageNumber.text}
        </text>
      )}
      {rotationObject &&
        !rotationObject.locked &&
        !rotationObject.groupId &&
        onRotate && (
          <ObjectRotationHandle
            object={rotationObject}
            frame={objectFrame(rotationObject)}
            unit={unit}
            slideSize={deck.slideSize}
            onRotate={onRotate}
          />
        )}
      {editingObject?.type === "text" && textEditing && (
        <InlineTextEditor
          key={editingObject.id}
          object={editingObject}
          editing={textEditing}
          deck={deck}
          onHeightChange={reportEditingHeight}
        />
      )}
    </svg>
  );
});
