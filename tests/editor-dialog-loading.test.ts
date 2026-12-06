// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vitest";
import { EditorDialogs } from "../src/components/EditorDialogs";

const delayedDialog = vi.hoisted(() => Promise.withResolvers<void>());
vi.mock("../src/components/KeyboardShortcutsDialog", async (original) => {
  await delayedDialog.promise;
  return original();
});

it("cancels a pending modal and hands focus from the opener through the loaded dialog", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const opener = document.createElement("button");
  const host = document.createElement("div");
  document.body.append(opener, host);
  const root = createRoot(host);
  const close = () => root.render(createElement(EditorDialogs));
  const open = () =>
    root.render(
      createElement(EditorDialogs, {
        shortcuts: { platform: "linux", onClose: close },
      }),
    );
  const key = async (name: string) => {
    const event = new KeyboardEvent("keydown", {
      key: name,
      bubbles: true,
      cancelable: true,
    });
    await act(async () => document.activeElement?.dispatchEvent(event));
    expect(event.defaultPrevented).toBe(true);
  };

  try {
    opener.focus();
    await act(async () => open());
    const pending = host.querySelector('[role="status"]');
    expect(pending?.textContent).toContain("Loading keyboard shortcuts");
    expect(document.activeElement?.contains(pending!)).toBe(true);
    await key("Tab");
    await key("Escape");
    expect(host.textContent).toBe("");
    expect(document.activeElement).toBe(opener);

    await act(async () => open());
    await act(async () => {
      delayedDialog.resolve();
      await vi.dynamicImportSettled();
    });
    expect(
      host.querySelector('[role="dialog"]')?.contains(document.activeElement),
    ).toBe(true);
    await key("Escape");
    expect(document.activeElement).toBe(opener);
  } finally {
    delayedDialog.resolve();
    await act(async () => root.unmount());
    opener.remove();
    host.remove();
    vi.unstubAllGlobals();
  }
});
