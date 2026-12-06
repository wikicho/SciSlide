import { Component, lazy, Suspense, useLayoutEffect, useRef } from "react";
import type { ComponentProps, ReactNode } from "react";
import { renderDiagramSvg, type DiagramDefinition } from "../lib/diagram";
import type { FeynmanDiagramDefinition } from "../lib/feynman-diagram-model";
import type { FigureObject } from "../lib/model";
import { renderChartSvg, type ScientificChart } from "../lib/scientific-chart";
import { MathSupportDialog } from "./MathSupportDialog";
import { PptxImportReport } from "./PptxImportReport";
import { SaveChangesDialog } from "./SaveChangesDialog";
import { SlideTemplateDialog } from "./SlideTemplateDialog";
import { UserLayoutDialog } from "./UserLayoutDialog";

const AIDraftDialog = lazy(() =>
  import("./AIDraftDialog").then(({ AIDraftDialog }) => ({
    default: AIDraftDialog,
  })),
);
const ChartDialog = lazy(() =>
  import("./ChartDialog").then(({ ChartDialog }) => ({ default: ChartDialog })),
);
const DiagramDialog = lazy(() =>
  import("./DiagramDialog").then(({ DiagramDialog }) => ({
    default: DiagramDialog,
  })),
);
const EquationLibraryDialog = lazy(() =>
  import("./EquationLibraryDialog").then(({ EquationLibraryDialog }) => ({
    default: EquationLibraryDialog,
  })),
);
const FeynmanDiagramDialog = lazy(() =>
  import("./FeynmanDiagramDialog").then(({ FeynmanDiagramDialog }) => ({
    default: FeynmanDiagramDialog,
  })),
);
const KeyboardShortcutsDialog = lazy(() =>
  import("./KeyboardShortcutsDialog").then(({ KeyboardShortcutsDialog }) => ({
    default: KeyboardShortcutsDialog,
  })),
);
const PdfFigureDialog = lazy(() =>
  import("./PdfFigureDialog").then(({ PdfFigureDialog }) => ({
    default: PdfFigureDialog,
  })),
);
const RecoveryHistoryDialog = lazy(() =>
  import("./RecoveryHistoryDialog").then(({ RecoveryHistoryDialog }) => ({
    default: RecoveryHistoryDialog,
  })),
);

export type FigureEditorState =
  | { kind: "chart"; initial?: ScientificChart }
  | { kind: "diagram"; initial?: DiagramDefinition }
  | { kind: "feynman"; initial?: FeynmanDiagramDefinition };

interface FigureEditorProps {
  editor: FigureEditorState;
  onApply: (
    svg: string,
    figure: Pick<FigureObject, "name" | "metadata">,
  ) => Promise<void>;
  onClose: () => void;
}

export interface EditorDialogsProps {
  shortcuts?: ComponentProps<typeof KeyboardShortcutsDialog>;
  saveChanges?: ComponentProps<typeof SaveChangesDialog>;
  recoveryHistory?: ComponentProps<typeof RecoveryHistoryDialog>;
  importReport?: ComponentProps<typeof PptxImportReport>;
  equationLibrary?: ComponentProps<typeof EquationLibraryDialog>;
  mathLibrary?: ComponentProps<typeof MathSupportDialog>;
  slideTemplates?: ComponentProps<typeof SlideTemplateDialog>;
  userLayouts?: ComponentProps<typeof UserLayoutDialog>;
  figureEditor?: FigureEditorProps;
  pdfFigure?: ComponentProps<typeof PdfFigureDialog>;
  aiDraft?: ComponentProps<typeof AIDraftDialog>;
}

interface DialogStatusProps {
  name: string;
  onClose: () => void;
  suspended?: boolean;
}

function DialogStatus({
  name,
  onClose,
  suspended,
  failed = false,
}: DialogStatusProps & { failed?: boolean }) {
  const status = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (suspended) return;
    const node = status.current;
    const opener = document.activeElement;
    node?.focus({ preventScroll: true });
    return () => {
      if (
        opener instanceof HTMLElement &&
        opener.isConnected &&
        (document.activeElement === node ||
          document.activeElement === document.body)
      )
        opener.focus({ preventScroll: true });
    };
  }, [suspended]);
  return (
    <div
      className="modal-backdrop"
      inert={suspended}
      aria-hidden={suspended || undefined}
    >
      <div
        ref={status}
        className="toast"
        tabIndex={-1}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault();
            event.stopPropagation();
            if (!event.repeat) onClose();
          } else if (event.key === "Tab" && !failed) {
            event.preventDefault();
            event.stopPropagation();
          }
        }}
      >
        <span role={failed ? "alert" : "status"}>
          {failed ? `Could not load ${name}.` : `Loading ${name}…`}
        </span>
        {failed && (
          <button type="button" className="button light" onClick={onClose}>
            Close
          </button>
        )}
      </div>
    </div>
  );
}

class DialogLoadBoundary extends Component<
  DialogStatusProps & { children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { children, ...status } = this.props;
    return this.state.failed ? (
      <DialogStatus {...status} failed />
    ) : (
      <Suspense fallback={<DialogStatus {...status} />}>{children}</Suspense>
    );
  }
}

function FigureEditorDialog({ editor, onApply, onClose }: FigureEditorProps) {
  switch (editor.kind) {
    case "chart":
      return (
        <DialogLoadBoundary name="chart editor" onClose={onClose}>
          <ChartDialog
            initial={editor.initial}
            onApply={(chart) =>
              onApply(renderChartSvg(chart), {
                name:
                  chart.series && chart.series.length > 1
                    ? "Multi-series chart"
                    : chart.kind === "line"
                      ? "Line chart"
                      : "Scatter chart",
                metadata: { scientificChart: chart },
              })
            }
            onClose={onClose}
          />
        </DialogLoadBoundary>
      );
    case "diagram":
      return (
        <DialogLoadBoundary name="diagram editor" onClose={onClose}>
          <DiagramDialog
            initial={editor.initial}
            onApply={(diagram) =>
              onApply(renderDiagramSvg(diagram), {
                name: `${diagram.kind[0].toUpperCase()}${diagram.kind.slice(1)} diagram`,
                metadata: { diagram },
              })
            }
            onClose={onClose}
          />
        </DialogLoadBoundary>
      );
    case "feynman":
      return (
        <DialogLoadBoundary name="Feynman editor" onClose={onClose}>
          <FeynmanDiagramDialog
            initial={editor.initial}
            onApply={(feynmanDiagram, svg) =>
              onApply(svg, {
                name: "Feynman diagram",
                metadata: { feynmanDiagram },
              })
            }
            onClose={onClose}
          />
        </DialogLoadBoundary>
      );
  }
}

export function EditorDialogs({
  shortcuts,
  saveChanges,
  recoveryHistory,
  importReport,
  equationLibrary,
  mathLibrary,
  slideTemplates,
  userLayouts,
  figureEditor,
  pdfFigure,
  aiDraft,
}: EditorDialogsProps) {
  return (
    <>
      {shortcuts && (
        <DialogLoadBoundary
          name="keyboard shortcuts"
          onClose={shortcuts.onClose}
        >
          <KeyboardShortcutsDialog {...shortcuts} />
        </DialogLoadBoundary>
      )}
      {saveChanges && <SaveChangesDialog {...saveChanges} />}
      {recoveryHistory && (
        <DialogLoadBoundary
          name="recovery history"
          onClose={recoveryHistory.onClose}
          suspended={recoveryHistory.suspended}
        >
          <RecoveryHistoryDialog {...recoveryHistory} />
        </DialogLoadBoundary>
      )}
      {importReport && <PptxImportReport {...importReport} />}
      {equationLibrary && (
        <DialogLoadBoundary
          name="equation library"
          onClose={equationLibrary.onClose}
        >
          <EquationLibraryDialog {...equationLibrary} />
        </DialogLoadBoundary>
      )}
      {mathLibrary && <MathSupportDialog {...mathLibrary} />}
      {slideTemplates && <SlideTemplateDialog {...slideTemplates} />}
      {userLayouts && <UserLayoutDialog {...userLayouts} />}
      {figureEditor && (
        <FigureEditorDialog key={figureEditor.editor.kind} {...figureEditor} />
      )}
      {pdfFigure && (
        <DialogLoadBoundary name="PDF importer" onClose={pdfFigure.onCancel}>
          <PdfFigureDialog {...pdfFigure} />
        </DialogLoadBoundary>
      )}
      {aiDraft && (
        <DialogLoadBoundary name="AI draft" onClose={aiDraft.onClose}>
          <AIDraftDialog {...aiDraft} />
        </DialogLoadBoundary>
      )}
    </>
  );
}
