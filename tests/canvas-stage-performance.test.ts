// @vitest-environment jsdom
import { act, createElement, createRef } from "react";
import type { ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CanvasStage } from "../src/components/CanvasStage";
import { createDemoDeck } from "../src/lib/model";
import type { SlideScene } from "../src/components/SlideScene";

type StageProps = ComponentProps<typeof CanvasStage>;
type SceneProps = ComponentProps<typeof SlideScene>;
const sceneRender = vi.hoisted(() => vi.fn<(props: SceneProps) => void>());
vi.mock("../src/components/SlideScene", async () => {
  const { memo } = await import("react");
  return {
    SlideScene: memo((props: SceneProps) => {
      sceneRender(props);
      return null;
    }),
  };
});

describe("canvas stage scene memoization", () => {
  let host: HTMLDivElement;
  let root: Root;
  let props: StageProps;

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe() {}
        disconnect() {}
      },
    );
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue({
      width: 900,
      height: 600,
    } as DOMRect);
    sceneRender.mockClear();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    const deck = createDemoDeck();
    props = {
      viewportRef: createRef<HTMLDivElement>(),
      poster: false,
      grid: false,
      zoom: 100,
      dropDisabled: false,
      scene: {
        deck,
        slide: deck.slides[0],
        selected: deck.slides[0].objects.slice(0, 2).map(({ id }) => id),
        preview: {},
        guides: [],
        metrics: {},
        onMetrics: vi.fn(),
      },
      groupBounds: { x: 32, y: 12, width: 200, height: 80 },
      keyboardPlatform: "linux",
      textSuspended: false,
      textFieldRef: createRef<HTMLTextAreaElement>(),
      onImportFiles: vi.fn(),
      onWebImageDrop: vi.fn(),
      events: {
        onPointer: vi.fn(),
        onResize: vi.fn(),
        onRotate: vi.fn(),
        onEndpoint: vi.fn(),
        onDrawStart: vi.fn(),
        onEdit: vi.fn(),
        onEditInlineEquation: vi.fn(),
        onBackground: vi.fn(),
        onGroupResize: vi.fn(),
        onGroupRotate: vi.fn(),
        onTextChange: vi.fn(),
        onTextFinish: vi.fn(),
        onTextEquation: vi.fn(),
      },
    };
  });

  afterEach(async () => {
    await act(async () => root.unmount());
    host.remove();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  async function render(changes: Partial<StageProps> = {}) {
    await act(async () => {
      root.render(
        createElement(CanvasStage, {
          ...props,
          scene: { ...props.scene },
          ...changes,
        }),
      );
    });
  }

  it("keeps the grouped scene stable while using the latest committed edit commands", async () => {
    await render();
    const initial = sceneRender.mock.lastCall![0];
    sceneRender.mockClear();
    const nextEdit = vi.fn();
    const nextResize = vi.fn();

    await render({
      dropDisabled: true,
      events: { ...props.events, onEdit: nextEdit, onGroupResize: nextResize },
    });

    expect(sceneRender).not.toHaveBeenCalled();
    const target = props.scene.slide.objects[0];
    const pointer = {} as Parameters<
      NonNullable<SceneProps["groupHandles"]>["onResize"]
    >[0];
    initial.onEdit?.(target);
    initial.groupHandles?.onResize(pointer);
    expect(nextEdit).toHaveBeenCalledWith(target);
    expect(nextResize).toHaveBeenCalledWith(pointer);
    expect(props.events.onEdit).not.toHaveBeenCalled();

    await render({ groupBounds: { ...props.groupBounds!, width: 220 } });
    expect(sceneRender).toHaveBeenCalledTimes(1);
    expect(sceneRender.mock.lastCall![0].groupHandles?.bounds.width).toBe(220);
    expect(sceneRender.mock.lastCall![0].onEdit).toBe(initial.onEdit);
  });

  it("holds text-editor props steady for unrelated UI state and updates them on typing", async () => {
    const textEdit = {
      objectId: props.scene.slide.objects[0].id,
      value: "Draft",
      styles: [],
    };
    props = { ...props, textEdit, groupBounds: undefined };
    await render();
    const initial = sceneRender.mock.lastCall![0].textEditing;
    sceneRender.mockClear();
    const onTextChange = vi.fn();
    await render({ grid: true, events: { ...props.events, onTextChange } });
    expect(sceneRender).not.toHaveBeenCalled();
    initial?.onChange("Draft text");
    expect(onTextChange).toHaveBeenCalledWith("Draft text");

    await render({ textEdit: { ...textEdit, value: "Draft text" } });
    expect(sceneRender).toHaveBeenCalledTimes(1);
    const editing = sceneRender.mock.lastCall![0].textEditing;
    expect(editing?.value).toBe("Draft text");
    expect(editing?.onChange).toBe(initial?.onChange);
  });
});
