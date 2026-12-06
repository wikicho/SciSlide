import { Component, lazy, Suspense } from "react";
import type { ComponentProps, ReactNode } from "react";
import "./DeferredPresentation.css";

const AudienceApp = lazy(() =>
  import("./AudienceApp").then(({ AudienceApp }) => ({
    default: AudienceApp,
  })),
);
const PresenterApp = lazy(() =>
  import("./PresenterApp").then(({ PresenterApp }) => ({
    default: PresenterApp,
  })),
);
const PresenterDisplay = lazy(() =>
  import("./PresenterApp").then(({ PresenterDisplay }) => ({
    default: PresenterDisplay,
  })),
);

type Display = "presenter" | "audience";

interface PresentationBoundaryProps {
  display: Display;
  children: ReactNode;
  onExit?: () => void;
}

function PresentationStatus({
  display,
  failed = false,
  onExit,
}: {
  display: Display;
  failed?: boolean;
  onExit?: () => void;
}) {
  return (
    <main className="presentation-loading" data-display={display}>
      <p role={failed ? "alert" : "status"}>
        {failed ? "Could not load the " : "Loading the "}
        {display} display{failed ? "." : "…"}
      </p>
      {failed && onExit && (
        <button className="button light" type="button" onClick={onExit}>
          End presentation
        </button>
      )}
    </main>
  );
}

class PresentationBoundary extends Component<
  PresentationBoundaryProps,
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    const { display, children, onExit } = this.props;
    return this.state.failed ? (
      <PresentationStatus display={display} failed onExit={onExit} />
    ) : (
      <Suspense fallback={<PresentationStatus display={display} />}>
        {children}
      </Suspense>
    );
  }
}

export function DeferredPresentationWindow({
  display,
  token,
}: {
  display: Display;
  token: string;
}) {
  return (
    <PresentationBoundary display={display}>
      {display === "audience" ? (
        <AudienceApp token={token} />
      ) : (
        <PresenterApp token={token} />
      )}
    </PresentationBoundary>
  );
}

export function DeferredPresenterDisplay(
  props: ComponentProps<typeof PresenterDisplay>,
) {
  return (
    <PresentationBoundary
      display="presenter"
      onExit={() => props.onAction("exit")}
    >
      <PresenterDisplay {...props} />
    </PresentationBoundary>
  );
}
