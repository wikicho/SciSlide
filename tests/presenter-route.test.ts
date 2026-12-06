// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createElement } from "react";
import type { Root } from "react-dom/client";

const view = vi.hoisted(() => ({
  root: undefined as Root | undefined,
  loaded: vi.fn(),
  presenter: Promise.withResolvers<void>(),
  audience: Promise.withResolvers<void>(),
}));
vi.mock("react-dom/client", async (importOriginal) => {
  const client = await importOriginal<typeof import("react-dom/client")>();
  return {
    default: {
      createRoot: (...args: Parameters<typeof client.createRoot>) => {
        const root = client.createRoot(...args);
        view.root = root;
        return root;
      },
    },
  };
});
vi.mock("../src/App", () => ({
  default: () => createElement("div", { "data-editor": true }),
}));
vi.mock("../src/components/PresenterApp", async () => {
  view.loaded("presenter");
  await view.presenter.promise;
  return {
    PresenterApp: (props: { token: string }) =>
      createElement("div", { "data-presenter-token": props.token }),
  };
});
vi.mock("../src/components/AudienceApp", async () => {
  view.loaded("audience");
  await view.audience.promise;
  return {
    AudienceApp: (props: { token: string }) =>
      createElement("div", { "data-audience-token": props.token }),
  };
});

async function openEntry(hash: string) {
  vi.resetModules();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  document.body.innerHTML = '<div id="root"></div>';
  window.history.replaceState(null, "", hash);
  await act(async () => {
    await import("../src/main");
  });
}

describe("separate presenter window routing", () => {
  afterEach(async () => {
    await act(async () => view.root?.unmount());
    view.root = undefined;
    window.history.replaceState(null, "", "#");
    view.loaded.mockClear();
    document.body.innerHTML = "";
    vi.unstubAllGlobals();
  });
  it.each([
    "#audience=short",
    "#audience=01234567-89ab-cdef-0123-456789abcdef&extra=true",
    "#presenter=short",
    "#presenter=01234567-89ab-cdef-0123-456789abcdef&extra=true",
    "#",
  ])(
    "routes %s to the editor without loading presentation views",
    async (hash) => {
      await openEntry(hash);
      expect(document.querySelector("[data-editor]")).not.toBeNull();
      expect(view.loaded).not.toHaveBeenCalled();
    },
  );

  it.each(["presenter", "audience"] as const)(
    "shows a loading status and mounts only the %s display",
    async (display) => {
      const token = "01234567-89ab-cdef-0123-456789abcdef";
      try {
        await openEntry("#" + display + "=" + token);
        expect(
          document.querySelector('[role="status"]')?.textContent,
        ).toContain("Loading the " + display + " display");
        expect(document.querySelector("[data-editor]")).toBeNull();
        await act(async () => {
          view[display].resolve();
          await vi.dynamicImportSettled();
        });
        const attribute = "data-" + display + "-token";
        expect(
          document
            .querySelector("[" + attribute + "]")
            ?.getAttribute(attribute),
        ).toBe(token);
        expect(document.querySelector('[role="status"]')).toBeNull();
        expect(view.loaded.mock.calls).toEqual([[display]]);
      } finally {
        view[display].resolve();
      }
    },
  );
});
