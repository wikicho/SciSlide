import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { desktop } from "../lib/desktop";
import type { TexCapabilities } from "../lib/desktop";
import { localTexInputFingerprint } from "../lib/equation-renderer";
import { sanitizeLocalEquationSvg } from "../lib/local-equation-svg";
import { assertEquationDocumentLimits } from "../lib/local-tex-draft";
import { newId } from "../lib/model";
import type { EquationObject, LocalTexRender } from "../lib/model";
import type { EquationDraft } from "../lib/workspace-recovery";

interface LocalTexCompilerOptions {
  draft: EquationDraft;
  draftRef: RefObject<EquationDraft>;
  equation: Pick<EquationObject, "id" | "displayMode"> | undefined;
  documentSession: RefObject<number>;
  editable: boolean;
  onStart: (equationId: string) => void;
  onError: (message: string) => void;
  notify: (message: string) => void;
}

export function useLocalTexCompiler({
  draft,
  draftRef,
  equation,
  documentSession,
  editable,
  onStart,
  onError,
  notify,
}: LocalTexCompilerOptions) {
  const [draftTexRender, setDraftTexRender] = useState<LocalTexRender>();
  const [compileBusy, setCompileBusy] = useState(false);
  const [texCapabilities, setTexCapabilities] =
    useState<TexCapabilities | null>(null);
  const [texDetectionError, setTexDetectionError] = useState("");
  const job = useRef<string | null>(null);

  const refreshTex = async (chooseDirectory = false) => {
    setTexDetectionError("");
    try {
      const capabilities = chooseDirectory
        ? await desktop?.chooseTexDirectory?.()
        : await desktop?.detectTex();
      if (capabilities) setTexCapabilities(capabilities);
    } catch (error) {
      setTexDetectionError((error as Error).message);
    }
  };

  useEffect(() => {
    if (!desktop) return;
    let live = true;
    desktop
      .detectTex()
      .then((capabilities) => {
        if (live) setTexCapabilities(capabilities);
      })
      .catch((error) => {
        if (live) setTexDetectionError(String(error.message));
      });
    return () => {
      live = false;
    };
  }, []);

  const cancelCompile = useCallback(() => {
    const jobId = job.current;
    job.current = null;
    setCompileBusy(false);
    if (jobId) void desktop?.cancelCompile(jobId).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (job.current) cancelCompile();
  }, [draft, equation?.id, equation?.displayMode, cancelCompile]);

  const canCompileEquation = Boolean(
    desktop &&
    equation &&
    editable &&
    draft.renderer === "local-latex" &&
    texCapabilities?.available &&
    texCapabilities.engines.some((engine) => engine.id === draft.engine) &&
    !compileBusy,
  );

  const compileLocalEquation = async () => {
    if (!desktop || !equation || !canCompileEquation || job.current) return;
    try {
      assertEquationDocumentLimits(draft.latex, draft.preamble);
    } catch (error) {
      onError((error as Error).message);
      notify((error as Error).message);
      return;
    }
    const session = documentSession.current;
    const jobId = newId();
    onStart(equation.id);
    job.current = jobId;
    setCompileBusy(true);
    const snapshot = {
      source: draft.latex,
      engine: draft.engine,
      preamble: draft.preamble,
      displayMode: equation.displayMode,
      fontSize: draft.size,
      color: draft.color,
    };
    const fingerprint = localTexInputFingerprint(snapshot);
    try {
      const result = await desktop.compileTex({ jobId, ...snapshot });
      if (job.current !== jobId || documentSession.current !== session) return;
      const current = draftRef.current;
      if (
        localTexInputFingerprint({
          source: current.latex,
          engine: current.engine,
          preamble: current.preamble,
          displayMode: snapshot.displayMode,
          fontSize: current.size,
          color: current.color,
        }) !== fingerprint
      )
        return;
      setDraftTexRender({
        svg: sanitizeLocalEquationSvg(result.svg),
        width: result.width,
        height: result.height,
        inputFingerprint: fingerprint,
        profile: result.profile,
        warnings: result.warnings,
      });
      notify("LaTeX compiled. Select Apply equation to update the slide.");
    } catch (error) {
      if (job.current === jobId) {
        onError((error as Error).message);
        notify((error as Error).message);
      }
    } finally {
      if (job.current === jobId) {
        job.current = null;
        setCompileBusy(false);
      }
    }
  };

  return {
    draftTexRender,
    setDraftTexRender,
    compileBusy,
    texCapabilities,
    texDetectionError,
    refreshTex,
    canCompileEquation,
    compileLocalEquation,
    cancelCompile,
  };
}
