// Development and the headless CLI use ordinary imports. The web build points
// both execution contexts at the same emitted font entries.
export const loadFiraFont = async () =>
  (await import("./mathjax-font-fira")).Font;
export const loadModernFont = async () =>
  (await import("./mathjax-font-modern")).Font;
