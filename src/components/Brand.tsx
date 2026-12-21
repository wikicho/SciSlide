import { Atom } from "lucide-react";
import { version } from "../../package.json";

export function Brand({ showVersion = false }: { showVersion?: boolean }) {
  return (
    <div className="brand" title={`SciSlide v${version}`}>
      <span className="brand-mark" aria-hidden="true">
        <Atom size={23} />
      </span>
      <strong>SciSlide</strong>
      {showVersion && <span className="brand-version">v{version}</span>}
    </div>
  );
}
