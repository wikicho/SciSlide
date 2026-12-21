import {
  Atom,
  ChevronDown,
  Circle,
  Copy,
  ClipboardPaste,
  Scissors,
  BookOpen,
  FilePlus2,
  FolderOpen,
  ImagePlus,
  History,
  Video,
  Layers,
  Plus,
  Presentation,
  Redo2,
  Save,
  Settings2,
  Square,
  Type,
  Undo2,
  GripVertical,
  MousePointer2,
  Sigma,
  CircleHelp,
  Sparkles,
  Minus,
  ArrowUpRight,
  Group,
  Ungroup,
  Magnet,
  ChartNoAxesCombined,
  Workflow,
} from "lucide-react";
import type { LayoutPlaceholderKind } from "../lib/media-placeholders";
import { MAX_VIDEO_BYTES, type ShapeObject } from "../lib/model";
import type { KeyboardPlatform, ShortcutAction } from "../lib/shortcuts";
import { IconButton } from "./IconButton";
import { ToolbarMenu } from "./ToolbarMenu";

interface EditorToolbarProps {
  disabled: boolean;
  busy: boolean;
  poster: boolean;
  keyboardPlatform: KeyboardPlatform;
  shortcutTitle: (label: string, action: ShortcutAction) => string;
  file: {
    open: () => void;
    save: () => void;
    newDocument: () => void;
    openRecoveryHistory: () => void;
    openUserLayouts: () => void;
    openPresenterDisplay: () => void;
    openAiDraft: () => void;
    openKeyboardShortcuts: () => void;
  };
  edit: {
    canUndo: boolean;
    canRedo: boolean;
    canCopy: boolean;
    editableObjectCount: number;
    canUngroup: boolean;
    canDistribute: boolean;
    history: (direction: "undo" | "redo") => void;
    copyObjects: () => void;
    cutObjects: () => void;
    paste: () => void;
    group: () => void;
    ungroup: () => void;
    distribute: (axis: "x" | "y") => void;
  };
  insert: {
    addSlide: () => void;
    openSlideTemplates: () => void;
    text: () => void;
    equation: () => void;
    openFigurePicker: () => void;
    openVideoPicker: () => void;
    openFigureEditor: (kind: "chart" | "diagram" | "feynman") => void;
    openEquationLibrary: () => void;
    placeholder: (kind: LayoutPlaceholderKind) => void;
  };
  drawing: {
    tool: ShapeObject["shape"] | null;
    chooseTool: (kind: ShapeObject["shape"] | null) => void;
  };
  view: {
    smartGuides: boolean;
    grid: boolean;
    objectListVisible: boolean;
    inspectorVisible: boolean;
    toggleSmartGuides: () => void;
    toggleGrid: () => void;
    toggleObjectList: () => void;
    toggleInspector: () => void;
  };
}

export function EditorToolbar({
  disabled,
  busy,
  poster,
  keyboardPlatform,
  shortcutTitle,
  file,
  edit,
  insert,
  drawing,
  view,
}: EditorToolbarProps) {
  return (
    <fieldset
      className="toolbar editor-toolbar"
      disabled={disabled}
      aria-label="Editor tools"
    >
      <ToolbarMenu
        label="File"
        icon={<FolderOpen size={17} />}
        disabled={disabled}
      >
        <div className="toolbar-group">
          <IconButton
            title={shortcutTitle("Open .scislide or .pptx", "open")}
            ariaLabel="Open presentation"
            onClick={file.open}
          >
            <FolderOpen size={18} /> <span>Open…</span>
          </IconButton>
          <IconButton
            title={shortcutTitle("Save .scislide", "save")}
            onClick={file.save}
          >
            <Save size={18} /> <span>Save .scislide</span>
          </IconButton>
          <IconButton
            title={shortcutTitle(
              poster ? "New document" : "New presentation",
              "new",
            )}
            ariaLabel={poster ? "New document" : "New presentation"}
            onClick={file.newDocument}
          >
            <FilePlus2 size={18} />{" "}
            <span>{poster ? "New document" : "New presentation"}</span>
          </IconButton>
        </div>

        <button
          type="button"
          className="tool"
          onClick={file.openRecoveryHistory}
        >
          <History size={16} /> Recovered documents
        </button>
        <button type="button" className="tool" onClick={file.openUserLayouts}>
          <Layers size={16} /> User layouts
        </button>
        {!poster && (
          <button
            type="button"
            className="tool"
            onClick={file.openPresenterDisplay}
          >
            <Presentation size={16} /> Presenter display
          </button>
        )}
        {!poster && (
          <button type="button" className="tool" onClick={file.openAiDraft}>
            <Sparkles size={16} /> AI draft
          </button>
        )}
        <button
          type="button"
          className="tool"
          onClick={file.openKeyboardShortcuts}
        >
          <CircleHelp size={16} /> Keyboard shortcuts
        </button>
      </ToolbarMenu>
      <div className="toolbar-group">
        <IconButton
          title={shortcutTitle("Undo", "undo")}
          onClick={() => edit.history("undo")}
          disabled={!edit.canUndo}
        >
          <Undo2 size={18} />
        </IconButton>
        <IconButton
          title={shortcutTitle("Redo", "redo")}
          onClick={() => edit.history("redo")}
          disabled={!edit.canRedo}
        >
          <Redo2 size={18} />
        </IconButton>
      </div>

      <ToolbarMenu label="Edit" disabled={disabled}>
        <div className="toolbar-group">
          <IconButton
            title={shortcutTitle("Copy objects", "copy")}
            disabled={!edit.canCopy}
            onClick={edit.copyObjects}
          >
            <Copy size={17} /> <span>Copy objects</span>
          </IconButton>
          <IconButton
            title={shortcutTitle("Cut objects", "cut")}
            disabled={edit.editableObjectCount === 0}
            onClick={edit.cutObjects}
          >
            <Scissors size={17} /> <span>Cut objects</span>
          </IconButton>
          <IconButton
            title={shortcutTitle("Paste", "paste")}
            disabled={disabled}
            onClick={edit.paste}
          >
            <ClipboardPaste size={17} /> <span>Paste</span>
          </IconButton>
        </div>
        <IconButton
          title={shortcutTitle("Group objects", "group")}
          disabled={edit.editableObjectCount < 2}
          onClick={edit.group}
        >
          <Group size={17} /> <span>Group objects</span>
        </IconButton>
        <IconButton
          title={shortcutTitle("Ungroup objects", "ungroup")}
          disabled={!edit.canUngroup}
          onClick={edit.ungroup}
        >
          <Ungroup size={17} /> <span>Ungroup objects</span>
        </IconButton>
        <span className="toolbar-divider" />
        <div className="toolbar-group">
          <IconButton
            title="Distribute horizontally"
            disabled={!edit.canDistribute}
            onClick={() => edit.distribute("x")}
          >
            <span>↔</span> <span>Distribute horizontally</span>
          </IconButton>
          <IconButton
            title="Distribute vertically"
            disabled={!edit.canDistribute}
            onClick={() => edit.distribute("y")}
          >
            <span>↕</span> <span>Distribute vertically</span>
          </IconButton>
        </div>
      </ToolbarMenu>
      <div className="slide-add-control">
        <button
          type="button"
          className="tool"
          aria-label={poster ? "New poster" : "New slide"}
          onClick={insert.addSlide}
        >
          <Plus size={18} /> {poster ? "Poster" : "Slide"}
        </button>
        <button
          type="button"
          className="tool slide-layout-toggle"
          aria-label={poster ? "Choose poster layout" : "Choose slide layout"}
          title={poster ? "Choose poster layout" : "Choose slide layout"}
          onClick={insert.openSlideTemplates}
        >
          <ChevronDown size={14} />
        </button>
      </div>
      <span className="toolbar-divider" aria-hidden="true" />
      <button
        className="tool"
        aria-label="Text"
        title="Insert text"
        onClick={insert.text}
      >
        <Type size={18} /> <span>Text</span>
      </button>
      <button
        className="tool equation-tool"
        aria-label="Equation"
        title={shortcutTitle("Insert equation", "insertEquation")}
        onPointerDown={(event) => {
          if (
            document.activeElement?.matches(".inline-text-editor,#text-content")
          )
            event.preventDefault();
        }}
        onClick={insert.equation}
      >
        <Sigma size={20} /> <span>Equation</span>
      </button>
      <button
        className="tool"
        aria-label="Figure"
        disabled={busy}
        title="Insert a PNG, JPEG, SVG, or PDF page · up to 20 MB"
        onClick={insert.openFigurePicker}
      >
        <ImagePlus size={18} /> <span>Figure</span>
      </button>

      <ToolbarMenu
        label="Shape"
        icon={<Square size={17} />}
        disabled={disabled}
      >
        <IconButton
          title="Select objects · Escape"
          active={!drawing.tool}
          onClick={() => drawing.chooseTool(null)}
        >
          <MousePointer2 size={17} /> <span>Select objects</span>
        </IconButton>
        <IconButton
          title="Draw rectangle"
          active={drawing.tool === "rect"}
          onClick={() =>
            drawing.chooseTool(drawing.tool === "rect" ? null : "rect")
          }
        >
          <Square size={17} /> <span>Rectangle</span>
        </IconButton>
        <IconButton
          title="Draw ellipse"
          active={drawing.tool === "ellipse"}
          onClick={() =>
            drawing.chooseTool(drawing.tool === "ellipse" ? null : "ellipse")
          }
        >
          <Circle size={17} /> <span>Ellipse</span>
        </IconButton>
        <IconButton
          title="Draw line"
          active={drawing.tool === "line"}
          onClick={() =>
            drawing.chooseTool(drawing.tool === "line" ? null : "line")
          }
        >
          <Minus size={17} /> <span>Line</span>
        </IconButton>
        <IconButton
          title="Draw arrow"
          active={drawing.tool === "arrow"}
          onClick={() =>
            drawing.chooseTool(drawing.tool === "arrow" ? null : "arrow")
          }
        >
          <ArrowUpRight size={17} /> <span>Arrow</span>
        </IconButton>
      </ToolbarMenu>
      <ToolbarMenu label="Insert" disabled={disabled}>
        <button
          type="button"
          className="tool"
          onClick={() => insert.openFigureEditor("chart")}
        >
          <ChartNoAxesCombined size={17} /> Chart
        </button>
        <button
          type="button"
          className="tool"
          onClick={() => insert.openFigureEditor("diagram")}
        >
          <Workflow size={17} /> Diagram
        </button>
        <button
          type="button"
          className="tool"
          onClick={() => insert.openFigureEditor("feynman")}
        >
          <Atom size={17} /> Feynman diagram
        </button>
        <button className="tool" onClick={insert.openEquationLibrary}>
          <BookOpen size={17} /> My equations
        </button>
        <button
          className="tool"
          disabled={busy}
          onClick={insert.openVideoPicker}
          title={`Insert an MP4 or WebM video · up to ${MAX_VIDEO_BYTES / 1024 / 1024} MB`}
        >
          <Video size={18} /> Video
        </button>
        <span className="toolbar-divider" aria-hidden="true" />
        <div className="toolbar-group" role="group" aria-label="Placeholders">
          <button className="tool" onClick={() => insert.placeholder("title")}>
            <Type size={17} /> Title placeholder
          </button>
          <button className="tool" onClick={() => insert.placeholder("text")}>
            <Type size={17} /> Text placeholder
          </button>
          <button className="tool" onClick={() => insert.placeholder("photo")}>
            <ImagePlus size={17} /> Photo placeholder
          </button>
          <button className="tool" onClick={() => insert.placeholder("video")}>
            <Video size={17} /> Video placeholder
          </button>
        </div>
      </ToolbarMenu>
      <div className="toolbar-end">
        <ToolbarMenu label="View" disabled={disabled}>
          <IconButton
            title={`Smart alignment guides · ${keyboardPlatform === "mac" ? "⌥" : "Alt"} to bypass`}
            active={view.smartGuides}
            onClick={view.toggleSmartGuides}
          >
            <Magnet size={18} /> <span>Smart guides</span>
          </IconButton>
          <IconButton
            title="Snap to 20 px grid"
            active={view.grid}
            onClick={view.toggleGrid}
          >
            <GripVertical size={18} /> <span>Snap to grid</span>
          </IconButton>
          <IconButton
            title={shortcutTitle(
              "Toggle objects and layers",
              "toggleObjectList",
            )}
            active={view.objectListVisible}
            disabled={disabled}
            onClick={view.toggleObjectList}
          >
            <Layers size={18} /> <span>Objects and layers</span>
          </IconButton>
        </ToolbarMenu>
        <button
          type="button"
          className={`tool format-toggle ${view.inspectorVisible ? "active" : ""}`}
          disabled={disabled}
          title={shortcutTitle("Toggle Inspector", "toggleInspector")}
          aria-label={shortcutTitle("Toggle Inspector", "toggleInspector")}
          aria-pressed={view.inspectorVisible}
          onClick={view.toggleInspector}
        >
          <Settings2 size={18} /> <span>Format</span>
        </button>
      </div>
    </fieldset>
  );
}
