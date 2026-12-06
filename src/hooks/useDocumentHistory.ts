import { useCallback, useRef, useState } from "react";
import type { RefObject } from "react";
import { cloneDeck } from "../lib/deck-editing";
import type { Deck } from "../lib/model";
import { synchronizeSlideMasters } from "../lib/slide-masters";

const MAX_HISTORY_STEPS = 60;
const MERGE_WINDOW_MS = 650;

interface DocumentHistoryOptions {
  deckRef: RefObject<Deck>;
  setDeck: (deck: Deck) => void;
  notify: (message: string) => void;
}

export function useDocumentHistory({
  deckRef,
  setDeck,
  notify,
}: DocumentHistoryOptions) {
  const undo = useRef<Deck[]>([]);
  const redo = useRef<Deck[]>([]);
  const lastCommit = useRef({ key: "", time: 0 });
  const [, setHistoryTick] = useState(0);

  const publish = useCallback(
    (next: Deck) => {
      deckRef.current = next;
      setDeck(next);
      setHistoryTick((tick) => tick + 1);
    },
    [deckRef, setDeck],
  );

  const commit = useCallback(
    (next: Deck, key = "") => {
      try {
        synchronizeSlideMasters(next, deckRef.current);
      } catch (error) {
        notify((error as Error).message);
        return;
      }
      const now = Date.now();
      if (
        !key ||
        key !== lastCommit.current.key ||
        now - lastCommit.current.time > MERGE_WINDOW_MS
      ) {
        undo.current.push(cloneDeck(deckRef.current));
        if (undo.current.length > MAX_HISTORY_STEPS) undo.current.shift();
      }
      lastCommit.current = { key, time: now };
      redo.current = [];
      publish(next);
    },
    [deckRef, notify, publish],
  );

  const change = useCallback(
    (mutate: (deck: Deck) => void, key = "") => {
      const next = cloneDeck(deckRef.current);
      mutate(next);
      commit(next, key);
    },
    [commit, deckRef],
  );

  const restore = (direction: "undo" | "redo") => {
    const from = direction === "undo" ? undo.current : redo.current;
    const to = direction === "undo" ? redo.current : undo.current;
    const next = from.pop();
    if (!next) return;
    to.push(cloneDeck(deckRef.current));
    lastCommit.current = { key: "", time: 0 };
    publish(next);
    return next;
  };

  const reset = (next: Deck) => {
    undo.current = [];
    redo.current = [];
    lastCommit.current = { key: "", time: 0 };
    publish(next);
  };

  // Shortcuts read the stacks synchronously, including before a render flushes.
  const availability = () => ({
    canUndo: undo.current.length > 0,
    canRedo: redo.current.length > 0,
  });

  return { commit, change, restore, reset, availability };
}
