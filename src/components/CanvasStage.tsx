import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type {
  ComponentProps,
  CSSProperties,
  DragEvent,
  RefObject,
} from "react";
import type { Bounds, Point } from "../lib/drawing";
import { canvasPosition, isTextInput } from "../lib/editor-input";
import type { KeyboardPlatform } from "../lib/shortcuts";
import type { CanvasTextEditing } from "./InlineTextEditor";
import { SlideScene } from "./SlideScene";

type SceneProps = ComponentProps<typeof SlideScene>;
type GroupHandles = NonNullable<SceneProps["groupHandles"]>;
type SceneEvents = Required<
  Pick<
    SceneProps,
    | "onPointer"
    | "onResize"
    | "onRotate"
    | "onEndpoint"
    | "onDrawStart"
    | "onEdit"
    | "onEditInlineEquation"
    | "onBackground"
  >
> & {
  onGroupResize: GroupHandles["onResize"];
  onGroupRotate: GroupHandles["onRotate"];
  onTextChange: CanvasTextEditing["onChange"];
  onTextFinish: CanvasTextEditing["onFinish"];
  onTextEquation: NonNullable<CanvasTextEditing["onEditEquation"]>;
};

type CanvasStageProps = {
  viewportRef: RefObject<HTMLDivElement | null>;
  poster: boolean;
  grid: boolean;
  zoom: number;
  dropDisabled: boolean;
  onImportFiles: (files: File[], position?: Point) => void;
  onWebImageDrop: () => void;
  scene: Pick<
    SceneProps,
    | "deck"
    | "slide"
    | "slideIndex"
    | "selected"
    | "preview"
    | "drawing"
    | "draftShape"
    | "guides"
    | "metrics"
    | "onMetrics"
  >;
  groupBounds?: Bounds;
  textEdit?: Pick<CanvasTextEditing, "objectId" | "value" | "styles">;
  textFieldRef: RefObject<HTMLTextAreaElement | null>;
  keyboardPlatform: KeyboardPlatform;
  textSuspended: boolean;
  events: SceneEvents;
};

function isCanvasTextEditor(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLTextAreaElement &&
    target.classList.contains("inline-text-editor")
  );
}

/** Keep the memoized scene's DOM callbacks stable, with the latest committed commands. */
function useSceneEvents(events: SceneEvents): SceneEvents {
  const committed = useRef(events);
  useLayoutEffect(() => {
    committed.current = events;
  }, [events]);
  return useMemo<SceneEvents>(
    () => ({
      onPointer: (event, object) => committed.current.onPointer(event, object),
      onResize: (event, object, corner) =>
        committed.current.onResize(event, object, corner),
      onRotate: (event, object, center) =>
        committed.current.onRotate(event, object, center),
      onEndpoint: (event, object, endpoint) =>
        committed.current.onEndpoint(event, object, endpoint),
      onDrawStart: (event) => committed.current.onDrawStart(event),
      onEdit: (object) => committed.current.onEdit(object),
      onEditInlineEquation: (object, start, end) =>
        committed.current.onEditInlineEquation(object, start, end),
      onBackground: () => committed.current.onBackground(),
      onGroupResize: (event) => committed.current.onGroupResize(event),
      onGroupRotate: (event) => committed.current.onGroupRotate(event),
      onTextChange: (value) => committed.current.onTextChange(value),
      onTextFinish: (apply) => committed.current.onTextFinish(apply),
      onTextEquation: (field) => committed.current.onTextEquation(field),
    }),
    [],
  );
}

export function CanvasStage({
  viewportRef,
  poster,
  grid,
  zoom,
  dropDisabled,
  onImportFiles,
  onWebImageDrop,
  scene,
  groupBounds,
  textEdit,
  textFieldRef,
  keyboardPlatform,
  textSuspended,
  events,
}: CanvasStageProps) {
  const { width: slideWidth, height: slideHeight } = scene.deck.slideSize;
  const [fitWidth, setFitWidth] = useState(650);
  const [dropActive, setDropActive] = useState(false);
  const fileDragDepth = useRef(0);
  const handlers = useSceneEvents(events);

  useLayoutEffect(() => {
    const host = viewportRef.current;
    if (!host) return;
    const resize = () => {
      // The border box stays stable as the fitted paper shows or hides scrollbars.
      const { width, height } = host.getBoundingClientRect();
      const style = getComputedStyle(host);
      const pixels = (value: string) => Number.parseFloat(value) || 0;
      const availableWidth =
        width -
        pixels(style.paddingLeft) -
        pixels(style.paddingRight) -
        pixels(style.borderLeftWidth) -
        pixels(style.borderRightWidth);
      const availableHeight =
        height -
        pixels(style.paddingTop) -
        pixels(style.paddingBottom) -
        pixels(style.borderTopWidth) -
        pixels(style.borderBottomWidth);
      // Reserve the paper borders and round down to avoid fractional overflow.
      const fit = Math.min(
        availableWidth - 2,
        ((availableHeight - 2) * slideWidth) / slideHeight,
      );
      setFitWidth(Math.max(1, Math.floor(fit)));
    };
    const observer = new ResizeObserver(resize);
    observer.observe(host, { box: "border-box" });
    window.addEventListener("resize", resize);
    resize();
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, [viewportRef, slideWidth, slideHeight]);

  const groupHandles = useMemo<GroupHandles | undefined>(
    () =>
      groupBounds && {
        bounds: groupBounds,
        canResize: groupBounds.width > 0 || groupBounds.height > 0,
        onResize: handlers.onGroupResize,
        onRotate: handlers.onGroupRotate,
      },
    [groupBounds, handlers],
  );
  const textEditing = useMemo<CanvasTextEditing | undefined>(
    () =>
      textEdit && {
        objectId: textEdit.objectId,
        value: textEdit.value,
        styles: textEdit.styles,
        fieldRef: textFieldRef,
        platform: keyboardPlatform,
        suspended: textSuspended,
        onEditEquation: handlers.onTextEquation,
        onChange: handlers.onTextChange,
        onFinish: handlers.onTextFinish,
      },
    [textEdit, textFieldRef, keyboardPlatform, textSuspended, handlers],
  );

  function acceptFileDrag(event: DragEvent<HTMLDivElement>) {
    if (dropDisabled || !Array.from(event.dataTransfer.types).includes("Files"))
      return;
    if (event.type === "dragenter") fileDragDepth.current += 1;
    if (isTextInput(event.target) && !isCanvasTextEditor(event.target)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropActive(true);
  }

  function finishFileDrag() {
    fileDragDepth.current = 0;
    setDropActive(false);
  }

  function dropFiles(event: DragEvent<HTMLDivElement>) {
    finishFileDrag();
    const files = Array.from(event.dataTransfer.files);
    if (
      dropDisabled ||
      (isTextInput(event.target) &&
        (!isCanvasTextEditor(event.target) || !files.length))
    )
      return;
    if (!files.length) {
      if (
        Array.from(event.dataTransfer.types).some((type) =>
          ["text/html", "text/uri-list"].includes(type),
        )
      ) {
        event.preventDefault();
        onWebImageDrop();
      }
      return;
    }
    event.preventDefault();
    const svg =
      event.currentTarget.querySelector<SVGSVGElement>("svg.slide-scene");
    onImportFiles(
      files,
      svg ? canvasPosition(event, svg, scene.deck.slideSize) : undefined,
    );
  }

  const paperWidth = (fitWidth * zoom) / 100;
  const guideScale = paperWidth / slideWidth;
  return (
    <div
      className={`canvas-viewport ${poster ? "poster-viewport" : ""} ${grid ? "show-grid" : ""} ${dropActive ? "file-drop-active" : ""}`}
      ref={viewportRef}
      tabIndex={0}
      role="region"
      aria-label={poster ? "Poster canvas" : "Slide canvas"}
      aria-describedby="canvas-interaction-hint"
      onDragEnter={acceptFileDrag}
      onDragOver={acceptFileDrag}
      onDragLeave={() => {
        // Linux drag cancellation may omit relatedTarget, including inside the viewport.
        fileDragDepth.current = Math.max(0, fileDragDepth.current - 1);
        if (!fileDragDepth.current) setDropActive(false);
      }}
      onDragEnd={finishFileDrag}
      onDrop={dropFiles}
      aria-description="Tab selects objects from back to front. Shift+Tab selects backwards. At either end, Tab moves focus to the surrounding controls."
      onPointerDownCapture={(event) => {
        if (
          !isTextInput(event.target) &&
          !(
            event.target instanceof Element &&
            event.target.closest("button,input,video,audio")
          )
        )
          viewportRef.current?.focus({ preventScroll: true });
      }}
    >
      {dropActive && (
        <div className="file-drop-hint" role="status">
          Drop images, PDF, .scislide or .pptx
        </div>
      )}
      <div
        className="slide-paper"
        style={
          {
            width: `${paperWidth}px`,
            aspectRatio: `${slideWidth} / ${slideHeight}`,
            boxSizing: "content-box",
            "--slide-grid-step": `${20 * guideScale}px`,
          } as CSSProperties
        }
      >
        <SlideScene
          {...scene}
          guideScale={guideScale}
          groupHandles={groupHandles}
          textEditing={textEditing}
          onDrawStart={scene.drawing ? handlers.onDrawStart : undefined}
          onPointer={handlers.onPointer}
          onResize={handlers.onResize}
          onRotate={handlers.onRotate}
          onEndpoint={handlers.onEndpoint}
          onEdit={handlers.onEdit}
          onEditInlineEquation={handlers.onEditInlineEquation}
          onBackground={handlers.onBackground}
        />
      </div>
    </div>
  );
}
