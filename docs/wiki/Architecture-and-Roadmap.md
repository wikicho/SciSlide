# Architecture and roadmap

SciSlide shares a React and TypeScript editor between the browser and Electron. This page describes the development source and its roadmap.

## Application structure

```text
React editor
  ├─ Slide navigator, canvas, toolbar, inspector, and dialogs
  ├─ Typed document model and immutable undo/redo history
  ├─ Shared SVG scene → editor, slideshow, PDF/SVG exports
  ├─ Equation services → MathJax SVG or saved Local LaTeX SVG
  └─ Platform adapter
       ├─ Browser downloads, file input, IndexedDB recovery
       └─ Electron preload → native files, menus, presenter, host tools
```

| Area           | Current implementation                                                                         |
| -------------- | ---------------------------------------------------------------------------------------------- |
| User interface | React 19 and TypeScript; SVG scene with HTML editing controls                                  |
| Mathematics    | Bundled MathJax 4 profiles with Modern, STIX Two, and Fira Math fonts                          |
| Installed TeX  | Explicit compile/apply workflow through Linux and macOS isolation adapters                     |
| Persistence    | Versioned ZIP/JSON `.scislide` archives with embedded resources                                |
| Export         | PowerPoint with editable text/shapes and graphics; jsPDF/svg2pdf.js for PDF; current-slide SVG |
| Desktop        | Electron with a narrow isolated preload bridge                                                 |
| Packaging      | macOS arm64/x64 PKG, Windows x64 setup/portable ZIP, Linux x64 DEB                             |

The renderer does not import Node.js or Electron APIs directly. The desktop host validates structured requests and keeps file destinations selected through native dialogs. Opening a presentation does not run its equation source or host commands. Local LaTeX compilation and AI generation require explicit user actions.

The editor coordinates document state in `App.tsx`. `EditorToolbar` renders editor commands, `CanvasStage` measures the viewport and provides stable scene event handlers, and `EditorDialogs` loads optional figure and utility dialogs when opened. `useDocumentHistory` owns edit snapshots and undo/redo. `useCanvasGestures` owns pointer capture, drag previews, snapping, and transform commits. `usePresentationSession` owns playback navigation and window messaging, while `EditorPresentation` renders the in-editor views. `useRecoverySync` manages initial recovery, autosave, and storage status. `useLocalTexCompiler` owns detection and compile jobs. `DocumentInspector` renders slide transitions, master links, deck typography, and page numbers.

See [Development](Development) for source directories and commands.

## Native document format

The native file format is **0.5.0**. A `.scislide` file is a ZIP container:

```text
presentation.scislide
  ├─ manifest.json
  ├─ document.json
  ├─ assets/
  └─ renders/
```

- `manifest.json` identifies the document and rendering profiles, and indexes embedded resources with their size, media type, and SHA-256 digest.
- `document.json` contains slides, ordered objects, source text, equation configuration, slide notes, themes, and presentation settings.
- `assets/` contains imported figures and embedded video.
- `renders/` contains successful outlined SVG results for Local LaTeX equations.

Objects retain editable source, position, size, rotation, and supported styling. Array order determines stacking. Figure crops are normalized source coordinates; insets are independent figures sharing the original asset. Groups are flat memberships rather than nested transform trees.

MathJax equations render from their source and bundled profiles. The editor lazily starts a dedicated Web Worker to convert equations to SVG. The worker loads the STIX Two engine, then loads Fira Math or Latin Modern vector data the first time each font is used. The headless CLI runs the same conversion directly. Saved Local LaTeX renders can be viewed on another computer without installing the original TeX packages, while recompilation requires a supported environment. A stale or missing local render needs an explicit recompile; importing a deck never compiles it automatically.

Formats **0.1.0–0.4.0** migrate on opening. Saving writes format 0.5.0. Use **Save As** to keep an older original. Earlier applications that only understand older formats cannot necessarily read new saves.

Workspace recovery, unfinished equation drafts, and the personal equation library are local editor data stored separately from saved presentations. IndexedDB recovery snapshots reference shared media by SHA-256. Workspace and history writes publish their references and media together, and the last reference releases the media. Existing recovery records can be opened and are converted on save. A readable legacy history row is removed only after migration commits and its original contents still match. See [Getting started](Getting-Started) and [Equations and fonts](Equations-and-Fonts).

## Current capabilities

- Theme chooser, editable layout galleries, linked masters, media placeholders, and drag-and-drop slide ordering.
- Direct text editing with inline math, drawing, group scaling and rotation, layers, smart guides, alignment, and equal spacing.
- SVG/PNG/JPEG figures, rasterized PDF page import, reversible crop, insets, and figure replacement.
- Editable multi-series charts with error bars, ordinary diagrams, and Feynman diagrams.
- MathJax font/package profiles, a personal equation library, and isolated installed-package compilation on supported Linux and macOS systems.
- Embedded MP4/WebM video, click-triggered builds, slide transitions, object motion, backup and handout roles, and a separate presenter display with synchronized pointer and pen.
- Native save/open, PowerPoint import, PowerPoint/PDF/SVG export, workspace recovery, and installed AI CLI drafts.
- Platform-specific shortcuts using Keynote, PowerPoint, and Impress conventions where the corresponding action exists.
- Inline equation popups, auto-growing text frames, and committed text size/frame inputs.
- Update CLI checks and SHA-256-verified installer downloads, with three-part and four-part app versions; installation remains separate.
- Headless agent CLI for native deck creation/editing, schema discovery, validation, unpack/pack and SVG/PDF export.
- **P1 shortcuts:** shared renderer/native command metadata and live native menu availability; canvas object traversal; independent Inspector/Objects & Layers focus; macOS thumbnail reordering; focused-slide duplication; and consistent presentation key ownership/repeat policy.

See [Shortcut specification](Shortcut-Specification) for remaining P2/P3 requirements. Physical-platform validation of native application/window roles remains required.

## Planned work

| Direction            | Remaining work                                                                                                            |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Distribution         | Signing/notarization, automatic updates, hosted APT repository, Snap distribution, and broader physical-device validation |
| Document tooling     | Richer migration documentation and expanded Git collaboration workflows                                                   |
| Scientific authoring | Shared deck macros, linked equation-library entries, citations/BibTeX, and more chart types                               |
| Layout               | Nested groups, attached connectors, and editable freehand paths                                                           |
| Figures              | Preservation of original PDF vectors and expanded provenance tools                                                        |
| Presentation         | Advanced animation and a dedicated build-order panel                                                                      |
| Host tools           | A Windows Local LaTeX isolation adapter and authorized home-installed TeX resources                                       |
| Interchange          | Broader PPTX compatibility, editable Office equations/media/animations, standalone HTML export and collaboration          |
| Project governance   | A selected project license and dedicated contribution/security documents                                                  |

The [project specification](https://github.com/wikicho/SciSlide/blob/main/docs/specifications/project.md) records broader requirements. [Release notes](https://github.com/wikicho/SciSlide/releases) describe the builds available for download.

[Home](Home) · [Development](Development) · [Troubleshooting](Troubleshooting)
