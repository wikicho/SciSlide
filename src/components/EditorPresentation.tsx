import { ChevronLeft, ChevronRight, X } from "lucide-react";
import { useLayoutEffect, useState } from "react";
import type { ComponentProps, ReactNode } from "react";
import type { usePresentationSession } from "../hooks/usePresentationSession";
import type { Deck, Slide } from "../lib/model";
import {
  adjacentMainSlide,
  maxBuildStep,
  presentationPositionLabel,
} from "../lib/presentation";
import type { PresenterInk, PresenterPointer } from "../lib/presenter";
import { BackupSlideControls } from "./BackupSlideControls";
import { DeferredPresenterDisplay } from "./DeferredPresentation";
import { IconButton } from "./IconButton";
import { PlaybackScene } from "./PlaybackScene";
import { PresentationPenControls, usePresentationPen } from "./PresentationPen";

type PresentationSession = ReturnType<typeof usePresentationSession>;

/** Keep audience pointer updates local to playback rather than the editor. */
function LocalAudienceScene({
  sink,
  inkSink,
  ...scene
}: ComponentProps<typeof PlaybackScene> & {
  sink: PresentationSession["localAudiencePointer"];
  inkSink: PresentationSession["localAudienceInk"];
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
  return (
    <PlaybackScene {...scene} pointer={pointer} ink={remoteInk ?? scene.ink} />
  );
}

export function EditorPresentation({
  deck,
  slide,
  slideIndex,
  session,
  toast,
  children,
}: {
  deck: Deck;
  slide: Slide;
  slideIndex: number;
  session: PresentationSession;
  toast: string;
  children: ReactNode;
}) {
  const {
    display,
    position,
    returningFromBackup,
    onAction,
    onJumpToSlide,
    stopPresent,
    openPresenterWindow,
    publishPresenterPointer,
    publishPresenterInk,
    localAudiencePointer,
    localAudienceInk,
  } = session;
  const presentationStep = position.step;
  const localPen = usePresentationPen(slide.id, !display);
  if (display?.role === "audience")
    return (
      <>
        {children}
        <DeferredPresenterDisplay
          deck={deck}
          state={{
            ...position,
            startedAt: display.startedAt,
          }}
          onAction={onAction}
          onJumpToSlide={onJumpToSlide}
          onPointerPosition={publishPresenterPointer}
          onInkChange={publishPresenterInk}
        />
      </>
    );

  return (
    <div className="presentation-view">
      {children}
      <LocalAudienceScene
        sink={localAudiencePointer}
        inkSink={localAudienceInk}
        deck={deck}
        slide={slide}
        slideIndex={slideIndex}
        presentationStep={presentationStep}
        skipTransition={position.skipTransition}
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
        <BackupSlideControls deck={deck} slide={slide} onJump={onJumpToSlide} />
        {!display && <PresentationPenControls pen={localPen} />}
        <IconButton
          title="Previous step or slide"
          onClick={() => onAction("previous")}
          disabled={
            !returningFromBackup &&
            !adjacentMainSlide(deck.slides, slideIndex, -1) &&
            presentationStep === 0
          }
        >
          <ChevronLeft size={20} />
        </IconButton>
        <span>
          {presentationPositionLabel(deck.slides, slideIndex)}
          {maxBuildStep(slide) > 0 && (
            <small className="presentation-step">Step {presentationStep}</small>
          )}
        </span>
        <IconButton
          title="Next step or slide"
          onClick={() => onAction("next")}
          disabled={
            !returningFromBackup &&
            !adjacentMainSlide(deck.slides, slideIndex, 1) &&
            presentationStep >= maxBuildStep(slide)
          }
        >
          <ChevronRight size={20} />
        </IconButton>
        {display ? (
          <a
            className="presenter-link"
            href={display.url}
            target="_blank"
            onClick={(e) => {
              e.preventDefault();
              openPresenterWindow();
            }}
          >
            Presenter display
          </a>
        ) : (
          <button onClick={() => openPresenterWindow()}>
            Presenter display
          </button>
        )}
        <button onClick={stopPresent}>
          <X size={16} /> Exit
        </button>
      </div>
    </div>
  );
}
