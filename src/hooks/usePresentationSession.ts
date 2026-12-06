import { useCallback, useEffect, useRef, useState } from "react";
import type { RefObject } from "react";
import { desktop } from "../lib/desktop";
import type { Deck, Slide } from "../lib/model";
import {
  adjacentMainSlide,
  maxBuildStep,
  nextBuildStep,
  previousBuildStep,
} from "../lib/presentation";
import {
  presenterChannelName,
  isPresenterAction,
  readPresenterInk,
  readPresenterPointer,
} from "../lib/presenter";
import type {
  PresenterAction,
  PresenterMessage,
  PresenterPointer,
  PresenterInk,
  PresenterState,
} from "../lib/presenter";
import {
  browserAudienceDisplay,
  type AudienceDisplay,
} from "../lib/presentation-displays";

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

interface PresentationSessionOptions {
  deck: Deck;
  deckRef: RefObject<Deck>;
  slide: Slide;
  slideIndex: number;
  documentSession: RefObject<number>;
  onSwitchSlide: (id: string) => void;
  onStartPlayback: () => void;
  notify: (message: string) => void;
}

export function usePresentationSession({
  deck,
  deckRef,
  slide,
  slideIndex,
  documentSession,
  onSwitchSlide,
  onStartPlayback,
  notify,
}: PresentationSessionOptions) {
  const [displayWindow, setDisplayWindow] = useState<PresentationWindow | null>(
    null,
  );
  const displayRequest = useRef<Promise<AudienceDisplay | null> | null>(null);
  const [presenting, setPresenting] = useState(false);
  const [presentationStep, setPresentationStep] = useState(0);
  const backupReturn = useRef<{ slideId: string; step: number } | null>(null);
  const [skipSlideTransition, setSkipSlideTransition] = useState(false);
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
    if (
      connection?.role !== "audience" ||
      ink.slideId !== presenterState.current.slideId
    )
      return;
    connection.lastInk = ink.strokes.length ? ink : null;
    connection.channel.postMessage({
      type: "ink",
      ink,
    } satisfies PresenterMessage);
  }, []);
  presenterState.current = {
    slideId: slide.id,
    step: presentationStep,
    ...(skipSlideTransition && { skipTransition: true }),
    ...(backupReturn.current && {
      resumeSlideId: backupReturn.current.slideId,
    }),
  };

  const resetForSlide = (id: string) => {
    if (id !== presenterState.current.slideId) {
      localAudiencePointer.current?.(null);
      localAudienceInk.current?.(null);
      if (presentationWindow.current) presentationWindow.current.lastInk = null;
      publishPresenterPointer(null);
    }
    setPresentationStep(0);
  };
  const closePopup = useCallback(() => {
    presentationWindow.current?.popup.close();
  }, []);
  const beginPlayback = (localAudience: boolean) => {
    onStartPlayback();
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
      if (target) onSwitchSlide(target.id);
    }
  };
  const previousPresentation = () => {
    const previous = previousBuildStep(slide, presentationStep);
    if (previous !== null) setPresentationStep(previous);
    else if (backupReturn.current) jumpToBackup(null);
    else {
      const target = adjacentMainSlide(deck.slides, slideIndex, -1);
      if (target) {
        onSwitchSlide(target.id);
        setPresentationStep(maxBuildStep(target));
      }
    }
  };
  const jumpToBackup = (id: string | null) => {
    if (id === null) {
      const resume = backupReturn.current;
      if (resume) {
        backupReturn.current = null;
        onSwitchSlide(resume.slideId);
        setPresentationStep(resume.step);
      }
      return;
    }
    const target = deckRef.current.slides.find(
      (item) => item.id === id && item.audienceUse === "backup",
    );
    if (!target || id === presenterState.current.slideId) return;
    backupReturn.current ??= {
      slideId: presenterState.current.slideId,
      step: presenterState.current.step,
    };
    onSwitchSlide(id);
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
        if (
          event.data.needsDeck &&
          connection.role === "audience" &&
          connection.lastInk?.slideId === presenterState.current.slideId
        )
          channel.postMessage({
            type: "ink",
            ink: connection.lastInk,
          } satisfies PresenterMessage);
      } else if (event.data.type === "ink" && connection.role === "presenter") {
        const ink = readPresenterInk(event.data.ink);
        if (ink?.slideId === presenterState.current.slideId)
          localAudienceInk.current?.(ink);
      } else if (
        event.data.type === "pointer" &&
        connection.role === "presenter"
      ) {
        const pointer = readPresenterPointer(event.data.pointer);
        if (
          pointer !== undefined &&
          (pointer === null ||
            pointer.slideId === presenterState.current.slideId)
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
        presenterControls.current(
          event.data.action,
          event.data.skipTransition === true,
        );
    };
    return true;
  };
  const startPresent = (withPresenter = false, fromStart = false) => {
    if (displayRequest.current || presenting) return;
    const launch = (display: AudienceDisplay | null) => {
      const slides = deckRef.current.slides;
      const position = slides.findIndex(
        (item) => item.id === presenterState.current.slideId,
      );
      const first = adjacentMainSlide(slides, -1, 1);
      const initial = fromStart
        ? first
        : slides[position]?.audienceUse === undefined
          ? (slides[position] ?? first)
          : (adjacentMainSlide(slides, position, 1) ?? first);
      if (!initial) return notify("Mark a slide as Main to start presenting.");
      if (display) {
        if (openDisplayWindow("audience", display)) {
          if (initial.id !== presenterState.current.slideId)
            onSwitchSlide(initial.id);
          beginPlayback(false);
        }
      } else if (!withPresenter || openDisplayWindow("presenter")) {
        if (initial.id !== presenterState.current.slideId)
          onSwitchSlide(initial.id);
        beginPlayback(true);
      }
    };
    const request = desktop
      ? desktop
          .hasAudienceDisplay?.()
          .then((available) => (available ? { features: "popup" } : null))
          .catch(() => null)
      : browserAudienceDisplay();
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
      const target =
        action === "first"
          ? adjacentMainSlide(deck.slides, -1, 1)
          : adjacentMainSlide(deck.slides, deck.slides.length, -1);
      if (target) {
        onSwitchSlide(target.id);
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

  return {
    presenting,
    startPresent,
    stopPresent,
    openPresenterWindow: () => openDisplayWindow("presenter"),
    closePopup,
    resetForSlide,
    display: displayWindow && {
      role: displayWindow.role,
      url: displayWindow.url,
      startedAt: displayWindow.startedAt,
    },
    position: presenterState.current,
    returningFromBackup: !!backupReturn.current,
    onAction: presenterControls.current,
    onJumpToSlide: jumpToBackup,
    publishPresenterPointer,
    publishPresenterInk,
    localAudiencePointer,
    localAudienceInk,
  };
}
