import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  ComponentProps,
  CSSProperties,
  DragEvent as ReactDragEvent,
  PointerEvent,
  ReactNode,
  RefObject,
} from "react";
import {
  Atom,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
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
  LockKeyhole,
  Maximize2,
  Plus,
  Presentation,
  Redo2,
  Save,
  Settings2,
  Square,
  Trash2,
  Type,
  Undo2,
  X,
  AlignLeft,
  AlignCenter,
  AlignRight,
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
import {
  createDemoDeck,
  newId,
  DEFAULT_PAGE_NUMBERS,
  MIN_SLIDE_TRANSITION_DURATION_MS,
  MAX_SLIDE_TRANSITION_DURATION_MS,
  validateDeck,
} from "./lib/model";
import type {
  Asset,
  Deck,
  PosterSettings,
  SlideObject,
  EquationObject,
  TextObject,
  ShapeObject,
  VideoObject,
  FigureObject,
  SlideTransition,
} from "./lib/model";
import {
  buildDeckArchive,
  readDeckArchive,
  importFigure,
  importVideo,
  MAX_VIDEO_BYTES,
  downloadBlob,
  loadRecovery,
} from "./lib/persistence";
import { renderEquation, FONT_OPTIONS } from "./lib/equations";
import { exportDeckPdf, exportSlideSvg } from "./lib/export";
import { exportDeckPptx } from "./lib/export-pptx";
import {
  adjacentMainSlide,
  maxBuildStep,
  nextBuildStep,
  previousBuildStep,
} from "./lib/presentation";
import { objectMotionKey } from "./lib/slide-motion";
import { cloneDeck, pruneUnusedAssets, sameDocument } from "./lib/deck-editing";
import {
  distributeSelection,
  selectionLayoutUnits,
} from "./lib/selection-layout";
import {
  captureObjectClipboard,
  pasteObjectClipboard,
} from "./lib/object-clipboard";
import type { ObjectClipboard } from "./lib/object-clipboard";
import {
  readClipboardEvent,
  writeClipboardEvent,
  readSystemClipboard,
  writeSystemClipboard,
} from "./lib/system-clipboard";
import type { ClipboardReadResult } from "./lib/system-clipboard";
import {
  captureSlideClipboard,
  pasteSlideClipboard,
  type SlideClipboard,
} from "./lib/slide-clipboard";
import { ObjectLayers } from "./components/ObjectLayers";
import { ExportMenu } from "./components/ExportMenu";
import { SelectionSummary } from "./components/SelectionSummary";
import { traverseObjects } from "./lib/object-traversal";
import { matchPlaybackShortcut } from "./lib/playback-shortcuts";
import { FigureTools } from "./components/FigureTools";
import { ChartDialog } from "./components/ChartDialog";
import { DiagramDialog } from "./components/DiagramDialog";
import {
  readFigureChart,
  renderChartSvg,
  type ScientificChart,
} from "./lib/scientific-chart";
import {
  readFigureDiagram,
  renderDiagramSvg,
  type DiagramDefinition,
} from "./lib/diagram";
import { createFigureInset } from "./lib/figure-editing";
import { EquationLibraryDialog } from "./components/EquationLibraryDialog";
import { createLibraryEquationObject } from "./lib/equation-library";
import type { EquationLibraryEntry } from "./lib/equation-library";
import {
  clearWorkspaceRecovery,
  loadWorkspaceRecovery,
  saveWorkspaceRecovery,
} from "./lib/workspace-recovery";
import type {
  EquationDraft,
  RecoveredEquationDraft,
  RecoveryContext,
} from "./lib/workspace-recovery";
import {
  presenterChannelName,
  isPresenterAction,
  readPresenterInk,
  readPresenterPointer,
} from "./lib/presenter";
import type {
  PresenterAction,
  PresenterMessage,
  PresenterPointer,
  PresenterInk,
  PresenterState,
} from "./lib/presenter";
import { PresenterDisplay } from "./components/PresenterApp";
import {
  browserAudienceDisplay,
  type AudienceDisplay,
} from "./lib/presentation-displays";
import {
  shapeFromDrag,
  isLineShape,
  lineWorldEndpoints,
  moveLineEndpoint,
  expandSelection,
  editableSelection,
  isObjectLocked,
  groupObjects,
  ungroupObjects,
  cleanupGroups,
  cloneObjectsWithGroups,
  duplicateSelectedObjects,
  objectBounds,
  selectionBounds,
} from "./lib/drawing";
import {
  getGroupTransformSelection,
  groupScaleLimits,
  rotateGroupSelection,
  scaleGroupSelection,
  type GroupTransformSelection,
} from "./lib/group-transform";
import { snapMove, snapResize, type SmartGuide } from "./lib/smart-guides";
import { SlideScene } from "./components/SlideScene";
import { PlaybackScene } from "./components/PlaybackScene";
import { PresentationPenControls, usePresentationPen } from "./components/PresentationPen";
import { BackupSlideControls } from "./components/BackupSlideControls";
import { SlideMasterControls } from "./components/SlideMasterControls";
import { setSlideMaster, synchronizeSlideMasters } from "./lib/slide-masters";
import { CommitNumberInput } from "./components/CommitNumberInput";
import { InlineEquationDialog } from "./components/InlineEquationDialog";
import { inlineMathFont } from "./lib/inline-math";
import { effectiveTextFontFamily, useDeckTextFont } from "./lib/text-fonts";
import { EquationEditorDialog } from "./components/EquationEditorDialog";
import { ToolbarMenu } from "./components/ToolbarMenu";
import { SpeakerNotes } from "./components/SpeakerNotes";
import { InspectorTabs, type InspectorTab } from "./components/InspectorTabs";
import { PanelResizeHandle } from "./components/PanelResizeHandle";
import "./components/EditorChrome.css";
import {
  applyInlineEquationEdit,
  getInlineEquationEdit,
} from "./lib/inline-math-editing";
import { SlideList } from "./components/SlideList";
import { MathSupportDialog } from "./components/MathSupportDialog";
import { SlideTemplateDialog } from "./components/SlideTemplateDialog";
import { TextFormattingTools } from "./components/TextFormattingTools";
import { continueBulletLine, rebaseTextStyles } from "./lib/text-formatting";
import type { TextStyleRange } from "./lib/model";
import { UserLayoutDialog } from "./components/UserLayoutDialog";
import {
  captureUserSlideLayout,
  instantiateUserSlideLayout,
  listUserSlideLayouts,
  saveUserSlideLayout,
  deleteUserSlideLayout,
} from "./lib/user-layouts";
import type { UserSlideLayout } from "./lib/user-layouts";
import { ThemeChooser } from "./components/ThemeChooser";
import { SaveChangesDialog } from "./components/SaveChangesDialog";
import { PptxImportReport } from "./components/PptxImportReport";
import type { PptxImportWarning } from "./lib/import-pptx";
import { RecoveryHistoryDialog } from "./components/RecoveryHistoryDialog";
import {
  listDocumentRecoveries,
  loadDocumentRecovery,
  saveDocumentRecovery,
  deleteDocumentRecovery,
} from "./lib/recovery-history";
import type { DocumentRecoverySummary } from "./lib/recovery-history";
import { getFigureExportWarnings } from "./lib/figure-export-compatibility";
import { FigureExportNotice } from "./components/FigureExportNotice";
import { KeyboardShortcutsDialog } from "./components/KeyboardShortcutsDialog";
import {
  getKeyboardPlatform,
  getShortcut,
  getPlatformShortcuts,
  isShortcutEnabled,
  isShortcutAvailable,
  matchShortcut,
  matchesShortcut,
  shortcutLabel,
} from "./lib/shortcuts";
import type { ShortcutAction } from "./lib/shortcuts";
import {
  createThemeDeck,
  createThemedSlide,
  getDeckLayouts,
  getDeckTheme,
} from "./lib/deck-themes";
import type { DeckSlideLayoutId, DeckThemeId } from "./lib/deck-themes";
import {
  createPosterDeck,
  isPosterDeck,
  posterDimensionsLabel,
} from "./lib/poster";
import {
  createLayoutPlaceholder,
  fillMediaPlaceholder,
  mediaPlaceholderCrop,
  selectedMediaPlaceholder,
} from "./lib/media-placeholders";
import type { LayoutPlaceholderKind } from "./lib/media-placeholders";
import { AIDraftDialog, aiAnchorFingerprint } from "./components/AIDraftDialog";
import type { AIDraftApplication } from "./components/AIDraftDialog";
import type { EquationFontId } from "./lib/equations";
import { desktop, DEFAULT_LOCAL_PREAMBLE } from "./lib/desktop";
import type { DesktopCommand, TexCapabilities } from "./lib/desktop";
import { localTexInputFingerprint } from "./lib/equation-renderer";
import { sanitizeLocalEquationSvg } from "./lib/local-equation-svg";
import {
  assertEquationDocumentLimits,
  MAX_EQUATION_SOURCE_CHARACTERS,
  MAX_LOCAL_PREAMBLE_CHARACTERS,
  moveLeadingPackagesToPreamble,
} from "./lib/local-tex-draft";

const PdfFigureDialog = lazy(() =>
  import("./components/PdfFigureDialog").then((module) => ({
    default: module.PdfFigureDialog,
  })),
);
const FIGURE_FILE_TYPES =
  ".pdf,.svg,.png,.jpg,.jpeg,application/pdf,image/svg+xml,image/png,image/jpeg";
type FigureImportTarget = {
  deckId: string;
  session: number;
  slideId: string;
  position?: { x: number; y: number };
  objectId?: string;
  placeholderId?: string;
};
type PdfFigureRequest = FigureImportTarget & { file: File };
type FigureEditorRequest = FigureImportTarget & (
  | { kind: "chart"; initial?: ScientificChart }
  | { kind: "diagram"; initial?: DiagramDefinition }
);

interface PresentationWindow {
  role: "audience" | "presenter";
  url: string;
  channel: BroadcastChannel;
  popup: Window;
  startedAt: number;
  lastDeck: Deck | null;
  lastPointer: PresenterPointer | null;
  lastInk: PresenterInk | null;
  unwatch?: () => void;
}

function publishPlayback(
  connection: PresentationWindow,
  deck: Deck,
  position: Omit<PresenterState, "startedAt">,
  needsDeck = false,
) {
  const state = { ...position, startedAt: connection.startedAt };
  if (!needsDeck && connection.lastDeck === deck) {
    connection.channel.postMessage({
      type: "state",
      state,
    } satisfies PresenterMessage);
    return;
  }
  const snapshot =
    connection.role === "audience"
      ? {
          ...deck,
          slides: deck.slides.map((slide) => ({ ...slide, notes: "" })),
        }
      : deck;
  connection.channel.postMessage({
    type: "deck",
    deck: snapshot,
    state,
  } satisfies PresenterMessage);
  connection.lastDeck = deck;
}

type PointerSink = (pointer: PresenterPointer | null) => void;
type InkSink = (ink: PresenterInk | null) => void;

/** Keep audience pointer updates local to playback rather than the editor. */
function LocalAudienceScene({
  sink,
  inkSink,
  ...scene
}: ComponentProps<typeof PlaybackScene> & {
  sink: RefObject<PointerSink | null>;
  inkSink: RefObject<InkSink | null>;
}) {
  const [pointer, setPointer] = useState<PresenterPointer | null>(null);
  const [remoteInk, setRemoteInk] = useState<PresenterInk | null>(null);
  useLayoutEffect(() => {
    sink.current = setPointer;
    inkSink.current = setRemoteInk;
    return () => {
      sink.current = null;
      inkSink.current = null;
    };
  }, [sink, inkSink]);
  return <PlaybackScene {...scene} pointer={pointer} ink={remoteInk ?? scene.ink} />;
}

type LocalRender = NonNullable<
  NonNullable<EquationObject["localTex"]>["render"]
>;

const clone = <T,>(v: T): T => structuredClone(v);
const numeric = (n: number) => Math.round(n * 10) / 10;
function isTextInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const field = target.closest(
    "input,textarea,select,[contenteditable]:not([contenteditable='false'])",
  );
  if (field instanceof HTMLInputElement)
    return ![
      "checkbox",
      "radio",
      "range",
      "color",
      "file",
      "button",
      "image",
      "submit",
      "reset",
      "hidden",
    ].includes(field.type);
  return !!field;
}
function isCanvasTextEditor(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLTextAreaElement &&
    target.classList.contains("inline-text-editor")
  );
}
/** Retain deleted objects' drafts in memory for Undo, but exclude them from the active document. */
function activeEquationDrafts(deck: Deck, drafts: RecoveredEquationDraft[]) {
  return drafts.filter(
    (entry) =>
      entry.deckId === deck.id &&
      deck.slides
        .find((slide) => slide.id === entry.slideId)
        ?.objects.some(
          (object) =>
            object.id === entry.equationId && object.type === "equation",
        ),
  );
}
function isEquationShortcutTarget(target: EventTarget | null): boolean {
  const element = target instanceof Element ? target : null;
  if (
    element?.closest("[data-equation-editor]") &&
    !element.closest("[hidden]")
  )
    return true;
  return (
    !isTextInput(target) &&
    !element?.closest(
      "button,a[href],input,select,textarea,.slide-list,video,audio,.video-player,[role='slider'],[role='textbox'],[role='combobox']",
    )
  );
}
function IconButton({
  title,
  onClick,
  children,
  disabled = false,
  active = false,
  ariaLabel,
}: {
  title: string;
  onClick: () => void;
  children: ReactNode;
  disabled?: boolean;
  active?: boolean;
  ariaLabel?: string;
}) {
  return (
    <button
      className={`icon-button ${active ? "active" : ""}`}
      title={title}
      aria-label={ariaLabel ?? title}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  );
}
function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export default function App() {
  const [keyboardPlatform] = useState(() =>
    getKeyboardPlatform(desktop?.platform),
  );
  const shortcutTitle = (label: string, action: ShortcutAction) =>
    `${label} · ${shortcutLabel(action, keyboardPlatform)}`;
  const workspaceId = desktop?.workspaceId;
  const [initialRecovery] = useState(() =>
    !workspaceId || workspaceId === "main" ? loadRecovery() : null,
  );
  const [deck, setDeck] = useState<Deck>(
    () => initialRecovery ?? createDemoDeck(),
  );
  const poster = isPosterDeck(deck);
  const maxZoom = poster ? 600 : 150;
  const [showThemeChooser, setShowThemeChooser] = useState(true);
  const [themeChooserFromEditor, setThemeChooserFromEditor] = useState(false);
  const [canResumeWorkspace, setCanResumeWorkspace] =
    useState(!!initialRecovery);
  const workspaceActive = useRef(false);
  const documentSession = useRef(0);
  const recoverySessionId = useRef(newId());
  const lastHistoryError = useRef("");
  const [showRecoveryHistory, setShowRecoveryHistory] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<
    DocumentRecoverySummary[]
  >([]);
  const [historyUnavailable, setHistoryUnavailable] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
  const [historySaveError, setHistorySaveError] = useState("");
  const historyRequest = useRef(0);
  const transitioning = useRef(false);
  const savingDocument = useRef(false);
  const [saveChanges, setSaveChanges] = useState<{
    resolve: (choice: "save" | "discard" | "cancel" | "recover") => void;
  } | null>(null);
  type TextEdit = {
    deckId: string;
    slideId: string;
    objectId: string;
    original: string;
    value: string;
    originalStyles: TextStyleRange[];
    styles: TextStyleRange[];
  };
  const [textEditing, setTextEditing] = useState<TextEdit | null>(null);
  type InlineEquationEdit = {
    deckId: string;
    slideId: string;
    objectId: string;
    source: string;
    range: ReturnType<typeof getInlineEquationEdit>;
    selectionStart: number;
    selectionEnd: number;
    target: "canvas" | "inspector";
  };
  const [inlineEquationEdit, setInlineEquationEdit] =
    useState<InlineEquationEdit | null>(null);
  const inlineEquationEditRef = useRef<InlineEquationEdit | null>(null);
  const pendingTextSelection = useRef<{
    target: "canvas" | "inspector";
    start: number;
    end: number;
  } | null>(null);
  const [inspectorVisible, setInspectorVisible] = useState(
    () => typeof window === "undefined" || window.innerWidth > 1000,
  );
  const [objectListVisible, setObjectListVisible] = useState(false);
  const [inspectorTab, setInspectorTab] =
    useState<Exclude<InspectorTab, "layers">>("style");
  const [inspectorWidth, setInspectorWidth] = useState(308);
  const lastSlideLayout = useRef<{
    deckId: string;
    id: DeckSlideLayoutId;
  } | null>(null);
  type FileCheckpoint = {
    deck: Deck;
    kind: "saved" | "downloaded" | "opened";
    name: string;
    recovered?: true;
  };
  const [lastFileSave, setLastFileSave] = useState<FileCheckpoint | null>(null);
  // Save acknowledgements must also be visible to a close event before React
  // has rendered the new badge or an older autosave callback has finished.
  const lastFileSaveRef = useRef<FileCheckpoint | null>(null);
  const recoveredWorkspace = useRef<Deck | null>(null);
  const recoveryContextFor = useCallback((snapshot: Deck): RecoveryContext => {
    const saved = lastFileSaveRef.current;
    return {
      sessionId: recoverySessionId.current,
      ...(saved && sameDocument(snapshot, saved.deck)
        ? { file: { kind: saved.kind, name: saved.name } }
        : recoveredWorkspace.current &&
            sameDocument(snapshot, recoveredWorkspace.current)
          ? {}
          : { unsaved: true as const }),
    };
  }, []);
  const fileMatchesSaved = useMemo(
    () => !!lastFileSave && sameDocument(deck, lastFileSave.deck),
    [deck, lastFileSave],
  );
  const paneFocus = useRef<"inspector" | "objects" | null>(null);
  const textEditingRef = useRef<TextEdit | null>(null);
  const textContentComposing = useRef(false);
  const textContentRef = useRef<HTMLTextAreaElement>(null);
  const canvasTextRef = useRef<HTMLTextAreaElement>(null);
  const [recoveryLoaded, setRecoveryLoaded] = useState(false);
  const [showEquationLibrary, setShowEquationLibrary] = useState(false);
  const [equationEditorId, setEquationEditorId] = useState<string | null>(null);
  const [equationApplying, setEquationApplying] = useState(false);
  const equationApplyingRef = useRef(false);
  const [pdfFigure, setPdfFigure] = useState<PdfFigureRequest | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [pptxImportWarnings, setPptxImportWarnings] = useState<
    PptxImportWarning[]
  >([]);
  const fileDragDepth = useRef(0);
  const closePdfFigure = useCallback(() => setPdfFigure(null), []);
  const [displayWindow, setDisplayWindow] = useState<PresentationWindow | null>(
    null,
  );
  const displayRequest = useRef<Promise<AudienceDisplay | null> | null>(null);
  const pasteSequence = useRef({ deckId: "", slideId: "", count: 0 });
  const recoveryWritable = useRef(false);
  const recoveredDrafts = useRef<RecoveredEquationDraft[]>([]);
  const saveWorkspaceSnapshot = useCallback(
    (snapshot: Deck, drafts: RecoveredEquationDraft[], scope = workspaceId) =>
      scope === undefined
        ? saveWorkspaceRecovery(snapshot, drafts, recoveryContextFor(snapshot))
        : saveWorkspaceRecovery(
            snapshot,
            drafts,
            scope,
            recoveryContextFor(snapshot),
          ),
    [recoveryContextFor, workspaceId],
  );
  const saveHistorySnapshot = useCallback(
    async (id: string, snapshot: Deck, drafts: RecoveredEquationDraft[]) => {
      const context = recoveryContextFor(snapshot);
      // A matching native file already holds this revision. History is still
      // needed for local-only drafts and for unconfirmed browser downloads.
      if (context.file && context.file.kind !== "downloaded" && !drafts.length)
        return;
      await saveDocumentRecovery(id, snapshot, drafts, context);
    },
    [recoveryContextFor],
  );
  const [draftRevision, setDraftRevision] = useState(0);
  const presentationWindow = useRef<PresentationWindow | null>(null);
  const localAudiencePointer = useRef<PointerSink | null>(null);
  const localAudienceInk = useRef<InkSink | null>(null);
  const presenterControls = useRef<
    (action: PresenterAction, skipTransition?: boolean) => void
  >(() => {});
  const backupControls = useRef<(id: string | null) => void>(() => {});
  const presenterState = useRef<Omit<PresenterState, "startedAt">>({
    slideId: "",
    step: 0,
  });
  const publishPresenterPointer = useCallback<PointerSink>((pointer) => {
    const connection = presentationWindow.current;
    if (
      connection?.role !== "audience" ||
      (pointer
        ? pointer.slideId !== presenterState.current.slideId
        : !connection.lastPointer)
    )
      return;
    connection.lastPointer = pointer;
    const message: PresenterMessage = { type: "pointer", pointer };
    connection.channel.postMessage(message);
  }, []);
  const publishPresenterInk = useCallback((ink: PresenterInk) => {
    const connection = presentationWindow.current;
    if (connection?.role !== "audience" || ink.slideId !== presenterState.current.slideId) return;
    connection.lastInk = ink.strokes.length ? ink : null;
    connection.channel.postMessage({ type: "ink", ink } satisfies PresenterMessage);
  }, []);
  const replaceFigureInput = useRef<HTMLInputElement>(null);
  const replaceFigureTarget = useRef<{
    session: number;
    deckId: string;
    slideId: string;
    objectId: string;
  } | null>(null);
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const [slideId, setSlideId] = useState(deck.slides[0].id),
    [selected, setSelected] = useState<string[]>([]);
  const [preview, setPreview] = useState<Record<string, SlideObject>>({});
  const [drawingTool, setDrawingTool] = useState<ShapeObject["shape"] | null>(
    null,
  );
  const [draftShape, setDraftShape] = useState<ShapeObject | undefined>();
  const [smartGuides, setSmartGuides] = useState(true);
  const [guides, setGuides] = useState<SmartGuide[]>([]);
  const [metrics, setMetrics] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const undo = useRef<Deck[]>([]),
    redo = useRef<Deck[]>([]),
    lastCommit = useRef({ key: "", time: 0 });
  const [, setHistoryTick] = useState(0),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(""),
    [recoveryStatus, setRecoveryStatus] = useState("Local workspace");
  const [exportMenu, setExportMenu] = useState(false),
    [presenting, setPresenting] = useState(false),
    [presentationStep, setPresentationStep] = useState(0),
    [showHelp, setShowHelp] = useState(false),
    [showSlideTemplates, setShowSlideTemplates] = useState(false),
    [showAiDraft, setShowAiDraft] = useState(false),
    [showMathLibrary, setShowMathLibrary] = useState(false),
    [zoom, setZoom] = useState(100),
    [grid, setGrid] = useState(false),
    [fitWidth, setFitWidth] = useState(650);
  const [pdfBuildSteps, setPdfBuildSteps] = useState(false);
  const [pdfHandout, setPdfHandout] = useState(false);
  const backupReturn = useRef<{ slideId: string; step: number } | null>(null);
  const [skipSlideTransition, setSkipSlideTransition] = useState(false);
  const [userLayouts, setUserLayouts] = useState<UserSlideLayout[]>([]);
  const [showUserLayouts, setShowUserLayouts] = useState(false);
  const [figureEditor, setFigureEditor] = useState<FigureEditorRequest | null>(
    null,
  );
  const [layoutEdit, setLayoutEdit] = useState<{
    slideId: string;
    layoutId: string | null;
  } | null>(null);
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [layoutError, setLayoutError] = useState("");
  const layoutRequest = useRef(0);
  const layoutLoadRequest = useRef(0);
  const lastLayoutLoadError = useRef("");
  const refreshUserLayouts = async () => {
    const load = ++layoutLoadRequest.current;
    try {
      const result = await listUserSlideLayouts();
      if (load !== layoutLoadRequest.current) return false;
      setUserLayouts(result.entries);
      const previousError = lastLayoutLoadError.current;
      const message = result.unavailableCount
        ? `${result.unavailableCount} saved layouts could not be read. Their original data is kept.`
        : "";
      lastLayoutLoadError.current = message;
      setLayoutError((current) =>
        !current || current === previousError ? message : current,
      );
      return true;
    } catch (error) {
      if (load !== layoutLoadRequest.current) return false;
      const message = error instanceof Error ? error.message : String(error);
      lastLayoutLoadError.current = message;
      setLayoutError(message);
      return false;
    }
  };
  useEffect(() => {
    if (showSlideTemplates) void refreshUserLayouts();
  }, [showSlideTemplates]);
  const [draft, setEquationDraft] = useState<EquationDraft>({
      latex: "",
      font: "mathjax-stix2",
      size: 48,
      color: "#111827",
      renderer: "mathjax",
      engine: "latex",
      preamble: DEFAULT_LOCAL_PREAMBLE,
    }),
    [draftSvg, setDraftSvg] = useState(""),
    [draftError, setDraftError] = useState(""),
    [draftFallbackCount, setDraftFallbackCount] = useState(0),
    [draftBusy, setDraftBusy] = useState(false);
  const [draftTexRender, setDraftTexRender] = useState<
      LocalRender | undefined
    >(),
    [compileBusy, setCompileBusy] = useState(false),
    [texCapabilities, setTexCapabilities] = useState<TexCapabilities | null>(
      null,
    ),
    [texDetectionError, setTexDetectionError] = useState(""),
    [documentFilename, setDocumentFilename] = useState("");
  const compileJob = useRef<string | null>(null);
  const openingDesktopDocument = useRef(false);
  const pendingDesktopOpen = useRef(true);
  const [documentOpenRevision, setDocumentOpenRevision] = useState(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  const refreshTex = async (chooseDirectory = false) => {
    setTexDetectionError("");
    try {
      const result = chooseDirectory
        ? await desktop?.chooseTexDirectory?.()
        : await desktop?.detectTex();
      if (result) setTexCapabilities(result);
    } catch (e) {
      setTexDetectionError((e as Error).message);
    }
  };
  useEffect(() => {
    if (!desktop) return;
    let live = true;
    desktop
      .detectTex()
      .then((r) => {
        if (live) setTexCapabilities(r);
      })
      .catch((e) => {
        if (live) setTexDetectionError(String(e.message));
      });
    return () => {
      live = false;
    };
  }, []);
  useEffect(() => {
    let live = true;
    const initial = deckRef.current;
    loadWorkspaceRecovery(workspaceId)
      .then((recovery) => {
        if (!live) return;
        recoveryWritable.current = true;
        if (recovery && deckRef.current === initial) {
          setCanResumeWorkspace(true);
          deckRef.current = recovery.deck;
          setDeck(recovery.deck);
          setSlideId(recovery.deck.slides[0].id);
          recoveredDrafts.current = recovery.equationDrafts;
          if (recovery.sessionId)
            recoverySessionId.current = recovery.sessionId;
          const checkpoint: FileCheckpoint | null = recovery.file
            ? { deck: recovery.deck, ...recovery.file, recovered: true }
            : null;
          lastFileSaveRef.current = checkpoint;
          recoveredWorkspace.current =
            checkpoint || recovery.unsaved === true ? null : recovery.deck;
          setLastFileSave(checkpoint);
          setDocumentFilename(recovery.file?.name ?? "");
          setDraftRevision((revision) => revision + 1);
        }
      })
      .catch(() => {
        if (live) setRecoveryStatus("Recovery unavailable");
      })
      .finally(() => {
        if (live) setRecoveryLoaded(true);
      });
    return () => {
      live = false;
    };
  }, []);
  const closeMathLibrary = useCallback(() => setShowMathLibrary(false), []);
  const closeAiDraft = useCallback(() => setShowAiDraft(false), []);
  const closeSlideTemplates = useCallback(
    () => setShowSlideTemplates(false),
    [],
  );
  const openInput = useRef<HTMLInputElement>(null),
    imageInput = useRef<HTMLInputElement>(null),
    videoInput = useRef<HTMLInputElement>(null),
    canvasRef = useRef<HTMLDivElement>(null),
    inspectorRef = useRef<HTMLDivElement>(null),
    objectListRef = useRef<HTMLDivElement>(null),
    sourceRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!paneFocus.current) return;
    const target =
      paneFocus.current === "inspector" ? inspectorRef : objectListRef;
    paneFocus.current = null;
    target.current?.focus();
  }, [inspectorVisible, objectListVisible, inspectorTab, selected]);
  const slide = deck.slides.find((s) => s.id === slideId) ?? deck.slides[0];
  const localPen = usePresentationPen(slide.id, presenting && !displayWindow);
  const activeLayoutEdit = layoutEdit?.slideId === slide.id ? layoutEdit : null;
  const slideIndex = deck.slides.indexOf(slide),
    object = slide.objects.find((o) => o.id === selected[0]);
  const currentChart = useMemo(
    () => object && readFigureChart(object),
    [object],
  );
  const currentDiagram = useMemo(
    () => object && readFigureDiagram(object),
    [object],
  );
  const selectedObjects = slide.objects.filter((o) => selected.includes(o.id));
  const multipleObjectsSelected = selectedObjects.length > 1;
  const activeGroup = useMemo(
    () => getGroupTransformSelection(slide.objects, selected, metrics),
    [slide.objects, selected, metrics],
  );
  const equationDraftCount = activeEquationDrafts(
    deck,
    recoveredDrafts.current,
  ).length;
  const hasPendingTextChanges =
    textEditing?.deckId === deck.id &&
    (textEditing.value !== textEditing.original ||
      JSON.stringify(textEditing.styles) !==
        JSON.stringify(textEditing.originalStyles));
  const fileMatchesEditor = fileMatchesSaved && !hasPendingTextChanges;
  const inlineEquationObject =
    inlineEquationEdit?.deckId === deck.id
      ? deck.slides
          .find((s) => s.id === inlineEquationEdit.slideId)
          ?.objects.find((o) => o.id === inlineEquationEdit.objectId)
      : undefined;
  useEffect(() => {
    if (
      !inlineEquationEdit ||
      (inlineEquationObject?.type === "text" &&
        inlineEquationObject.visible &&
        inlineEquationEdit.slideId === slide.id)
    )
      return;
    inlineEquationEditRef.current = null;
    setInlineEquationEdit(null);
  }, [inlineEquationEdit, inlineEquationObject, slide.id]);
  presenterState.current = {
    slideId: slide.id,
    step: presentationStep,
    ...(skipSlideTransition && { skipTransition: true }),
    ...(backupReturn.current && { resumeSlideId: backupReturn.current.slideId }),
  };
  const pageNumbers = {
    ...DEFAULT_PAGE_NUMBERS,
    ...deck.pageNumbers,
    enabled: deck.pageNumbers?.enabled ?? false,
  };
  const gesture = useRef<{
    mode:
      | "drag"
      | "resize"
      | "draw"
      | "endpoint"
      | "group-scale"
      | "group-rotate";
    kind?: ShapeObject["shape"];
    endpoint?: "start" | "end";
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
  useLayoutEffect(() => {
    const host = canvasRef.current;
    if (!host) return;
    const resize = () => {
      // Scrollbars change clientWidth/clientHeight, and the fitted paper can
      // in turn show or hide those scrollbars. Measure the stable border box.
      const { width, height } = host.getBoundingClientRect();
      const style = getComputedStyle(host);
      const pixels = (value: string) => Number.parseFloat(value) || 0;
      const w =
        width -
        pixels(style.paddingLeft) -
        pixels(style.paddingRight) -
        pixels(style.borderLeftWidth) -
        pixels(style.borderRightWidth);
      const h =
        height -
        pixels(style.paddingTop) -
        pixels(style.paddingBottom) -
        pixels(style.borderTopWidth) -
        pixels(style.borderBottomWidth);
      // Reserve the paper's two 1px borders and round down so that a
      // fractional viewport never rounds the fitted paper into overflow.
      const fit = Math.min(
        w - 2,
        ((h - 2) * deck.slideSize.width) / deck.slideSize.height,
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
  }, [
    presenting,
    recoveryLoaded,
    showThemeChooser,
    deck.slideSize.width,
    deck.slideSize.height,
  ]);
  const notify = useCallback((message: string) => setToast(message), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(timer);
  }, [toast]);
  useEffect(() => {
    if (
      !recoveryLoaded ||
      !recoveryWritable.current ||
      showThemeChooser ||
      showRecoveryHistory
    )
      return;
    let live = true;
    const session = documentSession.current;
    const historyId = recoverySessionId.current;
    const drafts = structuredClone(
      activeEquationDrafts(deck, recoveredDrafts.current),
    );
    setRecoveryStatus("Saving locally…");
    const timer = setTimeout(() => {
      if (session !== documentSession.current || !recoveryWritable.current)
        return;
      void saveHistorySnapshot(historyId, deck, drafts)
        .then(() => {
          if (!live || session !== documentSession.current) return;
          lastHistoryError.current = "";
          setHistorySaveError("");
        })
        .catch((error: Error) => {
          if (!live || session !== documentSession.current) return;
          setHistorySaveError(error.message);
          if (lastHistoryError.current === error.message) return;
          lastHistoryError.current = error.message;
          notify(`Document history: ${error.message}`);
        });
      saveWorkspaceSnapshot(deck, drafts)
        .then((storage) => {
          if (live)
            setRecoveryStatus(
              storage === "indexeddb"
                ? "Saved locally"
                : "Saved locally · limited storage",
            );
        })
        .catch(() => {
          if (!live) return;
          setRecoveryStatus("Recovery unavailable");
          notify("자동 복구를 저장하지 못했습니다. 원본 파일로 저장해주세요.");
        });
    }, 700);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [
    deck,
    draftRevision,
    lastFileSave,
    recoveryLoaded,
    showThemeChooser,
    showRecoveryHistory,
    notify,
  ]);
  const commit = useCallback((next: Deck, key = "") => {
    try {
      synchronizeSlideMasters(next, deckRef.current);
    } catch (error) {
      notify((error as Error).message);
      return;
    }
    const now = Date.now();
    if (
      key !== lastCommit.current.key ||
      !key ||
      now - lastCommit.current.time > 650
    ) {
      undo.current.push(cloneDeck(deckRef.current));
      if (undo.current.length > 60) undo.current.shift();
    }
    lastCommit.current = { key, time: now };
    redo.current = [];
    deckRef.current = next;
    setDeck(next);
    setHistoryTick((t) => t + 1);
  }, [notify]);
  const change = useCallback(
    (fn: (d: Deck) => void, key = "") => {
      const next = cloneDeck(deckRef.current);
      fn(next);
      commit(next, key);
    },
    [commit],
  );
  const finishTextEditing = useCallback(
    (apply = true) => {
      inlineEquationEditRef.current = null;
      setInlineEquationEdit(null);
      const activeField = document.activeElement;
      if (
        apply &&
        activeField instanceof HTMLInputElement &&
        activeField.hasAttribute("data-commit-number-input")
      )
        activeField.blur();
      const session = textEditingRef.current;
      textEditingRef.current = null;
      setTextEditing(null);
      if (document.activeElement?.matches(".inline-text-editor"))
        canvasRef.current?.focus({ preventScroll: true });
      if (
        !apply ||
        !session ||
        (session.value === session.original &&
          JSON.stringify(session.styles) ===
            JSON.stringify(session.originalStyles))
      )
        return;
      const current = deckRef.current;
      const targetSlide = current.slides.find((s) => s.id === session.slideId);
      const target = targetSlide?.objects.find(
        (o) => o.id === session.objectId,
      );
      if (
        current.id !== session.deckId ||
        target?.type !== "text" ||
        !targetSlide ||
        isObjectLocked(target, targetSlide.objects) ||
        target.text !== session.original
      )
        return;
      change((next) => {
        const object = next.slides
          .find((s) => s.id === session.slideId)!
          .objects.find((o) => o.id === session.objectId)! as TextObject;
        object.text = session.value;
        if (session.styles.length) object.textStyles = session.styles;
        else delete object.textStyles;
      });
    },
    [change],
  );
  const beginTextEditing = (target: TextObject) => {
    if (isObjectLocked(target, slide.objects) || !target.visible) return;
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    setSelected([target.id]);
    const session = {
      deckId: deck.id,
      slideId: slide.id,
      objectId: target.id,
      original: target.text,
      value: target.text,
      originalStyles: structuredClone(target.textStyles ?? []),
      styles: structuredClone(target.textStyles ?? []),
    };
    textEditingRef.current = session;
    setTextEditing(session);
  };
  const changeInlineText = (value: string) => {
    const session = textEditingRef.current;
    if (!session) return;
    const next = {
      ...session,
      value,
      styles: rebaseTextStyles(session.value, value, session.styles),
    };
    textEditingRef.current = next;
    setTextEditing(next);
  };
  const formatInlineText = (value: string, styles: TextStyleRange[]) => {
    const session = textEditingRef.current;
    if (!session) return;
    const next = { ...session, value, styles };
    textEditingRef.current = next;
    setTextEditing(next);
  };
  const showInlineEquationEditor = (
    target: TextObject,
    source: string,
    selectionStart: number,
    selectionEnd: number,
    field: "canvas" | "inspector",
  ) => {
    if (
      inlineEquationEditRef.current ||
      isObjectLocked(target, slide.objects) ||
      !target.visible
    )
      return;
    let range: ReturnType<typeof getInlineEquationEdit>;
    try {
      range = getInlineEquationEdit(source, selectionStart, selectionEnd);
    } catch (error) {
      notify(error instanceof Error ? error.message : String(error));
      return;
    }
    const request: InlineEquationEdit = {
      deckId: deck.id,
      slideId: slide.id,
      objectId: target.id,
      source,
      range,
      selectionStart,
      selectionEnd,
      target: field,
    };
    inlineEquationEditRef.current = request;
    setInlineEquationEdit(request);
  };
  const editInlineEquationAtField = (field: HTMLTextAreaElement) => {
    const canvas = field.classList.contains("inline-text-editor");
    const id = canvas ? textEditingRef.current?.objectId : object?.id;
    const target = slide.objects.find((candidate) => candidate.id === id);
    if (target?.type !== "text") return;
    showInlineEquationEditor(
      target,
      field.value,
      field.selectionStart,
      field.selectionEnd,
      canvas ? "canvas" : "inspector",
    );
  };
  const closeInlineEquationEditor = (latex?: string) => {
    const request = inlineEquationEditRef.current;
    if (!request) return;
    const current = deckRef.current;
    const targetSlide = current.slides.find((s) => s.id === request.slideId);
    const target = targetSlide?.objects.find((o) => o.id === request.objectId);
    const session = textEditingRef.current;
    const source =
      request.target === "canvas"
        ? session?.value
        : target?.type === "text"
          ? target.text
          : undefined;
    const valid =
      current.id === request.deckId &&
      target?.type === "text" &&
      targetSlide &&
      !isObjectLocked(target, targetSlide.objects) &&
      (request.target !== "canvas" || session?.objectId === request.objectId) &&
      source === request.source;
    let start = request.selectionStart,
      end = request.selectionEnd;
    if (latex !== undefined && valid) {
      try {
        const inserted = applyInlineEquationEdit(
          request.source,
          request.range,
          latex,
        );
        if (request.target === "canvas") changeInlineText(inserted.value);
        else if (target.text !== inserted.value)
          change((next) => {
            const object = next.slides
              .find((s) => s.id === request.slideId)!
              .objects.find((o) => o.id === request.objectId)! as TextObject;
            const styles = rebaseTextStyles(
              object.text,
              inserted.value,
              object.textStyles,
            );
            if (styles.length) object.textStyles = styles;
            else delete object.textStyles;
            object.text = inserted.value;
          });
        start = inserted.selectionStart;
        end = inserted.selectionEnd;
      } catch (error) {
        notify(error instanceof Error ? error.message : String(error));
        return false;
      }
    }
    inlineEquationEditRef.current = null;
    setInlineEquationEdit(null);
    if (valid) {
      setSelected([request.objectId]);
      pendingTextSelection.current = { target: request.target, start, end };
    }
    return true;
  };
  useLayoutEffect(() => {
    const selection = pendingTextSelection.current;
    if (!selection || inlineEquationEdit) return;
    pendingTextSelection.current = null;
    const field =
      selection.target === "canvas"
        ? canvasRef.current?.querySelector<HTMLTextAreaElement>(
            ".inline-text-editor",
          )
        : document.getElementById("text-content");
    if (!(field instanceof HTMLTextAreaElement)) return;
    field.focus({ preventScroll: true });
    field.setSelectionRange(selection.start, selection.end);
  }, [inlineEquationEdit, textEditing, deck]);
  const applyAiDraft = (application: AIDraftApplication) => {
    const current = deckRef.current;
    const anchor = current.slides.find((s) => s.id === application.anchorId);
    if (
      current.id !== application.deckId ||
      !anchor ||
      aiAnchorFingerprint(current, anchor) !== application.fingerprint
    ) {
      notify("The source slide changed. Generate a fresh AI draft.");
      return false;
    }
    const next = cloneDeck(current);
    const index = next.slides.findIndex((s) => s.id === anchor.id);
    next.slides.splice(index + 1, 0, ...structuredClone(application.slides));
    try {
      validateDeck(next);
    } catch (e) {
      notify(
        e instanceof Error
          ? e.message
          : "The generated slides could not be inserted.",
      );
      return false;
    }
    commit(next);
    setSlideId(application.slides[0].id);
    setSelected([]);
    notify(`${application.slides.length} editable AI slides inserted.`);
    return true;
  };
  const updateObject = (id: string, fn: (o: SlideObject) => void, key = "") =>
    change(
      (d) => {
        const o = d.slides
          .find((s) => s.id === slide.id)
          ?.objects.find((o) => o.id === id);
        if (o) {
          const previous =
            o.type === "text"
              ? { text: o.text, styles: o.textStyles }
              : undefined;
          fn(o);
          if (
            o.type === "text" &&
            previous &&
            previous.text !== o.text &&
            previous.styles === o.textStyles
          ) {
            const styles = rebaseTextStyles(
              previous.text,
              o.text,
              previous.styles,
            );
            if (styles.length) o.textStyles = styles;
            else delete o.textStyles;
          }
        }
      },
      key ? `${slide.id}:${id}:${key}` : "",
    );
  const updatePosition = (axis: "x" | "y", value: number) => {
    if (!object) return;
    const ids = editableSelection(slide.objects, [object.id]);
    if (!ids.length) return;
    const delta =
      Math.max(-1_000_000, Math.min(1_000_000, value)) - object.transform[axis];
    change(
      (d) =>
        d.slides
          .find((s) => s.id === slide.id)!
          .objects.filter((o) => ids.includes(o.id))
          .forEach((o) => {
            o.transform[axis] += delta;
          }),
      `${slide.id}:${object.id}:${axis}`,
    );
  };
  const history = (direction: "undo" | "redo") => {
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    const from = direction === "undo" ? undo.current : redo.current,
      to = direction === "undo" ? redo.current : undo.current;
    const next = from.pop();
    if (!next) return;
    const focusedCard = document.activeElement?.closest<HTMLButtonElement>(
      ".slide-list [data-slide-id]",
    );
    const focusedId = focusedCard?.dataset.slideId;
    const focusedIndex = deckRef.current.slides.findIndex(
      (s) => s.id === focusedId,
    );
    const survivingId = next.slides.some((s) => s.id === focusedId)
      ? focusedId!
      : next.slides[
          Math.max(0, Math.min(next.slides.length - 1, focusedIndex - 1))
        ].id;
    to.push(cloneDeck(deckRef.current));
    deckRef.current = next;
    setDeck(next);
    if (!next.slides.some((s) => s.id === slide.id)) setSlideId(survivingId);
    if (focusedCard) setTimeout(() => focusSlideCard(survivingId), 0);
    setSelected([]);
    lastCommit.current = { key: "", time: 0 };
    setHistoryTick((t) => t + 1);
  };
  const activeEquation = object?.type === "equation" ? object : undefined;
  useEffect(() => {
    if (selected.length)
      setInspectorTab((tab) => (tab === "document" ? "style" : tab));
  }, [selected.join(":"), deck.id, slide.id]);
  useEffect(() => {
    if (!window.matchMedia) return;
    const narrow = window.matchMedia("(max-width: 1000px)");
    const closePanels = () => {
      if (narrow.matches) {
        setInspectorVisible(false);
        setObjectListVisible(false);
      }
    };
    narrow.addEventListener("change", closePanels);
    return () => narrow.removeEventListener("change", closePanels);
  }, []);
  const equationEditorOpen =
    !!activeEquation && equationEditorId === activeEquation.id;
  const openEquationEditor = (target: EquationObject) => {
    if (busy || !target.visible || isObjectLocked(target, slide.objects))
      return;
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    setSelected([target.id]);
    setEquationEditorId(target.id);
  };
  const closeEquationEditor = () => {
    const jobId = compileJob.current;
    compileJob.current = null;
    setCompileBusy(false);
    if (jobId) void desktop?.cancelCompile(jobId).catch(() => undefined);
    setEquationEditorId(null);
    canvasRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (equationEditorId && equationEditorId !== activeEquation?.id)
      setEquationEditorId(null);
  }, [equationEditorId, activeEquation?.id]);
  const canCompileEquation = Boolean(
    desktop &&
    activeEquation &&
    selected.length === 1 &&
    activeEquation.visible &&
    !isObjectLocked(activeEquation, slide.objects) &&
    draft.renderer === "local-latex" &&
    texCapabilities?.available &&
    texCapabilities.engines.some((engine) => engine.id === draft.engine) &&
    !busy &&
    !compileBusy,
  );
  const setDraft = (next: EquationDraft, restoreTypography = false) => {
    const previous = draftRef.current;
    if (
      !restoreTypography &&
      next.inheritTypography === previous.inheritTypography &&
      (next.font !== previous.font ||
        next.size !== previous.size ||
        next.color !== previous.color)
    )
      next = { ...next, inheritTypography: false };
    draftRef.current = next;
    setEquationDraft(next);
    if (!activeEquation) return;
    const entry: RecoveredEquationDraft = {
      deckId: deck.id,
      slideId: slide.id,
      equationId: activeEquation.id,
      draft: { ...next },
      updatedAt: new Date().toISOString(),
    };
    recoveredDrafts.current = [
      ...recoveredDrafts.current.filter(
        (item) =>
          !(
            item.deckId === entry.deckId &&
            item.slideId === entry.slideId &&
            item.equationId === entry.equationId
          ),
      ),
      entry,
    ].slice(-200);
    setDraftRevision((revision) => revision + 1);
  };
  useEffect(() => {
    if (!activeEquation) return;
    const recovered = recoveredDrafts.current.find(
      (entry) =>
        entry.deckId === deck.id &&
        entry.slideId === slide.id &&
        entry.equationId === activeEquation.id,
    );
    setEquationDraft(
      recovered?.draft ?? {
        latex: activeEquation.latex,
        font: activeEquation.style.fontSetId ?? deck.theme.equation.fontSetId,
        size: activeEquation.style.fontSize ?? deck.theme.equation.fontSize,
        color: activeEquation.style.color ?? deck.theme.equation.color,
        inheritTypography:
          !activeEquation.style.fontSetId &&
          activeEquation.style.fontSize === undefined &&
          activeEquation.style.color === undefined,
        renderer: activeEquation.renderer ?? "mathjax",
        engine: activeEquation.localTex?.engine ?? "latex",
        preamble: activeEquation.localTex?.preamble ?? DEFAULT_LOCAL_PREAMBLE,
      },
    );
    setDraftTexRender(activeEquation.localTex?.render);
  }, [
    activeEquation?.id,
    activeEquation?.latex,
    activeEquation?.style.fontSetId,
    activeEquation?.style.fontSize,
    activeEquation?.style.color,
    activeEquation?.renderer,
    activeEquation?.localTex?.engine,
    activeEquation?.localTex?.preamble,
    activeEquation?.localTex?.render?.inputFingerprint,
    activeEquation?.localTex?.render?.svg,
    activeEquation?.localTex?.render?.width,
    activeEquation?.localTex?.render?.height,
    deck.theme.equation.fontSetId,
    deck.theme.equation.fontSize,
    deck.theme.equation.color,
  ]);
  useEffect(() => {
    if (!activeEquation) return;
    let live = true;
    if (draft.renderer === "local-latex") {
      setDraftBusy(false);
      setDraftFallbackCount(0);
      const fingerprint = localTexInputFingerprint({
        source: draft.latex,
        engine: draft.engine,
        preamble: draft.preamble,
        displayMode: activeEquation.displayMode,
        fontSize: draft.size,
        color: draft.color,
      });
      if (draftTexRender?.inputFingerprint === fingerprint) {
        setDraftSvg(draftTexRender.svg);
        setDraftError("");
      } else {
        setDraftSvg("");
        setDraftError("수식을 컴파일한 뒤 Apply equation을 눌러주세요.");
      }
      return;
    }
    setDraftBusy(true);
    setDraftFallbackCount(0);
    const timer = setTimeout(() => {
      renderEquation(
        draft.latex,
        draft.font as EquationObject["style"]["fontSetId"] & string,
        draft.size,
        draft.color,
        activeEquation.displayMode,
      )
        .then((r) => {
          if (live) {
            setDraftSvg(r.svg);
            setDraftError("");
            setDraftFallbackCount(r.fallbackGlyphs?.length ?? 0);
          }
        })
        .catch((e) => {
          if (live) {
            setDraftError(e.message);
            setDraftSvg("");
            setDraftFallbackCount(0);
          }
        })
        .finally(() => {
          if (live) setDraftBusy(false);
        });
    }, 220);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [draft, draftTexRender, activeEquation?.id, activeEquation?.displayMode]);
  useEffect(() => {
    const previous = compileJob.current;
    if (previous) {
      compileJob.current = null;
      setCompileBusy(false);
      void desktop?.cancelCompile(previous).catch(() => {});
    }
  }, [draft, activeEquation?.id, activeEquation?.displayMode]);
  const compileEquation = async () => {
    if (
      !desktop ||
      !activeEquation ||
      !canCompileEquation ||
      compileJob.current ||
      hasOtherEditorDialog ||
      showThemeChooser ||
      presenting
    )
      return;
    try {
      assertEquationDocumentLimits(draft.latex, draft.preamble);
    } catch (error) {
      setDraftError((error as Error).message);
      notify((error as Error).message);
      return;
    }
    const session = documentSession.current;
    const jobId = newId();
    setEquationEditorId(activeEquation.id);
    compileJob.current = jobId;
    setCompileBusy(true);
    const snapshot = {
      source: draft.latex,
      engine: draft.engine,
      preamble: draft.preamble,
      displayMode: activeEquation.displayMode,
      fontSize: draft.size,
      color: draft.color,
    };
    try {
      const result = await desktop.compileTex({ jobId, ...snapshot });
      if (compileJob.current !== jobId || documentSession.current !== session)
        return;
      const current = draftRef.current;
      if (
        localTexInputFingerprint({
          source: current.latex,
          engine: current.engine,
          preamble: current.preamble,
          displayMode: snapshot.displayMode,
          fontSize: current.size,
          color: current.color,
        }) !== localTexInputFingerprint(snapshot)
      )
        return;
      setDraftTexRender({
        svg: sanitizeLocalEquationSvg(result.svg),
        width: result.width,
        height: result.height,
        inputFingerprint: localTexInputFingerprint(snapshot),
        profile: result.profile,
        warnings: result.warnings,
      });
      notify("LaTeX 컴파일을 마쳤습니다. Apply equation으로 반영하세요.");
    } catch (e) {
      if (compileJob.current === jobId) {
        setDraftError((e as Error).message);
        notify((e as Error).message);
      }
    } finally {
      if (compileJob.current === jobId) {
        compileJob.current = null;
        setCompileBusy(false);
      }
    }
  };
  const onMetrics = useCallback(
    (id: string, width: number, height: number) =>
      setMetrics((m) =>
        m[id]?.width === width && m[id]?.height === height
          ? m
          : { ...m, [id]: { width, height } },
      ),
    [],
  );
  const applyEquation = async () => {
    if (
      !activeEquation ||
      equationApplyingRef.current ||
      isObjectLocked(activeEquation, slide.objects)
    )
      return;
    const session = documentSession.current;
    equationApplyingRef.current = true;
    setEquationApplying(true);
    try {
      assertEquationDocumentLimits(
        draft.latex,
        draft.renderer === "local-latex" ? draft.preamble : undefined,
      );
      const r =
        draft.renderer === "local-latex"
          ? (() => {
              const fingerprint = localTexInputFingerprint({
                source: draft.latex,
                engine: draft.engine,
                preamble: draft.preamble,
                displayMode: activeEquation.displayMode,
                fontSize: draft.size,
                color: draft.color,
              });
              if (
                !draftTexRender ||
                draftTexRender.inputFingerprint !== fingerprint
              )
                throw new Error("먼저 LaTeX 수식을 컴파일해주세요.");
              return draftTexRender;
            })()
          : await renderEquation(
              draft.latex,
              draft.font as NonNullable<EquationObject["style"]["fontSetId"]>,
              draft.size,
              draft.color,
              activeEquation.displayMode,
            );
      const current = deckRef.current;
      const currentSlide = current.slides.find(
        (candidate) => candidate.id === slide.id,
      );
      const currentEquation = currentSlide?.objects.find(
        (candidate) => candidate.id === activeEquation.id,
      );
      if (
        documentSession.current !== session ||
        current.id !== deck.id ||
        !currentSlide ||
        currentEquation?.type !== "equation" ||
        isObjectLocked(currentEquation, currentSlide.objects) ||
        !currentEquation.visible ||
        JSON.stringify(currentEquation) !== JSON.stringify(activeEquation) ||
        draftRef.current !== draft
      )
        return;
      recoveredDrafts.current = recoveredDrafts.current.filter(
        (entry) =>
          !(entry.deckId === deck.id && entry.equationId === activeEquation.id),
      );
      updateObject(activeEquation.id, (o) => {
        if (o.type === "equation") {
          o.latex = draft.latex;
          o.renderer = draft.renderer;
          if (draft.renderer === "local-latex")
            o.localTex = {
              engine: draft.engine,
              preamble: draft.preamble,
              render: draftTexRender,
            };
          else delete o.localTex;
          o.style = draft.inheritTypography
            ? {}
            : {
                fontSetId: draft.font as NonNullable<
                  EquationObject["style"]["fontSetId"]
                >,
                fontSize: draft.size,
                color: draft.color,
              };
          o.transform.width = r.width * (o.renderScale ?? 1);
          o.transform.height = r.height * (o.renderScale ?? 1);
        }
      });
      notify("수식을 적용했습니다.");
      closeEquationEditor();
    } catch (e) {
      setDraftError((e as Error).message);
      notify((e as Error).message);
    } finally {
      equationApplyingRef.current = false;
      setEquationApplying(false);
    }
  };
  const switchSlide = (id: string) => {
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    if (id !== presenterState.current.slideId) {
      localAudiencePointer.current?.(null);
      localAudienceInk.current?.(null);
      if (presentationWindow.current) presentationWindow.current.lastInk = null;
      publishPresenterPointer(null);
    }
    setSlideId(id);
    setPresentationStep(0);
    setSelected([]);
    setPreview({});
  };
  const openUserLayouts = () => {
    finishTextEditing();
    layoutRequest.current++;
    setShowSlideTemplates(false);
    setLayoutError("");
    setLayoutBusy(false);
    setShowUserLayouts(true);
    void refreshUserLayouts();
  };
  const closeUserLayouts = () => {
    layoutRequest.current++;
    setShowUserLayouts(false);
    setLayoutBusy(false);
  };
  const insertUserLayout = (id: string, editCopy = false) => {
    const entry = userLayouts.find((candidate) => candidate.id === id);
    if (!entry || busy || transitioning.current) return;
    finishTextEditing();
    try {
      const next = cloneDeck(deckRef.current);
      const added = instantiateUserSlideLayout(next, slide.id, entry);
      commit(next);
      switchSlide(added.id);
      setShowSlideTemplates(false);
      closeUserLayouts();
      if (editCopy) {
        setLayoutEdit({ slideId: added.id, layoutId: entry.id });
        notify(
          "Edit this copy on the canvas, then choose Save layout to update your template.",
        );
      }
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const saveUserLayout = async (name: string, replaceId?: string) => {
    const request = layoutRequest.current,
      session = documentSession.current;
    setLayoutBusy(true);
    setLayoutError("");
    try {
      const current = deckRef.current;
      const active = current.slides.find(
        (candidate) => candidate.id === slide.id,
      )!;
      const previous = replaceId
        ? userLayouts.find((entry) => entry.id === replaceId)
        : undefined;
      if (replaceId && !previous)
        throw new Error(
          "The layout is no longer available. Save a new layout instead.",
        );
      const entry = captureUserSlideLayout(current, active, name, previous);
      await saveUserSlideLayout(entry);
      if (
        request !== layoutRequest.current ||
        session !== documentSession.current
      )
        return;
      if (!(await refreshUserLayouts())) return;
      if (
        request !== layoutRequest.current ||
        session !== documentSession.current
      )
        return;
      setLayoutEdit({ slideId: active.id, layoutId: entry.id });
      notify(
        "User layout saved. Slides already using it are kept as independent copies.",
      );
    } catch (e) {
      if (request === layoutRequest.current)
        setLayoutError((e as Error).message);
    } finally {
      if (request === layoutRequest.current) setLayoutBusy(false);
    }
  };
  const removeUserLayout = async (id: string) => {
    const request = layoutRequest.current;
    setLayoutBusy(true);
    setLayoutError("");
    try {
      await deleteUserSlideLayout(id);
      if (request !== layoutRequest.current) return;
      if (!(await refreshUserLayouts())) return;
      if (request !== layoutRequest.current) return;
      setLayoutEdit((edit) =>
        edit?.layoutId === id ? { ...edit, layoutId: null } : edit,
      );
    } catch (e) {
      if (request === layoutRequest.current)
        setLayoutError((e as Error).message);
    } finally {
      if (request === layoutRequest.current) setLayoutBusy(false);
    }
  };
  const reviewEquationDrafts = () => {
    if (busy || hasEditorDialog || presenting || showThemeChooser) return;
    finishTextEditing();
    const current = deckRef.current;
    const targets = activeEquationDrafts(current, recoveredDrafts.current).map(
      (entry) => {
        const targetSlide = current.slides.find(
          (candidate) => candidate.id === entry.slideId,
        )!;
        const equation = targetSlide.objects.find(
          (candidate) => candidate.id === entry.equationId,
        ) as EquationObject;
        return {
          slide: targetSlide,
          equation,
          editable:
            equation.visible && !isObjectLocked(equation, targetSlide.objects),
        };
      },
    );
    const preferred = (values: typeof targets) =>
      values.find(
        (target) =>
          target.slide.id === slide.id && target.equation.id === selected[0],
      ) ??
      values.find((target) => target.slide.id === slide.id) ??
      values[0];
    const target =
      preferred(targets.filter((candidate) => candidate.editable)) ??
      preferred(targets);
    if (!target) return;
    switchSlide(target.slide.id);
    setSelected([target.equation.id]);
    if (target.editable) {
      setInspectorTab("style");
      setInspectorVisible(true);
      setObjectListVisible(false);
      setEquationEditorId(target.equation.id);
    } else {
      setEquationEditorId(null);
      setInspectorVisible(false);
      setObjectListVisible(true);
      paneFocus.current = "objects";
      const actions = [
        !target.equation.visible ? "show it" : "",
        isObjectLocked(target.equation, target.slide.objects)
          ? "unlock it or its group"
          : "",
      ].filter(Boolean);
      notify(
        `To review this draft, ${actions.join(" and ")} in Layers. The draft is still kept locally.`,
      );
    }
  };
  const focusSlideCard = (id: string) =>
    Array.from(
      document.querySelectorAll<HTMLButtonElement>(
        ".slide-list [data-slide-id]",
      ),
    )
      .find((button) => button.dataset.slideId === id)
      ?.focus();
  const focusedSlideCard = () =>
    document.activeElement?.closest<HTMLButtonElement>(
      ".slide-list [data-slide-id]",
    );
  const copySlide = async (
    sourceId = slide.id,
    cut = false,
    event?: ClipboardEvent,
  ) => {
    if (busy || (cut && deckRef.current.slides.length < 2)) return;
    finishTextEditing();
    cancelGesture();
    const current = deckRef.current;
    const source = current.slides.find(
      (candidate) => candidate.id === sourceId,
    );
    if (!source) return;
    const session = documentSession.current;
    const before = JSON.stringify(source);
    const payload = {
      kind: "slide" as const,
      value: captureSlideClipboard(current, source),
    };
    try {
      if (event?.clipboardData) {
        writeClipboardEvent(event.clipboardData, payload);
        event.preventDefault();
      } else await writeSystemClipboard(payload);
      if (session !== documentSession.current) return;
      if (cut) {
        const latest = deckRef.current;
        const candidate = latest.slides.find((slide) => slide.id === sourceId);
        if (
          !candidate ||
          latest.slides.length < 2 ||
          JSON.stringify(candidate) !== before
        ) {
          notify("Slide copied. The changed original was kept.");
          return;
        }
        const index = latest.slides.indexOf(candidate);
        const nextId = latest.slides[index ? index - 1 : 1].id;
        removeSlide(sourceId);
        setTimeout(() => focusSlideCard(nextId), 0);
      } else focusSlideCard(sourceId);
      notify(
        cut
          ? "Slide cut. Paste after any slide."
          : "Slide copied. Paste after any slide.",
      );
    } catch (error) {
      notify((error as Error).message);
    }
  };
  const pasteSlide = (
    afterId = focusedSlideCard()?.dataset.slideId ?? slide.id,
    snapshot?: SlideClipboard,
  ) => {
    if (busy || !snapshot) return;
    finishTextEditing();
    cancelGesture();
    const next = cloneDeck(deckRef.current);
    try {
      const pasted = pasteSlideClipboard(next, afterId, snapshot);
      validateDeck(next);
      commit(next);
      switchSlide(pasted.id);
      setTimeout(() => focusSlideCard(pasted.id), 0);
      notify("Slide pasted.");
    } catch (e) {
      notify((e as Error).message);
    }
  };
  const openSlideTemplates = () => {
    setShowHelp(false);
    setExportMenu(false);
    setShowSlideTemplates(true);
  };
  const addTemplateSlide = (id: DeckSlideLayoutId, editCopy = false) => {
    if (busy || transitioning.current) return;
    finishTextEditing();
    const s = createThemedSlide(id, deckRef.current);
    change((d) => {
      d.slides.splice(slideIndex + 1, 0, s);
    });
    switchSlide(s.id);
    setShowSlideTemplates(false);
    if (editCopy) {
      setLayoutEdit({ slideId: s.id, layoutId: null });
      notify("Customize this copy on the canvas, then choose Save layout.");
    } else lastSlideLayout.current = { deckId: deck.id, id };
  };
  const addSlide = () => {
    if (busy || hasEditorDialog) return;
    finishTextEditing();
    const layouts = getDeckLayouts(deck);
    const previous = lastSlideLayout.current;
    const id =
      previous?.deckId === deck.id &&
      layouts.some((layout) => layout.id === previous.id)
        ? previous.id
        : (layouts.find(
            (layout) =>
              layout.id === "content" ||
              layout.id === "keynote-white-title-bullets",
          )?.id ??
          (poster
            ? deck.poster?.columns === 2
              ? "poster-two-column"
              : "poster-three-column"
            : "blank"));
    addTemplateSlide(id);
  };
  const duplicateSlide = (sourceId = slide.id, retainFocus = false) => {
    finishTextEditing();
    const current = deckRef.current;
    const index = current.slides.findIndex((s) => s.id === sourceId);
    if (index < 0) return;
    const s = clone(current.slides[index]);
    s.id = newId();
    s.title += " · copy";
    s.objects = cloneObjectsWithGroups(s.objects);
    s.objects.forEach((copy, i) => {
      copy.metadata.motionOrigin = objectMotionKey(current.slides[index].objects[i]);
    });
    change((d) => d.slides.splice(index + 1, 0, s));
    switchSlide(s.id);
    if (retainFocus) setTimeout(() => focusSlideCard(s.id), 0);
  };
  const removeSlide = (id = slide.id) => {
    const current = deckRef.current;
    const index = current.slides.findIndex((s) => s.id === id);
    if (index < 0) return;
    if (current.slides.length === 1) {
      notify("슬라이드는 하나 이상 필요합니다.");
      return;
    }
    change((d) => {
      d.slides = d.slides.filter((s) => s.id !== id);
      pruneUnusedAssets(d);
    });
    switchSlide(current.slides[index ? index - 1 : 1].id);
  };
  const moveSlide = (delta: number) => {
    const target = slideIndex + delta;
    if (target < 0 || target >= deck.slides.length) return;
    change((d) => {
      [d.slides[slideIndex], d.slides[target]] = [
        d.slides[target],
        d.slides[slideIndex],
      ];
    });
  };
  const reorderSlide = (
    sourceId: string,
    targetId: string,
    edge: "before" | "after",
  ) => {
    const current = deckRef.current;
    const source = current.slides.findIndex((s) => s.id === sourceId);
    const target = current.slides.findIndex((s) => s.id === targetId);
    if (source < 0 || target < 0) return;
    const boundary = target + (edge === "after" ? 1 : 0);
    const destination = boundary > source ? boundary - 1 : boundary;
    if (source === destination) return;
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    change((next) => {
      const [moved] = next.slides.splice(source, 1);
      next.slides.splice(destination, 0, moved);
    });
    notify(`Slide moved to position ${destination + 1}.`);
  };
  const base = (type: SlideObject["type"]) => ({
    id: newId(),
    type,
    name:
      type === "equation"
        ? "Equation"
        : type === "text"
          ? "Text"
          : type === "figure"
            ? "Figure"
            : type === "video"
              ? "Video"
              : "Shape",
    transform: {
      x: poster ? deck.slideSize.width * 0.06 : 140,
      y: poster ? deck.slideSize.height * 0.25 : 250,
      width: poster ? deck.slideSize.width * 0.4 : 600,
      height: poster ? 240 : 120,
      rotation: 0,
    },
    opacity: 1,
    visible: true,
    locked: false,
    metadata: {},
  });
  const insert = async (type: "text" | "equation" | "rect" | "ellipse") => {
    const session = documentSession.current;
    const targetSlideId = slide.id;
    cancelGesture();
    setDrawingTool(null);
    let o: SlideObject;
    if (type === "text")
      o = {
        ...base("text"),
        type: "text",
        text: "Write your idea here",
        fontFamily: deck.theme.fontFamily,
        fontFamilySource: "deck",
        fontSize: poster ? 64 : 40,
        fontWeight: 400,
        color: getDeckTheme(deck)?.palette.ink ?? "#132d40",
        align: "left",
      } as TextObject;
    else if (type === "equation") {
      const r = await renderEquation(
        "E = mc^2",
        deck.theme.equation.fontSetId,
        poster ? deck.theme.equation.fontSize : 48,
        deck.theme.equation.color,
      );
      o = {
        ...base("equation"),
        type: "equation",
        latex: "E = mc^2",
        style: {},
        description: "",
        displayMode: true,
      } as EquationObject;
      o.transform.width = r.width;
      o.transform.height = r.height;
    } else
      o = {
        ...base("shape"),
        type: "shape",
        shape: type,
        fill: "#dcf2eb",
        stroke: "#259f87",
        strokeWidth: 2,
      } as ShapeObject;
    if (
      session !== documentSession.current ||
      !deckRef.current.slides.some(
        (candidate) => candidate.id === targetSlideId,
      )
    )
      return;
    change((d) =>
      d.slides.find((s) => s.id === targetSlideId)!.objects.push(o),
    );
    setSelected([o.id]);
    if (o.type === "text") beginTextEditing(o);
    else if (o.type === "equation" && !inlineEquationEditRef.current)
      setEquationEditorId(o.id);
  };
  const insertLayoutPlaceholder = (kind: LayoutPlaceholderKind) => {
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    const placeholder = createLayoutPlaceholder(deckRef.current, kind);
    change((next) => {
      next.slides
        .find((target) => target.id === slide.id)!
        .objects.push(placeholder);
    });
    setSelected([placeholder.id]);
  };
  const deleteObjects = () => {
    const ids = editableSelection(slide.objects, selected);
    if (!ids.length) return;
    change((d) => {
      const s = d.slides.find((s) => s.id === slide.id)!;
      s.objects = s.objects.filter((o) => !ids.includes(o.id));
      cleanupGroups(s.objects);
      pruneUnusedAssets(d);
    });
    setSelected([]);
  };
  const duplicateObjects = () => {
    if (!selected.length) return;
    const copies = duplicateSelectedObjects(slide.objects, selected, {
      x: 32,
      y: 32,
    });
    if (!copies.length) return;
    change((d) =>
      d.slides.find((s) => s.id === slide.id)!.objects.push(...copies),
    );
    setSelected(copies.map((o) => o.id));
  };
  const groupSelection = () => {
    const ids = editableSelection(slide.objects, selected);
    if (ids.length < 2) return;
    change((d) =>
      groupObjects(d.slides.find((s) => s.id === slide.id)!.objects, ids),
    );
    setSelected(ids);
    notify("Objects grouped. Drag any member to move the group.");
  };
  const ungroupSelection = () => {
    const ids = editableSelection(slide.objects, selected);
    if (!slide.objects.some((o) => ids.includes(o.id) && o.groupId)) return;
    change((d) =>
      ungroupObjects(d.slides.find((s) => s.id === slide.id)!.objects, ids),
    );
    notify("Objects ungrouped.");
  };
  const copyObjects = async (cut = false, event?: ClipboardEvent) => {
    finishTextEditing();
    const current = deckRef.current;
    const source = current.slides.find(
      (candidate) => candidate.id === slide.id,
    );
    if (busy || !source) return;
    const ids = cut
      ? editableSelection(source.objects, selected)
      : expandSelection(source.objects, selected);
    const copied = captureObjectClipboard(current, source, ids);
    if (!copied) return;
    const session = documentSession.current;
    const before = JSON.stringify(
      source.objects.filter((candidate) => ids.includes(candidate.id)),
    );
    const payload = { kind: "objects" as const, value: copied };
    try {
      if (event?.clipboardData) {
        writeClipboardEvent(event.clipboardData, payload);
        event.preventDefault();
      } else await writeSystemClipboard(payload);
      pasteSequence.current = { deckId: "", slideId: "", count: 0 };
      if (session !== documentSession.current) return;
      if (cut) {
        const latest = deckRef.current.slides.find(
          (candidate) => candidate.id === source.id,
        );
        if (
          !latest ||
          JSON.stringify(
            latest.objects.filter((candidate) => ids.includes(candidate.id)),
          ) !== before
        ) {
          notify("Objects copied. The changed originals were kept.");
          return;
        }
        change((next) => {
          const destination = next.slides.find(
            (candidate) => candidate.id === source.id,
          )!;
          destination.objects = destination.objects.filter(
            (candidate) => !ids.includes(candidate.id),
          );
          cleanupGroups(destination.objects);
          pruneUnusedAssets(next);
        });
        setSelected([]);
      }
      notify(
        cut
          ? "Objects cut. Paste on any slide."
          : "Objects copied. Paste on any slide.",
      );
    } catch (error) {
      notify((error as Error).message);
    }
  };
  const pasteObjects = (snapshot: ObjectClipboard, targetSlideId: string) => {
    cancelGesture();
    setDrawingTool(null);
    const next = cloneDeck(deckRef.current);
    try {
      const previous = pasteSequence.current;
      const count =
        previous.deckId === next.id && previous.slideId === targetSlideId
          ? previous.count + 1
          : 1;
      const ids = pasteObjectClipboard(next, targetSlideId, snapshot, {
        x: count * 32,
        y: count * 32,
      });
      validateDeck(next);
      commit(next);
      pasteSequence.current = {
        deckId: next.id,
        slideId: targetSlideId,
        count,
      };
      switchSlide(targetSlideId);
      setSelected(ids);
    } catch (error) {
      notify((error as Error).message);
    }
  };
  const applyClipboardContent = async (
    result: ClipboardReadResult,
    target: FigureImportTarget,
  ) => {
    if (
      documentSession.current !== target.session ||
      deckRef.current.id !== target.deckId ||
      !deckRef.current.slides.some(
        (candidate) => candidate.id === target.slideId,
      )
    )
      return;
    if (result.kind === "internal") {
      finishTextEditing();
      if (result.payload.kind === "slide")
        pasteSlide(target.slideId, result.payload.value);
      else pasteObjects(result.payload.value, target.slideId);
    } else if (result.kind === "files") {
      await importExternalFiles(result.files, target);
    } else if (result.kind === "text") {
      finishTextEditing();
      cancelGesture();
      const next = deckRef.current;
      const text: TextObject = {
        ...base("text"),
        type: "text",
        text: result.text,
        fontFamily: next.theme.fontFamily,
        fontFamilySource: "deck",
        fontSize: 40,
        fontWeight: 400,
        color: getDeckTheme(next)?.palette.ink ?? "#132d40",
        align: "left",
      };
      change((candidate) =>
        candidate.slides
          .find((slide) => slide.id === target.slideId)!
          .objects.push(text),
      );
      switchSlide(target.slideId);
      setSelected([text.id]);
    }
  };
  const pasteClipboard = async (
    afterId = focusedSlideCard()?.dataset.slideId ?? slide.id,
  ) => {
    if (busy || transitioning.current) return;
    const target: FigureImportTarget = {
      deckId: deckRef.current.id,
      session: documentSession.current,
      slideId: afterId,
    };
    try {
      await applyClipboardContent(await readSystemClipboard(), target);
    } catch (error) {
      notify((error as Error).message);
    }
  };
  const distribute = (axis: "x" | "y") => {
    const next = cloneDeck(deckRef.current);
    if (
      distributeSelection(
        next.slides.find((s) => s.id === slide.id)!.objects,
        selected,
        axis,
        metrics,
      )
    )
      commit(next);
    else
      notify(
        "Select at least three objects or groups with room for equal gaps.",
      );
  };
  const moveLayers = (ids: string[], direction: "up" | "down") => {
    const editable = new Set(editableSelection(slide.objects, ids));
    if (!editable.size) return;
    const unitKey = (o: SlideObject) =>
      o.groupId ? `group:${o.groupId}` : `object:${o.id}`;
    const order = [
      ...new Set([...slide.objects].reverse().map(unitKey)),
    ].reverse();
    const moving = new Set(
      slide.objects.filter((o) => editable.has(o.id)).map(unitKey),
    );
    const original = [...order];
    // Move selected groups together, retaining their relative stacking order.
    if (direction === "up") {
      for (let index = order.length - 2; index >= 0; index--)
        if (moving.has(order[index]) && !moving.has(order[index + 1]))
          [order[index], order[index + 1]] = [order[index + 1], order[index]];
    } else {
      for (let index = 1; index < order.length; index++)
        if (moving.has(order[index]) && !moving.has(order[index - 1]))
          [order[index], order[index - 1]] = [order[index - 1], order[index]];
    }
    if (order.every((key, index) => key === original[index])) return;
    change((d) => {
      const current = d.slides.find((s) => s.id === slide.id)!;
      current.objects = order.flatMap((key) =>
        current.objects.filter((o) => unitKey(o) === key),
      );
    });
  };
  const moveLayer = (id: string, direction: "up" | "down") =>
    moveLayers([id], direction);
  const insertLibraryEquation = async (entry: EquationLibraryEntry) => {
    const session = documentSession.current;
    const currentDeckId = deck.id,
      currentSlideId = slide.id;
    try {
      const equation = createLibraryEquationObject(entry, deck);
      if (equation.renderer !== "local-latex") {
        const rendered = await renderEquation(
          equation.latex,
          equation.style.fontSetId ?? deck.theme.equation.fontSetId,
          equation.style.fontSize ?? deck.theme.equation.fontSize,
          equation.style.color ?? deck.theme.equation.color,
          equation.displayMode,
        );
        equation.transform.width = rendered.width;
        equation.transform.height = rendered.height;
      }
      if (
        documentSession.current !== session ||
        deckRef.current.id !== currentDeckId ||
        presenterState.current.slideId !== currentSlideId ||
        !deckRef.current.slides.some((s) => s.id === currentSlideId)
      )
        return false;
      change((d) =>
        d.slides.find((s) => s.id === currentSlideId)!.objects.push(equation),
      );
      setSelected([equation.id]);
      setShowEquationLibrary(false);
      if (equation.renderer === "local-latex")
        notify("Library equation inserted. Compile, then Apply equation.");
      return true;
    } catch (e) {
      notify((e as Error).message);
      return false;
    }
  };
  const layer = (front: boolean) => {
    if (!object) return;
    const ids = new Set(editableSelection(slide.objects, selected));
    const moving = slide.objects.filter((o) => ids.has(o.id));
    const rest = slide.objects.filter((o) => !ids.has(o.id));
    const ordered = front ? [...rest, ...moving] : [...moving, ...rest];
    if (ordered.every((o, index) => o.id === slide.objects[index].id)) return;
    change((d) => {
      const current = d.slides.find((s) => s.id === slide.id)!;
      const byId = new Map(current.objects.map((o) => [o.id, o]));
      current.objects = ordered.map((o) => byId.get(o.id)!);
    });
  };
  const lockSelection = (locked: boolean) => {
    // Unlock must include locked group members; editableSelection excludes them.
    const ids = new Set(expandSelection(slide.objects, selected));
    if (!slide.objects.some((o) => ids.has(o.id) && o.locked !== locked))
      return;
    change((d) =>
      d.slides
        .find((s) => s.id === slide.id)!
        .objects.forEach((o) => {
          if (ids.has(o.id)) o.locked = locked;
        }),
    );
  };
  const formatSelectedText = (action: ShortcutAction) => {
    const ids = new Set(editableSelection(slide.objects, selected));
    const texts = slide.objects.filter(
      (o): o is TextObject => o.type === "text" && ids.has(o.id),
    );
    if (!texts.length) return;
    const weight = texts.every((o) => o.fontWeight >= 700) ? 400 : 700;
    const next = cloneDeck(deckRef.current);
    let changed = false;
    for (const o of next.slides.find((s) => s.id === slide.id)!.objects) {
      if (o.type !== "text" || !ids.has(o.id)) continue;
      const { fontWeight, fontSize, align } = o;
      if (action === "bold") o.fontWeight = weight;
      else if (action === "increaseFontSize" || action === "decreaseFontSize")
        o.fontSize = Math.max(
          8,
          Math.min(180, o.fontSize + (action === "increaseFontSize" ? 1 : -1)),
        );
      else if (action === "alignTextLeft") o.align = "left";
      else if (action === "alignTextCenter") o.align = "center";
      else if (action === "alignTextRight") o.align = "right";
      changed ||=
        fontWeight !== o.fontWeight ||
        fontSize !== o.fontSize ||
        align !== o.align;
    }
    if (changed) commit(next);
  };
  const save = async (saveAs = false): Promise<boolean> => {
    if (busy || savingDocument.current) return false;
    finishTextEditing();
    savingDocument.current = true;
    const session = documentSession.current;
    const snapshot = deckRef.current;
    const localDraftCount = activeEquationDrafts(
      snapshot,
      recoveredDrafts.current,
    ).length;
    const draftSaveNotice =
      localDraftCount === 1
        ? "1 equation draft remains local and is not in this file. Review and apply it to include it."
        : `${localDraftCount} equation drafts remain local and are not in this file. Review and apply them to include them.`;
    setBusy("Packaging deck");
    try {
      const archive = await buildDeckArchive(snapshot),
        suggestedName = `${snapshot.title || "Untitled"}.scislide`;
      if (session !== documentSession.current) return false;
      if (desktop) {
        const result = await desktop.saveDocument({
          bytes: new Uint8Array(await archive.arrayBuffer()),
          suggestedName,
          saveAs,
        });
        if (!result || session !== documentSession.current) return false;
        setDocumentFilename(result.name);
        const checkpoint: FileCheckpoint = {
          deck: snapshot,
          kind: "saved",
          name: result.name,
        };
        lastFileSaveRef.current = checkpoint;
        recoveredWorkspace.current = null;
        setLastFileSave(checkpoint);
        notify(
          localDraftCount
            ? `Presentation saved. ${draftSaveNotice}`
            : "프레젠테이션을 저장했습니다.",
        );
      } else {
        downloadBlob(archive, suggestedName);
        const checkpoint: FileCheckpoint = {
          deck: snapshot,
          kind: "downloaded",
          name: suggestedName,
        };
        lastFileSaveRef.current = checkpoint;
        recoveredWorkspace.current = null;
        setLastFileSave(checkpoint);
        notify(
          localDraftCount
            ? `Download started. ${draftSaveNotice}`
            : "다운로드를 시작했습니다. 브라우저 다운로드 폴더를 확인해주세요.",
        );
      }
      // A new inline edit may have started while packaging or the native write
      // was pending. Commit it to recovery, but never call it part of the file.
      finishTextEditing();
      // Commit file provenance before a successful Save can lead straight to
      // closing. Persist the *current* deck if editing continued during Save.
      if (recoveryWritable.current) {
        const current = deckRef.current;
        try {
          await saveWorkspaceSnapshot(
            current,
            activeEquationDrafts(current, recoveredDrafts.current),
          );
        } catch {
          if (session === documentSession.current) {
            setRecoveryStatus("Recovery unavailable");
            notify(
              "File saved, but local recovery could not be updated. Open the saved .scislide file next time.",
            );
          }
        }
      }
      return (
        session === documentSession.current &&
        sameDocument(deckRef.current, snapshot)
      );
    } catch (e) {
      notify((e as Error).message);
      return false;
    } finally {
      savingDocument.current = false;
      setBusy("");
    }
  };
  const confirmDocumentChange = async (): Promise<boolean> => {
    finishTextEditing();
    const hasDrafts =
      activeEquationDrafts(deckRef.current, recoveredDrafts.current).length > 0;
    if (
      (!workspaceActive.current && !canResumeWorkspace) ||
      (!hasDrafts &&
        lastFileSaveRef.current &&
        sameDocument(deckRef.current, lastFileSaveRef.current.deck))
    )
      return true;
    const choice = await new Promise<"save" | "discard" | "cancel" | "recover">(
      (resolve) => {
        setSaveChanges({ resolve });
      },
    );
    setSaveChanges(null);
    if (choice === "cancel") return false;
    if (choice === "discard") return true;
    if (choice === "recover") {
      const session = documentSession.current;
      try {
        await saveHistorySnapshot(
          recoverySessionId.current,
          deckRef.current,
          activeEquationDrafts(deckRef.current, recoveredDrafts.current),
        );
        if (session === documentSession.current) {
          lastHistoryError.current = "";
          setHistorySaveError("");
        }
        return true;
      } catch (error) {
        if (session === documentSession.current)
          setHistorySaveError((error as Error).message);
        notify((error as Error).message);
        return false;
      }
    }
    if (hasDrafts) {
      notify(
        "적용 전 수식 초안이 있습니다. 파일에 저장하려면 먼저 적용하거나, Keep recovery and continue로 복구본을 보관해주세요.",
      );
      return false;
    }
    return save();
  };
  const replaceDocument = (
    next: Deck,
    filename: string,
    kind?: "saved" | "opened",
    equationDrafts: RecoveredEquationDraft[] = [],
  ) => {
    documentSession.current += 1;
    layoutRequest.current++;
    layoutLoadRequest.current++;
    setShowUserLayouts(false);
    setShowSlideTemplates(false);
    setFigureEditor(null);
    setLayoutBusy(false);
    setLayoutError("");
    recoverySessionId.current = newId();
    lastHistoryError.current = "";
    setHistorySaveError("");
    const compileId = compileJob.current;
    compileJob.current = null;
    if (compileId)
      void desktop?.cancelCompile(compileId).catch(() => undefined);
    setCompileBusy(false);
    finishTextEditing(false);
    cancelGesture();
    undo.current = [];
    redo.current = [];
    lastCommit.current = { key: "", time: 0 };
    recoveredDrafts.current = structuredClone(equationDrafts);
    setDraftRevision((revision) => revision + 1);
    setEquationEditorId(null);
    setPdfFigure(null);
    setPptxImportWarnings([]);
    setMetrics({});
    setLayoutEdit(null);
    setZoom(100);
    deckRef.current = next;
    setDeck(next);
    setHistoryTick((tick) => tick + 1);
    switchSlide(next.slides[0].id);
    workspaceActive.current = true;
    setShowThemeChooser(false);
    setThemeChooserFromEditor(false);
    setCanResumeWorkspace(true);
    setDocumentFilename(filename);
    const checkpoint: FileCheckpoint | null = kind
      ? { deck: next, kind, name: filename }
      : null;
    lastFileSaveRef.current = checkpoint;
    recoveredWorkspace.current = null;
    setLastFileSave(checkpoint);
  };
  const refreshHistoryEntries = async () => {
    const result = await listDocumentRecoveries();
    setHistoryEntries(result.entries);
    setHistoryUnavailable(result.unavailableCount);
  };
  const openRecoveryHistory = async () => {
    if (busy || transitioning.current) return;
    finishTextEditing();
    const request = ++historyRequest.current;
    const session = documentSession.current;
    setShowRecoveryHistory(true);
    setHistoryLoading(true);
    setHistoryError("");
    let preservationError = "";
    try {
      if (workspaceActive.current || canResumeWorkspace) {
        try {
          await saveHistorySnapshot(
            recoverySessionId.current,
            deckRef.current,
            activeEquationDrafts(deckRef.current, recoveredDrafts.current),
          );
          if (
            session === documentSession.current &&
            request === historyRequest.current
          ) {
            lastHistoryError.current = "";
            setHistorySaveError("");
          }
        } catch (error) {
          preservationError = (error as Error).message;
          if (
            session === documentSession.current &&
            request === historyRequest.current
          )
            setHistorySaveError(preservationError);
        }
      }
      const result = await listDocumentRecoveries();
      if (request !== historyRequest.current) return;
      setHistoryEntries(result.entries);
      setHistoryUnavailable(result.unavailableCount);
      setHistoryError(preservationError);
    } catch (error) {
      if (request === historyRequest.current)
        setHistoryError((error as Error).message);
    } finally {
      if (request === historyRequest.current) setHistoryLoading(false);
    }
  };
  const closeRecoveryHistory = () => {
    if (historyBusy) return;
    historyRequest.current += 1;
    setHistoryLoading(false);
    setShowRecoveryHistory(false);
  };
  const restoreHistoryDocument = async (id: string) => {
    if (historyBusy || transitioning.current) return;
    transitioning.current = true;
    const request = ++historyRequest.current;
    const session = documentSession.current;
    setHistoryBusy(true);
    setHistoryError("");
    try {
      const recovery = await loadDocumentRecovery(id);
      if (!recovery)
        throw new Error("This recovery copy is no longer available.");
      if (
        request !== historyRequest.current ||
        session !== documentSession.current ||
        !(await confirmDocumentChange())
      )
        return;
      await desktop?.clearDocument();
      replaceDocument(recovery.deck, "", undefined, recovery.equationDrafts);
      setShowRecoveryHistory(false);
      notify(
        "Recovery copy opened. Save as .scislide to keep a portable file.",
      );
    } catch (error) {
      setHistoryError((error as Error).message);
    } finally {
      transitioning.current = false;
      setHistoryBusy(false);
    }
  };
  const removeHistoryDocument = async (id: string) => {
    if (historyBusy || transitioning.current) return;
    setHistoryBusy(true);
    setHistoryError("");
    try {
      await deleteDocumentRecovery(id);
      if (id === recoverySessionId.current) recoverySessionId.current = newId();
      await refreshHistoryEntries();
    } catch (error) {
      setHistoryError((error as Error).message);
    } finally {
      setHistoryBusy(false);
    }
  };
  const openDocumentFile = async (
    file: Blob,
    filename: string,
    session: number,
    nativePath?: string,
  ) => {
    const imported = /\.pptx$/i.test(filename)
      ? await (await import("./lib/import-pptx")).importPptx(file, filename)
      : undefined;
    const next = imported?.deck ?? (await readDeckArchive(file));
    setBusy("");
    if (session !== documentSession.current || !(await confirmDocumentChange()))
      return false;
    if (!imported && nativePath)
      await desktop?.acceptOpenDocument?.(nativePath);
    else await desktop?.clearDocument();
    if (imported) {
      replaceDocument(next, "");
      setPptxImportWarnings(imported.warnings);
      notify("PowerPoint imported. Save as .scislide to keep your edits.");
    } else {
      replaceDocument(next, filename, nativePath ? "saved" : "opened");
      notify("프레젠테이션을 불러왔습니다.");
    }
    return true;
  };
  const openDesktopDocument = async (pending = false): Promise<boolean> => {
    if (busy || openingDesktopDocument.current || transitioning.current)
      return false;
    if (!desktop) {
      openInput.current?.click();
      return false;
    }
    openingDesktopDocument.current = true;
    transitioning.current = true;
    const session = documentSession.current;
    setBusy("Opening deck");
    try {
      const result = pending
        ? await desktop.takeOpenDocument?.()
        : await desktop.openDocument();
      if (!result) return false;
      const opened = await openDocumentFile(
        new Blob([new Uint8Array(result.bytes).buffer]),
        result.name,
        session,
        result.path,
      );
      return opened && !/\.pptx$/i.test(result.name);
    } catch (e) {
      notify((e as Error).message);
      return pending;
    } finally {
      openingDesktopDocument.current = false;
      transitioning.current = false;
      setBusy("");
      if (pendingDesktopOpen.current)
        setDocumentOpenRevision((revision) => revision + 1);
    }
  };
  const newPresentation = () => {
    if (busy || transitioning.current) return;
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    setThemeChooserFromEditor(workspaceActive.current);
    setShowThemeChooser(true);
  };
  const createPresentation = async (
    themeId: DeckThemeId | "demo",
    posterSettings?: PosterSettings,
  ) => {
    if (busy || transitioning.current) return;
    transitioning.current = true;
    try {
      const next = posterSettings
        ? createPosterDeck(posterSettings)
        : themeId === "demo"
          ? createDemoDeck()
          : createThemeDeck(themeId);
      if (!(await confirmDocumentChange())) return;
      await desktop?.clearDocument();
      replaceDocument(next, "");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      transitioning.current = false;
    }
  };
  const open = async (file: File) => {
    if (busy || transitioning.current) return;
    transitioning.current = true;
    const session = documentSession.current;
    setBusy("Opening deck");
    try {
      await openDocumentFile(file, file.name, session);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      transitioning.current = false;
      setBusy("");
    }
  };
  const applyFigureAsset = (
    asset: Asset,
    target: FigureImportTarget,
    generated?: Pick<FigureObject, "name" | "metadata">,
  ) => {
    const current = deckRef.current;
    const targetSlide = current.slides.find((s) => s.id === target.slideId);
    if (
      documentSession.current !== target.session ||
      current.id !== target.deckId ||
      !targetSlide
    )
      throw new Error("The destination slide is no longer available.");
    const exportWarnings = getFigureExportWarnings(asset);
    if (target.objectId) {
      const existing = targetSlide.objects.find(
        (o) => o.id === target.objectId,
      );
      if (
        existing?.type !== "figure" ||
        isObjectLocked(existing, targetSlide.objects)
      )
        throw new Error("The selected figure changed. Select it again.");
      change((d) => {
        d.assets.push(asset);
        const figure = d.slides
          .find((s) => s.id === target.slideId)!
          .objects.find((o) => o.id === target.objectId)! as FigureObject;
        figure.assetId = asset.id;
        delete figure.metadata.scientificChart;
        delete figure.metadata.diagram;
        Object.assign(figure.metadata, generated?.metadata);
        pruneUnusedAssets(d);
      });
      notify(
        exportWarnings.length
          ? exportWarnings.join(" ")
          : generated
            ? `${generated.name} updated.`
            : "Figure replaced. Layout and crop preserved.",
      );
      return;
    }
    const scale = Math.min(1, 800 / asset.width, 600 / asset.height);
    const figure: FigureObject = {
      ...base("figure"),
      type: "figure",
      assetId: asset.id,
      alt: asset.name,
      ...generated,
      transform: {
        x: Math.max(
          0,
          Math.min(
            current.slideSize.width - asset.width * scale,
            target.position?.x ?? 180,
          ),
        ),
        y: Math.max(
          0,
          Math.min(
            current.slideSize.height - asset.height * scale,
            target.position?.y ?? 220,
          ),
        ),
        width: asset.width * scale,
        height: asset.height * scale,
        rotation: 0,
      },
    };
    if (target.placeholderId) {
      const frame = targetSlide.objects.find(
        (object) => object.id === target.placeholderId,
      );
      if (frame?.type !== "shape")
        throw new Error(
          "The selected media placeholder changed. Select it again.",
        );
      figure.crop = mediaPlaceholderCrop(frame, asset);
    }
    change((d) => {
      d.assets.push(asset);
      const destination = d.slides.find((s) => s.id === target.slideId)!;
      if (target.placeholderId)
        fillMediaPlaceholder(destination, target.placeholderId, figure);
      else destination.objects.push(figure);
    });
    switchSlide(target.slideId);
    setSelected([figure.id]);
    if (exportWarnings.length) notify(exportWarnings.join(" "));
  };
  const openFigureEditor = (
    kind: FigureEditorRequest["kind"],
    figure?: FigureObject,
  ) => {
    if (busy || hasEditorDialog || transitioning.current) return;
    if (figure && isObjectLocked(figure, slide.objects)) return;
    const target = {
      deckId: deck.id,
      session: documentSession.current,
      slideId: slide.id,
      objectId: figure?.id,
    };
    const request: FigureEditorRequest =
      kind === "chart"
        ? { ...target, kind, initial: figure && readFigureChart(figure) }
        : { ...target, kind, initial: figure && readFigureDiagram(figure) };
    if (figure && !request.initial) return;
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    setFigureEditor(request);
  };
  const applyGeneratedFigure = async (
    svg: string,
    generated: Pick<FigureObject, "name" | "metadata">,
  ) => {
    if (!figureEditor) return;
    const file = new File([svg], `${generated.name}.svg`, {
      type: "image/svg+xml",
    });
    applyFigureAsset(await importFigure(file), figureEditor, generated);
    setFigureEditor(null);
  };
  const importFigureFile = async (file: File, target: FigureImportTarget) => {
    if (busy) return;
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    if (file.type === "application/pdf" || /\.pdf$/i.test(file.name)) {
      setPdfFigure({ ...target, file });
      return;
    }
    setBusy(target.objectId ? "Replacing figure" : "Importing figure");
    try {
      applyFigureAsset(await importFigure(file), target);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const importExternalFiles = async (
    files: File[],
    target: FigureImportTarget,
  ) => {
    if (busy || transitioning.current || !files.length) return;
    if (files.length === 1 && /\.(scislide|pptx)$/i.test(files[0].name)) {
      await open(files[0]);
      return;
    }
    if (
      files.length === 1 &&
      (files[0].type === "application/pdf" || /\.pdf$/i.test(files[0].name))
    ) {
      await importFigureFile(files[0], target);
      return;
    }
    if (
      files.some(
        (file) =>
          !["image/png", "image/jpeg", "image/svg+xml"].includes(file.type) &&
          !/\.(png|jpe?g|svg)$/i.test(file.name),
      )
    ) {
      notify(
        "Drop PNG, JPEG or SVG images, a single PDF, or a single .scislide or .pptx presentation.",
      );
      return;
    }
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    setBusy("Importing figures");
    try {
      // Decode the whole batch before making one undoable document change.
      const assets = await Promise.all(files.map((file) => importFigure(file)));
      if (assets.length === 1) {
        applyFigureAsset(assets[0], target);
        return;
      }
      const current = deckRef.current;
      if (
        documentSession.current !== target.session ||
        current.id !== target.deckId ||
        !current.slides.some((slide) => slide.id === target.slideId)
      )
        throw new Error("The destination slide is no longer available.");
      const exportWarnings = assets.flatMap(getFigureExportWarnings);
      const ids: string[] = [];
      change((next) => {
        const destination = next.slides.find(
          (slide) => slide.id === target.slideId,
        )!;
        assets.forEach((asset, index) => {
          const scale = Math.min(1, 800 / asset.width, 600 / asset.height);
          const width = asset.width * scale,
            height = asset.height * scale;
          const figure: FigureObject = {
            ...base("figure"),
            type: "figure",
            assetId: asset.id,
            alt: asset.name,
            transform: {
              x: Math.max(
                0,
                Math.min(
                  next.slideSize.width - width,
                  (target.position?.x ?? 180) + index * 28,
                ),
              ),
              y: Math.max(
                0,
                Math.min(
                  next.slideSize.height - height,
                  (target.position?.y ?? 220) + index * 28,
                ),
              ),
              width,
              height,
              rotation: 0,
            },
          };
          ids.push(figure.id);
          next.assets.push(asset);
          destination.objects.push(figure);
        });
      });
      switchSlide(target.slideId);
      setSelected(ids);
      if (exportWarnings.length) notify([...new Set(exportWarnings)].join(" "));
    } catch (error) {
      notify((error as Error).message);
    } finally {
      setBusy("");
    }
  };
  const addFigure = (file: File) =>
    importExternalFiles([file], {
      deckId: deck.id,
      session: documentSession.current,
      slideId: slide.id,
      placeholderId: selectedMediaPlaceholder(slide, selected, "photo")?.id,
    });
  const replaceFigure = (file: File) => {
    const target = replaceFigureTarget.current;
    replaceFigureTarget.current = null;
    if (target) return importFigureFile(file, target);
  };
  const insertPdfFigure = (asset: Asset) => {
    if (!pdfFigure) return;
    try {
      applyFigureAsset(asset, pdfFigure);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setPdfFigure(null);
    }
  };
  const addVideo = async (file: File) => {
    if (busy) return;
    setBusy("Importing video");
    // Keep the destination stable while the file is being read.
    const targetSlideId = slide.id;
    const targetDeckId = deck.id;
    const session = documentSession.current;
    const placeholderId = selectedMediaPlaceholder(
      slide,
      selected,
      "video",
    )?.id;
    try {
      const asset = await importVideo(file);
      if (
        documentSession.current !== session ||
        deckRef.current.id !== targetDeckId ||
        !deckRef.current.slides.some((s) => s.id === targetSlideId)
      )
        throw new Error("The destination slide is no longer available.");
      const nativeWidth = asset.width || 800;
      const nativeHeight = asset.height || 450;
      const scale = Math.min(800 / nativeWidth, 600 / nativeHeight);
      const width = nativeWidth * scale;
      const height = nativeHeight * scale;
      const video: VideoObject = {
        ...base("video"),
        type: "video",
        name: "Video",
        assetId: asset.id,
        alt: asset.name,
        autoplay: false,
        loop: false,
        muted: false,
        controls: true,
        transform: { x: 180, y: 220, width, height, rotation: 0 },
      };
      change((d) => {
        d.assets.push(asset);
        const destination = d.slides.find((s) => s.id === targetSlideId)!;
        if (placeholderId)
          fillMediaPlaceholder(destination, placeholderId, video);
        else destination.objects.push(video);
      });
      switchSlide(targetSlideId);
      setSelected([video.id]);
      notify(
        "Video added. Use Present to play it; save the deck to keep the embedded file.",
      );
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const runExport = async (kind: "pdf" | "svg" | "pptx") => {
    if (busy) return;
    finishTextEditing();
    setExportMenu(false);
    setBusy(
      kind === "pdf"
        ? "Preparing vector PDF"
        : kind === "pptx"
          ? "Preparing PowerPoint"
          : "Preparing SVG",
    );
    try {
      const snapshot = cloneDeck(deckRef.current);
      if (kind === "pdf" && pdfHandout && !isPosterDeck(snapshot)) {
        snapshot.slides = snapshot.slides.filter((item) => item.audienceUse !== "backup");
        if (!snapshot.slides.length) throw new Error("No slides are included in the handout.");
      }
      const blob =
          kind === "pptx"
            ? await exportDeckPptx(snapshot)
            : kind === "pdf"
              ? await (pdfBuildSteps
                  ? exportDeckPdf(snapshot, { includeBuildSteps: true })
                  : exportDeckPdf(snapshot))
              : await exportSlideSvg(
                  snapshot,
                  snapshot.slides.find((s) => s.id === slide.id)!,
                );
      const suggestedName = `${snapshot.title}${kind === "svg" ? "-" + (slideIndex + 1) : ""}.${kind}`;
      if (desktop) {
        const result = await desktop.saveExport({
          bytes: new Uint8Array(await blob.arrayBuffer()),
          suggestedName,
          kind,
        });
        if (result) notify(`${kind.toUpperCase()} 파일을 저장했습니다.`);
      } else {
        downloadBlob(blob, suggestedName);
        notify(`${kind.toUpperCase()} 다운로드를 시작했습니다.`);
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  };
  const beginPlayback = (localAudience: boolean) => {
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    setPresentationStep(0);
    backupReturn.current = null;
    setSkipSlideTransition(false);
    setPresenting(true);
    if (localAudience)
      document.documentElement.requestFullscreen?.().catch(() => {});
  };
  const closeDisplayWindow = useCallback(() => {
    const connection = presentationWindow.current;
    if (!connection) return;
    presentationWindow.current = null;
    localAudiencePointer.current?.(null);
    localAudienceInk.current?.(null);
    connection.unwatch?.();
    connection.channel.postMessage({
      type: "ended",
    } satisfies PresenterMessage);
    if (!connection.popup.closed) connection.popup.close();
    connection.channel.close();
    setDisplayWindow(null);
  }, []);
  const stopPresent = useCallback(() => {
    const localAudience = presentationWindow.current?.role !== "audience";
    closeDisplayWindow();
    setPresenting(false);
    setPresentationStep(0);
    setSkipSlideTransition(false);
    if (localAudience && document.fullscreenElement)
      document.exitFullscreen?.().catch(() => {});
  }, [closeDisplayWindow]);
  const nextPresentation = () => {
    const next = nextBuildStep(slide, presentationStep);
    if (next !== null) setPresentationStep(next);
    else if (backupReturn.current) jumpToBackup(null);
    else {
      const target = adjacentMainSlide(deck.slides, slideIndex, 1);
      if (target) switchSlide(target.id);
    }
  };
  const previousPresentation = () => {
    const previous = previousBuildStep(slide, presentationStep);
    if (previous !== null) setPresentationStep(previous);
    else if (backupReturn.current) jumpToBackup(null);
    else {
      const target = adjacentMainSlide(deck.slides, slideIndex, -1);
      if (target) {
        switchSlide(target.id);
        setPresentationStep(maxBuildStep(target));
      }
    }
  };
  const jumpToBackup = (id: string | null) => {
    if (id === null) {
      const resume = backupReturn.current;
      if (resume) {
        backupReturn.current = null;
        switchSlide(resume.slideId);
        setPresentationStep(resume.step);
      }
      return;
    }
    const target = deckRef.current.slides.find((item) => item.id === id && item.audienceUse === "backup");
    if (!target || id === presenterState.current.slideId) return;
    backupReturn.current ??= { slideId: presenterState.current.slideId, step: presenterState.current.step };
    switchSlide(id);
  };
  const updateSlideTransition = (transition?: SlideTransition) => {
    change((next) => {
      const target = next.slides.find((item) => item.id === slide.id)!;
      if (transition) target.transition = transition;
      else delete target.transition;
    });
  };
  const openDisplayWindow = (
    role: PresentationWindow["role"],
    display?: AudienceDisplay,
  ) => {
    const previous = presentationWindow.current;
    if (previous && !previous.popup.closed) {
      previous.popup.focus();
      return true;
    }
    closeDisplayWindow();
    if (typeof BroadcastChannel === "undefined") {
      notify("Presenter display is unavailable in this browser.");
      return false;
    }
    const token = crypto.randomUUID();
    const channel = new BroadcastChannel(presenterChannelName(token));
    const url = new URL(window.location.href);
    url.hash = `${role}=${token}`;
    const popup = window.open(
      url.href,
      `SciSlide-${role}-${token}`,
      display?.features ?? "popup,width=1100,height=800",
    );
    if (!popup) {
      channel.close();
      notify(
        role === "presenter"
          ? "Allow pop-up windows to open the presenter display."
          : desktop
            ? "The audience display is unavailable. Check the display connection and try Present again."
            : "Allow pop-ups for SciSlide, then choose Present again to open the audience window.",
      );
      return false;
    }
    const connection: PresentationWindow = {
      role,
      url: url.href,
      channel,
      popup,
      startedAt: Date.now(),
      lastDeck: null,
      lastPointer: null,
      lastInk: null,
    };
    presentationWindow.current = connection;
    setDisplayWindow(connection);
    connection.unwatch = display?.watchDisconnect?.(stopPresent);
    channel.onmessage = (event: MessageEvent<PresenterMessage>) => {
      if (!event.data || presentationWindow.current !== connection) return;
      if (event.data.type === "ready") {
        publishPlayback(
          connection,
          deckRef.current,
          presenterState.current,
          event.data.needsDeck,
        );
        if (
          event.data.needsDeck &&
          connection.role === "audience" &&
          connection.lastPointer?.slideId === presenterState.current.slideId
        )
          channel.postMessage({
            type: "pointer",
            pointer: connection.lastPointer,
          } satisfies PresenterMessage);
        if (event.data.needsDeck && connection.role === "audience" && connection.lastInk?.slideId === presenterState.current.slideId)
          channel.postMessage({ type: "ink", ink: connection.lastInk } satisfies PresenterMessage);
      } else if (event.data.type === "ink" && connection.role === "presenter") {
        const ink = readPresenterInk(event.data.ink);
        if (ink?.slideId === presenterState.current.slideId) localAudienceInk.current?.(ink);
      } else if (
        event.data.type === "pointer" &&
        connection.role === "presenter"
      ) {
        const pointer = readPresenterPointer(event.data.pointer);
        if (
          pointer !== undefined &&
          (pointer === null || pointer.slideId === presenterState.current.slideId)
        )
          localAudiencePointer.current?.(pointer);
      } else if (
        event.data.type === "jump" &&
        connection.role === "presenter" &&
        (typeof event.data.slideId === "string" || event.data.slideId === null)
      ) {
        backupControls.current(event.data.slideId);
      } else if (
        event.data.type === "action" &&
        isPresenterAction(event.data.action)
      )
        presenterControls.current(event.data.action, event.data.skipTransition === true);
    };
    return true;
  };
  const startPresent = (withPresenter = false, fromStart = false) => {
    if (displayRequest.current || presenting) return;
    const launch = (display: AudienceDisplay | null) => {
      const slides = deckRef.current.slides;
      const position = slides.findIndex((item) => item.id === presenterState.current.slideId);
      const first = adjacentMainSlide(slides, -1, 1);
      const initial = fromStart ? first : slides[position]?.audienceUse === undefined
        ? slides[position] ?? first : adjacentMainSlide(slides, position, 1) ?? first;
      if (!initial) return notify("Mark a slide as Main to start presenting.");
      if (display) {
        if (openDisplayWindow("audience", display)) {
          if (initial.id !== presenterState.current.slideId) switchSlide(initial.id);
          beginPlayback(false);
        }
      } else if (!withPresenter || openDisplayWindow("presenter")) {
        if (initial.id !== presenterState.current.slideId) switchSlide(initial.id);
        beginPlayback(true);
      }
    };
    if (desktop) {
      launch(desktop.hasAudienceDisplay?.() ? { features: "popup" } : null);
      return;
    }
    const request = browserAudienceDisplay();
    if (!request) {
      launch(null);
      return;
    }
    const session = documentSession.current;
    displayRequest.current = request;
    void request.then((display) => {
      if (displayRequest.current !== request) return;
      displayRequest.current = null;
      if (session === documentSession.current) launch(display);
    });
  };
  presenterControls.current = (action, skipTransition = false) => {
    if (action === "exit") return stopPresent();
    setSkipSlideTransition(skipTransition);
    if (action === "next") nextPresentation();
    else if (action === "previous") previousPresentation();
    else {
      backupReturn.current = null;
      const target = action === "first" ? adjacentMainSlide(deck.slides, -1, 1) : adjacentMainSlide(deck.slides, deck.slides.length, -1);
      if (target) {
        switchSlide(target.id);
        if (action === "last") setPresentationStep(maxBuildStep(target));
      }
    }
  };
  backupControls.current = jumpToBackup;
  useEffect(() => {
    const connection = presentationWindow.current;
    // The child requests its first snapshot after subscribing to the channel.
    if (!connection?.lastDeck || !presenting) return;
    publishPlayback(connection, deck, presenterState.current);
  }, [deck, slide.id, presentationStep, presenting, skipSlideTransition]);
  useEffect(() => {
    if (!displayWindow) return;
    const timer = setInterval(() => {
      if (!displayWindow.popup.closed) return;
      if (displayWindow.role === "audience") stopPresent();
      else closeDisplayWindow();
    }, 500);
    return () => clearInterval(timer);
  }, [displayWindow, closeDisplayWindow, stopPresent]);
  useEffect(
    () => () => {
      displayRequest.current = null;
      closeDisplayWindow();
    },
    [closeDisplayWindow],
  );
  useEffect(() => {
    const onFullscreenChange = () => {
      if (
        !document.fullscreenElement &&
        presentationWindow.current?.role !== "audience"
      )
        stopPresent();
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () =>
      document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [stopPresent]);
  const selectAllObjects = () =>
    setSelected(
      expandSelection(
        slide.objects,
        slide.objects
          .filter((o) => o.visible && !isObjectLocked(o, slide.objects))
          .map((o) => o.id),
      ),
    );
  const shortcutAvailability = () => {
    const unlocked = editableSelection(slide.objects, selected);
    return {
      busy: !!busy,
      canUndo: !!undo.current.length,
      canRedo: !!redo.current.length,
      canPaste: true, // External system content can be pasted without a prior copy here.
      hasSelection: !!selected.length,
      hasUnlockedSelection: !!unlocked.length,
      hasLockedSelection: slide.objects.some(
        (o) => selected.includes(o.id) && isObjectLocked(o, slide.objects),
      ),
      canGroup: unlocked.length >= 2,
      canUngroup: slide.objects.some(
        (o) => unlocked.includes(o.id) && !!o.groupId,
      ),
      hasTextSelection: slide.objects.some(
        (o) => unlocked.includes(o.id) && o.type === "text",
      ),
      hasObjects: slide.objects.some(
        (o) => o.visible && !isObjectLocked(o, slide.objects),
      ),
      hasSlide: !!slide,
      canCompileEquation,
      hasFocusedSlide: !!document.activeElement?.closest(
        ".slide-list [data-slide-id]",
      ),
      canCutSlide: deck.slides.length > 1,
    };
  };
  const executeShortcut = (action: ShortcutAction) => {
    if (!isShortcutEnabled(action, keyboardPlatform, shortcutAvailability()))
      return;
    switch (action) {
      case "new":
        newPresentation();
        break;
      case "open":
        finishTextEditing();
        void openDesktopDocument();
        break;
      case "save":
        void save();
        break;
      case "saveAs":
        void save(true);
        break;
      case "exportPdf":
        void runExport("pdf");
        break;
      case "exportSvg":
        void runExport("svg");
        break;
      case "undo":
        history("undo");
        break;
      case "redo":
        history("redo");
        break;
      case "selectAll":
        selectAllObjects();
        break;
      case "copy":
      case "cut": {
        const card = focusedSlideCard();
        if (card?.dataset.slideId)
          copySlide(card.dataset.slideId, action === "cut");
        else copyObjects(action === "cut");
        break;
      }
      case "paste":
        pasteClipboard();
        break;
      case "duplicate":
      case "duplicateSlide": {
        const card = document.activeElement?.closest<HTMLButtonElement>(
          ".slide-list [data-slide-id]",
        );
        if (action === "duplicate" && selected.length && !card)
          duplicateObjects();
        else duplicateSlide(card?.dataset.slideId ?? slide.id, !!card);
        break;
      }
      case "toggleInspector":
      case "toggleObjectList": {
        const inspector = action === "toggleInspector";
        const visible = inspector ? inspectorVisible : objectListVisible;
        if (visible) canvasRef.current?.focus();
        else paneFocus.current = inspector ? "inspector" : "objects";
        if (inspector) {
          setInspectorVisible(!visible);
          if (!visible) setObjectListVisible(false);
        } else {
          setObjectListVisible(!visible);
          if (!visible) setInspectorVisible(false);
        }
        break;
      }
      case "group":
        groupSelection();
        break;
      case "ungroup":
        ungroupSelection();
        break;
      case "addSlide":
        openSlideTemplates();
        break;
      case "insertEquation":
        if (
          document.activeElement instanceof HTMLTextAreaElement &&
          document.activeElement.matches(".inline-text-editor,#text-content")
        ) {
          editInlineEquationAtField(document.activeElement);
          break;
        }
        void insert("equation").catch((error: Error) => notify(error.message));
        break;
      case "insertInlineEquation":
        if (
          document.activeElement instanceof HTMLTextAreaElement &&
          document.activeElement.matches(".inline-text-editor,#text-content")
        )
          editInlineEquationAtField(document.activeElement);
        else if (
          object?.type === "text" &&
          !isTextInput(document.activeElement)
        ) {
          beginTextEditing(object);
          showInlineEquationEditor(
            object,
            object.text,
            object.text.length,
            object.text.length,
            "canvas",
          );
        }
        break;
      case "compileEquation":
        void compileEquation();
        break;
      case "insertFigure":
        imageInput.current?.click();
        break;
      case "deselectAll":
        cancelGesture();
        setSelected([]);
        break;
      case "lock":
      case "unlock":
        lockSelection(action === "lock");
        break;
      case "bringToFront":
      case "sendToBack":
        layer(action === "bringToFront");
        break;
      case "bringForward":
      case "sendBackward":
        moveLayers(selected, action === "bringForward" ? "up" : "down");
        break;
      case "zoomIn":
      case "zoomOut":
        setZoom((value) =>
          Math.max(
            50,
            Math.min(maxZoom, value + (action === "zoomIn" ? 10 : -10)),
          ),
        );
        break;
      case "fitSlide":
        setZoom(100);
        break;
      case "nextSlide":
      case "previousSlide":
      case "firstSlide":
      case "lastSlide": {
        const focusedCard = document.activeElement?.closest<HTMLButtonElement>(
          ".slide-list [data-slide-id]",
        );
        const focusedIndex = deck.slides.findIndex(
          (s) => s.id === focusedCard?.dataset.slideId,
        );
        const currentIndex = focusedIndex >= 0 ? focusedIndex : slideIndex;
        const index =
          action === "firstSlide"
            ? 0
            : action === "lastSlide"
              ? deck.slides.length - 1
              : currentIndex + (action === "nextSlide" ? 1 : -1);
        if (index >= 0 && index < deck.slides.length) {
          if (index !== slideIndex) switchSlide(deck.slides[index].id);
          if (focusedCard) focusSlideCard(deck.slides[index].id);
        }
        break;
      }
      case "moveSlideUp":
      case "moveSlideDown":
      case "moveSlideFirst":
      case "moveSlideLast": {
        // These keys belong to paragraph navigation outside the filmstrip.
        const card = document.activeElement?.closest<HTMLButtonElement>(
          ".slide-list [data-slide-id]",
        );
        if (!card) break;
        const current = deckRef.current;
        const index = current.slides.findIndex(
          (s) => s.id === card.dataset.slideId,
        );
        const destination =
          action === "moveSlideFirst"
            ? 0
            : action === "moveSlideLast"
              ? current.slides.length - 1
              : index + (action === "moveSlideUp" ? -1 : 1);
        if (
          index < 0 ||
          destination < 0 ||
          destination >= current.slides.length ||
          index === destination
        )
          break;
        reorderSlide(
          current.slides[index].id,
          current.slides[destination].id,
          destination < index ? "before" : "after",
        );
        switchSlide(current.slides[index].id);
        focusSlideCard(current.slides[index].id);
        break;
      }
      case "bold":
      case "increaseFontSize":
      case "decreaseFontSize":
      case "alignTextLeft":
      case "alignTextCenter":
      case "alignTextRight":
        formatSelectedText(action);
        break;
      case "help":
        finishTextEditing();
        setShowHelp(true);
        break;
      case "finishTextEditing":
        if (textEditingRef.current) finishTextEditing();
        else startPresent();
        break;
      case "present":
        if (textEditingRef.current) finishTextEditing();
        else startPresent();
        break;
      case "presentFromStart":
        startPresent(false, true);
        break;
      case "presenterView":
        startPresent(true);
        break;
    }
  };
  const hasOtherEditorDialog =
    showRecoveryHistory ||
    !!pptxImportWarnings.length ||
    !!saveChanges ||
    showHelp ||
    showAiDraft ||
    !!pdfFigure ||
    showSlideTemplates ||
    showMathLibrary ||
    showEquationLibrary ||
    showUserLayouts ||
    !!figureEditor ||
    !!inlineEquationEdit;
  const hasEditorDialog = hasOtherEditorDialog || equationEditorOpen;
  const acceptCanvasFileDrag = (event: ReactDragEvent<HTMLDivElement>) => {
    if (
      !Array.from(event.dataTransfer.types).includes("Files") ||
      hasEditorDialog ||
      busy
    )
      return;
    if (event.type === "dragenter") fileDragDepth.current += 1;
    if (isTextInput(event.target) && !isCanvasTextEditor(event.target)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
    setDropActive(true);
  };
  useEffect(
    () =>
      desktop?.onOpenDocument?.(() => {
        pendingDesktopOpen.current = true;
        setDocumentOpenRevision((revision) => revision + 1);
      }),
    [],
  );
  useEffect(() => {
    if (
      !desktop?.takeOpenDocument ||
      !recoveryLoaded ||
      busy ||
      openingDesktopDocument.current ||
      hasEditorDialog ||
      presenting ||
      !pendingDesktopOpen.current
    )
      return;
    pendingDesktopOpen.current = false;
    const openRequested = async () => {
      while (await openDesktopDocument(true)) {
        /* Drain launch requests in order. */
      }
    };
    // Pull after subscription so early Finder/launch events survive editor hydration.
    void openRequested();
  }, [recoveryLoaded, busy, hasEditorDialog, presenting, documentOpenRevision]);
  useEffect(() => {
    if (!desktop?.setCommandAvailability) return;
    const syncMenu = () => {
      const states: Partial<Record<DesktopCommand, boolean>> = {
        exportPptx:
          !busy && !hasEditorDialog && !presenting && !showThemeChooser,
      };
      const state = shortcutAvailability();
      const editing = isTextInput(document.activeElement);
      const inline = !!document.activeElement?.matches(".inline-text-editor");
      for (const shortcut of getPlatformShortcuts(keyboardPlatform)) {
        if (!shortcut.nativeCommand) continue;
        const action = shortcut.action;
        let enabled = isShortcutEnabled(action, keyboardPlatform, state);
        if (shortcut.scope === "equationEditing")
          enabled = enabled && isEquationShortcutTarget(document.activeElement);
        if (
          editing &&
          ["cut", "copy", "paste", "selectAll", "undo", "redo"].includes(action)
        ) {
          enabled = true; // The focused text control owns native editing, even in a modal.
        } else if (
          equationEditorOpen &&
          !hasOtherEditorDialog &&
          action === "compileEquation"
        ) {
          enabled = enabled && isEquationShortcutTarget(document.activeElement);
        } else if (hasEditorDialog || presenting) {
          enabled = false;
        } else if (showThemeChooser) {
          enabled = ["new", "open", "help"].includes(action) && enabled;
        } else if (editing && !shortcut.globalInText) {
          enabled =
            inline &&
            ["present", "finishTextEditing", "insertEquation"].includes(
              action,
            ) &&
            enabled;
          if (
            action === "insertEquation" &&
            document.activeElement?.matches("#text-content")
          )
            enabled = isShortcutEnabled(action, keyboardPlatform, state);
        }
        states[shortcut.nativeCommand] = enabled;
      }
      void desktop?.setCommandAvailability?.(states).catch(() => undefined);
    };
    syncMenu();
    document.addEventListener("focusin", syncMenu);
    return () => document.removeEventListener("focusin", syncMenu);
  });
  useEffect(() =>
    desktop?.onCommand((command) => {
      if (
        isTextInput(document.activeElement) &&
        ["undo", "redo", "cut", "copy", "paste", "selectAll"].includes(command)
      ) {
        document.execCommand(command);
        return;
      }
      if (hasOtherEditorDialog || presenting) return;
      if (equationEditorOpen) {
        if (
          isTextInput(document.activeElement) &&
          ["undo", "redo", "cut", "copy", "paste", "selectAll"].includes(
            command,
          )
        )
          document.execCommand(command);
        else if (
          command === "compileEquation" &&
          isShortcutAvailable("compileEquation", keyboardPlatform) &&
          isEquationShortcutTarget(document.activeElement)
        )
          void compileEquation();
        return;
      }
      if (command === "exportPptx") {
        if (!showThemeChooser) void runExport("pptx");
        return;
      }
      const action = command === "showShortcuts" ? "help" : command;
      if (!isShortcutAvailable(action, keyboardPlatform)) return;
      if (
        getShortcut(action, keyboardPlatform).scope === "equationEditing" &&
        !isEquationShortcutTarget(document.activeElement)
      )
        return;
      if (showThemeChooser && !["new", "open", "help"].includes(action)) return;
      const editing = isTextInput(document.activeElement);
      if (
        editing &&
        ["undo", "redo", "cut", "copy", "paste", "selectAll"].includes(action)
      ) {
        document.execCommand(action);
        return;
      }
      if (editing && !getShortcut(action, keyboardPlatform).globalInText) {
        if (
          action === "insertEquation" &&
          document.activeElement instanceof HTMLTextAreaElement &&
          document.activeElement.matches(".inline-text-editor,#text-content")
        ) {
          editInlineEquationAtField(document.activeElement);
          return;
        }
        if (
          textEditingRef.current &&
          ["present", "finishTextEditing"].includes(action)
        )
          finishTextEditing();
        return;
      }
      executeShortcut(action);
    }),
  );
  useEffect(() => {
    const flush = () => {
      if (recoveryWritable.current && workspaceActive.current) {
        finishTextEditing();
        void saveWorkspaceSnapshot(
          deckRef.current,
          activeEquationDrafts(deckRef.current, recoveredDrafts.current),
          workspaceId,
        ).catch(() => undefined);
        if (!showRecoveryHistory)
          void saveHistorySnapshot(
            recoverySessionId.current,
            deckRef.current,
            activeEquationDrafts(deckRef.current, recoveredDrafts.current),
          ).catch(() => undefined);
      }
    };
    const hidden = () => {
      if (document.visibilityState === "hidden") flush();
    };
    const unload = (event: BeforeUnloadEvent) => {
      flush();
      if (
        !desktop &&
        workspaceActive.current &&
        (!lastFileSaveRef.current ||
          !sameDocument(deckRef.current, lastFileSaveRef.current.deck) ||
          activeEquationDrafts(deckRef.current, recoveredDrafts.current)
            .length > 0)
      ) {
        event.preventDefault();
        event.returnValue = "";
      }
      presentationWindow.current?.popup.close();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", unload);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", unload);
    };
  }, [finishTextEditing, lastFileSave, showRecoveryHistory]);
  useEffect(() =>
    desktop?.onCloseDocument?.(() => {
      if (busy || transitioning.current) return;
      transitioning.current = true;
      void confirmDocumentChange()
        .then(async (confirmed) => {
          if (!confirmed) return;
          finishTextEditing();
          const session = documentSession.current;
          const snapshot = deckRef.current;
          const drafts = structuredClone(
            activeEquationDrafts(snapshot, recoveredDrafts.current),
          );
          const unchanged = () =>
            session === documentSession.current &&
            sameDocument(snapshot, deckRef.current) &&
            JSON.stringify(drafts) ===
              JSON.stringify(
                activeEquationDrafts(deckRef.current, recoveredDrafts.current),
              );
          const changedWhileClosing = () =>
            notify(
              "The presentation changed while closing. Review the latest changes before closing.",
            );
          if (recoveryWritable.current && workspaceActive.current) {
            try {
              await saveWorkspaceSnapshot(snapshot, drafts);
            } catch {
              notify(
                "Local recovery could not be updated. Keep your saved .scislide file.",
              );
            }
          }
          if (!unchanged()) {
            changedWhileClosing();
            return;
          }
          if (!workspaceId || workspaceId === "main") {
            await desktop?.confirmCloseDocument?.();
            return;
          }
          // Preserve secondary-window history before clearing only its slot.
          // Keep the slot and approved close behavior if preservation fails.
          const writable = recoveryWritable.current;
          let cleared = false;
          try {
            if (workspaceActive.current || canResumeWorkspace)
              await saveHistorySnapshot(
                recoverySessionId.current,
                snapshot,
                drafts,
              );
            if (!unchanged()) {
              changedWhileClosing();
              return;
            }
            recoveryWritable.current = false;
            await clearWorkspaceRecovery(workspaceId);
            cleared = true;
          } catch {
            recoveryWritable.current = writable;
          }
          if (!unchanged()) {
            recoveryWritable.current = writable;
            if (cleared && writable && workspaceActive.current)
              await saveWorkspaceSnapshot(
                deckRef.current,
                activeEquationDrafts(deckRef.current, recoveredDrafts.current),
              ).catch(() => undefined);
            changedWhileClosing();
            return;
          }
          try {
            await desktop?.confirmCloseDocument?.();
          } catch (error) {
            recoveryWritable.current = writable;
            if (cleared && writable && workspaceActive.current)
              await saveWorkspaceSnapshot(
                deckRef.current,
                activeEquationDrafts(deckRef.current, recoveredDrafts.current),
              ).catch(() => undefined);
            throw error;
          }
        })
        .catch((error: Error) => notify(error.message))
        .finally(() => {
          transitioning.current = false;
        });
    }),
  );
  useEffect(() => {
    const preventNavigation = (event: DragEvent) => {
      if (Array.from(event.dataTransfer?.types ?? []).includes("Files"))
        event.preventDefault();
    };
    document.addEventListener("dragover", preventNavigation);
    document.addEventListener("drop", preventNavigation);
    return () => {
      document.removeEventListener("dragover", preventNavigation);
      document.removeEventListener("drop", preventNavigation);
    };
  }, []);
  const saveChangesDialog = saveChanges && (
    <SaveChangesDialog
      title={deck.title || "Untitled presentation"}
      allowRecovery
      draftCount={equationDraftCount}
      onChoose={(choice) => saveChanges.resolve(choice)}
    />
  );
  const recoveryHistoryDialog = showRecoveryHistory && (
    <RecoveryHistoryDialog
      entries={historyEntries}
      unavailableCount={historyUnavailable}
      loading={historyLoading}
      busy={historyBusy}
      suspended={!!saveChanges}
      error={historyError}
      onClose={closeRecoveryHistory}
      onRestore={(id) => void restoreHistoryDocument(id)}
      onRemove={(id) => void removeHistoryDocument(id)}
    />
  );
  const position = (
    e: { clientX: number; clientY: number },
    svg: SVGSVGElement,
  ) => {
    const r = svg.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) * deckRef.current.slideSize.width) / r.width,
      y: ((e.clientY - r.top) * deckRef.current.slideSize.height) / r.height,
    };
  };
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
    mode: "drag" | "resize" | "endpoint",
    endpoint?: "start" | "end",
  ) => {
    e.stopPropagation();
    if (
      mode === "resize" &&
      o.type === "equation" &&
      o.renderer === "local-latex"
    )
      return;
    if (e.button !== 0 || busy || hasEditorDialog) return;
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
    const objects = slide.objects
      .filter(
        (v) =>
          (mode !== "drag" ? v.id === o.id : editable.includes(v.id)) &&
          !isObjectLocked(v, slide.objects),
      )
      .map((v) => {
        const c = clone(v),
          m = metrics[v.id];
        if (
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
      mode,
      endpoint,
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
  const startGroupGesture = (
    e: PointerEvent<SVGRectElement | SVGCircleElement>,
    mode: "group-scale" | "group-rotate",
  ) => {
    const svg = e.currentTarget.ownerSVGElement;
    if (e.button !== 0 || !svg || !activeGroup || busy || hasEditorDialog)
      return;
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
    if (!activeGroup || busy || hasEditorDialog) return;
    try {
      const members = operation(activeGroup);
      if (members === activeGroup.members) return;
      const replacements = new Map(members.map((member) => [member.id, member]));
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
  let groupBounds = activeGroup?.bounds;
  if (groupPreview && groupBounds && Object.keys(preview).length) {
    const transformed = groupPreview.members.map(
      (member) => preview[member.id] ?? member,
    );
    const transformedMetrics = Object.fromEntries(
      groupPreview.members.flatMap((member) => {
        const size = groupPreview.metrics?.[member.id];
        if (!size) return [];
        const current = preview[member.id] ?? member;
        const scale = current.transform.width / member.transform.width;
        return [[member.id, { width: size.width * scale, height: size.height * scale }]];
      }),
    );
    groupBounds = selectionBounds(
      transformed,
      transformed.map((member) => member.id),
      transformedMetrics,
    ) ?? groupBounds;
  }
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
            const angle = (point: typeof p) =>
              Math.atan2(point.y - center.y, point.x - center.x);
            const degrees = (((angle(p) - angle(g.start)) * 180) / Math.PI + 540) % 360 - 180;
            members = rotateGroupSelection(
              g.group,
              e.shiftKey ? Math.round(degrees / 15) * 15 : degrees,
            );
          }
          g.current = Object.fromEntries(members.map((member) => [member.id, member]));
          setPreview(g.current);
        } catch {
          // Keep the last valid preview if an extreme rotation exceeds model coordinates.
        }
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
        const n = clone(o);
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
              const targets = slide.objects
                .filter(
                  (target) =>
                    target.visible &&
                    target.id !== o.id &&
                    !target.groupId &&
                    target.transform.rotation === 0 &&
                    target.type !== "equation" &&
                    !isLineShape(target),
                )
                .map((target) =>
                  objectBounds(target, initialMetrics[target.id]),
                );
              const snap = snapResize(
                objectBounds(o, initialMetrics[o.id]),
                proposed,
                targets,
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
      const currentSlide = deckRef.current.slides.find((s) => s.id === g.slideId);
      const validDocument =
        deckRef.current.id === g.deckId &&
        currentSlide &&
        (!g.group ||
          g.group.members.every((member) => currentSlide.objects.includes(member)));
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
  ]);
  useEffect(() => {
    const editable = (event: ClipboardEvent) =>
      isTextInput(event.target) || isTextInput(document.activeElement);
    const blocked = () =>
      !!busy ||
      hasEditorDialog ||
      presenting ||
      showThemeChooser ||
      transitioning.current;
    const copy = (event: ClipboardEvent) => {
      if (editable(event) || blocked() || !event.clipboardData) return;
      const card = focusedSlideCard();
      if (card?.dataset.slideId)
        void copySlide(card.dataset.slideId, event.type === "cut", event);
      else void copyObjects(event.type === "cut", event);
    };
    const paste = (event: ClipboardEvent) => {
      if (editable(event) || blocked() || !event.clipboardData) return;
      try {
        const result = readClipboardEvent(event.clipboardData);
        if (result.kind === "empty") return;
        event.preventDefault();
        void applyClipboardContent(result, {
          deckId: deckRef.current.id,
          session: documentSession.current,
          slideId: focusedSlideCard()?.dataset.slideId ?? slide.id,
        }).catch((error: Error) => notify(error.message));
      } catch (error) {
        event.preventDefault();
        notify((error as Error).message);
      }
    };
    window.addEventListener("copy", copy);
    window.addEventListener("cut", copy);
    window.addEventListener("paste", paste);
    return () => {
      window.removeEventListener("copy", copy);
      window.removeEventListener("cut", copy);
      window.removeEventListener("paste", paste);
    };
  });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        e.defaultPrevented ||
        e.isComposing ||
        e.keyCode === 229 ||
        e.getModifierState("AltGraph")
      )
        return;
      const action = matchShortcut(e, keyboardPlatform);
      if (
        action &&
        getShortcut(action, keyboardPlatform).scope === "equationEditing" &&
        !isEquationShortcutTarget(e.target)
      )
        return;
      const slideNavigation =
        action &&
        ["nextSlide", "previousSlide", "firstSlide", "lastSlide"].includes(
          action,
        );
      const slideReorder =
        action &&
        [
          "moveSlideUp",
          "moveSlideDown",
          "moveSlideFirst",
          "moveSlideLast",
        ].includes(action);
      if (
        slideReorder &&
        !(e.target instanceof Element && e.target.closest(".slide-list"))
      )
        return;
      const bareCanvasKey =
        slideNavigation ||
        (keyboardPlatform === "linux" &&
          action &&
          ["zoomIn", "zoomOut", "fitSlide"].includes(action));
      if (hasEditorDialog) {
        if (
          isTextInput(e.target) &&
          action &&
          ["cut", "copy", "paste", "selectAll", "undo", "redo"].includes(action)
        )
          return;
        if (action && !bareCanvasKey) e.preventDefault();
        return;
      }
      if (showThemeChooser) {
        if (action) {
          if (bareCanvasKey) return;
          e.preventDefault();
          if (!e.repeat && ["new", "open", "help"].includes(action))
            executeShortcut(action);
        }
        return;
      }
      const input = isTextInput(e.target);
      if (presenting) {
        const playback = matchPlaybackShortcut(e, keyboardPlatform);
        if (!playback) return;
        e.preventDefault();
        if (!playback.execute) return;
        presenterControls.current(playback.action, e.repeat);
        return;
      }
      if (action) {
        if (
          ["insertEquation", "insertInlineEquation"].includes(action) &&
          e.target instanceof HTMLTextAreaElement &&
          e.target.matches(".inline-text-editor,#text-content")
        ) {
          e.preventDefault();
          if (!e.repeat) editInlineEquationAtField(e.target);
          return;
        }
        if (input && !getShortcut(action, keyboardPlatform).globalInText) {
          // F5 must not reload the browser while a text field owns focus.
          if (e.key === "F5") e.preventDefault();
          return;
        }
        // Page/Home/End keys belong to focused controls unless the slide
        // navigator is active. Text inputs were handled above.
        if (
          bareCanvasKey &&
          e.target instanceof Element &&
          e.target.closest(
            "button,a[href],input,select,[role='slider'],video,audio,.video-player",
          ) &&
          !e.target.closest(".slide-list")
        )
          return;
        if (["copy", "cut", "paste"].includes(action)) return;
        e.preventDefault();
        if (!e.repeat) executeShortcut(action);
        return;
      }
      if (input || busy || e.ctrlKey || e.metaKey || e.altKey) return;
      if (
        !e.shiftKey &&
        e.target instanceof Element &&
        e.target.closest(".slide-list")
      ) {
        const card = e.target.closest<HTMLButtonElement>("[data-slide-id]");
        const focusedIndex = deck.slides.findIndex(
          (s) => s.id === card?.dataset.slideId,
        );
        if (
          ["ArrowDown", "ArrowUp"].includes(e.key) ||
          (keyboardPlatform !== "mac" &&
            ["ArrowLeft", "ArrowRight"].includes(e.key))
        ) {
          e.preventDefault();
          const index =
            (focusedIndex >= 0 ? focusedIndex : slideIndex) +
            (["ArrowDown", "ArrowRight"].includes(e.key) ? 1 : -1);
          if (index >= 0 && index < deck.slides.length) {
            switchSlide(deck.slides[index].id);
            focusSlideCard(deck.slides[index].id);
          }
          return;
        }
        if (["Delete", "Backspace"].includes(e.key)) {
          e.preventDefault();
          if (e.repeat) return;
          removeSlide(card?.dataset.slideId ?? slide.id);
          if (deck.slides.length > 1) {
            const index = focusedIndex >= 0 ? focusedIndex : slideIndex;
            focusSlideCard(deck.slides[index ? index - 1 : 1].id);
          }
          return;
        }
      }
      // A single focus stop owns canvas object traversal. At either end,
      // leave Tab untouched so native focus proceeds into the surrounding UI.
      if (e.key === "Tab" && e.target === canvasRef.current) {
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        const ids = traverseObjects(slide.objects, selected, e.shiftKey);
        if (ids) {
          e.preventDefault();
          cancelGesture();
          setDrawingTool(null);
          setSelected(ids);
        }
        return;
      }
      // Buttons and non-text inputs retain their own Enter/arrow behavior.
      if (
        e.key !== "Escape" &&
        e.target instanceof Element &&
        e.target.closest(
          'button,summary,a[href],input[type="range"],input[type="color"],input[type="file"]',
        )
      )
        return;
      if (
        e.key === "Enter" &&
        selected.length === 1 &&
        object?.type === "text"
      ) {
        e.preventDefault();
        if (!e.repeat) beginTextEditing(object);
      } else if (["Delete", "Backspace"].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) deleteObjects();
      } else if (e.key === "Escape") {
        e.preventDefault();
        if (e.repeat) return;
        cancelGesture();
        setDrawingTool(null);
        setSelected([]);
        setShowHelp(false);
        setExportMenu(false);
      } else if (
        selected.length &&
        ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)
      ) {
        e.preventDefault();
        const delta = e.shiftKey ? 10 : 1;
        const movable = editableSelection(slide.objects, selected);
        if (!movable.length) return;
        change(
          (d) =>
            d.slides
              .find((s) => s.id === slide.id)!
              .objects.filter((o) => movable.includes(o.id))
              .forEach((o) => {
                o.transform.x +=
                  e.key === "ArrowLeft"
                    ? -delta
                    : e.key === "ArrowRight"
                      ? delta
                      : 0;
                o.transform.y +=
                  e.key === "ArrowUp"
                    ? -delta
                    : e.key === "ArrowDown"
                      ? delta
                      : 0;
              }),
          "nudge",
        );
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  if (!recoveryLoaded && typeof indexedDB !== "undefined")
    return (
      <div className="recovery-loading" role="status">
        Restoring your workspace…
      </div>
    );

  if (showThemeChooser)
    return (
      <>
        {saveChangesDialog}
        {recoveryHistoryDialog}
        <ThemeChooser
          onChoose={createPresentation}
          onChoosePoster={(settings) =>
            createPresentation("scientific", settings)
          }
          onHelp={() => setShowHelp(true)}
          onOpen={() => void openDesktopDocument()}
          onRecover={() => void openRecoveryHistory()}
          onResume={
            canResumeWorkspace
              ? () => {
                  workspaceActive.current = true;
                  setShowThemeChooser(false);
                }
              : undefined
          }
          onDemo={() => createPresentation("demo")}
          onCancel={
            themeChooserFromEditor
              ? () => setShowThemeChooser(false)
              : undefined
          }
          busy={
            !!busy || !recoveryLoaded || showRecoveryHistory || !!saveChanges
          }
        />
        {showHelp && (
          <KeyboardShortcutsDialog
            platform={keyboardPlatform}
            onClose={() => setShowHelp(false)}
          />
        )}
        <input
          hidden
          ref={openInput}
          type="file"
          accept=".scislide,.pptx"
          onChange={(e) => {
            if (e.target.files?.[0]) void open(e.target.files[0]);
            e.target.value = "";
          }}
        />
        {(toast || busy) && (
          <div
            className={`toast theme-chooser-status ${busy ? "busy" : ""}`}
            role="status"
          >
            {busy || toast}
          </div>
        )}
      </>
    );

  if (presenting && displayWindow?.role === "audience")
    return (
      <>
        {saveChangesDialog}
        {recoveryHistoryDialog}
        <PresenterDisplay
          deck={deck}
          state={{
            ...presenterState.current,
            startedAt: displayWindow.startedAt,
          }}
          onAction={presenterControls.current}
          onJumpToSlide={jumpToBackup}
          onPointerPosition={publishPresenterPointer}
          onInkChange={publishPresenterInk}
        />
      </>
    );

  if (presenting)
    return (
      <div className="presentation-view">
        {saveChangesDialog}
        {recoveryHistoryDialog}
        <LocalAudienceScene
          sink={localAudiencePointer}
          inkSink={localAudienceInk}
          deck={deck}
          slide={slide}
          slideIndex={slideIndex}
          presentationStep={presentationStep}
          skipTransition={skipSlideTransition}
          ink={localPen.ink}
          penEnabled={localPen.enabled}
          onInkChange={localPen.update}
        />
        {toast && (
          <div className="presentation-toast" role="status">
            {toast}
          </div>
        )}
        <div className="presentation-controls">
          <BackupSlideControls deck={deck} slide={slide} onJump={jumpToBackup} />
          {!displayWindow && <PresentationPenControls pen={localPen} />}
          <IconButton
            title="Previous step or slide"
            onClick={() => presenterControls.current("previous")}
            disabled={!backupReturn.current && !adjacentMainSlide(deck.slides, slideIndex, -1) && presentationStep === 0}
          >
            <ChevronLeft size={20} />
          </IconButton>
          <span>
            {slideIndex + 1} / {deck.slides.length}
            {maxBuildStep(slide) > 0 && (
              <small className="presentation-step">
                Step {presentationStep}
              </small>
            )}
          </span>
          <IconButton
            title="Next step or slide"
            onClick={() => presenterControls.current("next")}
            disabled={
              !backupReturn.current && !adjacentMainSlide(deck.slides, slideIndex, 1) &&
              presentationStep >= maxBuildStep(slide)
            }
          >
            <ChevronRight size={20} />
          </IconButton>
          {displayWindow ? (
            <a
              className="presenter-link"
              href={displayWindow.url}
              target="_blank"
              onClick={(e) => {
                e.preventDefault();
                openDisplayWindow("presenter");
              }}
            >
              Presenter display
            </a>
          ) : (
            <button onClick={() => openDisplayWindow("presenter")}>
              Presenter display
            </button>
          )}
          <button onClick={stopPresent}>
            <X size={16} /> Exit
          </button>
        </div>
      </div>
    );

  return (
    <div className="app-shell" aria-busy={!!busy}>
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark">
            <Atom size={23} />
          </span>
          <strong>
            SciSlide<span className="preview-badge">PREVIEW</span>
          </strong>
        </div>
        <div className="document-title">
          <input
            aria-label={poster ? "Poster title" : "Presentation title"}
            value={deck.title}
            onChange={(e) =>
              change((d) => {
                d.title = e.target.value;
              }, "title")
            }
          />
          <span>
            <span
              className={`status-dot ${fileMatchesEditor && equationDraftCount === 0 ? "is-saved" : "is-unsaved"}`}
            />
            <span
              className="file-save-state"
              aria-label="Document save status"
              title={
                documentFilename ||
                `Save this ${poster ? "poster" : "presentation"} as a .scislide file`
              }
            >
              {busy === "Packaging deck"
                ? "Saving…"
                : fileMatchesEditor && lastFileSave
                  ? lastFileSave.recovered && lastFileSave.kind !== "downloaded"
                    ? "Recovered saved copy"
                    : lastFileSave.kind === "saved"
                      ? "Saved to file"
                      : lastFileSave.kind === "opened"
                        ? "Opened from file"
                        : "Downloaded .scislide"
                  : !hasPendingTextChanges &&
                      recoveredWorkspace.current &&
                      sameDocument(deck, recoveredWorkspace.current)
                    ? "Recovered local copy"
                    : "Unsaved changes"}
            </span>
            {equationDraftCount > 0 && (
              <button
                type="button"
                className="equation-draft-state"
                aria-label="Review equation drafts"
                aria-description={`${equationDraftCount} unapplied equation ${equationDraftCount === 1 ? "draft" : "drafts"} kept locally`}
                disabled={!!busy || hasEditorDialog}
                title="Review and apply equation drafts to include them in the .scislide file."
                onClick={reviewEquationDrafts}
              >
                {equationDraftCount} equation{" "}
                {equationDraftCount === 1 ? "draft" : "drafts"} · local only
                <ChevronRight size={12} aria-hidden="true" />
              </button>
            )}
            <span
              className="recovery-state"
              title="Local recovery is separate from saving a portable .scislide file"
            >
              {historySaveError
                ? `${recoveryStatus.replace("Saved locally", "Current workspace saved")} · history needs attention`
                : recoveryStatus === "Local workspace"
                  ? "Local recovery"
                  : recoveryStatus}
            </span>
            {documentFilename && (
              <span className="document-filename">{documentFilename}</span>
            )}
            {desktop && <span className="desktop-badge">DESKTOP</span>}
          </span>
        </div>
        <div className="header-actions">
          {!poster && (
            <button
              className="button light"
              title={shortcutTitle("Present", "present")}
              onClick={() => startPresent()}
            >
              <Presentation size={16} /> Present
            </button>
          )}
          <ExportMenu
            open={exportMenu}
            onOpenChange={setExportMenu}
            disabled={!!busy || hasEditorDialog}
            platform={keyboardPlatform}
            includeBuildSteps={pdfBuildSteps}
            onBuildStepsChange={setPdfBuildSteps}
            handout={poster ? undefined : pdfHandout}
            onHandoutChange={setPdfHandout}
            onExport={(kind) => void runExport(kind)}
          />
        </div>
      </header>
      {historySaveError && (
        <div className="recovery-save-warning" role="status">
          <History size={17} aria-hidden="true" />
          <div>
            <strong>Document history needs attention</strong>
            <p>{historySaveError}</p>
          </div>
          <button
            type="button"
            disabled={!!busy || hasEditorDialog}
            onClick={() => void openRecoveryHistory()}
          >
            Review recovered documents
          </button>
        </div>
      )}
      <fieldset
        className="toolbar editor-toolbar"
        disabled={!!busy || hasEditorDialog}
        aria-label="Editor tools"
      >
        <ToolbarMenu
          label="File"
          icon={<FolderOpen size={17} />}
          disabled={!!busy || hasEditorDialog}
        >
          <div className="toolbar-group">
            <IconButton
              title={shortcutTitle("Open .scislide or .pptx", "open")}
              ariaLabel="Open presentation"
              onClick={() => void openDesktopDocument()}
            >
              <FolderOpen size={18} /> <span>Open…</span>
            </IconButton>
            <IconButton
              title={shortcutTitle("Save .scislide", "save")}
              onClick={() => void save()}
            >
              <Save size={18} /> <span>Save .scislide</span>
            </IconButton>
            <IconButton
              title={shortcutTitle(
                poster ? "New document" : "New presentation",
                "new",
              )}
              ariaLabel={poster ? "New document" : "New presentation"}
              onClick={newPresentation}
            >
              <FilePlus2 size={18} />{" "}
              <span>{poster ? "New document" : "New presentation"}</span>
            </IconButton>
          </div>

          <button
            type="button"
            className="tool"
            onClick={() => void openRecoveryHistory()}
          >
            <History size={16} /> Recovered documents
          </button>
          <button type="button" className="tool" onClick={openUserLayouts}>
            <Layers size={16} /> User layouts
          </button>
          {!poster && (
            <button
              type="button"
              className="tool"
              onClick={() => startPresent(true)}
            >
              <Presentation size={16} /> Presenter display
            </button>
          )}
          {!poster && (
            <button
              type="button"
              className="tool"
              onClick={() => setShowAiDraft(true)}
            >
              <Sparkles size={16} /> AI draft
            </button>
          )}
          <button
            type="button"
            className="tool"
            onClick={() => setShowHelp(true)}
          >
            <CircleHelp size={16} /> Keyboard shortcuts
          </button>
        </ToolbarMenu>
        <div className="toolbar-group">
          <IconButton
            title={shortcutTitle("Undo", "undo")}
            onClick={() => history("undo")}
            disabled={!undo.current.length}
          >
            <Undo2 size={18} />
          </IconButton>
          <IconButton
            title={shortcutTitle("Redo", "redo")}
            onClick={() => history("redo")}
            disabled={!redo.current.length}
          >
            <Redo2 size={18} />
          </IconButton>
        </div>

        <ToolbarMenu label="Edit" disabled={!!busy || hasEditorDialog}>
          <div className="toolbar-group">
            <IconButton
              title={shortcutTitle("Copy objects", "copy")}
              disabled={!selected.length}
              onClick={() => copyObjects()}
            >
              <Copy size={17} /> <span>Copy objects</span>
            </IconButton>
            <IconButton
              title={shortcutTitle("Cut objects", "cut")}
              disabled={!editableSelection(slide.objects, selected).length}
              onClick={() => copyObjects(true)}
            >
              <Scissors size={17} /> <span>Cut objects</span>
            </IconButton>
            <IconButton
              title={shortcutTitle("Paste", "paste")}
              disabled={!!busy || hasEditorDialog}
              onClick={() => void pasteClipboard()}
            >
              <ClipboardPaste size={17} /> <span>Paste</span>
            </IconButton>
          </div>
          <IconButton
            title={shortcutTitle("Group objects", "group")}
            disabled={editableSelection(slide.objects, selected).length < 2}
            onClick={groupSelection}
          >
            <Group size={17} /> <span>Group objects</span>
          </IconButton>
          <IconButton
            title={shortcutTitle("Ungroup objects", "ungroup")}
            disabled={
              !slide.objects.some(
                (o) =>
                  selected.includes(o.id) &&
                  o.groupId &&
                  !isObjectLocked(o, slide.objects),
              )
            }
            onClick={ungroupSelection}
          >
            <Ungroup size={17} /> <span>Ungroup objects</span>
          </IconButton>
          <span className="toolbar-divider" />
          <div className="toolbar-group">
            <IconButton
              title="Distribute horizontally"
              disabled={
                selectionLayoutUnits(slide.objects, selected, metrics).length <
                3
              }
              onClick={() => distribute("x")}
            >
              <span>↔</span> <span>Distribute horizontally</span>
            </IconButton>
            <IconButton
              title="Distribute vertically"
              disabled={
                selectionLayoutUnits(slide.objects, selected, metrics).length <
                3
              }
              onClick={() => distribute("y")}
            >
              <span>↕</span> <span>Distribute vertically</span>
            </IconButton>
          </div>
        </ToolbarMenu>
        <span className="toolbar-divider" />
        <div className="slide-add-control">
          <button
            type="button"
            className="tool"
            aria-label={poster ? "New poster" : "New slide"}
            onClick={addSlide}
          >
            <Plus size={18} /> {poster ? "Poster" : "Slide"}
          </button>
          <button
            type="button"
            className="tool slide-layout-toggle"
            aria-label={poster ? "Choose poster layout" : "Choose slide layout"}
            title={poster ? "Choose poster layout" : "Choose slide layout"}
            onClick={openSlideTemplates}
          >
            <ChevronDown size={14} />
          </button>
        </div>
        <button className="tool" onClick={() => void insert("text")}>
          <Type size={18} /> Text
        </button>
        <button
          className="tool equation-tool"
          title={shortcutTitle("Insert equation", "insertEquation")}
          onPointerDown={(event) => {
            if (
              document.activeElement?.matches(
                ".inline-text-editor,#text-content",
              )
            )
              event.preventDefault();
          }}
          onClick={() => executeShortcut("insertEquation")}
        >
          <Sigma size={20} /> Equation
        </button>
        <button
          className="tool"
          disabled={!!busy}
          title="Insert a PNG, JPEG, SVG, or PDF page · up to 20 MB"
          onClick={() => {
            finishTextEditing();
            cancelGesture();
            setDrawingTool(null);
            imageInput.current?.click();
          }}
        >
          <ImagePlus size={18} /> Figure
        </button>

        <ToolbarMenu
          label="Shape"
          icon={<Square size={17} />}
          disabled={!!busy || hasEditorDialog}
        >
          <IconButton
            title="Select objects · Escape"
            active={!drawingTool}
            onClick={() => chooseDrawingTool(null)}
          >
            <MousePointer2 size={17} />
          </IconButton>
          <IconButton
            title="Draw rectangle"
            active={drawingTool === "rect"}
            onClick={() =>
              chooseDrawingTool(drawingTool === "rect" ? null : "rect")
            }
          >
            <Square size={17} /> <span>Rectangle</span>
          </IconButton>
          <IconButton
            title="Draw ellipse"
            active={drawingTool === "ellipse"}
            onClick={() =>
              chooseDrawingTool(drawingTool === "ellipse" ? null : "ellipse")
            }
          >
            <Circle size={17} /> <span>Ellipse</span>
          </IconButton>
          <IconButton
            title="Draw line"
            active={drawingTool === "line"}
            onClick={() =>
              chooseDrawingTool(drawingTool === "line" ? null : "line")
            }
          >
            <Minus size={17} /> <span>Line</span>
          </IconButton>
          <IconButton
            title="Draw arrow"
            active={drawingTool === "arrow"}
            onClick={() =>
              chooseDrawingTool(drawingTool === "arrow" ? null : "arrow")
            }
          >
            <ArrowUpRight size={17} /> <span>Arrow</span>
          </IconButton>
        </ToolbarMenu>
        <ToolbarMenu label="Insert" disabled={!!busy || hasEditorDialog}>
          <button
            type="button"
            className="tool"
            onClick={() => openFigureEditor("chart")}
          >
            <ChartNoAxesCombined size={17} /> Chart
          </button>
          <button
            type="button"
            className="tool"
            onClick={() => openFigureEditor("diagram")}
          >
            <Workflow size={17} /> Diagram
          </button>
          <button className="tool" onClick={() => setShowEquationLibrary(true)}>
            <BookOpen size={17} /> My equations
          </button>
          <button
            className="tool"
            disabled={!!busy}
            onClick={() => {
              finishTextEditing();
              cancelGesture();
              setDrawingTool(null);
              videoInput.current?.click();
            }}
            title={`Insert an MP4 or WebM video · up to ${MAX_VIDEO_BYTES / 1024 / 1024} MB`}
          >
            <Video size={18} /> Video
          </button>
          <span className="toolbar-divider" aria-hidden="true" />
          <div className="toolbar-group" role="group" aria-label="Placeholders">
            <button
              className="tool"
              onClick={() => insertLayoutPlaceholder("title")}
            >
              <Type size={17} /> Title placeholder
            </button>
            <button
              className="tool"
              onClick={() => insertLayoutPlaceholder("text")}
            >
              <Type size={17} /> Text placeholder
            </button>
            <button
              className="tool"
              onClick={() => insertLayoutPlaceholder("photo")}
            >
              <ImagePlus size={17} /> Photo placeholder
            </button>
            <button
              className="tool"
              onClick={() => insertLayoutPlaceholder("video")}
            >
              <Video size={17} /> Video placeholder
            </button>
          </div>
        </ToolbarMenu>
        <div className="toolbar-end">
          <ToolbarMenu label="View" disabled={!!busy || hasEditorDialog}>
            <IconButton
              title={`Smart alignment guides · ${keyboardPlatform === "mac" ? "⌥" : "Alt"} to bypass`}
              active={smartGuides}
              onClick={() => setSmartGuides(!smartGuides)}
            >
              <Magnet size={18} /> <span>Smart guides</span>
            </IconButton>
            <IconButton
              title="Snap to 20 px grid"
              active={grid}
              onClick={() => setGrid(!grid)}
            >
              <GripVertical size={18} /> <span>Snap to grid</span>
            </IconButton>
            <IconButton
              title={shortcutTitle(
                "Toggle objects and layers",
                "toggleObjectList",
              )}
              active={objectListVisible}
              disabled={!!busy || hasEditorDialog}
              onClick={() => executeShortcut("toggleObjectList")}
            >
              <Layers size={18} /> <span>Objects and layers</span>
            </IconButton>
          </ToolbarMenu>
          <button
            type="button"
            className={`tool format-toggle ${inspectorVisible ? "active" : ""}`}
            disabled={!!busy || hasEditorDialog}
            title={shortcutTitle("Toggle Inspector", "toggleInspector")}
            aria-label={shortcutTitle("Toggle Inspector", "toggleInspector")}
            aria-pressed={inspectorVisible}
            onClick={() => executeShortcut("toggleInspector")}
          >
            <Settings2 size={18} /> Format
          </button>
        </div>
      </fieldset>
      <div className="workspace">
        <aside className="slide-sidebar">
          <div className="sidebar-heading">
            <span>
              {poster ? "POSTERS" : "SLIDES"} <b>{deck.slides.length}</b>
            </span>
            <IconButton
              title={poster ? "Add poster" : "Add slide"}
              onClick={addSlide}
              disabled={!!busy || hasEditorDialog}
            >
              <Plus size={18} />
            </IconButton>
          </div>
          <SlideList
            deck={deck}
            activeSlideId={slide.id}
            disabled={!!busy || hasEditorDialog}
            onSelect={switchSlide}
            onReorder={reorderSlide}
          />
          <button
            className="add-slide"
            onClick={addSlide}
            disabled={!!busy || hasEditorDialog}
          >
            <Plus size={17} /> {poster ? "New poster" : "New slide"}
          </button>
          <div className="slide-clipboard-actions">
            <button
              aria-label={poster ? "Copy poster" : "Copy slide"}
              title={shortcutTitle(
                poster ? "Copy poster" : "Copy slide",
                "copy",
              )}
              disabled={!!busy || hasEditorDialog}
              onClick={() => copySlide()}
            >
              <Copy size={14} /> Copy
            </button>
            <button
              aria-label="Paste from system clipboard"
              title={shortcutTitle("Paste from system clipboard", "paste")}
              disabled={!!busy || hasEditorDialog}
              onClick={() => void pasteClipboard(slide.id)}
            >
              <ClipboardPaste size={14} /> Paste
            </button>
          </div>
          <div className="sidebar-bottom">
            <IconButton
              title={poster ? "Duplicate poster" : "Duplicate slide"}
              onClick={() => duplicateSlide()}
              disabled={!!busy || hasEditorDialog}
            >
              <Copy size={15} />
            </IconButton>
            <IconButton
              title={poster ? "Move poster up" : "Move slide up"}
              onClick={() => moveSlide(-1)}
              disabled={slideIndex === 0 || !!busy || hasEditorDialog}
            >
              <ArrowUp size={16} />
            </IconButton>
            <IconButton
              title={poster ? "Move poster down" : "Move slide down"}
              onClick={() => moveSlide(1)}
              disabled={
                slideIndex === deck.slides.length - 1 ||
                !!busy ||
                hasEditorDialog
              }
            >
              <ArrowDown size={16} />
            </IconButton>
            <IconButton
              title={poster ? "Delete poster" : "Delete slide"}
              onClick={() => removeSlide()}
              disabled={deck.slides.length < 2 || !!busy}
            >
              <Trash2 size={15} />
            </IconButton>
          </div>
          <p className="slide-list-hint">
            Drag to reorder · {shortcutLabel("copy", keyboardPlatform)} to copy
            <br />
            {shortcutLabel("paste", keyboardPlatform)} to paste after selection
          </p>
        </aside>
        <main className="editor-area">
          <div className="canvas-heading">
            <div>
              <span>
                {poster
                  ? `POSTER · ${posterDimensionsLabel(deck)}`
                  : "WORKSPACE"}
              </span>
              <h1
                title={
                  slide.title || (poster ? "Untitled poster" : "Untitled slide")
                }
              >
                {slide.title || (poster ? "Untitled poster" : "Untitled slide")}
              </h1>
              <div className="mobile-slide-nav">
                <select
                  aria-label={poster ? "Poster navigator" : "Slide navigator"}
                  value={slide.id}
                  onChange={(e) => switchSlide(e.target.value)}
                >
                  {deck.slides.map((s, i) => (
                    <option key={s.id} value={s.id}>
                      {i + 1}.{" "}
                      {s.title ||
                        (poster ? "Untitled poster" : "Untitled slide")}
                    </option>
                  ))}
                </select>
                <IconButton
                  title={poster ? "Add mobile poster" : "Add mobile slide"}
                  onClick={addSlide}
                >
                  <Plus size={16} />
                </IconButton>
              </div>
            </div>
            <span className="canvas-hint" id="canvas-interaction-hint">
              <MousePointer2 size={13} />{" "}
              {drawingTool
                ? `Drag to draw ${drawingTool === "rect" ? "rectangle" : drawingTool} · Shift to constrain · Escape to cancel`
                : textEditing
                  ? `Editing text · ${shortcutLabel("finishTextEditing", keyboardPlatform)} to finish · Esc to cancel`
                  : multipleObjectsSelected
                    ? `${selectedObjects.length} objects selected · Shift-click to change selection · Esc to clear`
                    : object && isObjectLocked(object, slide.objects)
                      ? "Locked object · Unlock in Format or Layers to move"
                      : object?.type === "text"
                        ? "Enter or double-click to edit · Arrow keys to move"
                        : object?.type === "equation"
                          ? "Double-click to edit equation · Arrow keys to move"
                          : object
                            ? "Drag to move · Arrow keys to nudge · Shift for larger steps"
                            : slide.objects.length === 0
                              ? "Start with text, an equation, or a figure"
                              : "Click to select · Shift-click for more · Tab through objects"}
            </span>
            {activeLayoutEdit && (
              <button
                type="button"
                className="button light"
                disabled={!!busy || hasEditorDialog}
                onClick={openUserLayouts}
              >
                <Save size={16} /> Save layout
              </button>
            )}
          </div>
          <div
            className={`canvas-viewport ${poster ? "poster-viewport" : ""} ${grid ? "show-grid" : ""} ${dropActive ? "file-drop-active" : ""}`}
            ref={canvasRef}
            tabIndex={0}
            role="region"
            aria-label={poster ? "Poster canvas" : "Slide canvas"}
            aria-describedby="canvas-interaction-hint"
            onDragEnter={acceptCanvasFileDrag}
            onDragOver={acceptCanvasFileDrag}
            onDragLeave={() => {
              // Count balanced native enter/leave events: Linux may omit
              // relatedTarget, including on cancellation at inside coordinates.
              fileDragDepth.current = Math.max(0, fileDragDepth.current - 1);
              if (!fileDragDepth.current) setDropActive(false);
            }}
            onDragEnd={() => {
              fileDragDepth.current = 0;
              setDropActive(false);
            }}
            onDrop={(event) => {
              fileDragDepth.current = 0;
              setDropActive(false);
              const files = Array.from(event.dataTransfer.files);
              if (
                (isTextInput(event.target) &&
                  (!isCanvasTextEditor(event.target) || !files.length)) ||
                hasEditorDialog ||
                busy
              )
                return;
              if (!files.length) {
                if (
                  Array.from(event.dataTransfer.types).some((type) =>
                    ["text/html", "text/uri-list"].includes(type),
                  )
                ) {
                  event.preventDefault();
                  notify(
                    "Drag a local image file here. Web image URLs are not supported.",
                  );
                }
                return;
              }
              event.preventDefault();
              const svg =
                canvasRef.current?.querySelector<SVGSVGElement>(
                  "svg.slide-scene",
                );
              void importExternalFiles(files, {
                deckId: deckRef.current.id,
                session: documentSession.current,
                slideId: slide.id,
                position: svg ? position(event, svg) : undefined,
              });
            }}
            aria-description="Tab selects objects from back to front. Shift+Tab selects backwards. At either end, Tab moves focus to the surrounding controls."
            onPointerDownCapture={(event) => {
              if (
                !isTextInput(event.target) &&
                !(
                  event.target instanceof Element &&
                  event.target.closest("button,input,video,audio")
                )
              )
                canvasRef.current?.focus({ preventScroll: true });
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
                  width: `${(fitWidth * zoom) / 100}px`,
                  aspectRatio: `${deck.slideSize.width} / ${deck.slideSize.height}`,
                  boxSizing: "content-box",
                  "--slide-grid-step": `${(20 * fitWidth * zoom) / (100 * deck.slideSize.width)}px`,
                } as CSSProperties
              }
            >
              <SlideScene
                deck={deck}
                slide={slide}
                slideIndex={slideIndex}
                selected={selected}
                preview={preview}
                drawing={!!drawingTool}
                draftShape={draftShape}
                guides={guides}
                guideScale={(fitWidth * zoom) / (100 * deck.slideSize.width)}
                onDrawStart={drawingTool ? startDrawing : undefined}
                metrics={metrics}
                onMetrics={onMetrics}
                onPointer={(e, o) => startGesture(e, o, "drag")}
                onResize={(e, o) => startGesture(e, o, "resize")}
                groupHandles={
                  groupBounds && !textEditing
                    ? {
                        bounds: groupBounds,
                        canResize: groupBounds.width > 0 || groupBounds.height > 0,
                        onResize: (e) => startGroupGesture(e, "group-scale"),
                        onRotate: (e) => startGroupGesture(e, "group-rotate"),
                      }
                    : undefined
                }
                onEndpoint={(e, o, endpoint) =>
                  startGesture(e, o, "endpoint", endpoint)
                }
                onEdit={(o) => {
                  if (o.type === "text") {
                    beginTextEditing(o);
                    return;
                  }
                  if (o.type === "equation") {
                    openEquationEditor(o);
                    return;
                  }
                  if (o.type === "figure") {
                    if (readFigureChart(o))
                      return openFigureEditor("chart", o);
                    if (readFigureDiagram(o))
                      return openFigureEditor("diagram", o);
                  }
                  setSelected([o.id]);
                  setInspectorVisible(true);
                  setTimeout(() => {
                    document.getElementById("text-content")?.focus();
                  }, 0);
                }}
                onEditInlineEquation={(o, start, end) => {
                  if (isObjectLocked(o, slide.objects)) return;
                  beginTextEditing(o);
                  showInlineEquationEditor(o, o.text, start, end, "canvas");
                }}
                textEditing={
                  textEditing &&
                  textEditing.deckId === deck.id &&
                  textEditing.slideId === slide.id
                    ? {
                        objectId: textEditing.objectId,
                        value: textEditing.value,
                        styles: textEditing.styles,
                        fieldRef: canvasTextRef,
                        platform: keyboardPlatform,
                        suspended: !!inlineEquationEdit,
                        onEditEquation: editInlineEquationAtField,
                        onChange: changeInlineText,
                        onFinish: finishTextEditing,
                      }
                    : undefined
                }
                onBackground={() => setSelected([])}
              />
            </div>
          </div>
          <div className="canvas-footer">
            <span>
              {poster ? "Poster" : "Slide"} {slideIndex + 1} of{" "}
              {deck.slides.length}
              <span className="footer-separator">·</span>
              {selected.length
                ? `${selected.length} selected`
                : `${slide.objects.length} objects`}
              <span
                className="screen-reader-only"
                role="status"
                aria-live="polite"
                aria-atomic="true"
              >
                {selected.length
                  ? `Selected: ${slide.objects
                      .filter((o) => selected.includes(o.id) && o.visible)
                      .map((o) => o.name || "Untitled object")
                      .join(
                        ", ",
                      )} (${selected.length} ${selected.length === 1 ? "object" : "objects"})`
                  : `${slide.objects.length} objects`}
              </span>
            </span>
            <div>
              <IconButton
                title={poster ? "Fit poster" : "Fit slide"}
                onClick={() => setZoom(100)}
              >
                <Maximize2 size={14} />
              </IconButton>
              <input
                aria-label="Canvas zoom"
                type="range"
                min="50"
                max={maxZoom}
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
              />
              <span
                title={
                  zoom === 100
                    ? `${poster ? "Poster" : "Slide"} fitted to the available canvas`
                    : `${zoom}% of the fitted ${poster ? "poster" : "slide"} size`
                }
              >
                {zoom === 100 ? "Fit" : `${zoom}%`}
              </span>
            </div>
          </div>
          {!poster && (
            <SpeakerNotes
              value={slide.notes}
              onChange={(value) =>
                change((next) => {
                  next.slides.find(
                    (candidate) => candidate.id === slide.id,
                  )!.notes = value;
                }, "notes")
              }
            />
          )}
        </main>
        <aside
          className="inspector"
          style={
            { "--inspector-width": `${inspectorWidth}px` } as CSSProperties
          }
          hidden={!inspectorVisible && !objectListVisible}
        >
          <PanelResizeHandle
            label="Resize Format panel"
            value={inspectorWidth}
            min={260}
            max={440}
            onChange={setInspectorWidth}
          />
          <div className="inspector-heading">
            <span>
              <Settings2 size={17} /> Format
            </span>
            <IconButton
              title="Close Format panel"
              onClick={() => {
                setInspectorVisible(false);
                setObjectListVisible(false);
                canvasRef.current?.focus();
              }}
            >
              <X size={16} />
            </IconButton>
          </div>
          <InspectorTabs
            active={objectListVisible ? "layers" : inspectorTab}
            onChange={(tab) => {
              if (tab === "layers") {
                setObjectListVisible(true);
                setInspectorVisible(false);
              } else {
                setInspectorTab(tab);
                setInspectorVisible(true);
                setObjectListVisible(false);
              }
            }}
          />
          <div
            ref={objectListRef}
            tabIndex={-1}
            role="region"
            aria-label="Objects and layers panel"
            hidden={!objectListVisible}
          >
            <ObjectLayers
              platform={keyboardPlatform}
              objects={slide.objects}
              selected={selected}
              onSelect={(ids) => {
                cancelGesture();
                setDrawingTool(null);
                setSelected(ids);
              }}
              onRename={(id, name) =>
                updateObject(
                  id,
                  (o) => {
                    o.name = name;
                  },
                  "name",
                )
              }
              onVisibility={(id, visible) =>
                updateObject(id, (o) => {
                  o.visible = visible;
                })
              }
              onLock={(id, locked) =>
                updateObject(id, (o) => {
                  o.locked = locked;
                })
              }
              onMove={moveLayer}
            />
          </div>
          <div
            ref={inspectorRef}
            data-equation-editor={activeEquation ? "true" : undefined}
            tabIndex={-1}
            role="region"
            aria-label="Inspector panel"
            hidden={!inspectorVisible}
          >
            {object && inspectorTab !== "document" && (
              <>
                {multipleObjectsSelected && (
                  <SelectionSummary
                    objects={selectedObjects}
                    arranging={inspectorTab === "arrange"}
                    onArrange={() => {
                      paneFocus.current = "inspector";
                      setInspectorTab("arrange");
                    }}
                    onEdit={(id) => {
                      finishTextEditing();
                      cancelGesture();
                      setDrawingTool(null);
                      paneFocus.current = "inspector";
                      setSelected([id]);
                      setInspectorTab("style");
                    }}
                  />
                )}
                <div
                  className="object-heading"
                  hidden={multipleObjectsSelected}
                >
                  <span className="object-type-icon">
                    {object.type === "equation" ? (
                      <Sigma size={22} />
                    ) : object.type === "text" ? (
                      <Type size={20} />
                    ) : object.type === "figure" ? (
                      <ImagePlus size={20} />
                    ) : object.type === "video" ? (
                      <Video size={20} />
                    ) : (
                      <Square size={20} />
                    )}
                  </span>
                  <div>
                    <h2>{object.name}</h2>
                    <span>
                      {object.groupId
                        ? `Group · ${slide.objects.filter((o) => o.groupId === object.groupId).length} objects`
                        : object.type === "equation"
                          ? "Native LaTeX object"
                          : `${object.type[0].toUpperCase() + object.type.slice(1)} object`}
                    </span>
                  </div>
                  <IconButton
                    title={
                      object.groupId
                        ? isObjectLocked(object, slide.objects)
                          ? "Unlock group"
                          : "Lock group"
                        : isObjectLocked(object, slide.objects)
                          ? "Unlock object"
                          : "Lock object"
                    }
                    active={isObjectLocked(object, slide.objects)}
                    onClick={() =>
                      lockSelection(!isObjectLocked(object, slide.objects))
                    }
                  >
                    <LockKeyhole size={15} />
                  </IconButton>
                </div>

                {!multipleObjectsSelected &&
                  isObjectLocked(object, slide.objects) && (
                    <p className="field-hint object-lock-hint" role="note">
                      {object.groupId
                        ? !object.locked
                          ? "This group is locked by another member. Unlock the group to move it."
                          : "This group is locked. Unlock the group to move it."
                        : "This object is locked. Unlock it to move or resize it."}
                    </p>
                  )}

                <div
                  hidden={inspectorTab !== "style" || multipleObjectsSelected}
                  data-inspector-section="style"
                >
                  {activeEquation && (
                    <div className="inspector-section">
                      <button
                        className="button primary equation-editor-launcher"
                        disabled={
                          busy !== "" ||
                          selected.length !== 1 ||
                          !activeEquation.visible ||
                          isObjectLocked(activeEquation, slide.objects)
                        }
                        onClick={() => openEquationEditor(activeEquation)}
                      >
                        <Sigma size={16} /> Edit equation
                      </button>
                      <p className="field-hint">
                        Double-click the equation on the slide to open the LaTeX
                        editor.
                      </p>
                    </div>
                  )}
                  {object.type === "text" && (
                    <div className="inspector-section">
                      <div className="section-label">CONTENT & TYPE</div>
                      <TextFormattingTools
                        fieldRef={
                          textEditing?.objectId === object.id
                            ? canvasTextRef
                            : textContentRef
                        }
                        value={
                          textEditing?.objectId === object.id
                            ? textEditing.value
                            : object.text
                        }
                        styles={
                          textEditing?.objectId === object.id
                            ? textEditing.styles
                            : object.textStyles
                        }
                        disabled={isObjectLocked(object, slide.objects)}
                        onChange={(value, styles) => {
                          if (textEditingRef.current?.objectId === object.id)
                            formatInlineText(value, styles);
                          else
                            updateObject(object.id, (o) => {
                              if (o.type === "text") {
                                o.text = value;
                                if (styles.length) o.textStyles = styles;
                                else delete o.textStyles;
                              }
                            });
                        }}
                      />
                      <textarea
                        ref={textContentRef}
                        id="text-content"
                        aria-label="Text content"
                        aria-describedby="inline-math-hint"
                        className="text-input"
                        value={
                          textEditing?.objectId === object.id
                            ? textEditing.value
                            : object.text
                        }
                        onCompositionStart={() => {
                          textContentComposing.current = true;
                        }}
                        onCompositionEnd={() => {
                          textContentComposing.current = false;
                        }}
                        onKeyDown={(event) => {
                          if (
                            textContentComposing.current ||
                            event.nativeEvent.isComposing ||
                            event.keyCode === 229 ||
                            event.getModifierState("AltGraph")
                          ) {
                            event.stopPropagation();
                            return;
                          }
                          if (
                            matchesShortcut(
                              event.nativeEvent,
                              "insertInlineEquation",
                              keyboardPlatform,
                            )
                          ) {
                            event.preventDefault();
                            event.stopPropagation();
                            if (!event.repeat)
                              editInlineEquationAtField(event.currentTarget);
                          }
                          if (
                            event.key === "Enter" &&
                            !event.ctrlKey &&
                            !event.metaKey &&
                            !event.shiftKey &&
                            !event.altKey
                          ) {
                            const next = continueBulletLine(
                              event.currentTarget.value,
                              event.currentTarget.selectionStart,
                              event.currentTarget.selectionEnd,
                            );
                            if (next) {
                              event.preventDefault();
                              if (
                                textEditingRef.current?.objectId === object.id
                              )
                                changeInlineText(next.value);
                              else
                                updateObject(object.id, (o) => {
                                  if (o.type === "text") o.text = next.value;
                                });
                              const field = event.currentTarget;
                              queueMicrotask(() =>
                                field.setSelectionRange(next.start, next.end),
                              );
                            }
                          }
                        }}
                        onChange={(e) =>
                          textEditingRef.current?.objectId === object.id
                            ? changeInlineText(e.target.value)
                            : updateObject(
                                object.id,
                                (o) => {
                                  if (o.type === "text")
                                    o.text = e.target.value;
                                },
                                "text-" + object.id,
                              )
                        }
                      />
                      <label className="check-field">
                        <input
                          type="checkbox"
                          aria-label="Fit text box to content"
                          checked={object.autoFit === "content"}
                          disabled={isObjectLocked(object, slide.objects)}
                          onChange={(event) =>
                            updateObject(object.id, (o) => {
                              if (o.type !== "text") return;
                              if (event.target.checked) o.autoFit = "content";
                              else {
                                if (metrics[o.id]) {
                                  o.transform.width = metrics[o.id].width;
                                  o.transform.height = metrics[o.id].height;
                                }
                                delete o.autoFit;
                              }
                            })
                          }
                        />
                        <span>Fit box to content · keep font size</span>
                      </label>
                      <p id="inline-math-hint" className="field-hint">
                        Use <code>$...$</code> for inline math, e.g.{" "}
                        <code>{String.raw`$U(1)_{L_\mu - L_\tau}$`}</code> or{" "}
                        <code>{String.raw`$N_\mathrm{eff}$`}</code>. Press{" "}
                        <kbd>
                          {shortcutLabel(
                            "insertInlineEquation",
                            keyboardPlatform,
                          )}
                        </kbd>{" "}
                        to insert or edit an inline equation. Double-click an
                        equation to edit it. Use <code>{"\\$"}</code> for a
                        dollar sign.
                      </p>
                      <Field label="Text font">
                        <select
                          aria-label="Text font"
                          value={
                            object.fontFamilySource === "deck"
                              ? "deck"
                              : object.fontFamily
                          }
                          onChange={(event) =>
                            updateObject(object.id, (candidate) => {
                              if (candidate.type !== "text") return;
                              if (event.target.value === "deck")
                                useDeckTextFont(candidate, deck);
                              else {
                                candidate.fontFamily = event.target.value;
                                delete candidate.fontFamilySource;
                              }
                            })
                          }
                        >
                          <option value="deck">
                            Use deck default ({deck.theme.fontFamily})
                          </option>
                          <option value="Inter">Inter</option>
                          <option value="Nanum Gothic">Nanum Gothic</option>
                          {!["Inter", "Nanum Gothic"].includes(
                            object.fontFamily,
                          ) && (
                            <option value={object.fontFamily}>
                              {object.fontFamily} (existing font)
                            </option>
                          )}
                        </select>
                      </Field>
                      <p className="field-hint">
                        {effectiveTextFontFamily(deck, object)} ·{" "}
                        {object.fontFamilySource === "deck"
                          ? "Follows future changes to the deck text font."
                          : "This object uses its own text font."}
                      </p>
                      <Field label="Inline math font">
                        <select
                          aria-label="Text inline math font"
                          value={object.inlineMathFontSetId ?? "deck"}
                          onChange={(event) =>
                            updateObject(object.id, (candidate) => {
                              if (candidate.type !== "text") return;
                              if (event.target.value === "deck")
                                delete candidate.inlineMathFontSetId;
                              else
                                candidate.inlineMathFontSetId = event.target
                                  .value as EquationFontId;
                            })
                          }
                        >
                          <option value="deck">
                            Use deck inline math default
                          </option>
                          {FONT_OPTIONS.map((font) => (
                            <option key={font.id} value={font.id}>
                              {font.label}
                            </option>
                          ))}
                        </select>
                      </Field>
                      <div className="field-row">
                        <Field label="Size">
                          <CommitNumberInput
                            resetKey={object.id}
                            aria-label="Text size"
                            min={8}
                            max={180}
                            value={object.fontSize}
                            onCommit={(value) =>
                              updateObject(
                                object.id,
                                (o) => {
                                  if (o.type === "text") o.fontSize = value;
                                },
                                "textsize",
                              )
                            }
                          />
                        </Field>
                        <Field label="Weight">
                          <select
                            value={object.fontWeight}
                            onChange={(e) =>
                              updateObject(object.id, (o) => {
                                if (o.type === "text")
                                  o.fontWeight = Number(e.target.value);
                              })
                            }
                          >
                            <option value="400">Regular</option>
                            <option value="500">Medium</option>
                            <option value="600">Semibold</option>
                            <option value="700">Bold</option>
                          </select>
                        </Field>
                      </div>
                      <div className="field-row">
                        <Field label="Color">
                          <input
                            aria-label="Text color"
                            type="color"
                            value={object.color}
                            onChange={(e) =>
                              updateObject(object.id, (o) => {
                                if (o.type === "text") o.color = e.target.value;
                              })
                            }
                          />
                        </Field>
                        <div className="field">
                          <span>Alignment</span>
                          <div
                            className="text-alignment-controls"
                            role="group"
                            aria-label="Text alignment"
                          >
                            {(
                              [
                                ["left", "Align text left", AlignLeft],
                                ["center", "Align text center", AlignCenter],
                                ["right", "Align text right", AlignRight],
                              ] as const
                            ).map(([alignment, label, Icon]) => (
                              <button
                                key={alignment}
                                type="button"
                                aria-label={label}
                                title={label}
                                aria-pressed={object.align === alignment}
                                disabled={isObjectLocked(object, slide.objects)}
                                onClick={() => {
                                  if (object.align === alignment) return;
                                  updateObject(object.id, (o) => {
                                    if (o.type === "text") o.align = alignment;
                                  });
                                }}
                              >
                                <Icon size={18} aria-hidden="true" />
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}
                  {object.type === "shape" && (
                    <div className="inspector-section">
                      <div className="section-label">APPEARANCE</div>
                      <div className="field-row">
                        {!isLineShape(object) && (
                          <Field label="Fill">
                            <input
                              aria-label="Shape fill"
                              type="color"
                              value={
                                object.fill === "none" ? "#dcf2eb" : object.fill
                              }
                              disabled={object.fill === "none"}
                              onChange={(e) =>
                                updateObject(object.id, (o) => {
                                  if (o.type === "shape")
                                    o.fill = e.target.value;
                                })
                              }
                            />
                          </Field>
                        )}
                        <Field label="Stroke">
                          <input
                            aria-label="Shape stroke"
                            type="color"
                            value={
                              object.stroke === "none"
                                ? "#259f87"
                                : object.stroke
                            }
                            onChange={(e) =>
                              updateObject(object.id, (o) => {
                                if (o.type === "shape")
                                  o.stroke = e.target.value;
                              })
                            }
                          />
                        </Field>
                      </div>
                      {!isLineShape(object) && (
                        <label className="drawing-checkbox">
                          <input
                            type="checkbox"
                            aria-label="No shape fill"
                            checked={object.fill === "none"}
                            onChange={(e) =>
                              updateObject(object.id, (o) => {
                                if (o.type === "shape")
                                  o.fill = e.target.checked
                                    ? "none"
                                    : "#dcf2eb";
                              })
                            }
                          />
                          No fill (transparent)
                        </label>
                      )}
                      <Field label="Stroke width">
                        <input
                          type="number"
                          aria-label="Shape stroke width"
                          min="0"
                          max="20"
                          value={object.strokeWidth}
                          onChange={(e) =>
                            updateObject(object.id, (o) => {
                              if (o.type === "shape")
                                o.strokeWidth = Math.max(
                                  0,
                                  Math.min(20, Number(e.target.value)),
                                );
                            })
                          }
                        />
                      </Field>
                      <Field label="Line style">
                        <select
                          aria-label="Shape line style"
                          value={object.strokeStyle ?? "solid"}
                          onChange={(e) =>
                            updateObject(object.id, (o) => {
                              if (o.type === "shape")
                                o.strokeStyle = e.target
                                  .value as ShapeObject["strokeStyle"];
                            })
                          }
                        >
                          <option value="solid">Solid</option>
                          <option value="dashed">Dashed</option>
                          <option value="dotted">Dotted</option>
                        </select>
                      </Field>
                      {isLineShape(object) && (
                        <>
                          <Field label="Arrowheads">
                            <select
                              aria-label="Arrowheads"
                              value={`${object.startArrow ? "1" : "0"}${(object.endArrow ?? object.shape === "arrow") ? "1" : "0"}`}
                              onChange={(e) =>
                                updateObject(object.id, (o) => {
                                  if (o.type === "shape") {
                                    o.startArrow = e.target.value[0] === "1";
                                    o.endArrow = e.target.value[1] === "1";
                                  }
                                })
                              }
                            >
                              <option value="00">None</option>
                              <option value="10">Start</option>
                              <option value="01">End</option>
                              <option value="11">Both</option>
                            </select>
                          </Field>
                          <p className="field-hint">
                            Drag either endpoint to edit the line. Hold Shift
                            for 45° angles.
                            {object.groupId
                              ? " Ungroup to edit endpoints."
                              : ""}
                          </p>
                          {(["start", "end"] as const).map((endpoint) => (
                            <div className="field-row" key={endpoint}>
                              {(["x", "y"] as const).map((axis) => (
                                <Field
                                  label={`${endpoint === "start" ? "Start" : "End"} ${axis.toUpperCase()}`}
                                  key={axis}
                                >
                                  <input
                                    aria-label={`Line ${endpoint} ${axis}`}
                                    type="number"
                                    disabled={
                                      !!object.groupId ||
                                      isObjectLocked(object, slide.objects)
                                    }
                                    value={numeric(
                                      lineWorldEndpoints(object)[endpoint][
                                        axis
                                      ],
                                    )}
                                    onChange={(e) =>
                                      updateObject(
                                        object.id,
                                        (o) => {
                                          if (isLineShape(o)) {
                                            const p =
                                              lineWorldEndpoints(o)[endpoint];
                                            p[axis] = Math.max(
                                              -1_000_000,
                                              Math.min(
                                                1_000_000,
                                                Number(e.target.value),
                                              ),
                                            );
                                            Object.assign(
                                              o,
                                              moveLineEndpoint(o, endpoint, p),
                                            );
                                          }
                                        },
                                        `${endpoint}-${axis}`,
                                      )
                                    }
                                  />
                                </Field>
                              ))}
                            </div>
                          ))}
                        </>
                      )}
                    </div>
                  )}
                  {object.type === "figure" && (
                    <div className="inspector-section">
                      <div className="section-label">
                        {currentChart ? "CHART" : currentDiagram ? "DIAGRAM" : "FIGURE"}
                      </div>
                      <FigureExportNotice
                        asset={deck.assets.find(
                          (asset) => asset.id === object.assetId,
                        )}
                      />
                      {currentChart && (
                        <button
                          type="button"
                          className="button light figure-replace"
                          disabled={!!busy || isObjectLocked(object, slide.objects)}
                          onClick={() => openFigureEditor("chart", object)}
                        >
                          <ChartNoAxesCombined size={15} /> Edit chart data
                        </button>
                      )}
                      {currentDiagram && (
                        <button
                          type="button"
                          className="button light figure-replace"
                          disabled={!!busy || isObjectLocked(object, slide.objects)}
                          onClick={() => openFigureEditor("diagram", object)}
                        >
                          <Workflow size={15} /> Edit diagram
                        </button>
                      )}
                      <button
                        className="button light figure-replace"
                        disabled={
                          !!busy || isObjectLocked(object, slide.objects)
                        }
                        onClick={() => {
                          replaceFigureTarget.current = {
                            session: documentSession.current,
                            deckId: deck.id,
                            slideId: slide.id,
                            objectId: object.id,
                          };
                          replaceFigureInput.current?.click();
                        }}
                      >
                        <ImagePlus size={15} /> Replace figure
                      </button>
                      <FigureTools
                        object={object}
                        asset={deck.assets.find((a) => a.id === object.assetId)}
                        disabled={
                          isObjectLocked(object, slide.objects) ||
                          !!object.groupId
                        }
                        onCropChange={(crop) =>
                          updateObject(object.id, (o) => {
                            if (o.type === "figure") {
                              if (crop) o.crop = crop;
                              else delete o.crop;
                            }
                          })
                        }
                        onCreateInset={(crop) => {
                          const inset = createFigureInset(
                            { ...object, crop },
                            deck.assets.find((a) => a.id === object.assetId)!,
                            deck.slideSize,
                          );
                          change((d) =>
                            d.slides
                              .find((s) => s.id === slide.id)!
                              .objects.push(inset),
                          );
                          setSelected([inset.id]);
                        }}
                      />
                      <Field label="Description">
                        <textarea
                          value={object.alt}
                          onChange={(e) =>
                            updateObject(
                              object.id,
                              (o) => {
                                if (o.type === "figure") o.alt = e.target.value;
                              },
                              "alt",
                            )
                          }
                        />
                      </Field>
                      <p className="field-hint">
                        Original asset is bundled with the deck.
                      </p>
                    </div>
                  )}
                  {object.type === "video" && (
                    <div className="inspector-section">
                      <div className="section-label">VIDEO</div>
                      <Field label="Description">
                        <textarea
                          aria-label="Video description"
                          value={object.alt}
                          onChange={(e) =>
                            updateObject(
                              object.id,
                              (o) => {
                                if (o.type === "video") o.alt = e.target.value;
                              },
                              "video-alt",
                            )
                          }
                        />
                      </Field>
                      {(["autoplay", "loop", "muted", "controls"] as const).map(
                        (property) => (
                          <label className="check-field" key={property}>
                            <input
                              type="checkbox"
                              checked={object[property]}
                              onChange={(e) =>
                                updateObject(object.id, (o) => {
                                  if (o.type === "video")
                                    o[property] = e.target.checked;
                                })
                              }
                            />
                            <span>
                              {
                                {
                                  autoplay: "Play when revealed",
                                  loop: "Loop video",
                                  muted: "Mute audio",
                                  controls: "Show playback controls",
                                }[property]
                              }
                            </span>
                          </label>
                        ),
                      )}
                      <p className="field-hint">
                        {deck.assets.find((a) => a.id === object.assetId)
                          ?.mime || "Embedded video"}
                        {" · "}
                        {(() => {
                          const asset = deck.assets.find(
                            (a) => a.id === object.assetId,
                          );
                          if (!asset) return "Missing asset";
                          const bytes = Math.floor(
                            ((asset.dataUrl.length -
                              asset.dataUrl.indexOf(",") -
                              1) *
                              3) /
                              4,
                          );
                          return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
                        })()}
                        <br />
                        Stored inside the deck. Videos play only in Present
                        mode. Codec support depends on your browser or Electron;
                        autoplay may require a click.
                      </p>
                    </div>
                  )}
                  <div className="inspector-section">
                    <div className="section-label">APPEARANCE STEPS</div>
                    <Field label="Reveal step (0 = visible at start)">
                      <input
                        aria-label="Object reveal step"
                        type="number"
                        min="0"
                        max="100"
                        step="1"
                        value={object.build?.step ?? 0}
                        onChange={(e) =>
                          updateObject(
                            object.id,
                            (o) => {
                              o.build = {
                                step: Math.max(
                                  0,
                                  Math.min(
                                    100,
                                    Math.round(Number(e.target.value)),
                                  ),
                                ),
                                effect: o.build?.effect ?? "appear",
                                durationMs: o.build?.durationMs ?? 300,
                              };
                            },
                            "build-step",
                          )
                        }
                      />
                    </Field>
                    <div className="field-row">
                      <Field label="Effect">
                        <select
                          aria-label="Object reveal effect"
                          value={object.build?.effect ?? "appear"}
                          onChange={(e) =>
                            updateObject(object.id, (o) => {
                              o.build = {
                                step: o.build?.step ?? 0,
                                effect: e.target.value as "appear" | "fade",
                                durationMs: o.build?.durationMs ?? 300,
                              };
                            })
                          }
                        >
                          <option value="appear">Appear</option>
                          <option value="fade">Fade in</option>
                        </select>
                      </Field>
                      <Field label="Duration (ms)">
                        <input
                          aria-label="Object reveal duration"
                          type="number"
                          min="100"
                          max="3000"
                          step="100"
                          disabled={object.build?.effect !== "fade"}
                          value={object.build?.durationMs ?? 300}
                          onChange={(e) =>
                            updateObject(
                              object.id,
                              (o) => {
                                o.build = {
                                  step: o.build?.step ?? 0,
                                  effect: o.build?.effect ?? "appear",
                                  durationMs: Math.max(
                                    100,
                                    Math.min(3000, Number(e.target.value)),
                                  ),
                                };
                              },
                              "build-duration",
                            )
                          }
                        />
                      </Field>
                    </div>
                    <p className="field-hint">
                      Present reveals each step with Next or an arrow key.
                      Objects with the same step appear together. Editor and SVG
                      exports show all steps. Enable animation steps in the PDF
                      export menu to export each step with the same slide
                      number.
                    </p>
                  </div>
                </div>
                <div
                  hidden={inspectorTab !== "arrange"}
                  data-inspector-section="arrange"
                >
                  {!poster && !multipleObjectsSelected && (
                    <div className="inspector-section">
                      <Field label="Motion link">
                        <input
                          maxLength={128}
                          placeholder="Same label on both slides"
                          value={typeof object.metadata.motionLink === "string" ? object.metadata.motionLink : ""}
                          disabled={isObjectLocked(object, slide.objects)}
                          onChange={(event) => {
                            const link = event.target.value;
                            updateObject(object.id, (item) => {
                              if (link) item.metadata.motionLink = link;
                              else delete item.metadata.motionLink;
                            }, `motion-link:${object.id}`);
                          }}
                        />
                      </Field>
                    </div>
                  )}
                  {activeGroup && groupLimits && (
                    <div className="inspector-section">
                      <div className="section-label">GROUP GEOMETRY</div>
                      <div className="field-row">
                        <Field label="Scale (%)">
                          <CommitNumberInput
                            resetKey={activeGroup.groupId}
                            syncKey={Math.max(activeGroup.bounds.width, activeGroup.bounds.height)}
                            aria-label="Scale group (%)"
                            value={100}
                            min={groupLimits.min * 100}
                            max={groupLimits.max * 100}
                            step={5}
                            onCommit={(percent) => commitGroupTransform((group) => scaleGroupSelection(group, percent / 100))}
                          />
                        </Field>
                        <Field label="Rotate by (°)">
                          <CommitNumberInput
                            resetKey={activeGroup.groupId}
                            syncKey={activeGroup.members[0].transform.rotation}
                            aria-label="Rotate group by (degrees)"
                            value={0}
                            min={-359}
                            max={359}
                            step={15}
                            onCommit={(degrees) => commitGroupTransform((group) => rotateGroupSelection(group, degrees))}
                          />
                        </Field>
                      </div>
                    </div>
                  )}
                  <div
                    className="inspector-section"
                    hidden={multipleObjectsSelected}
                  >
                    <div className="section-label">POSITION & SIZE</div>
                    {object.groupId && (
                      <p className="field-hint">
                        Position moves the whole group. Select the group on the
                        canvas to resize or rotate all members together.
                      </p>
                    )}
                    <div className="field-row">
                      {(["x", "y"] as const).map((k) => (
                        <Field key={k} label={k.toUpperCase()}>
                          <input
                            aria-label={`Object ${k}`}
                            type="number"
                            disabled={isObjectLocked(object, slide.objects)}
                            value={numeric(object.transform[k])}
                            onChange={(e) =>
                              updatePosition(k, Number(e.target.value))
                            }
                          />
                        </Field>
                      ))}
                    </div>
                    <div className="field-row">
                      {(["width", "height"] as const).map((k) => (
                        <Field key={k} label={k === "width" ? "W" : "H"}>
                          {object.type === "text" ? (
                            <CommitNumberInput
                              resetKey={object.id}
                              syncKey={object.transform[k]}
                              aria-label={`Object ${k}`}
                              min={1}
                              max={1_000_000}
                              disabled={
                                object.autoFit === "content" ||
                                !!object.groupId ||
                                isObjectLocked(object, slide.objects)
                              }
                              value={numeric(
                                metrics[object.id]?.[k] ?? object.transform[k],
                              )}
                              onCommit={(value) =>
                                updateObject(
                                  object.id,
                                  (o) => {
                                    o.transform[k] = value;
                                  },
                                  k,
                                )
                              }
                            />
                          ) : (
                            <input
                              aria-label={`Object ${k}`}
                              type="number"
                              min={isLineShape(object) ? 0.01 : 1}
                              step={isLineShape(object) ? 0.01 : 1}
                              disabled={
                                object.type === "equation" ||
                                !!object.groupId ||
                                isObjectLocked(object, slide.objects)
                              }
                              value={
                                isLineShape(object)
                                  ? Number(object.transform[k].toFixed(4))
                                  : numeric(
                                      object.type === "equation"
                                        ? (metrics[object.id]?.[k] ??
                                            object.transform[k])
                                        : object.transform[k],
                                    )
                              }
                              onChange={(e) =>
                                updateObject(
                                  object.id,
                                  (o) => {
                                    o.transform[k] = Math.max(
                                      isLineShape(o) ? 0.01 : 1,
                                      Number(e.target.value),
                                    );
                                  },
                                  k,
                                )
                              }
                            />
                          )}
                        </Field>
                      ))}
                    </div>
                    <div className="field-row">
                      <Field label="Rotation">
                        <input
                          aria-label="Object rotation"
                          type="number"
                          disabled={
                            !!object.groupId ||
                            isObjectLocked(object, slide.objects)
                          }
                          value={object.transform.rotation}
                          onChange={(e) =>
                            updateObject(
                              object.id,
                              (o) => {
                                o.transform.rotation = Number(e.target.value);
                              },
                              "rotation",
                            )
                          }
                        />
                      </Field>
                      <Field label="Opacity">
                        <input
                          aria-label="Object opacity"
                          type="number"
                          min="0"
                          max="100"
                          value={numeric(object.opacity * 100)}
                          onChange={(e) =>
                            updateObject(
                              object.id,
                              (o) => {
                                o.opacity =
                                  Math.max(
                                    0,
                                    Math.min(100, Number(e.target.value)),
                                  ) / 100;
                              },
                              "opacity",
                            )
                          }
                        />
                      </Field>
                    </div>
                  </div>
                  <div className="inspector-section">
                    <div className="section-label">ARRANGE</div>
                    {selectionLayoutUnits(slide.objects, selected, metrics)
                      .length < 3 && (
                      <p className="field-hint">
                        Select at least 3 unlocked objects or groups to
                        distribute them.
                      </p>
                    )}
                    <div className="arrange-buttons">
                      <button
                        disabled={
                          selectionLayoutUnits(slide.objects, selected, metrics)
                            .length < 3
                        }
                        onClick={() => distribute("x")}
                      >
                        Equal horizontal gaps
                      </button>
                      <button
                        disabled={
                          selectionLayoutUnits(slide.objects, selected, metrics)
                            .length < 3
                        }
                        onClick={() => distribute("y")}
                      >
                        Equal vertical gaps
                      </button>
                    </div>
                    <div className="arrange-buttons">
                      <button
                        onClick={groupSelection}
                        disabled={
                          editableSelection(slide.objects, selected).length < 2
                        }
                      >
                        <Group size={14} /> Group
                      </button>
                      <button
                        onClick={ungroupSelection}
                        disabled={
                          !slide.objects.some(
                            (o) =>
                              selected.includes(o.id) &&
                              o.groupId &&
                              !isObjectLocked(o, slide.objects),
                          )
                        }
                      >
                        <Ungroup size={14} /> Ungroup
                      </button>
                    </div>
                    <div className="arrange-buttons">
                      <button onClick={() => layer(false)}>
                        <Layers size={14} /> Send back
                      </button>
                      <button onClick={() => layer(true)}>
                        <Layers size={14} /> Bring front
                      </button>
                    </div>
                    <div className="object-actions">
                      <button onClick={duplicateObjects}>
                        <Copy size={14} /> Duplicate
                      </button>
                      <button
                        className="danger"
                        disabled={
                          !editableSelection(slide.objects, selected).length
                        }
                        onClick={deleteObjects}
                      >
                        <Trash2 size={14} /> Delete
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
            {!object && inspectorTab !== "document" && (
              <>
                <div className="inspector-empty">
                  <MousePointer2 size={27} />
                  <h2>
                    {slide.objects.length === 0
                      ? "Start this slide"
                      : "Select an object"}
                  </h2>
                  <p>
                    {slide.objects.length === 0
                      ? "Add your first idea. You can edit text directly on the slide and adjust its style here."
                      : "Click an object on the slide to edit it here. Shift-click to select more; use Tab on the canvas to move between objects."}
                  </p>
                  {slide.objects.length === 0 && (
                    <div className="empty-slide-actions">
                      <button
                        className="button"
                        disabled={!!busy || hasEditorDialog}
                        onClick={() => void insert("text")}
                      >
                        <Type size={16} /> Add text
                      </button>
                      <button
                        className="button"
                        disabled={!!busy || hasEditorDialog}
                        onClick={() => executeShortcut("insertEquation")}
                      >
                        <Sigma size={16} /> Add equation
                      </button>
                      <button
                        className="button"
                        disabled={!!busy || hasEditorDialog}
                        onClick={() => imageInput.current?.click()}
                      >
                        <ImagePlus size={16} /> Add figure
                      </button>
                    </div>
                  )}
                </div>

                <div className="inspector-section">
                  <button
                    className="button document-settings-button"
                    onClick={() => setInspectorTab("document")}
                  >
                    {poster
                      ? "Edit poster and document"
                      : "Edit slide and document"}
                  </button>
                </div>
              </>
            )}
            <div
              hidden={inspectorTab !== "document"}
              data-inspector-section="document"
            >
              <div className="inspector-section">
                <div className="section-label">
                  {poster ? "POSTER" : "SLIDE"}
                </div>
                {poster && (
                  <p className="field-hint">
                    {posterDimensionsLabel(deck)} · PDF exports at this physical
                    size.
                  </p>
                )}
                <Field label={poster ? "Poster page title" : "Slide title"}>
                  <input
                    value={slide.title}
                    onChange={(e) =>
                      change((d) => {
                        d.slides.find((s) => s.id === slide.id)!.title =
                          e.target.value;
                      }, "slidetitle")
                    }
                  />
                </Field>
                <Field label="Background">
                  <div className="color-field">
                    <input
                      aria-label={
                        poster ? "Poster background" : "Slide background"
                      }
                      type="color"
                      disabled={!!slide.masterSlideId}
                      value={slide.background}
                      onChange={(e) =>
                        change((d) => {
                          d.slides.find((s) => s.id === slide.id)!.background =
                            e.target.value;
                        })
                      }
                    />
                    <span>{slide.background.toUpperCase()}</span>
                  </div>
                </Field>
              </div>
              {!poster && (
                <div className="inspector-section">
                  <div className="section-label">TRANSITION</div>
                  <Field label="Slide transition">
                    <select
                      value={slide.transition?.effect ?? "none"}
                      onChange={(event) => {
                        const effect = event.target.value;
                        updateSlideTransition(
                          effect === "fade" || effect === "push" || effect === "morph"
                            ? {
                                effect,
                                durationMs: slide.transition?.durationMs ?? 400,
                                direction: slide.transition?.direction ?? "left",
                              }
                            : undefined,
                        );
                      }}
                    >
                      <option value="none">None</option>
                      <option value="fade">Fade</option>
                      <option value="push">Push</option>
                      <option value="morph">Object motion</option>
                    </select>
                  </Field>
                  {slide.transition && (
                    <Field label="Transition duration (ms)">
                      <CommitNumberInput
                        resetKey={slide.id}
                        value={slide.transition.durationMs}
                        min={MIN_SLIDE_TRANSITION_DURATION_MS}
                        max={MAX_SLIDE_TRANSITION_DURATION_MS}
                        step={50}
                        onCommit={(durationMs) => {
                          if (slide.transition)
                            updateSlideTransition({
                              ...slide.transition,
                              durationMs: Math.round(durationMs),
                            });
                        }}
                      />
                    </Field>
                  )}
                  {slide.transition?.effect === "push" && (
                    <Field label="Push direction">
                      <select
                        value={slide.transition.direction}
                        onChange={(event) => {
                          if (slide.transition)
                            updateSlideTransition({
                              ...slide.transition,
                              direction: event.target.value as SlideTransition["direction"],
                            });
                        }}
                      >
                        <option value="left">Left</option>
                        <option value="right">Right</option>
                        <option value="up">Up</option>
                        <option value="down">Down</option>
                      </select>
                    </Field>
                  )}
                </div>
              )}
              {!poster && (
                <div className="inspector-section">
                  <div className="section-label">SLIDE USE</div>
                  <Field label="Slide use">
                    <select value={slide.audienceUse ?? "main"} onChange={(event) => {
                      const use = event.target.value;
                      change((next) => {
                        const item = next.slides.find((candidate) => candidate.id === slide.id)!;
                        if (use === "backup" || use === "handout") item.audienceUse = use;
                        else delete item.audienceUse;
                      });
                    }}>
                      <option value="main">Main</option>
                      <option value="backup">Backup</option>
                      <option value="handout">Handout only</option>
                    </select>
                  </Field>
                </div>
              )}
              {!poster && (
                <SlideMasterControls deck={deck} slide={slide} onChange={(master) => {
                  try {
                    change((next) => setSlideMaster(next, slide.id, master));
                  } catch (error) {
                    notify((error as Error).message);
                  }
                }} />
              )}
              <div className="inspector-section">
                <div className="section-label">DECK TYPOGRAPHY</div>
                <Field label="Default text font">
                  <select
                    aria-label="Default text font"
                    value={deck.theme.fontFamily}
                    onChange={(event) =>
                      change((next) => {
                        next.theme.fontFamily = event.target.value;
                      })
                    }
                  >
                    <option value="Inter">Inter</option>
                    <option value="Nanum Gothic">Nanum Gothic</option>
                    {!["Inter", "Nanum Gothic"].includes(
                      deck.theme.fontFamily,
                    ) && (
                      <option value={deck.theme.fontFamily}>
                        {deck.theme.fontFamily} (existing font)
                      </option>
                    )}
                  </select>
                </Field>
                <p className="field-hint">
                  Applies to new text and objects using the deck default. Math
                  fonts keep their own settings.
                </p>
                <button
                  className="text-button"
                  disabled={
                    !slide.objects.some(
                      (candidate) =>
                        candidate.type === "text" &&
                        selected.includes(candidate.id) &&
                        !isObjectLocked(candidate, slide.objects),
                    )
                  }
                  onClick={() =>
                    change((next) => {
                      const destination = next.slides.find(
                        (candidate) => candidate.id === slide.id,
                      )!;
                      for (const candidate of destination.objects)
                        if (
                          candidate.type === "text" &&
                          selected.includes(candidate.id) &&
                          !isObjectLocked(candidate, destination.objects)
                        )
                          useDeckTextFont(candidate, next);
                    })
                  }
                >
                  Use deck text font for selected text
                </button>
                <Field label="Default math font">
                  <select
                    aria-label="Default math font"
                    value={deck.theme.equation.fontSetId}
                    onChange={(e) =>
                      change((d) => {
                        d.theme.equation.fontSetId = e.target
                          .value as NonNullable<
                          EquationObject["style"]["fontSetId"]
                        >;
                      })
                    }
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <p className="field-hint">
                  Applies to equations using deck typography.
                </p>
                <Field label="Inline math font">
                  <select
                    aria-label="Inline math font"
                    value={inlineMathFont(deck)}
                    onChange={(e) =>
                      change((d) => {
                        d.theme.inlineMathFontSetId = e.target
                          .value as NonNullable<
                          Deck["theme"]["inlineMathFontSetId"]
                        >;
                      })
                    }
                  >
                    {FONT_OPTIONS.map((font) => (
                      <option key={font.id} value={font.id}>
                        {font.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <p className="field-hint">
                  Latin Modern uses the traditional LaTeX math style in text
                  boxes.
                </p>
              </div>
              <div className="inspector-section">
                <div className="section-label">PAGE NUMBERS</div>
                <label className="check-field">
                  <input
                    type="checkbox"
                    checked={pageNumbers.enabled}
                    onChange={(e) =>
                      change((d) => {
                        d.pageNumbers = {
                          ...pageNumbers,
                          enabled: e.target.checked,
                        };
                      })
                    }
                  />
                  <span>Show page numbers</span>
                </label>
                <div className="field-row">
                  <Field label="Position">
                    <select
                      aria-label="Page number position"
                      disabled={!pageNumbers.enabled}
                      value={pageNumbers.position}
                      onChange={(e) =>
                        change((d) => {
                          d.pageNumbers = {
                            ...pageNumbers,
                            position: e.target
                              .value as typeof pageNumbers.position,
                          };
                        })
                      }
                    >
                      <option value="bottom-left">Bottom left</option>
                      <option value="bottom-center">Bottom center</option>
                      <option value="bottom-right">Bottom right</option>
                    </select>
                  </Field>
                  <Field label="Format">
                    <select
                      aria-label="Page number format"
                      disabled={!pageNumbers.enabled}
                      value={pageNumbers.format}
                      onChange={(e) =>
                        change((d) => {
                          d.pageNumbers = {
                            ...pageNumbers,
                            format: e.target.value as typeof pageNumbers.format,
                          };
                        })
                      }
                    >
                      <option value="number">1</option>
                      <option value="number-total">Number / last page</option>
                    </select>
                  </Field>
                </div>
                <Field label="Start numbering at">
                  <input
                    aria-label="Page number starting value"
                    type="number"
                    min="0"
                    max="10000"
                    step="1"
                    disabled={!pageNumbers.enabled}
                    value={pageNumbers.startAt}
                    onChange={(e) =>
                      change((d) => {
                        d.pageNumbers = {
                          ...pageNumbers,
                          startAt: Math.max(
                            0,
                            Math.min(10000, Math.round(Number(e.target.value))),
                          ),
                        };
                      }, "page-start")
                    }
                  />
                </Field>
                <Field label="First numbered slide">
                  <select
                    aria-label="First numbered slide"
                    disabled={!pageNumbers.enabled}
                    value={pageNumbers.firstSlide ?? "legacy"}
                    onChange={(event) =>
                      change((d) => {
                        const settings = { ...pageNumbers };
                        if (event.target.value === "legacy")
                          delete settings.firstSlide;
                        else settings.firstSlide = Number(event.target.value);
                        d.pageNumbers = settings;
                      })
                    }
                  >
                    <option value="legacy">Existing numbering behavior</option>
                    {deck.slides.map((s, index) => (
                      <option key={s.id} value={index + 1}>
                        {index + 1} · {s.title}
                      </option>
                    ))}
                    {!!pageNumbers.firstSlide &&
                      pageNumbers.firstSlide > deck.slides.length && (
                        <option value={pageNumbers.firstSlide}>
                          Slide {pageNumbers.firstSlide} · beyond current deck
                        </option>
                      )}
                  </select>
                </Field>
                <label className="check-field">
                  <input
                    type="checkbox"
                    disabled={
                      !pageNumbers.enabled ||
                      pageNumbers.firstSlide !== undefined
                    }
                    checked={
                      pageNumbers.firstSlide === undefined &&
                      pageNumbers.hideFirst
                    }
                    onChange={(e) =>
                      change((d) => {
                        d.pageNumbers = {
                          ...pageNumbers,
                          hideFirst: e.target.checked,
                        };
                      })
                    }
                  />
                  <span>Hide number on the first slide</span>
                </label>
                <div className="field-row">
                  <Field label="Size">
                    <input
                      aria-label="Page number size"
                      type="number"
                      min="4"
                      max="200"
                      disabled={!pageNumbers.enabled}
                      value={pageNumbers.fontSize}
                      onChange={(e) =>
                        change((d) => {
                          d.pageNumbers = {
                            ...pageNumbers,
                            fontSize: Math.max(
                              4,
                              Math.min(200, Number(e.target.value)),
                            ),
                          };
                        }, "page-size")
                      }
                    />
                  </Field>
                  <Field label="Color">
                    <input
                      aria-label="Page number color"
                      type="color"
                      disabled={!pageNumbers.enabled}
                      value={pageNumbers.color}
                      onChange={(e) =>
                        change((d) => {
                          d.pageNumbers = {
                            ...pageNumbers,
                            color: e.target.value,
                          };
                        })
                      }
                    />
                  </Field>
                </div>
                <p className="field-hint">
                  Applies to every slide and static exports. Hiding the first
                  number keeps the remaining numbering unchanged.
                </p>
              </div>
            </div>
          </div>
        </aside>
      </div>
      <input
        hidden
        ref={openInput}
        type="file"
        accept=".scislide,.pptx"
        onChange={(e) => {
          if (e.target.files?.[0]) void open(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={imageInput}
        type="file"
        aria-label="Insert figure file"
        accept={FIGURE_FILE_TYPES}
        onChange={(e) => {
          if (e.target.files?.[0]) void addFigure(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={replaceFigureInput}
        type="file"
        aria-label="Replace figure file"
        accept={FIGURE_FILE_TYPES}
        onChange={(e) => {
          if (e.target.files?.[0]) void replaceFigure(e.target.files[0]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        ref={videoInput}
        type="file"
        aria-label="Insert video file"
        accept="video/mp4,video/webm,.mp4,.webm"
        onChange={(e) => {
          if (e.target.files?.[0]) void addVideo(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {(toast || busy) && (
        <div className={`toast ${busy ? "busy" : ""}`} role="status">
          {busy ? <span className="spinner" /> : <Check size={17} />}{" "}
          {busy || toast}
        </div>
      )}
      {showHelp && (
        <KeyboardShortcutsDialog
          platform={keyboardPlatform}
          onClose={() => setShowHelp(false)}
        />
      )}
      {equationEditorOpen && activeEquation && (
        <EquationEditorDialog
          key={activeEquation.id}
          sourceRef={sourceRef}
          source={draft.latex}
          renderer={draft.renderer}
          preamble={draft.preamble}
          onSourceChange={(latex, preamble) =>
            setDraft({
              ...draftRef.current,
              latex,
              ...(preamble === undefined ? {} : { preamble }),
            })
          }
          platform={keyboardPlatform}
          canApply={
            !draftBusy &&
            !compileBusy &&
            !draftError &&
            !!draft.latex.trim() &&
            !isObjectLocked(activeEquation, slide.objects)
          }
          applying={equationApplying}
          suspended={showMathLibrary}
          onApply={() => void applyEquation()}
          onCompile={() => void compileEquation()}
          onClose={closeEquationEditor}
        >
          <div className="inspector-section">
            <Field label="Equation renderer">
              <select
                aria-label="Equation renderer"
                value={draft.renderer}
                onChange={(e) => {
                  const renderer = e.target.value as EquationDraft["renderer"];
                  try {
                    const converted =
                      renderer === "local-latex" && draft.renderer === "mathjax"
                        ? moveLeadingPackagesToPreamble(
                            draft.latex,
                            draft.preamble,
                          )
                        : {
                            source: draft.latex,
                            preamble: draft.preamble,
                          };
                    assertEquationDocumentLimits(
                      converted.source,
                      renderer === "local-latex"
                        ? converted.preamble
                        : undefined,
                    );
                    setDraft({
                      ...draft,
                      renderer,
                      latex: converted.source,
                      preamble: converted.preamble,
                    });
                  } catch (error) {
                    notify((error as Error).message);
                  }
                }}
              >
                <option value="mathjax">MathJax · Live preview</option>
                <option value="local-latex">
                  Local LaTeX · Installed packages
                </option>
              </select>
            </Field>
            <div className="section-label">
              LATEX SOURCE{" "}
              <span>
                {draft.renderer === "mathjax"
                  ? "Live preview"
                  : "Local compile"}
              </span>
            </div>
            <textarea
              ref={sourceRef}
              className="latex-input"
              aria-label="LaTeX source"
              value={draft.latex}
              spellCheck={false}
              maxLength={MAX_EQUATION_SOURCE_CHARACTERS}
              onChange={(e) => setDraft({ ...draft, latex: e.target.value })}
            />
            <button
              className="math-library-button"
              onClick={() => setShowMathLibrary(true)}
              hidden={draft.renderer === "local-latex"}
            >
              <span>
                <Check size={12} /> AMS fonts & symbols
              </span>
              <span>
                Packages & examples <ChevronRight size={12} />
              </span>
            </button>
            {draft.renderer === "local-latex" && (
              <div className="local-tex-panel">
                <Field label="TeX engine">
                  <select
                    aria-label="TeX engine"
                    value={draft.engine}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        engine: e.target.value as EquationDraft["engine"],
                      })
                    }
                  >
                    <option value="latex">LaTeX · Classic math fonts</option>
                    <option value="xelatex">
                      XeLaTeX · OpenType math fonts
                    </option>
                  </select>
                </Field>
                <div className="section-label">
                  PREAMBLE <span>Packages & fonts</span>
                </div>
                <textarea
                  className="latex-input preamble-input"
                  aria-label="LaTeX preamble"
                  value={draft.preamble}
                  spellCheck={false}
                  maxLength={MAX_LOCAL_PREAMBLE_CHARACTERS}
                  onChange={(e) =>
                    setDraft({ ...draft, preamble: e.target.value })
                  }
                />
                <p className="field-hint">
                  패키지·매크로·글꼴 설정은 여기에 입력하세요. XeLaTeX에서는
                  unicode-math와 setmathfont를 사용할 수 있습니다.
                </p>
                {desktop ? (
                  <p
                    className={`tex-status ${texCapabilities?.available ? "ready" : ""}`}
                    aria-label="Local LaTeX status"
                  >
                    {texDetectionError ||
                      (texCapabilities
                        ? texCapabilities.available
                          ? "Installed LaTeX is ready"
                          : texCapabilities.message ||
                            texCapabilities.sandbox.reason ||
                            "로컬 LaTeX을 사용할 수 없습니다."
                        : "Checking installed LaTeX…")}
                  </p>
                ) : (
                  <p className="field-hint">
                    저장된 결과는 웹에서도 볼 수 있습니다. 컴파일은 SciSlide
                    데스크톱 앱에서 사용할 수 있습니다.
                  </p>
                )}
                {desktop?.platform === "linux" && (
                  <div className="field-hint">
                    {texCapabilities?.paths?.[draft.engine] && (
                      <div style={{ overflowWrap: "anywhere" }}>
                        TeX: {texCapabilities.paths[draft.engine]}
                      </div>
                    )}
                    <button
                      className="text-button"
                      disabled={compileBusy}
                      onClick={() => void refreshTex()}
                    >
                      Check again
                    </button>
                    {desktop.chooseTexDirectory && (
                      <button
                        className="text-button"
                        disabled={compileBusy}
                        onClick={() => void refreshTex(true)}
                      >
                        Choose TeX folder…
                      </button>
                    )}
                  </div>
                )}
                <button
                  className="button compile-button"
                  title={
                    keyboardPlatform === "linux"
                      ? shortcutTitle("Compile with LaTeX", "compileEquation")
                      : "Compile with LaTeX"
                  }
                  disabled={!canCompileEquation}
                  onClick={() => void compileEquation()}
                >
                  <Sigma size={14} />
                  {compileBusy ? "Compiling…" : "Compile with LaTeX"}
                </button>
                {compileBusy && (
                  <button
                    className="text-button"
                    onClick={() => {
                      const id = compileJob.current;
                      compileJob.current = null;
                      setCompileBusy(false);
                      if (id) void desktop?.cancelCompile(id);
                    }}
                  >
                    Cancel compile
                  </button>
                )}
                {!!draftTexRender?.warnings.length && (
                  <p className="field-hint">
                    {draftTexRender.warnings.join(" · ")}
                  </p>
                )}
              </div>
            )}
            <div className="section-label">
              PREVIEW <span>Slide background</span>
            </div>
            <div
              className={`equation-preview ${draftError ? "error" : ""}`}
              aria-label="Equation preview"
              aria-busy={draftBusy || compileBusy}
              style={{
                backgroundColor: draftError ? undefined : slide.background,
              }}
            >
              {draftError ? (
                <span>{draftError}</span>
              ) : (
                <div dangerouslySetInnerHTML={{ __html: draftSvg }} />
              )}
              {draftBusy && <small>Rendering…</small>}
            </div>
            {draftFallbackCount > 0 && !draftBusy && (
              <p className="math-fallback-note">
                일부 기호는 STIX Two의 벡터 글자로 보완했습니다.
              </p>
            )}
          </div>
          <div className="inspector-section">
            <div className="section-label">TYPOGRAPHY</div>
            {draft.renderer === "mathjax" && (
              <>
                <Field label="Math font">
                  <select
                    aria-label="Math font"
                    value={draft.font}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        font: e.target.value as EquationDraft["font"],
                      })
                    }
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </Field>
                <p className="field-hint">
                  {FONT_OPTIONS.find((f) => f.id === draft.font)?.description}
                </p>
              </>
            )}
            <div className="field-row">
              <Field label="Size">
                <input
                  aria-label="Equation size"
                  type="number"
                  min="12"
                  max="180"
                  value={draft.size}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      size: Math.max(12, Math.min(180, Number(e.target.value))),
                    })
                  }
                />
              </Field>
              <Field label="Color">
                <div className="color-field">
                  <input
                    aria-label="Equation color"
                    type="color"
                    value={draft.color}
                    onChange={(e) =>
                      setDraft({ ...draft, color: e.target.value })
                    }
                  />
                  <span>{draft.color.toUpperCase()}</span>
                </div>
              </Field>
            </div>
            {draft.renderer === "local-latex" && (
              <p className="field-hint">
                크기를 바꾸려면 Size → Compile → Apply 순서로 반영하세요.
              </p>
            )}
            <button
              className="text-button"
              disabled={draft.renderer === "local-latex"}
              onClick={() =>
                setDraft(
                  {
                    ...draft,
                    font: deck.theme.equation.fontSetId,
                    size: deck.theme.equation.fontSize,
                    color: deck.theme.equation.color,
                    inheritTypography: true,
                  },
                  true,
                )
              }
            >
              Reset to deck typography
            </button>
          </div>
        </EquationEditorDialog>
      )}
      {inlineEquationEdit && inlineEquationObject?.type === "text" && (
        <InlineEquationDialog
          initialLatex={inlineEquationEdit.range.latex}
          font={inlineMathFont(deck, inlineEquationObject)}
          fontSize={inlineEquationObject.fontSize}
          color={inlineEquationObject.color}
          platform={keyboardPlatform}
          editing={
            inlineEquationEdit.source.slice(
              inlineEquationEdit.range.start,
              inlineEquationEdit.range.end,
            ) ===
              inlineEquationEdit.range.opening +
                inlineEquationEdit.range.latex +
                inlineEquationEdit.range.closing &&
            !!inlineEquationEdit.range.latex.trim()
          }
          onApply={(latex) => closeInlineEquationEditor(latex)}
          onCancel={() => closeInlineEquationEditor()}
        />
      )}
      {saveChangesDialog}
      {recoveryHistoryDialog}
      {!!pptxImportWarnings.length && (
        <PptxImportReport
          warnings={pptxImportWarnings}
          onClose={() => setPptxImportWarnings([])}
        />
      )}
      {showEquationLibrary && (
        <EquationLibraryDialog
          onClose={() => setShowEquationLibrary(false)}
          onInsert={insertLibraryEquation}
          initialEquation={
            activeEquation
              ? {
                  latex: draft.latex,
                  style: {
                    fontSetId: draft.font,
                    fontSize: draft.size,
                    color: draft.color,
                  },
                  displayMode: activeEquation.displayMode,
                  description: activeEquation.description,
                  renderer: draft.renderer,
                  ...(draft.renderer === "local-latex"
                    ? {
                        localTex: {
                          engine: draft.engine,
                          preamble: draft.preamble,
                        },
                      }
                    : {}),
                }
              : undefined
          }
        />
      )}
      {showMathLibrary && (
        <MathSupportDialog
          font={draft.font as EquationFontId}
          onClose={closeMathLibrary}
          onUse={(source) => setDraft({ ...draft, latex: source })}
        />
      )}
      {showSlideTemplates && (
        <SlideTemplateDialog
          deck={deck}
          userLayouts={userLayouts}
          onChooseUserLayout={(id) => insertUserLayout(id)}
          onEditUserLayout={(id) => insertUserLayout(id, true)}
          onManageUserLayouts={openUserLayouts}
          onChoose={addTemplateSlide}
          onEditLayout={(id) => addTemplateSlide(id, true)}
          onClose={closeSlideTemplates}
        />
      )}
      {showUserLayouts && (
        <UserLayoutDialog
          deck={deck}
          slide={slide}
          entries={userLayouts}
          editingLayoutId={activeLayoutEdit?.layoutId}
          busy={layoutBusy}
          error={layoutError}
          onSave={(name, id) => void saveUserLayout(name, id)}
          onDelete={(id) => void removeUserLayout(id)}
          onEdit={(id) => insertUserLayout(id, true)}
          onClose={closeUserLayouts}
        />
      )}
      {figureEditor?.kind === "chart" && (
        <ChartDialog
          initial={figureEditor.initial}
          onApply={(chart) =>
            applyGeneratedFigure(renderChartSvg(chart), {
              name: chart.series && chart.series.length > 1 ? "Multi-series chart" : chart.kind === "line" ? "Line chart" : "Scatter chart",
              metadata: { scientificChart: chart },
            })
          }
          onClose={() => setFigureEditor(null)}
        />
      )}
      {figureEditor?.kind === "diagram" && (
        <DiagramDialog
          initial={figureEditor.initial}
          onApply={(diagram) =>
            applyGeneratedFigure(renderDiagramSvg(diagram), {
              name: `${diagram.kind[0].toUpperCase()}${diagram.kind.slice(1)} diagram`,
              metadata: { diagram },
            })
          }
          onClose={() => setFigureEditor(null)}
        />
      )}
      {pdfFigure && (
        <Suspense
          fallback={
            <div className="modal-backdrop">
              <div className="toast" role="status">
                Loading PDF importer…
              </div>
            </div>
          }
        >
          <PdfFigureDialog
            file={pdfFigure.file}
            onInsert={insertPdfFigure}
            onCancel={closePdfFigure}
            title={pdfFigure.objectId ? "Replace with a PDF page." : undefined}
            actionLabel={pdfFigure.objectId ? "Replace image" : undefined}
          />
        </Suspense>
      )}
      {showAiDraft && (
        <AIDraftDialog
          deck={deck}
          slide={slide}
          onApply={applyAiDraft}
          onClose={closeAiDraft}
        />
      )}
    </div>
  );
}
