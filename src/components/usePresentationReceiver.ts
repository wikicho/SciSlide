import { useCallback, useEffect, useRef, useState } from "react";
import { desktop } from "../lib/desktop";
import { validateDeck, type Deck } from "../lib/model";
import { matchPlaybackShortcut } from "../lib/playback-shortcuts";
import {
  presenterChannelName,
  readPresenterInk,
  readPresenterPointer,
  validatePresenterState,
  type PresenterAction,
  type PresenterInk,
  type PresenterMessage,
  type PresenterPointer,
  type PresenterState,
} from "../lib/presenter";
import { getKeyboardPlatform } from "../lib/shortcuts";

/** Connects a separate presentation window to its editor's playback state. */
export function usePresentationReceiver(token: string) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [state, setState] = useState<PresenterState | null>(null);
  const [pointer, setPointer] = useState<PresenterPointer | null>(null);
  const [ink, setInk] = useState<PresenterInk | null>(null);
  const [connected, setConnected] = useState(true);
  const [ended, setEnded] = useState(false);
  const channel = useRef<BroadcastChannel | null>(null);
  const exitRequested = useRef(false);
  const [keyboardPlatform] = useState(() =>
    getKeyboardPlatform(desktop?.platform),
  );

  useEffect(() => {
    setPointer(null);
    setInk(null);
    if (typeof BroadcastChannel === "undefined") {
      setConnected(false);
      return;
    }
    const connection = new BroadcastChannel(presenterChannelName(token));
    let activeDeck: Deck | null = null;
    let activeState: PresenterState | null = null;
    let acceptingPointer = false;
    let lastMessage = Date.now();
    channel.current = connection;
    exitRequested.current = false;
    const requestState = () => {
      connection.postMessage({
        type: "ready",
        needsDeck: !activeDeck,
      } satisfies PresenterMessage);
    };
    const heartbeat = setInterval(() => {
      requestState();
      if (Date.now() - lastMessage > 7000) {
        acceptingPointer = false;
        setConnected(false);
        setPointer(null);
        setInk(null);
      }
    }, 3000);
    const updateState = (nextState: PresenterState) => {
      if (
        activeState?.slideId !== nextState.slideId ||
        activeState.startedAt !== nextState.startedAt
      ) {
        setPointer(null);
        setInk(null);
      }
      activeState = nextState;
      lastMessage = Date.now();
      acceptingPointer = true;
      setConnected(true);
      setState(nextState);
    };
    connection.onmessage = (event: MessageEvent<PresenterMessage>) => {
      const message = event.data;
      if (!message || typeof message !== "object") return;
      if (message.type === "ended") {
        acceptingPointer = false;
        setPointer(null);
        setInk(null);
        setEnded(true);
        clearInterval(heartbeat);
        connection.close();
        channel.current = null;
        return;
      }
      if (message.type === "pointer") {
        if (!acceptingPointer || !activeState) return;
        const incoming = readPresenterPointer(message.pointer);
        if (incoming === null || incoming?.slideId === activeState.slideId)
          setPointer(incoming ?? null);
        return;
      }
      if (message.type === "ink") {
        if (!acceptingPointer || !activeState) return;
        const incoming = readPresenterInk(message.ink);
        if (incoming?.slideId === activeState.slideId)
          setInk(incoming.strokes.length ? incoming : null);
        return;
      }
      try {
        if (message.type === "deck") {
          const nextDeck = validateDeck(message.deck);
          const nextState = validatePresenterState(message.state, nextDeck);
          if (activeDeck?.id !== nextDeck.id) {
            setPointer(null);
            setInk(null);
          }
          activeDeck = nextDeck;
          setDeck(nextDeck);
          updateState(nextState);
        } else if (message.type === "state" && activeDeck) {
          updateState(validatePresenterState(message.state, activeDeck));
        }
      } catch {
        // Keep the last valid snapshot during a failed update.
      }
    };
    requestState();
    return () => {
      clearInterval(heartbeat);
      connection.close();
      channel.current = null;
    };
  }, [token]);

  const send = useCallback(
    (action: PresenterAction, skipTransition?: boolean) => {
      if (ended || !connected || !state || exitRequested.current) return;
      if (action === "exit") exitRequested.current = true;
      channel.current?.postMessage({
        type: "action",
        action,
        ...(skipTransition ? { skipTransition: true } : {}),
      } satisfies PresenterMessage);
    },
    [connected, ended, state],
  );
  const pointerSlideId = state?.slideId;
  const sendPointer = useCallback(
    (value: PresenterPointer | null) => {
      if (ended || !connected || !pointerSlideId || exitRequested.current)
        return;
      const outgoing = readPresenterPointer(value);
      if (outgoing === null || outgoing?.slideId === pointerSlideId)
        channel.current?.postMessage({
          type: "pointer",
          pointer: outgoing ?? null,
        } satisfies PresenterMessage);
    },
    [connected, ended, pointerSlideId],
  );
  const sendInk = useCallback(
    (value: PresenterInk) => {
      if (ended || !connected || !pointerSlideId || exitRequested.current)
        return;
      const outgoing = readPresenterInk(value);
      if (outgoing?.slideId === pointerSlideId)
        channel.current?.postMessage({
          type: "ink",
          ink: outgoing,
        } satisfies PresenterMessage);
    },
    [connected, ended, pointerSlideId],
  );
  const stateReady = !!state;
  const sendJump = useCallback(
    (slideId: string | null) => {
      if (ended || !connected || !stateReady || exitRequested.current) return;
      channel.current?.postMessage({
        type: "jump",
        slideId,
      } satisfies PresenterMessage);
    },
    [connected, ended, stateReady],
  );
  useEffect(() => {
    if (ended) return;
    const key = (event: KeyboardEvent) => {
      const shortcut = matchPlaybackShortcut(event, keyboardPlatform);
      if (!shortcut) return;
      event.preventDefault();
      if (shortcut.execute) send(shortcut.action, event.repeat);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [ended, keyboardPlatform, send]);
  return {
    deck,
    state,
    connected,
    ended,
    send,
    pointer,
    sendPointer,
    ink,
    sendInk,
    sendJump,
  };
}
