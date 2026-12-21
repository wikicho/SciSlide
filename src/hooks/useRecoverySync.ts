import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
} from "react";
import type { RefObject } from "react";
import type { Deck } from "../lib/model";
import { saveDocumentRecovery } from "../lib/recovery-history";
import {
  loadWorkspaceRecovery,
  saveWorkspaceRecovery,
} from "../lib/workspace-recovery";
import type {
  RecoveredEquationDraft,
  RecoveryContext,
  WorkspaceRecovery,
} from "../lib/workspace-recovery";

/** Retain deleted objects' drafts in memory for Undo, but exclude them from the active document. */
export function activeEquationDrafts(
  deck: Deck,
  drafts: RecoveredEquationDraft[],
) {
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

export type FileCheckpoint = {
  deck: Deck;
  kind: "saved" | "downloaded" | "opened";
  name: string;
  recovered?: true;
};

interface RecoverySyncOptions {
  workspaceId?: string;
  deck: Deck;
  deckRef: RefObject<Deck>;
  documentSession: RefObject<number>;
  recoverySessionId: RefObject<string>;
  recoveredDrafts: RefObject<RecoveredEquationDraft[]>;
  draftRevision: number;
  lastFileSave: FileCheckpoint | null;
  paused: boolean;
  recoveryContextFor: (snapshot: Deck) => RecoveryContext;
  restoreWorkspace: (recovery: WorkspaceRecovery) => void;
  notify: (message: string) => void;
}

export function useRecoverySync({
  workspaceId,
  deck,
  deckRef,
  documentSession,
  recoverySessionId,
  recoveredDrafts,
  draftRevision,
  lastFileSave,
  paused,
  recoveryContextFor,
  restoreWorkspace,
  notify,
}: RecoverySyncOptions) {
  const [recoveryLoaded, setRecoveryLoaded] = useState(false);
  const [recoveryStatus, setRecoveryStatus] = useState("Local recovery");
  const [historySaveError, setHistorySaveError] = useState("");
  const recoveryWritable = useRef(false);
  const lastHistoryError = useRef("");
  const clearHistorySaveError = useCallback(() => {
    lastHistoryError.current = "";
    setHistorySaveError("");
  }, []);
  const onRestore = useEffectEvent(restoreWorkspace);

  useEffect(() => {
    let live = true;
    const initial = deckRef.current;
    loadWorkspaceRecovery(workspaceId)
      .then((recovery) => {
        if (!live) return;
        recoveryWritable.current = true;
        if (recovery && deckRef.current === initial) onRestore(recovery);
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
  }, [deckRef, workspaceId]);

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

  useEffect(() => {
    if (!recoveryLoaded || !recoveryWritable.current || paused) return;
    let live = true;
    const session = documentSession.current;
    const historyId = recoverySessionId.current;
    const drafts = structuredClone(
      activeEquationDrafts(deck, recoveredDrafts.current),
    );
    setRecoveryStatus("Saving recovery copy…");
    const timer = setTimeout(() => {
      if (session !== documentSession.current || !recoveryWritable.current)
        return;
      void saveHistorySnapshot(historyId, deck, drafts)
        .then(() => {
          if (!live || session !== documentSession.current) return;
          clearHistorySaveError();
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
          if (live && session === documentSession.current)
            setRecoveryStatus(
              storage === "indexeddb"
                ? "Recovery copy saved"
                : "Recovery copy saved · limited storage",
            );
        })
        .catch(() => {
          if (!live || session !== documentSession.current) return;
          setRecoveryStatus("Recovery unavailable");
          notify(
            "Couldn't save automatic recovery. Save a SciSlide file to keep your changes.",
          );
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
    paused,
    notify,
    recoveredDrafts,
    recoverySessionId,
    documentSession,
    clearHistorySaveError,
    saveHistorySnapshot,
    saveWorkspaceSnapshot,
  ]);

  return {
    recoveryLoaded,
    recoveryWritable,
    recoveryStatus,
    setRecoveryStatus,
    historySaveError,
    setHistorySaveError,
    clearHistorySaveError,
    saveHistorySnapshot,
    saveWorkspaceSnapshot,
  };
}
