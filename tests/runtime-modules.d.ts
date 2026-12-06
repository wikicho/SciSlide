// The tests load the ESM build directly to control Vitest's module mocking.
declare module "svg2pdf.js/dist/svg2pdf.es.js" {
  export const svg2pdf: typeof import("svg2pdf.js").svg2pdf;
}

declare module "*/desktop/ai.mjs" {
  export function createAiHost(): {
    detectAi(): Promise<import("../src/lib/desktop").AiCapabilities>;
    generateAi(
      request: import("../src/lib/desktop").AiRequest,
    ): Promise<import("../src/lib/desktop").AiResult>;
    cancelAllAi(): Promise<void>;
  };
}

// Vitest loads a fresh module instance for each storage context.
declare const recoveryContext: typeof import("../src/lib/recovery-history");
declare const layoutContext: typeof import("../src/lib/user-layouts");

declare module "*/recovery-history.ts?history-idb-context-a" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-idb-context-b" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-cap-context-a" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-cap-context-b" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-delete-context-a" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-delete-context-b" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-local-context-a" {
  export = recoveryContext;
}
declare module "*/recovery-history.ts?history-local-context-b" {
  export = recoveryContext;
}
declare module "*/user-layouts?layout-window-a" {
  export = layoutContext;
}
declare module "*/user-layouts?layout-window-b" {
  export = layoutContext;
}
