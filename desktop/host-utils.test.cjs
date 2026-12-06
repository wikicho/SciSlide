const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const path = require("node:path");
const os = require("node:os");
const vm = require("node:vm");
const { JSDOM } = require("jsdom");
const {
  buildMenuTemplate,
  setMenuCommandAvailability,
  isMenuCommandEnabled,
  dispatchMenuCommand,
  protectTextComposition,
} = require("./menu-commands.cjs");
const {
  parseDevUrl,
  isTrustedPage,
  presentationWindowRole,
  allowsFullscreen,
  isAllowedRequest,
  validateSaveDocument,
  validateCommandAvailability,
  validateSaveExport,
  validateCompile,
  resolveAsset,
  suggestedName,
  COMMANDS,
} = require("./host-utils.cjs");

const macCommands = [
  ["Deselect all", "Shift+A", "deselectAll"],
  ["Apply text / Present", "Enter", "finishTextEditing"],
  ["Slide", "Shift+N", "addSlide"],
  ["Equation", "Alt+E", "insertEquation"],
  ["Figure…", "Shift+V", "insertFigure"],
  ["Bold", "B", "bold"],
  ["Increase font size", "Plus", "increaseFontSize"],
  ["Decrease font size", "-", "decreaseFontSize"],
  ["Align text left", "Shift+[", "alignTextLeft"],
  ["Align text center", "Shift+\\", "alignTextCenter"],
  ["Align text right", "Shift+]", "alignTextRight"],
  ["Bring to front", "Shift+F", "bringToFront"],
  ["Bring forward", "Alt+Shift+F", "bringForward"],
  ["Send backward", "Alt+Shift+B", "sendBackward"],
  ["Send to back", "Shift+B", "sendToBack"],
  ["Lock", "L", "lock"],
  ["Unlock", "Alt+L", "unlock"],
  ["Zoom in", "Shift+.", "zoomIn"],
  ["Zoom out", "Shift+,", "zoomOut"],
  ["Fit slide", "Alt+0", "fitSlide"],
  ["Inspector", "Alt+I", "toggleInspector"],
  ["Object list", "Shift+L", "toggleObjectList"],
];

// Electron's keyboard_util.cc marks Plus as a shifted OEM_PLUS character;
// accelerator_util.cc adds Shift before registering it. Test the actual key
// identity rather than only comparing the spelling of accelerator strings.
function acceleratorSignature(accelerator) {
  const parts = accelerator.toLowerCase().split("+");
  let key = parts.pop();
  const modifiers = new Set(parts);
  if (key === "plus") {
    key = "=";
    modifiers.add("shift");
  }
  return [...modifiers].sort().concat(key).join("+");
}

for (const platform of ["darwin", "linux", "win32"]) {
  test(`native ${platform} menus dispatch platform-specific editor commands`, () => {
    const sent = [];
    const template = buildMenuTemplate(platform, (command) =>
      sent.push(command),
    );
    const items = template.flatMap((menu) => menu.submenu ?? []);
    const mac = platform === "darwin";
    const primary = platform === "darwin" ? "Command" : "Control";
    const expected = [
      ["Export PowerPoint (.pptx)…", undefined, "exportPptx"],
      ...[
        ["New presentation", "N", "new"],
        ["Open…", "O", "open"],
        ["Save", "S", "save"],
        ["Save As…", mac ? "Alt+Shift+S" : "Shift+S", "saveAs"],
        ["Export PDF…", mac ? "Alt+Shift+P" : "Alt+P", "exportPdf"],
        ["Export slide SVG…", "Alt+S", "exportSvg"],
        ["Undo", "Z", "undo"],
        ["Redo", mac ? "Shift+Z" : "Y", "redo"],
        ["Cut", "X", "cut"],
        ["Copy", "C", "copy"],
        ["Paste", "V", "paste"],
        ["Select all", "A", "selectAll"],
        [
          "Group",
          mac ? "Alt+G" : platform === "linux" ? "Shift+G" : "G",
          "group",
        ],
        [
          "Ungroup",
          platform === "win32" ? "Shift+G" : "Alt+Shift+G",
          "ungroup",
        ],
      ].map(([label, keys, command]) => [label, `${primary}+${keys}`, command]),
      ...(mac
        ? [
            ["Duplicate selection or slide", "Command+D", "duplicate"],
            ["Present", "Command+Alt+P", "present"],
            ["Keyboard shortcuts", "Command+Shift+/", "showShortcuts"],
            ...macCommands.map(([label, keys, command]) => [
              label,
              `Command+${keys}`,
              command,
            ]),
          ]
        : [
            ["Slide", "Control+M", "addSlide"],
            ["Present from start", "F5", "presentFromStart"],
            ["Present", "Shift+F5", "present"],
            ["Keyboard shortcuts", "F1", "showShortcuts"],
            ["Bold", "Control+B", "bold"],
            ["Align text left", "Control+L", "alignTextLeft"],
            ["Align text center", "Control+E", "alignTextCenter"],
            ["Align text right", "Control+R", "alignTextRight"],
            ["Inspector", "Control+Alt+I", "toggleInspector"],
            ["Object list", "Control+Shift+L", "toggleObjectList"],
          ]),
      ...(platform === "win32"
        ? [
            ["Duplicate selection or slide", "Control+D", "duplicate"],
            ["Duplicate slide", "Control+Shift+D", "duplicateSlide"],
            ["Presenter view", "Alt+F5", "presenterView"],
            ["Equation", "Alt+=", "insertEquation"],
            ["Bring forward", "Control+Shift+]", "bringForward"],
            ["Send backward", "Control+Shift+[", "sendBackward"],
            ["Increase font size", "Control+Shift+.", "increaseFontSize"],
            ["Decrease font size", "Control+Shift+,", "decreaseFontSize"],
            ["Zoom in", "Control+Plus", "zoomIn"],
            ["Zoom out", "Control+-", "zoomOut"],
            ["Fit slide", "Control+Alt+O", "fitSlide"],
          ]
        : platform === "linux"
          ? [
              ["Duplicate selection or slide", "Shift+F3", "duplicate"],
              ["Equation", "Alt+Shift+E", "insertEquation"],
              ["Compile with LaTeX", "Control+Shift+Enter", "compileEquation"],
              ["Bring forward", "Control+numadd", "bringForward"],
              ["Bring to front", "Control+Shift+numadd", "bringToFront"],
              ["Send backward", "Control+-", "sendBackward"],
              ["Send to back", "Control+Shift+-", "sendToBack"],
              ["Increase font size", "Control+]", "increaseFontSize"],
              ["Decrease font size", "Control+[", "decreaseFontSize"],
              ["Zoom in", undefined, "zoomIn"],
              ["Zoom out", undefined, "zoomOut"],
              ["Fit slide", undefined, "fitSlide"],
            ]
          : []),
    ];
    for (const [label, accelerator, command] of expected) {
      const item = items.find((candidate) => candidate.label === label);
      assert.ok(item, label);
      assert.equal(item.accelerator, accelerator, label);
      item.click();
      assert.equal(sent.at(-1), command);
    }
    assert.equal(template[0].role === "appMenu", platform === "darwin");
    assert.equal(
      items.some((item) => item.role === "reload"),
      false,
    );
    assert.equal(
      buildMenuTemplate(platform, () => {}, { development: true })
        .flatMap((menu) => menu.submenu ?? [])
        .some((item) => item.role === "reload"),
      true,
    );
  });
}

const focusDocument = new JSDOM("<!doctype html>").window.document;

function menuWindow({
  editing = false,
  inputType,
  modal = false,
  busy = false,
  loading = false,
  fullscreen = false,
  fail = false,
} = {}) {
  const calls = [];
  const activeElement = inputType
    ? focusDocument.createElement("input")
    : {
        matches: (selector) => editing && selector === "input",
        closest() {
          return editing ? this : null;
        },
        isContentEditable: false,
        type: "text",
      };
  if (inputType) activeElement.type = inputType;
  const context = {
    document: {
      activeElement,
      fullscreenElement: fullscreen ? {} : null,
      querySelectorAll: (selector) =>
        (modal && selector.includes('[role="dialog"]')) ||
        (busy && selector.includes('.app-shell[aria-busy="true"]')) ||
        (loading && selector.includes(".recovery-loading"))
          ? [{ getClientRects: () => [{}] }]
          : [],
      documentElement: {
        requestFullscreen: () => {
          calls.push(["fullscreen"]);
          return Promise.resolve();
        },
      },
    },
  };
  const contents = {
    destroyed: false,
    isDestroyed() {
      return this.destroyed;
    },
    executeJavaScript: async (script, gesture) => {
      calls.push(["script", gesture]);
      if (fail) throw new Error("Renderer unavailable");
      return await vm.runInNewContext(script, context);
    },
    send: (...args) => calls.push(["send", ...args]),
  };
  for (const command of ["cut", "copy", "paste", "selectAll", "undo", "redo"])
    contents[command] = () => calls.push([command]);
  return { contents, calls };
}

test("native Edit commands preserve text editing and use the internal clipboard on the canvas", async () => {
  for (const command of ["cut", "copy", "paste", "selectAll", "undo", "redo"]) {
    const field = menuWindow({ editing: true });
    await dispatchMenuCommand(field.contents, command);
    assert.deepEqual(field.calls, [["script", undefined], [command]]);
    const canvas = menuWindow();
    await dispatchMenuCommand(canvas.contents, command);
    assert.deepEqual(canvas.calls, [
      ["script", undefined],
      ["send", "scislide:command", command],
    ]);
  }
});

test("Linux compilation stays in Format and dispatches without a fullscreen gesture", async () => {
  const sent = [];
  const template = buildMenuTemplate("linux", (command) => sent.push(command));
  const format = template.find((menu) => menu.label === "Format");
  const compile = format.submenu.find((item) => item.id === "compileEquation");
  assert.ok(compile);
  assert.equal(compile.label, "Compile with LaTeX");
  assert.equal(compile.accelerator, "Control+Shift+Enter");
  compile.click();
  assert.deepEqual(sent, ["compileEquation"]);
  const menu = {
    getMenuItemById: (command) =>
      template
        .flatMap((item) => item.submenu ?? [])
        .find((item) => item.id === command),
  };
  assert.equal(isMenuCommandEnabled(menu, "compileEquation"), true);
  setMenuCommandAvailability(menu, { compileEquation: false });
  assert.equal(isMenuCommandEnabled(menu, "compileEquation"), false);
  setMenuCommandAvailability(menu, { compileEquation: true });
  assert.equal(isMenuCommandEnabled(menu, "compileEquation"), true);
  for (const platform of ["darwin", "win32"])
    assert.equal(
      buildMenuTemplate(platform, () => {})
        .flatMap((menu) => menu.submenu ?? [])
        .some((item) => item.id === "compileEquation"),
      false,
    );
  const { contents, calls } = menuWindow({ editing: true });
  await dispatchMenuCommand(contents, "compileEquation");
  assert.deepEqual(calls, [["send", "scislide:command", "compileEquation"]]);
});

test("macOS accelerators reserve Keynote presentation without PDF, text or navigation collisions", () => {
  const items = buildMenuTemplate("darwin", () => {}).flatMap(
    (menu) => menu.submenu ?? [],
  );
  const accelerators = items
    .filter((item) => item.accelerator)
    .map((item) => item.accelerator);
  const normalized = accelerators.map(acceleratorSignature);
  assert.equal(new Set(normalized).size, normalized.length);
  assert.equal(
    items.find((item) => item.label === "Present").accelerator,
    "Command+Alt+P",
  );
  assert.equal(
    items.find((item) => item.label === "Export PDF…").accelerator,
    "Command+Alt+Shift+P",
  );
  assert.equal(
    items.find((item) => item.label === "Apply text / Present").accelerator,
    "Command+Enter",
  );
  for (const accelerator of accelerators)
    assert.match(accelerator, /^Command\+/);
  assert.equal(accelerators.length, 39);
});

test("PowerPoint and Impress menus keep canonical bindings distinct and scoped", () => {
  for (const platform of ["linux", "win32"]) {
    const items = buildMenuTemplate(platform, () => {}).flatMap(
      (menu) => menu.submenu ?? [],
    );
    const accelerators = items
      .filter((item) => item.accelerator)
      .map((item) => item.accelerator);
    const normalized = accelerators.map(acceleratorSignature);
    assert.equal(new Set(normalized).size, normalized.length, platform);
    for (const label of [
      "Lock",
      "Unlock",
      "Deselect all",
      "Figure…",
      "Apply text / Present",
    ])
      assert.equal(
        items.some((item) => item.label === label),
        false,
        `${platform}: ${label}`,
      );
    for (const keys of accelerators)
      assert.ok(!keys.startsWith("Command+"), keys);
    for (const key of ["PageUp", "PageDown", "Home", "End", "Up", "Down"])
      assert.ok(
        !accelerators.some((keys) => keys.split("+").includes(key)),
        key,
      );
    if (platform === "linux") {
      // Bare +, -, and keypad * must reach the renderer so fields can type them.
      for (const label of ["Zoom in", "Zoom out", "Fit slide"])
        assert.equal(
          items.find((item) => item.label === label).accelerator,
          undefined,
        );
      assert.equal(
        items.some((item) => item.label === "Duplicate slide"),
        false,
      );
      assert.equal(
        items.some((item) => item.label === "Presenter view"),
        false,
      );
    } else {
      assert.equal(
        items.some((item) => item.label === "Bring to front"),
        false,
      );
      assert.equal(
        items.some((item) => item.label === "Send to back"),
        false,
      );
    }
  }
});

test("Impress forward and front use distinct native keypad accelerators", () => {
  // These two spellings collide in Electron even though their strings differ.
  assert.equal(
    acceleratorSignature("Control+Plus"),
    acceleratorSignature("Control+Shift+Plus"),
  );
  const items = buildMenuTemplate("linux", () => {}).flatMap(
    (menu) => menu.submenu ?? [],
  );
  const forward = items.find((item) => item.label === "Bring forward");
  const front = items.find((item) => item.label === "Bring to front");
  assert.equal(forward.accelerator, "Control+numadd");
  assert.equal(front.accelerator, "Control+Shift+numadd");
  assert.notEqual(
    acceleratorSignature(forward.accelerator),
    acceleratorSignature(front.accelerator),
  );
});

test("native presentation commands share text, modal, busy and fullscreen boundaries", async () => {
  for (const command of ["present", "presentFromStart", "presenterView"]) {
    for (const options of [
      { editing: true },
      { modal: true },
      { busy: true },
      { loading: true },
      { fullscreen: true },
    ]) {
      const { contents, calls } = menuWindow(options);
      await dispatchMenuCommand(contents, command);
      assert.deepEqual(calls, [
        ["script", true],
        ["send", "scislide:command", command],
      ]);
    }
    const extended = menuWindow();
    await dispatchMenuCommand(extended.contents, command, () => true);
    assert.deepEqual(extended.calls, [["send", "scislide:command", command]]);
    const canvas = menuWindow();
    await dispatchMenuCommand(canvas.contents, command);
    assert.deepEqual(canvas.calls, [
      ["script", true],
      ["fullscreen"],
      ["send", "scislide:command", command],
    ]);
    const rejected = menuWindow({ fail: true });
    await dispatchMenuCommand(rejected.contents, command);
    assert.deepEqual(rejected.calls, [
      ["script", true],
      ["send", "scislide:command", command],
    ]);
  }
});

test("legacy Command-Enter keeps the same text, modal and fullscreen boundaries as Present", async () => {
  for (const options of [
    { editing: true },
    { modal: true },
    { busy: true },
    { loading: true },
    { fullscreen: true },
  ]) {
    const { contents, calls } = menuWindow(options);
    await dispatchMenuCommand(contents, "finishTextEditing");
    assert.deepEqual(calls, [
      ["script", true],
      ["send", "scislide:command", "finishTextEditing"],
    ]);
  }
  const canvas = menuWindow();
  await dispatchMenuCommand(canvas.contents, "finishTextEditing");
  assert.deepEqual(canvas.calls, [
    ["script", true],
    ["fullscreen"],
    ["send", "scislide:command", "finishTextEditing"],
  ]);
});

test("native input focus distinguishes editable text from canvas object controls", async () => {
  for (const inputType of [
    "text",
    "number",
    "search",
    "email",
    "password",
    "url",
    "tel",
  ]) {
    const input = menuWindow({ inputType });
    await dispatchMenuCommand(input.contents, "copy");
    await dispatchMenuCommand(input.contents, "present");
    assert.equal(
      input.calls.some(([name]) => name === "copy"),
      true,
      inputType,
    );
    assert.equal(
      input.calls.some(([name]) => name === "fullscreen"),
      false,
      inputType,
    );
  }
  for (const inputType of [
    "checkbox",
    "radio",
    "range",
    "color",
    "file",
    "button",
    "image",
    "submit",
    "reset",
    "hidden",
  ]) {
    const input = menuWindow({ inputType });
    await dispatchMenuCommand(input.contents, "copy");
    await dispatchMenuCommand(input.contents, "present");
    assert.equal(
      input.calls.some(([name]) => name === "copy"),
      false,
      inputType,
    );
    assert.equal(
      input.calls.some(
        ([name, channel, command]) =>
          name === "send" &&
          channel === "scislide:command" &&
          command === "copy",
      ),
      true,
      inputType,
    );
    assert.equal(
      input.calls.some(([name]) => name === "fullscreen"),
      true,
      inputType,
    );
  }
});

test("native menu dispatch rejects unknown commands and destroyed windows", async () => {
  const unavailable = menuWindow({ fail: true });
  await dispatchMenuCommand(unavailable.contents, "cut");
  assert.deepEqual(unavailable.calls, [["script", undefined]]);
  const unknown = menuWindow();
  await dispatchMenuCommand(unknown.contents, "executeShell");
  assert.deepEqual(unknown.calls, []);
  unknown.contents.destroyed = true;
  await dispatchMenuCommand(unknown.contents, "present");
  assert.deepEqual(unknown.calls, []);
});

test("native accelerators do not consume composing text or AltGraph characters", () => {
  const events = new Map();
  const ignored = [];
  protectTextComposition({
    on: (name, callback) => events.set(name, callback),
    setIgnoreMenuShortcuts: (value) => ignored.push(value),
    isDestroyed: () => false,
  });
  const key = (input) => events.get("before-input-event")({}, input);
  key({ key: "Enter", type: "keyDown", isComposing: true });
  key({ key: "Enter", type: "keyUp", isComposing: false });
  key({ key: "AltGraph", type: "keyDown" });
  key({ key: "s", type: "keyDown", control: true, alt: true });
  key({ key: "AltGraph", type: "keyUp" });
  key({ key: "s", type: "keyDown", control: true, alt: true });
  key({ key: "AltGraph", type: "keyDown" });
  events.get("blur")();
  key({ key: "s", type: "keyDown", control: true });
  key({ key: "d", type: "keyDown", control: true, isAutoRepeat: true });
  key({ key: "d", type: "keyUp", control: true, isAutoRepeat: false });
  key({ key: "Enter", type: "keyDown", isComposing: true, isAutoRepeat: true });
  key({ key: "Enter", type: "keyUp", isComposing: false, isAutoRepeat: false });
  assert.deepEqual(ignored, [
    true,
    false,
    true,
    true,
    false,
    false,
    true,
    false,
    false,
    true,
    false,
    true,
    false,
  ]);
});

test("the sandbox preload and host allowlists forward all platform menu actions and reject unknown events", async () => {
  let api;
  let listener;
  const received = [];
  vm.runInNewContext(
    await fs.readFile(path.join(__dirname, "preload.cjs"), "utf8"),
    {
      process: { platform: "linux" },
      require: () => ({
        contextBridge: {
          exposeInMainWorld: (_name, value) => {
            api = value;
          },
        },
        ipcRenderer: {
          on: (_channel, callback) => {
            listener = callback;
          },
          removeListener: () => {},
        },
      }),
    },
  );
  api.onCommand((command) => received.push(command));
  for (const platform of ["darwin", "win32", "linux"]) {
    const template = buildMenuTemplate(platform, (command) =>
      listener({}, command),
    );
    for (const item of template.flatMap((menu) => menu.submenu ?? []))
      if (typeof item.click === "function") item.click();
  }
  const expectedCommands = new Set(received);
  assert.equal(expectedCommands.size, 44);
  assert.deepEqual(expectedCommands, COMMANDS);
  const types = await fs.readFile(
    path.join(__dirname, "../src/lib/desktop.ts"),
    "utf8",
  );
  const typeUnion = types.match(/export type DesktopCommand =([\s\S]*?);/)[1];
  assert.deepEqual(
    new Set([...typeUnion.matchAll(/"([A-Za-z]+)"/g)].map((match) => match[1])),
    COMMANDS,
  );
  for (const command of expectedCommands) {
    const { contents, calls } = menuWindow({ modal: true });
    await dispatchMenuCommand(contents, command);
    assert.ok(
      calls.some(
        ([name, channel, sent]) =>
          name === "send" && channel === "scislide:command" && sent === command,
      ),
      command,
    );
  }
  const count = received.length;
  for (const command of [
    "executeShell",
    "nextSlide",
    "moveSlideUp",
    "moveSlideLast",
  ])
    listener({}, command);
  assert.equal(received.length, count);
  for (const command of [
    "exportSvg",
    "showShortcuts",
    "insertEquation",
    "compileEquation",
    "bringToFront",
    "finishTextEditing",
    "presentFromStart",
    "presenterView",
    "duplicateSlide",
  ])
    assert.ok(received.includes(command), command);
});

test("only exact local presentation routes can open a secondary window", () => {
  const token = "9b244a24-6546-491a-a341-fbe6e34c6052";
  for (const role of ["presenter", "audience"]) {
    const hash = `#${role}=${token}`;
    assert.equal(presentationWindowRole(`scislide://app/${hash}`), role);
    assert.equal(
      presentationWindowRole(
        `http://127.0.0.1:5173/${hash}`,
        "http://127.0.0.1:5173/",
      ),
      role,
    );
    for (const value of [
      "scislide://app/",
      `scislide://app/#${role}=short`,
      `scislide://app/${hash}&extra=1`,
      `scislide://app/assets/index.html${hash}`,
      `scislide://app/?url=x${hash}`,
      `https://example.com/${hash}`,
    ])
      assert.equal(presentationWindowRole(value), null);
  }
});

test("JSON export is limited to bounded equation libraries", () => {
  const request = {
    bytes: new TextEncoder().encode(
      JSON.stringify({
        format: "scislide-equation-library",
        version: 1,
        entries: [],
      }),
    ),
    suggestedName: "equations",
    kind: "json",
  };
  assert.equal(validateSaveExport(request).suggestedName, "equations.json");
  assert.throws(() =>
    validateSaveExport({
      ...request,
      bytes: new TextEncoder().encode('{"other":"data"}'),
    }),
  );
  assert.throws(() =>
    validateSaveExport({
      ...request,
      bytes: new TextEncoder().encode("not JSON"),
    }),
  );
  assert.throws(() =>
    validateSaveExport({
      ...request,
      bytes: new Uint8Array(8 * 1024 * 1024 + 1),
    }),
  );
  assert.throws(() =>
    validateSaveExport({ ...request, path: "/tmp/arbitrary.json" }),
  );
});

test("IPC trusts only the exact main document, with a bounded local development origin", () => {
  assert.equal(isTrustedPage("scislide://app/"), true);
  assert.equal(isTrustedPage("scislide://app/index.html#slide-1"), true);
  for (const value of [
    "scislide://app.evil/",
    "scislide://app:80/",
    "scislide://user@app/",
    "scislide://app/assets/foo.js",
    "https://app/",
    "file:///app/index.html",
  ])
    assert.equal(isTrustedPage(value), false, value);
  assert.equal(parseDevUrl("http://127.0.0.1:5173/"), "http://127.0.0.1:5173/");
  for (const value of [
    "https://127.0.0.1:5173/",
    "http://localhost:5173/",
    "http://127.0.0.1:5174/",
    "http://127.0.0.1:5173/else",
    "http://user@127.0.0.1:5173/",
  ])
    assert.throws(() => parseDevUrl(value));
});

test("renderer requests reject external origins and local file access", () => {
  assert.equal(isAllowedRequest("scislide://app/assets/main.js"), true);
  assert.equal(isAllowedRequest("data:image/png;base64,abc"), true);
  assert.equal(isAllowedRequest("blob:scislide://app/example"), true);
  for (const value of [
    "https://example.com/",
    "file:///etc/passwd",
    "blob:https://example.com/example",
    "ws://127.0.0.1:5173/",
  ])
    assert.equal(isAllowedRequest(value), false, value);
  assert.equal(
    isAllowedRequest("ws://127.0.0.1:5173/", "http://127.0.0.1:5173/"),
    true,
  );
  assert.equal(
    isAllowedRequest("ws://127.0.0.1:5174/", "http://127.0.0.1:5173/"),
    false,
  );
});

test("fullscreen permission only accepts the trusted main document", () => {
  const details = { isMainFrame: true, requestingUrl: "scislide://app/" };
  assert.equal(
    allowsFullscreen("fullscreen", "scislide://app/", details),
    true,
  );
  for (const permission of [
    "automatic-fullscreen",
    "media",
    "notifications",
    "clipboard-read",
    "geolocation",
    "unknown",
  ])
    assert.equal(
      allowsFullscreen(permission, "scislide://app/", details),
      false,
    );
  assert.equal(
    allowsFullscreen("fullscreen", "scislide://app/", {
      ...details,
      isMainFrame: false,
    }),
    false,
  );
  assert.equal(
    allowsFullscreen("fullscreen", "scislide://app/", {
      requestingUrl: "scislide://app/",
    }),
    false,
  );
  assert.equal(
    allowsFullscreen("fullscreen", "scislide://app/", {
      ...details,
      requestingUrl: "https://example.com/",
    }),
    false,
  );
  assert.equal(
    allowsFullscreen("fullscreen", "scislide://app/", {
      ...details,
      requestingUrl: "scislide://app/assets/example.svg",
    }),
    false,
  );
  assert.equal(
    allowsFullscreen("fullscreen", "https://example.com/", details),
    false,
  );
  assert.equal(allowsFullscreen("fullscreen", "scislide://app/", null), false);
  assert.equal(
    allowsFullscreen(
      "fullscreen",
      "http://127.0.0.1:5173/",
      { isMainFrame: true, requestingUrl: "http://127.0.0.1:5173/" },
      "http://127.0.0.1:5173/",
    ),
    true,
  );
});

test("save requests expose no arbitrary path or write operation", () => {
  const bytes = new Uint8Array([0x50, 0x4b, 3, 4]);
  const value = validateSaveDocument({
    bytes,
    suggestedName: "../my/deck",
    saveAs: true,
  });
  assert.equal(value.suggestedName, "_my_deck.scislide");
  bytes[0] = 0;
  assert.equal(
    value.bytes[0],
    0x50,
    "validated bytes own an immutable snapshot",
  );
  assert.throws(() =>
    validateSaveDocument({ bytes: new Uint8Array([1]), suggestedName: "x" }),
  );
  assert.throws(() =>
    validateSaveDocument({
      bytes: value.bytes,
      suggestedName: "x",
      path: "/etc/passwd",
    }),
  );
  assert.throws(() =>
    validateSaveDocument({
      bytes: new Uint8Array(64 * 1024 * 1024 + 1),
      suggestedName: "x",
    }),
  );
  assert.equal(
    validateSaveExport({
      bytes: new TextEncoder().encode("%PDF-1.7\n"),
      suggestedName: "deck",
      kind: "pdf",
    }).suggestedName,
    "deck.pdf",
  );
  assert.throws(() =>
    validateSaveExport({
      bytes: new TextEncoder().encode("hello"),
      suggestedName: "deck",
      kind: "pdf",
    }),
  );
  assert.throws(() =>
    validateSaveExport({
      bytes: new TextEncoder().encode("hello"),
      suggestedName: "deck",
      kind: "exe",
    }),
  );
});

test("PowerPoint export accepts bounded ZIP bytes with a safe .pptx filename", () => {
  const bytes = new Uint8Array([0x50, 0x4b, 3, 4, 20, 0]);
  const value = validateSaveExport({
    bytes,
    kind: "pptx",
    suggestedName: "../Scientific talk.pdf",
  });
  assert.equal(value.kind, "pptx");
  assert.equal(value.suggestedName, "_Scientific talk.pdf.pptx");
  assert.deepEqual(value.bytes, Buffer.from(bytes));
  for (const invalid of [
    new Uint8Array([0x50, 0x4b]),
    new Uint8Array([0x50, 0x4b, 0, 0]),
    new TextEncoder().encode("<svg></svg>"),
  ])
    assert.throws(
      () =>
        validateSaveExport({
          bytes: invalid,
          suggestedName: "deck",
          kind: "pptx",
        }),
      /Invalid PowerPoint/,
    );
  assert.throws(() =>
    validateSaveExport({
      bytes,
      kind: "pptx",
      suggestedName: "deck",
      path: "/tmp/arbitrary.pptx",
    }),
  );
});

test("equation compilation only accepts bounded renderer parameters", () => {
  const valid = {
    jobId: "equation-1",
    source: "x^2",
    preamble: "\\usepackage{amsmath}",
    engine: "latex",
    fontSize: 48,
    color: "#17263c",
    displayMode: true,
  };
  assert.deepEqual(validateCompile(valid), valid);
  for (const changed of [
    { command: "sh" },
    { engine: "pdflatex" },
    { jobId: "../escape" },
    { color: "url(file:///a)" },
    { fontSize: Infinity },
    { displayMode: "true" },
    { source: "x".repeat(65537) },
    { preamble: "x".repeat(32769) },
  ])
    assert.throws(() => validateCompile({ ...valid, ...changed }));
});

test("suggested save names avoid Windows devices and preserve ordinary titles", () => {
  for (const name of [
    "CON",
    "prn",
    "AUX.scislide",
    "nul.tar.gz",
    "COM1",
    "COM9.pdf",
    "LPT1",
    "LPT9.svg",
    "COM¹",
    "COM².scislide",
    "COM³",
    "LPT¹",
    "LPT².pdf",
    "LPT³",
  ]) {
    assert.ok(suggestedName(name, "scislide").startsWith("_"), name);
  }
  assert.equal(suggestedName("NUL.pdf", "pdf"), "_NUL.pdf");
  assert.equal(suggestedName("CON.scislide", "scislide"), "_CON.scislide");
  assert.equal(suggestedName("COM10", "scislide"), "COM10.scislide");
  assert.equal(suggestedName("Conclusion", "pdf"), "Conclusion.pdf");
  assert.equal(
    suggestedName("우주론 발표", "scislide"),
    "우주론 발표.scislide",
  );
});

test("custom app resource paths reject escaped paths outside dist", async () => {
  const temporary = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), "scislide-host-test-")),
  );
  const dist = path.join(temporary, "dist");
  try {
    await fs.mkdir(dist);
    await fs.writeFile(path.join(dist, "index.html"), "<html></html>");
    await fs.writeFile(path.join(temporary, "secret.txt"), "secret");
    assert.equal(
      await resolveAsset("scislide://app/", dist),
      path.join(dist, "index.html"),
    );
    for (const value of [
      "scislide://app/%2e%2e%2fsecret.txt",
      "scislide://app/%5c..%5csecret.txt",
      "file:///etc/passwd",
      "scislide://other/index.html",
    ])
      await assert.rejects(resolveAsset(value, dist));
  } finally {
    await fs.rm(temporary, { recursive: true, force: true });
  }
});

test("custom app resources reject file symlinks outside dist", async (context) => {
  const temporary = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), "scislide-host-symlink-test-")),
  );
  context.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const dist = path.join(temporary, "dist");
  await fs.mkdir(dist);
  await fs.writeFile(path.join(temporary, "secret.txt"), "secret");
  try {
    await fs.symlink(
      path.join(temporary, "secret.txt"),
      path.join(dist, "leak.txt"),
      "file",
    );
  } catch (error) {
    if (process.platform === "win32" && error.code === "EPERM") {
      context.skip("This Windows account cannot create file symbolic links.");
      return;
    }
    throw error;
  }
  await assert.rejects(resolveAsset("scislide://app/leak.txt", dist));
});

test("native menu availability accepts only bounded fixed boolean states", () => {
  const items = new Map(
    buildMenuTemplate("darwin", () => {})
      .flatMap((menu) => menu.submenu ?? [])
      .filter((item) => item.id)
      .map((item) => [item.id, item]),
  );
  const menu = { getMenuItemById: (command) => items.get(command) };
  assert.deepEqual(
    validateCommandAvailability({ save: false, showShortcuts: true }),
    { save: false, showShortcuts: true },
  );
  for (const value of [
    null,
    [],
    true,
    { save: "false" },
    { executeShell: true },
    { constructor: false },
    JSON.parse('{"__proto__":true}'),
    { moveSlideUp: true },
  ]) {
    assert.throws(() => validateCommandAvailability(value));
    assert.throws(() => setMenuCommandAvailability(menu, value));
  }
  assert.equal(isMenuCommandEnabled(menu, "save"), true);
  setMenuCommandAvailability(menu, { save: false, showShortcuts: true });
  assert.equal(isMenuCommandEnabled(menu, "save"), false);
  assert.equal(isMenuCommandEnabled(menu, "showShortcuts"), true);
  assert.equal(isMenuCommandEnabled(menu, "presenterView"), false);
  assert.equal(isMenuCommandEnabled(menu, "executeShell"), false);
  assert.equal(isMenuCommandEnabled(null, "save"), false);
  setMenuCommandAvailability(menu, { save: true });
  assert.equal(isMenuCommandEnabled(menu, "save"), true);
  assert.equal(isMenuCommandEnabled(menu, "showShortcuts"), true);
});

test("sandbox preload validates availability before forwarding fixed menu state", async () => {
  let api;
  const invoked = [];
  vm.runInNewContext(
    await fs.readFile(path.join(__dirname, "preload.cjs"), "utf8"),
    {
      process: { platform: "darwin" },
      require: () => ({
        contextBridge: {
          exposeInMainWorld: (_name, value) => {
            api = value;
          },
        },
        ipcRenderer: {
          invoke: async (channel, value) => invoked.push([channel, value]),
        },
      }),
    },
  );
  for (const value of [
    undefined,
    null,
    [],
    5,
    { save: "false" },
    { run: true },
    { moveSlideUp: true },
    JSON.parse('{"__proto__":false}'),
  ]) {
    assert.throws(() => api.setCommandAvailability(value));
  }
  assert.equal(invoked.length, 0);
  await api.setCommandAvailability({
    save: false,
    toggleInspector: true,
    showShortcuts: true,
  });
  assert.equal(invoked[0][0], "scislide:set-command-availability");
  assert.deepEqual(JSON.parse(JSON.stringify(invoked[0][1])), {
    save: false,
    toggleInspector: true,
    showShortcuts: true,
  });
});

test("availability IPC trusts registered editors and disabled native commands cannot dispatch", async () => {
  const handlers = new Map();
  const sent = [];
  const items = new Map(
    buildMenuTemplate("linux", () => {})
      .flatMap((menu) => menu.submenu ?? [])
      .filter((item) => item.id)
      .map((item) => [item.id, item]),
  );
  const menu = { getMenuItemById: (command) => items.get(command) };
  const frame = { url: "scislide://app/" };
  const contents = {
    mainFrame: frame,
    getURL: () => frame.url,
    isDestroyed: () => false,
    send: (channel, command) => sent.push([channel, command]),
  };
  const window = { webContents: contents, isDestroyed: () => false };
  const electron = {
    app: {
      setName() {},
      enableSandbox() {},
      isPackaged: true,
      requestSingleInstanceLock: () => false,
      quit() {},
    },
    protocol: { registerSchemesAsPrivileged() {} },
    BrowserWindow: { getFocusedWindow: () => window },
    Menu: { getApplicationMenu: () => menu },
    ipcMain: {
      on() {},
      handle: (channel, action) => handlers.set(channel, action),
    },
  };
  const context = vm.createContext({
    require: (name) => (name === "electron" ? electron : require(name)),
    process: { platform: "linux", env: {} },
    URL,
    __dirname,
    testWindow: window,
  });
  vm.runInContext(
    await fs.readFile(path.join(__dirname, "main.cjs"), "utf8"),
    context,
  );
  vm.runInContext(
    "editorWindows.set(testWindow.webContents, {window:testWindow, commandAvailability:{}}); registerIpc();",
    context,
  );
  const update = handlers.get("scislide:set-command-availability");
  const trusted = { sender: contents, senderFrame: frame };
  update(trusted, { save: false, showShortcuts: true });
  assert.equal(items.get("save").enabled, false);
  assert.throws(
    () => update({ ...trusted, sender: {} }, { save: true }),
    /main window/,
  );
  assert.throws(
    () =>
      update({ ...trusted, senderFrame: { url: frame.url } }, { save: true }),
    /main window/,
  );
  frame.url = "https://example.com/";
  assert.throws(() => update(trusted, { save: true }), /main window/);
  frame.url = "scislide://app/#presenter=12345678901234567890";
  assert.throws(() => update(trusted, { save: true }), /main editor/);
  frame.url = "scislide://app/";
  assert.throws(() => update(trusted, { executeShell: true }), /fixed command/);
  vm.runInContext('sendCommand("save"); sendCommand("executeShell");', context);
  assert.equal(sent.length, 0);
  update(trusted, { save: true });
  vm.runInContext('sendCommand("save");', context);
  assert.deepEqual(sent, [["scislide:command", "save"]]);
});
