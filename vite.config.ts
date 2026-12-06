import { defineConfig, normalizePath, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

// Put the worker and browser fallback in the same Rollup graph, so both can
// use the same MathJax engine and optional font chunks in offline builds.
function mathjaxWorkerEntry(): Plugin {
  const modulePath = (name: string) =>
    normalizePath(
      fileURLToPath(new URL("./src/lib/" + name + ".ts", import.meta.url)),
    );
  const urlModule = modulePath("mathjax-worker-url");
  const fontLoadersModule = modulePath("mathjax-font-loaders");
  return {
    name: "scislide-mathjax-worker-entry",
    apply: "build",
    load(id) {
      if (id === urlModule) {
        const worker = this.emitFile({
          type: "chunk",
          id: modulePath("mathjax-render.worker"),
          name: "mathjax-render.worker",
        });
        return "export default import.meta.ROLLUP_FILE_URL_" + worker + ";";
      }
      if (id !== fontLoadersModule) return;
      const emitFont = (name: "fira" | "modern") =>
        this.emitFile({
          type: "chunk",
          id: modulePath("mathjax-font-" + name),
          name: "mathjax-font-" + name,
          preserveSignature: "strict",
        });
      const fira = emitFont("fira");
      const modern = emitFont("modern");
      // The worker has no document or window for Vite's DOM preload helper.
      const load =
        "const load = async (url) => (await import(/* @vite-ignore */ url)).Font;";
      return [
        load,
        "export const loadFiraFont = () => load(import.meta.ROLLUP_FILE_URL_" +
          fira +
          ");",
        "export const loadModernFont = () => load(import.meta.ROLLUP_FILE_URL_" +
          modern +
          ");",
      ].join("\n");
    },
  };
}

export default defineConfig({
  root: fileURLToPath(new URL("./", import.meta.url)),
  base: "./",
  plugins: [react(), mathjaxWorkerEntry()],
  server: { port: 5173, strictPort: true },
});
