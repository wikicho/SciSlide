export type EquationFontId =
  "mathjax-stix2" | "mathjax-fira" | "mathjax-modern";

export interface PreparedEquation {
  source: string;
  packages: string[];
}

export interface RenderedEquation {
  svg: string;
  width: number;
  height: number;
  /** Logical pixels from the SVG's top edge to its mathematical baseline. */
  baseline?: number;
  /** The selected math font's lowercase x-height at the requested font size. */
  xHeight?: number;
  /** Unicode code points rendered with bundled STIX paths when the chosen font lacks them. */
  fallbackGlyphs?: number[];
}

export const MAX_SOURCE_LENGTH = 12_000;
export const PLAIN_COLOR =
  /^(?:#[\da-f]{3,4}|#[\da-f]{6}|#[\da-f]{8}|[a-z]+|(?:rgb|hsl)a?\([\d.,%\s+-]+\))$/i;

export type MathJaxConversion = Parameters<
  typeof import("./mathjax-engine").convert
>;

export interface MathJaxWorkerRequest {
  id: number;
  args: MathJaxConversion;
}

export type MathJaxWorkerResponse =
  | { type: "ready" }
  | { type: "result"; id: number; result: RenderedEquation }
  | { type: "error"; id: number; message: string; restartWorker?: true };

export function mathJaxErrorMessage(error: unknown): string {
  // MathJax TexError is a structured object rather than an Error subclass.
  if (typeof error === "object" && error !== null && "message" in error)
    return String(error.message);
  return String(error);
}
