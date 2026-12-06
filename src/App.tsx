import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  CSSProperties,
  RefObject,
} from "react";
import {
  Atom,
  ArrowDown,
  ArrowUp,
  Check,
  ChevronRight,
  Copy,
  ClipboardPaste,
  ImagePlus,
  History,
  Video,
  Layers,
  LockKeyhole,
  Maximize2,
  Plus,
  Presentation,
  Save,
  Settings2,
  Square,
  Trash2,
  Type,
  X,
  AlignLeft,
  AlignCenter,
  AlignRight,
  MousePointer2,
  Sigma,
  Group,
  Ungroup,
  ChartNoAxesCombined,
  Workflow,
} from "lucide-react";
import {
  createDemoDeck,
  newId,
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
} from "./lib/model";
import {
  buildDeckArchive,
  readDeckArchive,
  importFigure,
  importVideo,
  downloadBlob,
  loadRecovery,
} from "./lib/persistence";
import { renderEquation, FONT_OPTIONS } from "./lib/equations";
import { exportDeckPdf, exportSlideSvg } from "./lib/export";
import { exportDeckPptx } from "./lib/export-pptx";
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
import {
  EditorDialogs,
  type EditorDialogsProps,
  type FigureEditorState,
} from "./components/EditorDialogs";
import { readFigureChart } from "./lib/scientific-chart";
import { readFigureDiagram } from "./lib/diagram";
import { readFigureFeynmanDiagram } from "./lib/feynman-diagram-model";
import { createFigureInset } from "./lib/figure-editing";
import { createLibraryEquationObject } from "./lib/equation-library";
import type { EquationLibraryEntry } from "./lib/equation-library";
import { clearWorkspaceRecovery } from "./lib/workspace-recovery";
import type {
  EquationDraft,
  RecoveredEquationDraft,
  RecoveryContext,
  WorkspaceRecovery,
} from "./lib/workspace-recovery";
import {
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
} from "./lib/drawing";
import { rotateGroupSelection, scaleGroupSelection } from "./lib/group-transform";
import { CanvasStage } from "./components/CanvasStage";
import { isTextInput } from "./lib/editor-input";
import { EditorPresentation } from "./components/EditorPresentation";
import { DocumentInspector } from "./components/DocumentInspector";
import { Field } from "./components/Field";
import { CommitNumberInput } from "./components/CommitNumberInput";
import { InlineEquationDialog } from "./components/InlineEquationDialog";
import { inlineMathFont } from "./lib/inline-math";
import { effectiveTextFontFamily, inheritDeckTextFont } from "./lib/text-fonts";
import { EquationEditorDialog } from "./components/EquationEditorDialog";
import { EditorToolbar } from "./components/EditorToolbar";
import { IconButton } from "./components/IconButton";
import { SpeakerNotes } from "./components/SpeakerNotes";
import { InspectorTabs, type InspectorTab } from "./components/InspectorTabs";
import { PanelResizeHandle } from "./components/PanelResizeHandle";
import "./components/EditorChrome.css";
import {
  applyInlineEquationEdit,
  getInlineEquationEdit,
} from "./lib/inline-math-editing";
import { SlideList } from "./components/SlideList";
import { TextFormattingTools } from "./components/TextFormattingTools";
import { continueBulletLine, rebaseTextStyles } from "./lib/text-formatting";
import type { TextStyleRange } from "./lib/model";
import {
  captureUserSlideLayout,
  instantiateUserSlideLayout,
  listUserSlideLayouts,
  saveUserSlideLayout,
  deleteUserSlideLayout,
} from "./lib/user-layouts";
import type { UserSlideLayout } from "./lib/user-layouts";
import { ThemeChooser } from "./components/ThemeChooser";
import type { PptxImportWarning } from "./lib/import-pptx";
import {
  listDocumentRecoveries,
  loadDocumentRecovery,
  deleteDocumentRecovery,
} from "./lib/recovery-history";
import type { DocumentRecoverySummary } from "./lib/recovery-history";
import { getFigureExportWarnings } from "./lib/figure-export-compatibility";
import { FigureExportNotice } from "./components/FigureExportNotice";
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
import { aiAnchorFingerprint, type AIDraftApplication } from "./lib/ai-draft-anchor";
import type { EquationFontId } from "./lib/equations";
import { desktop, DEFAULT_LOCAL_PREAMBLE } from "./lib/desktop";
import type { DesktopCommand } from "./lib/desktop";
import { localTexInputFingerprint } from "./lib/equation-renderer";
import { useLocalTexCompiler } from "./hooks/useLocalTexCompiler";
import { useCanvasGestures } from "./hooks/useCanvasGestures";
import { useDocumentHistory } from "./hooks/useDocumentHistory";
import { usePresentationSession } from "./hooks/usePresentationSession";
import {
  activeEquationDrafts,
  useRecoverySync,
  type FileCheckpoint,
} from "./hooks/useRecoverySync";
import {
  assertEquationDocumentLimits,
  MAX_EQUATION_SOURCE_CHARACTERS,
  MAX_LOCAL_PREAMBLE_CHARACTERS,
  moveLeadingPackagesToPreamble,
} from "./lib/local-tex-draft";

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
type FigureEditorRequest = FigureImportTarget & FigureEditorState;

const clone = <T,>(v: T): T => structuredClone(v);
const numeric = (n: number) => Math.round(n * 10) / 10;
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
  const [showRecoveryHistory, setShowRecoveryHistory] = useState(false);
  const [historyEntries, setHistoryEntries] = useState<
    DocumentRecoverySummary[]
  >([]);
  const [historyUnavailable, setHistoryUnavailable] = useState(0);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState("");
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
  const [showEquationLibrary, setShowEquationLibrary] = useState(false);
  const [equationEditorId, setEquationEditorId] = useState<string | null>(null);
  const [equationApplying, setEquationApplying] = useState(false);
  const equationApplyingRef = useRef(false);
  const [pdfFigure, setPdfFigure] = useState<PdfFigureRequest | null>(null);
  const [pptxImportWarnings, setPptxImportWarnings] = useState<
    PptxImportWarning[]
  >([]);
  const closePdfFigure = useCallback(() => setPdfFigure(null), []);
  const pasteSequence = useRef({ deckId: "", slideId: "", count: 0 });
  const recoveredDrafts = useRef<RecoveredEquationDraft[]>([]);
  const [draftRevision, setDraftRevision] = useState(0);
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
  const [smartGuides, setSmartGuides] = useState(true);
  const [metrics, setMetrics] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [toast, setToast] = useState(""),
    [busy, setBusy] = useState("");
  const notify = useCallback((message: string) => setToast(message), []);
  const [exportMenu, setExportMenu] = useState(false),
    [showHelp, setShowHelp] = useState(false),
    [showSlideTemplates, setShowSlideTemplates] = useState(false),
    [showAiDraft, setShowAiDraft] = useState(false),
    [showMathLibrary, setShowMathLibrary] = useState(false),
    [zoom, setZoom] = useState(100),
    [grid, setGrid] = useState(false);
  const [pdfBuildSteps, setPdfBuildSteps] = useState(false);
  const [pdfHandout, setPdfHandout] = useState(false);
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
  const [documentFilename, setDocumentFilename] = useState("");
  const openingDesktopDocument = useRef(false);
  const pendingDesktopOpen = useRef(true);
  const [documentOpenRevision, setDocumentOpenRevision] = useState(0);
  const draftRef = useRef(draft);
  draftRef.current = draft;
  function restoreWorkspace(recovery: WorkspaceRecovery) {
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
  const {
    recoveryLoaded,
    recoveryWritable,
    recoveryStatus,
    setRecoveryStatus,
    historySaveError,
    setHistorySaveError,
    clearHistorySaveError,
    saveHistorySnapshot,
    saveWorkspaceSnapshot,
  } = useRecoverySync({
    workspaceId,
    deck,
    deckRef,
    documentSession,
    recoverySessionId,
    recoveredDrafts,
    draftRevision,
    lastFileSave,
    paused: showThemeChooser || showRecoveryHistory,
    recoveryContextFor,
    restoreWorkspace,
    notify,
  });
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
  const activeLayoutEdit = layoutEdit?.slideId === slide.id ? layoutEdit : null;
  const slideIndex = deck.slides.indexOf(slide),
    object = slide.objects.find((o) => o.id === selected[0]);
  const activeEquation = object?.type === "equation" ? object : undefined;
  const equationEditorOpen =
    !!activeEquation && equationEditorId === activeEquation.id;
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
  const activeSlideId = useRef(slide.id);
  activeSlideId.current = slide.id;
  const presentation = usePresentationSession({
    deck,
    deckRef,
    slide,
    slideIndex,
    documentSession,
    onSwitchSlide: switchSlide,
    onStartPlayback: preparePlayback,
    notify,
  });
  const { presenting, startPresent, closePopup: closePresentationPopup } = presentation;
  const currentChart = useMemo(
    () => object && readFigureChart(object),
    [object],
  );
  const currentDiagram = useMemo(
    () => object && readFigureDiagram(object),
    [object],
  );
  const currentFeynman = useMemo(
    () => object && readFigureFeynmanDiagram(object),
    [object],
  );
  const selectedObjects = slide.objects.filter((o) => selected.includes(o.id));
  const multipleObjectsSelected = selectedObjects.length > 1;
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
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 4200);
    return () => clearTimeout(timer);
  }, [toast]);
  const {
    commit,
    change,
    restore: restoreHistory,
    reset: resetHistory,
    availability: historyAvailability,
  } = useDocumentHistory({ deckRef, setDeck, notify });
  const {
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
  } = useCanvasGestures({
    deck,
    deckRef,
    slide,
    selected,
    setSelected,
    metrics,
    grid,
    smartGuides,
    keyboardPlatform,
    blocked: !!busy || hasEditorDialog,
    change,
    notify,
  });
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
    const focusedCard = document.activeElement?.closest<HTMLButtonElement>(
      ".slide-list [data-slide-id]",
    );
    const focusedId = focusedCard?.dataset.slideId;
    const focusedIndex = deckRef.current.slides.findIndex(
      (s) => s.id === focusedId,
    );
    const next = restoreHistory(direction);
    if (!next) return;
    const survivingId = next.slides.some((s) => s.id === focusedId)
      ? focusedId!
      : next.slides[
          Math.max(0, Math.min(next.slides.length - 1, focusedIndex - 1))
        ].id;
    if (!next.slides.some((s) => s.id === slide.id)) setSlideId(survivingId);
    if (focusedCard) setTimeout(() => focusSlideCard(survivingId), 0);
    setSelected([]);
  };
  const {
    draftTexRender,
    setDraftTexRender,
    compileBusy,
    texCapabilities,
    texDetectionError,
    refreshTex,
    canCompileEquation,
    compileLocalEquation,
    cancelCompile,
  } = useLocalTexCompiler({
    draft,
    draftRef,
    equation: activeEquation,
    documentSession,
    editable: Boolean(
      activeEquation?.visible &&
        selected.length === 1 &&
        !isObjectLocked(activeEquation, slide.objects) &&
        !busy,
    ),
    onStart: setEquationEditorId,
    onError: setDraftError,
    notify,
  });
  useEffect(() => {
    if (selected.length)
      setInspectorTab((tab) => (tab === "document" ? "style" : tab));
  }, [selected, deck.id, slide.id]);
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
    cancelCompile();
    setEquationEditorId(null);
    canvasRef.current?.focus({ preventScroll: true });
  };
  useEffect(() => {
    if (equationEditorId && equationEditorId !== activeEquation?.id)
      setEquationEditorId(null);
  }, [equationEditorId, activeEquation?.id]);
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
  const restoreEquationDraft = useEffectEvent(() => {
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
  });
  // Restore on selection or persisted equation changes. A fresh object copy
  // from an unrelated edit must not discard a newly compiled draft preview.
  useEffect(() => {
    restoreEquationDraft();
  }, [
    deck.id,
    slide.id,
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
  const equationDisplayMode = activeEquation?.displayMode;
  useEffect(() => {
    if (equationDisplayMode === undefined) return;
    let live = true;
    if (draft.renderer === "local-latex") {
      setDraftBusy(false);
      setDraftFallbackCount(0);
      const fingerprint = localTexInputFingerprint({
        source: draft.latex,
        engine: draft.engine,
        preamble: draft.preamble,
        displayMode: equationDisplayMode,
        fontSize: draft.size,
        color: draft.color,
      });
      if (draftTexRender?.inputFingerprint === fingerprint) {
        setDraftSvg(draftTexRender.svg);
        setDraftError("");
      } else {
        setDraftSvg("");
        setDraftError("Compile the equation, then select Apply equation.");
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
        equationDisplayMode,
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
  }, [draft, draftTexRender, activeEquation?.id, equationDisplayMode]);
  const compileEquation = () => {
    if (hasOtherEditorDialog || showThemeChooser || presenting) return;
    return compileLocalEquation();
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
                throw new Error("Compile the LaTeX equation first.");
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
      notify("Equation applied.");
      closeEquationEditor();
    } catch (e) {
      setDraftError((e as Error).message);
      notify((e as Error).message);
    } finally {
      equationApplyingRef.current = false;
      setEquationApplying(false);
    }
  };
  function preparePlayback() {
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
  }
  function switchSlide(id: string) {
    preparePlayback();
    presentation.resetForSlide(id);
    setSlideId(id);
    setSelected([]);
  }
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
      notify("Keep at least one slide in the presentation.");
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
  const openToolbarMediaPicker = (
    input: RefObject<HTMLInputElement | null>,
  ) => {
    finishTextEditing();
    cancelGesture();
    setDrawingTool(null);
    input.current?.click();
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
        activeSlideId.current !== currentSlideId ||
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
            : "Presentation saved.",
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
            : "Download started. Check your browser's downloads.",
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
          clearHistorySaveError();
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
        "Apply equation drafts before saving them to the file. To keep the drafts in local recovery, select Keep recovery and continue.",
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
    clearHistorySaveError();
    cancelCompile();
    finishTextEditing(false);
    cancelGesture();
    recoveredDrafts.current = structuredClone(equationDrafts);
    setDraftRevision((revision) => revision + 1);
    setEquationEditorId(null);
    setPdfFigure(null);
    setPptxImportWarnings([]);
    setMetrics({});
    setLayoutEdit(null);
    setZoom(100);
    resetHistory(next);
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
            clearHistorySaveError();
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
      notify("Presentation opened.");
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
        delete figure.metadata.feynmanDiagram;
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
    let request: FigureEditorRequest;
    switch (kind) {
      case "chart":
        request = { ...target, kind, initial: figure && readFigureChart(figure) };
        break;
      case "diagram":
        request = { ...target, kind, initial: figure && readFigureDiagram(figure) };
        break;
      case "feynman":
        request = {
          ...target,
          kind,
          initial: figure && readFigureFeynmanDiagram(figure),
        };
        break;
    }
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
      const handout = pdfHandout && !isPosterDeck(snapshot);
      const blob =
        kind === "pptx"
          ? await exportDeckPptx(snapshot)
          : kind === "pdf"
            ? await (pdfBuildSteps || handout
                ? exportDeckPdf(snapshot, {
                    ...(pdfBuildSteps && { includeBuildSteps: true }),
                    ...(handout && { handout: true }),
                  })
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
        if (result) notify(`${kind.toUpperCase()} file saved.`);
      } else {
        downloadBlob(blob, suggestedName);
        notify(`${kind.toUpperCase()} download started.`);
      }
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy("");
    }
  };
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
      ...historyAvailability(),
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
  useEffect(
    () =>
      desktop?.onOpenDocument?.(() => {
        pendingDesktopOpen.current = true;
        setDocumentOpenRevision((revision) => revision + 1);
      }),
    [],
  );
  const drainDesktopOpenRequests = useEffectEvent(async () => {
    while (await openDesktopDocument(true)) {
      /* Drain launch requests in order. */
    }
  });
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
    // Pull after subscription so early Finder/launch events survive editor hydration.
    void drainDesktopOpenRequests();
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
      closePresentationPopup();
    };
    document.addEventListener("visibilitychange", hidden);
    window.addEventListener("beforeunload", unload);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      window.removeEventListener("beforeunload", unload);
    };
  }, [
    closePresentationPopup,
    finishTextEditing,
    lastFileSave,
    recoveryWritable,
    saveHistorySnapshot,
    saveWorkspaceSnapshot,
    showRecoveryHistory,
    workspaceId,
  ]);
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
  const workspaceDialogs: Pick<
    EditorDialogsProps,
    "saveChanges" | "recoveryHistory"
  > = {
    saveChanges: saveChanges
      ? {
          title: deck.title || "Untitled presentation",
          allowRecovery: true,
          draftCount: equationDraftCount,
          onChoose: saveChanges.resolve,
        }
      : undefined,
    recoveryHistory: showRecoveryHistory
      ? {
          entries: historyEntries,
          unavailableCount: historyUnavailable,
          loading: historyLoading,
          busy: historyBusy,
          suspended: !!saveChanges,
          error: historyError,
          onClose: closeRecoveryHistory,
          onRestore: restoreHistoryDocument,
          onRemove: removeHistoryDocument,
        }
      : undefined,
  };
  const shortcutsDialog = showHelp
    ? { platform: keyboardPlatform, onClose: () => setShowHelp(false) }
    : undefined;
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
        presentation.onAction(playback.action, e.repeat);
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
        <EditorDialogs {...workspaceDialogs} />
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
        <EditorDialogs shortcuts={shortcutsDialog} />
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

  if (presenting)
    return (
      <EditorPresentation
        deck={deck}
        slide={slide}
        slideIndex={slideIndex}
        session={presentation}
        toast={toast}
      >
        <EditorDialogs {...workspaceDialogs} />
      </EditorPresentation>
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
      <EditorToolbar
        disabled={!!busy || hasEditorDialog}
        busy={!!busy}
        poster={poster}
        keyboardPlatform={keyboardPlatform}
        shortcutTitle={shortcutTitle}
        file={{
          open: () => void openDesktopDocument(),
          save: () => void save(),
          newDocument: newPresentation,
          openRecoveryHistory: () => void openRecoveryHistory(),
          openUserLayouts,
          openPresenterDisplay: () => startPresent(true),
          openAiDraft: () => setShowAiDraft(true),
          openKeyboardShortcuts: () => setShowHelp(true),
        }}
        edit={{
          ...historyAvailability(),
          canCopy: selected.length > 0,
          editableObjectCount: editableSelection(slide.objects, selected).length,
          canUngroup: slide.objects.some(
            (object) =>
              selected.includes(object.id) &&
              object.groupId &&
              !isObjectLocked(object, slide.objects),
          ),
          canDistribute:
            selectionLayoutUnits(slide.objects, selected, metrics).length >= 3,
          history,
          copyObjects: () => copyObjects(),
          cutObjects: () => copyObjects(true),
          paste: () => void pasteClipboard(),
          group: groupSelection,
          ungroup: ungroupSelection,
          distribute,
        }}
        insert={{
          addSlide,
          openSlideTemplates,
          text: () => void insert("text"),
          equation: () => executeShortcut("insertEquation"),
          openFigurePicker: () => openToolbarMediaPicker(imageInput),
          openVideoPicker: () => openToolbarMediaPicker(videoInput),
          openFigureEditor,
          openEquationLibrary: () => setShowEquationLibrary(true),
          placeholder: insertLayoutPlaceholder,
        }}
        drawing={{ tool: drawingTool, chooseTool: chooseDrawingTool }}
        view={{
          smartGuides,
          grid,
          objectListVisible,
          inspectorVisible,
          toggleSmartGuides: () => setSmartGuides(!smartGuides),
          toggleGrid: () => setGrid(!grid),
          toggleObjectList: () => executeShortcut("toggleObjectList"),
          toggleInspector: () => executeShortcut("toggleInspector"),
        }}
      />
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
          <CanvasStage
            viewportRef={canvasRef}
            poster={poster}
            grid={grid}
            zoom={zoom}
            dropDisabled={hasEditorDialog || !!busy}
            onImportFiles={(files, position) => {
              void importExternalFiles(files, {
                deckId: deckRef.current.id,
                session: documentSession.current,
                slideId: slide.id,
                position,
              });
            }}
            onWebImageDrop={() =>
              notify("Drag a local image file here. Web image URLs are not supported.")
            }
            scene={{
              deck,
              slide,
              slideIndex,
              selected,
              preview,
              drawing: !!drawingTool,
              draftShape,
              guides,
              metrics,
              onMetrics,
            }}
            groupBounds={textEditing ? undefined : groupBounds}
            textEdit={
              textEditing?.deckId === deck.id && textEditing.slideId === slide.id
                ? textEditing
                : undefined
            }
            textFieldRef={canvasTextRef}
            keyboardPlatform={keyboardPlatform}
            textSuspended={!!inlineEquationEdit}
            events={{
              onDrawStart: startDrawing,
              onPointer: (event, target) =>
                startGesture(event, target, { mode: "drag" }),
              onResize: (event, target, corner) =>
                startGesture(event, target, { mode: "resize", corner }),
              onRotate: startObjectRotation,
              onEndpoint: (event, target, endpoint) =>
                startGesture(event, target, { mode: "endpoint", endpoint }),
              onGroupResize: (event) => startGroupGesture(event, "group-scale"),
              onGroupRotate: (event) => startGroupGesture(event, "group-rotate"),
              onEdit: (target) => {
                if (target.type === "text") return beginTextEditing(target);
                if (target.type === "equation") return openEquationEditor(target);
                if (target.type === "figure") {
                  if (readFigureChart(target))
                    return openFigureEditor("chart", target);
                  if (readFigureDiagram(target))
                    return openFigureEditor("diagram", target);
                  if (readFigureFeynmanDiagram(target))
                    return openFigureEditor("feynman", target);
                }
                setSelected([target.id]);
                setInspectorVisible(true);
                setTimeout(() => {
                  document.getElementById("text-content")?.focus();
                }, 0);
              },
              onEditInlineEquation: (target, start, end) => {
                if (isObjectLocked(target, slide.objects)) return;
                beginTextEditing(target);
                showInlineEquationEditor(target, target.text, start, end, "canvas");
              },
              onTextEquation: editInlineEquationAtField,
              onTextChange: changeInlineText,
              onTextFinish: finishTextEditing,
              onBackground: () => setSelected([]),
            }}
          />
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
                                inheritDeckTextFont(candidate, deck);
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
                        {currentChart
                          ? "CHART"
                          : currentFeynman
                            ? "FEYNMAN DIAGRAM"
                            : currentDiagram
                              ? "DIAGRAM"
                              : "FIGURE"}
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
                      {currentFeynman && (
                        <button
                          type="button"
                          className="button light figure-replace"
                          disabled={!!busy || isObjectLocked(object, slide.objects)}
                          onClick={() => openFigureEditor("feynman", object)}
                        >
                          <Atom size={15} /> Edit Feynman diagram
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
            <DocumentInspector
              deck={deck}
              slide={slide}
              hidden={inspectorTab !== "document"}
              selected={selected}
              change={change}
              notify={notify}
            />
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
      <EditorDialogs shortcuts={shortcutsDialog} />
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
                  Add packages, macros, and font settings here. XeLaTeX supports
                  unicode-math and setmathfont.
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
                            "Local LaTeX is unavailable."
                        : "Checking installed LaTeX…")}
                  </p>
                ) : (
                  <p className="field-hint">
                    Saved renders are visible in the browser. Compile equations in
                    the SciSlide desktop app.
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
                    onClick={cancelCompile}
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
                Some symbols use STIX Two vector glyphs.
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
                To resize the equation, change Size, then select Compile and Apply.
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
      <EditorDialogs
        {...workspaceDialogs}
        importReport={
          pptxImportWarnings.length
            ? {
                warnings: pptxImportWarnings,
                onClose: () => setPptxImportWarnings([]),
              }
            : undefined
        }
        equationLibrary={
          showEquationLibrary
            ? {
                onClose: () => setShowEquationLibrary(false),
                onInsert: insertLibraryEquation,
                initialEquation: activeEquation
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
                      ...(draft.renderer === "local-latex" && {
                        localTex: { engine: draft.engine, preamble: draft.preamble },
                      }),
                    }
                  : undefined,
              }
            : undefined
        }
        mathLibrary={
          showMathLibrary
            ? {
                font: draft.font as EquationFontId,
                onClose: closeMathLibrary,
                onUse: (source) => setDraft({ ...draft, latex: source }),
              }
            : undefined
        }
        slideTemplates={
          showSlideTemplates
            ? {
                deck,
                userLayouts,
                onChooseUserLayout: (id) => insertUserLayout(id),
                onEditUserLayout: (id) => insertUserLayout(id, true),
                onManageUserLayouts: openUserLayouts,
                onChoose: addTemplateSlide,
                onEditLayout: (id) => addTemplateSlide(id, true),
                onClose: closeSlideTemplates,
              }
            : undefined
        }
        userLayouts={
          showUserLayouts
            ? {
                deck,
                slide,
                entries: userLayouts,
                editingLayoutId: activeLayoutEdit?.layoutId,
                busy: layoutBusy,
                error: layoutError,
                onSave: saveUserLayout,
                onDelete: removeUserLayout,
                onEdit: (id) => insertUserLayout(id, true),
                onClose: closeUserLayouts,
              }
            : undefined
        }
        figureEditor={
          figureEditor
            ? {
                editor: figureEditor,
                onApply: applyGeneratedFigure,
                onClose: () => setFigureEditor(null),
              }
            : undefined
        }
        pdfFigure={
          pdfFigure
            ? {
                file: pdfFigure.file,
                onInsert: insertPdfFigure,
                onCancel: closePdfFigure,
                title: pdfFigure.objectId ? "Replace with a PDF page." : undefined,
                actionLabel: pdfFigure.objectId ? "Replace image" : undefined,
              }
            : undefined
        }
        aiDraft={
          showAiDraft
            ? { deck, slide, onApply: applyAiDraft, onClose: closeAiDraft }
            : undefined
        }
      />
    </div>
  );
}
