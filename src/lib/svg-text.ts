import { normalizeRenderedText } from "./text-fonts";

const xmlEntities: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&apos;",
};

/** Keep labels single-line and discard characters outside XML's character set. */
export function normalizeSvgLabel(source: string): string {
  return normalizeRenderedText(source)
    .replace(
      /[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,
      " ",
    )
    .replace(/\s+/g, " ")
    .trim();
}

export function escapeSvgText(source: string): string {
  return source.replace(/[&<>"']/g, (character) => xmlEntities[character]);
}
