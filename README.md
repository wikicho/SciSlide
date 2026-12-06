# SciSlide

A scientific presentation editor with editable equations, vector output, and an Electron desktop host.

[Documentation Wiki](https://github.com/wikicho/SciSlide/wiki) · [Downloads](https://github.com/wikicho/SciSlide/releases/tag/v0.7.5) · [Report an issue](https://github.com/wikicho/SciSlide/issues)

This source tree builds the **0.7.7-preview.1** local development preview. It retains the larger presenter notes and compact timer from 0.7.5, with editable charts and diagrams, reusable and linked layouts, group geometry, and new presentation controls. The GitHub download links below are for the published 0.7.5 release.

Version **0.7.5** gives speaker notes a larger, scrollable pane and moves the presentation timer into a compact overlay with controls for target time, pause, and reset. The [0.7.4 release](https://github.com/wikicho/SciSlide/releases/tag/v0.7.4) improved windowed canvas zoom and recovery history. The [0.7.3 release notes](https://github.com/wikicho/SciSlide/releases/tag/v0.7.3) describe the PowerPoint export fixes. The Keynote import improvements are described in the [0.7.2 release notes](https://github.com/wikicho/SciSlide/releases/tag/v0.7.2). It includes the macOS fullscreen audience placement fix from [0.7.1](https://github.com/wikicho/SciSlide/releases/tag/v0.7.1). See the [previous 0.6.10 release](https://github.com/wikicho/SciSlide/releases/tag/v0.6.10) for the save and recovery improvements.

See the [v0.7.5 release notes](docs/releases/v0.7.5.md) and the [improvement status audit](docs/specifications/improvement-status-2026-11-14.md) for completed work, remaining checks and the distinction between source changes and installed-build validation.

The shared React/TypeScript editor runs in a browser or Electron. MathJax provides immediate equation previews and font-aware inline formulas inside text; the desktop app can explicitly compile equations with installed LaTeX or XeLaTeX on supported Linux and macOS systems. Fourteen existing starter layouts combine scientific structure with minimal Keynote-inspired composition; the **Keynote White** theme adds a dedicated set of fifteen coordinated layouts. Drawing, groups, smart guides, equal-spacing commands and an object/layer list help compose slides. Figures support SVG/PNG/JPEG import and PDF page selection, reversible cropping, enlarged insets and replacement without rebuilding the layout. A personal equation library, separate presenter display and recovery of unfinished equation drafts extend the authoring workflow. The included three-slide cosmology deck uses synthetic demonstration data. Compatible installed AI CLIs generate editable slide drafts. Deck-wide page numbers, embedded video, and ordered click-triggered builds remain available.

v0.6.2 introduced platform-specific keyboard shortcuts: Keynote conventions on macOS, PowerPoint on Windows and LibreOffice Impress on Ubuntu/Linux. Native menus, toolbar hints and shortcut help use the same bindings. Drag-and-drop slide ordering remain available; local installer output now uses versioned release directories.

v0.6.4 adds PowerPoint export and three editable starter themes. v0.6.3.1 added isolated Local LaTeX compilation on macOS and a headless agent CLI for native deck editing and SVG/PDF export.

v0.6.3 added canvas Tab/Shift+Tab object selection, independent Inspector/Objects & Layers toggles, macOS thumbnail reorder keys, focused-thumbnail duplication, and consistent presentation key ownership/repeat behavior. It also added inline equation popups, improved text frame controls, a Linux equation compile shortcut and verified installer downloads through the update CLI.

Local installers default to `release/v<version>/macos/`, `windows/` or `linux/`. Unpacked apps use `release/work/v<version>/`, and historical builds remain under `release/archive/`. An explicit `--out` keeps its exact directory. See the [release directory guide](docs/RELEASE.md) for organization, rollback and packaging guarantees.

## Download desktop builds

The **v0.7.5 development prerelease** downloads are provided through [GitHub Releases](https://github.com/wikicho/SciSlide/releases/tag/v0.7.5):

| System                            | Download                                                                                                                                                                                                                                             |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| macOS Apple Silicon (M1 or later) | [arm64 `.pkg`](https://github.com/wikicho/SciSlide/releases/download/v0.7.5/SciSlide-0.7.5-macos-arm64-unsigned.pkg)                                                                                                                                 |
| macOS Intel                       | [x64 `.pkg`](https://github.com/wikicho/SciSlide/releases/download/v0.7.5/SciSlide-0.7.5-macos-x64-unsigned.pkg)                                                                                                                                     |
| Windows Intel/AMD x64             | [setup `.exe`](https://github.com/wikicho/SciSlide/releases/download/v0.7.5/SciSlide-0.7.5-windows-x64-setup-unsigned.exe) · [portable `.zip`](https://github.com/wikicho/SciSlide/releases/download/v0.7.5/SciSlide-0.7.5-windows-x64-portable.zip) |
| Linux Intel/AMD x64               | [`.deb` / amd64](https://github.com/wikicho/SciSlide/releases/download/v0.7.5/SciSlide-0.7.5-linux-x64.deb)                                                                                                                                          |

The release workflow produces matching SHA-256 checksum files and installation instructions alongside the packages. macOS installers are unsigned and unnotarized; Windows distributions are unsigned. System security policies may block installation or launch. See the [macOS](desktop/MACOS.md), [Windows](desktop/WINDOWS.md) or [Linux](desktop/LINUX.md) installation guide and the [v0.7.5 release notes](docs/releases/v0.7.5.md). Node.js and TeX are not required for MathJax editing.

The **SciSlide development release** workflow runs when versioned release notes in `docs/releases/` change on `main`, builds all five distributions from that commit, verifies architecture/checksums and publishes one `v<package-version>` development prerelease with all distributions, checksums and platform guides. Manual dispatch remains available for a requested `main` commit; its publication option defaults off. Packaging and automated checks do not replace complete physical-device validation.

## Getting Started

Use Node.js 24 and the pnpm version pinned in `package.json`. Install the dependencies, then launch the desktop app:

```sh
pnpm install
pnpm desktop
```

`desktop` builds the editor and opens an Electron window. During development, the following command starts Vite and Electron together:

```sh
pnpm desktop:dev
```

You can also run the web editor or create a static build:

```sh
pnpm dev
# Open http://127.0.0.1:5173/

pnpm build
pnpm preview
```

`dist/` contains the built static app. Serve the web version through a web server. Electron opens the bundled editor at `scislide://app/` without a separate web server. Equation data and MathJax fonts are bundled; editing does not connect to a CDN or remote equation service. The web version does not include a service worker or an installable PWA.

## Desktop Packaging

```sh
pnpm desktop:package
```

This creates an app for the current operating system and CPU architecture in `release/work/v<version>/`. For the current development version on Linux x64, launch `release/work/v0.7.7-preview.1/SciSlide-linux-x64/scislide`. Use `--platform`, `--arch`, and `--out` to specify a target, and explicitly pass `--overwrite` to replace existing output. The app includes the editor, Electron runtime, desktop host, and dependency licenses. A TeX distribution is not bundled.

Build a **Linux x64 `.deb` package** on Debian/Ubuntu with `dpkg-deb` installed:

```sh
pnpm desktop:package:linux --arch=x64
```

This creates `release/v0.7.7-preview.1/linux/SciSlide-0.7.7-preview.1-linux-x64.deb`, its SHA-256 file and `LINUX-INSTALL.md`. The complete app folder is kept separately at `release/work/v0.7.7-preview.1/SciSlide-linux-x64/`. Paths follow the package version; `--out` selects an exact custom output directory for both installers and the app. Debian's architecture name is **amd64**. Verify and install the local package:

```sh
cd release/v0.7.7-preview.1/linux
sha256sum -c SciSlide-0.7.7-preview.1-linux-x64.deb.sha256
sudo apt install ./SciSlide-0.7.7-preview.1-linux-x64.deb
scislide
```

The package installs in `/opt/scislide` and adds a desktop-menu launcher and icon. Remove it with `sudo apt remove scislide`. Ubuntu 24.04 x64 is the packaging target. No SciSlide APT repository is currently provided: package-name installation and automatic APT updates require a separately hosted signed repository. **Snap distribution remains planned**, with host-installed TeX/AI access requiring confinement design and review.

See the [Linux installation and build guide](desktop/LINUX.md) for updates, optional host tools and current limits. The manually started **Linux x64 development packages** workflow checks hashes, package metadata and extracted x64 payloads, then uploads artifacts for 30 days. An explicit publication option creates a new `v<version>-linux-dev.<number>` GitHub development prerelease; normal runs do not publish. Packaging checks do not replace installed Ubuntu desktop validation.

Build both **Apple Silicon and Intel macOS `.pkg` installers** with:

```sh
pnpm desktop:package:mac
# One architecture:
pnpm desktop:package:mac --arch=arm64
```

The current source defaults to output paths `release/v0.7.7-preview.1/macos/SciSlide-0.7.7-preview.1-macos-arm64-unsigned.pkg` and `release/v0.7.7-preview.1/macos/SciSlide-0.7.7-preview.1-macos-x64-unsigned.pkg`. Each installer also has a SHA-256 checksum file. The installation location is `/Applications/SciSlide.app`. See the [macOS installation guide](desktop/MACOS.md) for architecture selection and current limitations.

The default `.pkg` implementation uses [Electron's official pure JavaScript packaging](https://packages.electronjs.org/osx-sign/v2.6.0/index.html#pure-javascript-packaging), so it also works on Linux. On macOS with Xcode Command Line Tools, use `pnpm desktop:package:mac --implementation=native` to package with Apple's `pkgbuild` and `productbuild`. **Both methods produce development installers without Developer ID signing or notarization.** macOS security policies may block installation or launch. The packaging process does not change system security settings.

The repository's **macOS development installers** Actions workflow builds the editor once on a macOS runner and creates native `.pkg` installers for both architectures. It runs when packaging configuration changes or through Actions' **Run workflow** control. The versioned artifacts contain the installer, checksum, and installation guide for each architecture and are retained for 30 days. No additional secrets or Apple account are used. Installation, editing, file saving, and export on a physical Mac, along with signed distribution, require separate validation.

Build **Windows x64** distributions on Windows with Inno Setup 6.7 or later:

```sh
pnpm desktop:package:win
# Portable ZIP only; also supported from Linux and macOS:
pnpm desktop:package:win --portable-only
```

This command always targets **Intel/AMD x64**, regardless of the build host. The current source creates `release/v0.7.7-preview.1/windows/SciSlide-0.7.7-preview.1-windows-x64-setup-unsigned.exe` and `release/v0.7.7-preview.1/windows/SciSlide-0.7.7-preview.1-windows-x64-portable.zip`, with SHA-256 checksum files. The installer uses an x64 bootstrap executable, installs for the current user under `%LOCALAPPDATA%\Programs\SciSlide`, and adds a Start menu shortcut. The portable ZIP contains the complete app folder; extract it and launch `SciSlide-win32-x64/scislide.exe`. No Node.js or TeX installation is needed to run MathJax editing.

See the [Windows installation and build guide](desktop/WINDOWS.md) for compiler selection, checksums and platform limits. The **Windows x64 development distributions** Actions workflow builds on a Windows x64 runner, verifies the executable architectures and hashes, and checks installation/uninstallation in a temporary directory. Its versioned downloadable artifacts contain both distributions and are retained for 30 days. Windows 10 or later is required; physical Windows 10/11 editing and export validation remains open. Local LaTeX compilation is currently disabled on Windows.

**Windows distributions are unsigned development builds.** Windows security policies may block installation or launch. Automatic updates, macOS notarization, Windows signing, and complete distribution validation across all three operating systems remain future work.

## Command-line update downloads

v0.6.4 packages include an update CLI. Published v0.6.2 installers need to be replaced with a build containing this feature before using it.

**Upgrading from v0.6.3:** download and install v0.6.3.1 directly from the release page. The old update CLI accepts only three-part versions and ignores this four-part release tag. The v0.6.3.1 CLI supports both three-part and four-part versions; installer execution remains a separate step.

```sh
scislide --check-update
scislide --update
scislide --update --output "$HOME/Downloads"
scislide --update --stable
```

The CLI checks [SciSlide's GitHub Releases](https://github.com/wikicho/SciSlide/releases), compares the installed version, and selects the matching Linux x64 `.deb`, Windows x64 setup `.exe`, or macOS arm64/x64 `.pkg`. Development prereleases are included by default; `--stable` restricts the check to stable releases. A current or newer installed version is kept. Downloads go to `~/Downloads/SciSlide-updates` unless `--output` selects another directory.

Downloaded installers are checked against their SHA-256 metadata/checksum before the CLI reports success. It prints the saved path and installation command; run that command when ready to install. Existing unrelated files are preserved, and failed or invalid downloads are cleaned up. `--check-update` only checks availability.

On Debian/Ubuntu, the installed `scislide` command provides this workflow. Portable packages include `bin/scislide` or `bin/scislide.cmd`; macOS installers retain a launcher inside the app. See the [Linux](desktop/LINUX.md), [macOS](desktop/MACOS.md), and [Windows](desktop/WINDOWS.md) guides for the exact paths. The bundled Electron runtime runs the CLI without opening the editor or requiring a separate Node installation.

From a source checkout with Node.js installed:

```sh
node desktop/update-cli.mjs --check-update
node desktop/update-cli.mjs --update
```

## Headless CLI for AI agents

**Included in v0.6.3.1:** agents can create, inspect, validate and edit native presentations through JSON, import local figures, and export SVG/PDF without opening the editor or using computer-use automation. Previously published v0.6.3 packages contain the update CLI only.

```sh
scislide --cli schema
scislide --cli create --title "Research talk" --layout blank --output talk.scislide
scislide --cli create --poster A1 --orientation landscape --columns 2 --output poster.scislide
scislide --cli apply talk.scislide --ops edits.json --output revised.scislide
scislide --cli export revised.scislide --format pdf --output talk.pdf
```

Commands return structured JSON and stable native IDs. Batches are validated before saving, with dry-run and file-hash checks available. `pnpm build:cli` also produces a standalone `dist-cli/` directory that runs with Node.js 22 or later and no desktop app or npm dependencies. See the [agent CLI guide](docs/AGENT_CLI.md) for the command contract, stdin workflows, local figures, installation paths, export limits, and a complete [edit example](examples/agent-edits.json).

## Using the Editor

SciSlide starts with **Choose your theme**. Select **Scientific**, **Minimal White**, **Minimal Black**, **Navy**, **Keynote White**, **Geometric**, **Dune**, or **Ocean**, then choose **Create presentation** to begin with one editable title slide. Geometric, Dune and Ocean offer simple, editable covers inspired by common presentation design styles. Keynote White starts with a white background, black text and bundled Inter typography, and **New slide** opens its coordinated fifteen-layout gallery. The other themes retain the existing fourteen-layout picker. Added layouts and blank slides inherit the selected theme. Use **Open presentation** to open a `.scislide` file or import a PowerPoint `.pptx` file, **Resume previous work** to continue a recovered workspace, or **Explore demo** to try the sample deck. The chooser preserves recovered work until you explicitly choose how to continue. **New presentation** opens the chooser again; **Cancel** returns to the current deck.

In the Electron desktop app, **Open** accepts multiple `.scislide` and `.pptx` files and opens each in its own editor window. Opening another file keeps the current document and its unsaved edits in place. File-manager opens and command-line file arguments also use separate windows; opening the same `.scislide` file again focuses its existing window. Each window has its own Save destination, Undo history, local workspace recovery and close confirmation. Native menu commands follow the focused editor. Recently edited documents remain available in the shared recovery history.

**Research posters:** select **Poster** on the start screen, choose **A0** (841 × 1189 mm) or **A1** (594 × 841 mm), set portrait or landscape orientation, and choose a **2-column** or **3-column** template. **Create poster** opens a white research layout with editable title, authors, affiliations, sections and figure placeholders. Use **Choose poster layout** to add another layout or a blank poster at the same paper size. Poster editing supports zoom up to 600% of Fit; scroll to move around the enlarged canvas. Save and reopen posters as `.scislide` files, including local recovery, and export PDF at the selected physical size. Imported raster images retain their source resolution, so check figure quality before large-format printing.

Double-click a text box to edit directly on the slide, or select it and press **Enter**. New text boxes open ready for typing. **Enter** inserts a new line; **Ctrl / ⌘ + Enter** or clicking outside finishes the edit, and **Escape** cancels it. Each completed edit is one undo step. Korean IME input, plain-text paste, alignment, font size, rotation and canvas zoom are supported. The Inspector remains available for text and formatting; equations continue to use the LaTeX source editor.

**Inline equation editor:** while typing in a text box, press **Ctrl+Shift+M** (**⌘+Shift+M** on macOS) to open a LaTeX popup with a live preview. Enter `U(1)` and apply to insert `$U(1)$` at the caret, keeping the surrounding prose. The same shortcut edits the equation containing the caret; double-clicking a rendered inline equation also opens its popup. **Escape** cancels the popup and returns to the original text selection. Typing `$U(1)$` directly stays in the text field without opening a popup. Type `\$` for a literal dollar sign. The Inspector's text field supports the same workflow.

Text frames grow vertically to fit their content and follow loaded-font metrics. Dragging or resizing keeps rotated text in place. The Inspector's text size and frame width/height fields commit on Enter or blur; Escape cancels a pending value. Text alignment stays in the Inspector, and equal-gap distribution remains available in the toolbar.

1. Select a slide from the thumbnails on the left. On narrow screens, use the slide selector above the canvas.
2. Add objects with **Text / Equation / Figure / Video**. Figures support SVG, PNG, JPEG and PDF pages; videos support local MP4 and WebM files.
3. Click and drag an object to move it. Use a corner handle to resize it or the round rotation handle to turn it. Hold **Shift** while rotating to snap in 15° increments. Enter exact position, rotation, and color values in the Inspector.
4. Select an equation, then choose **MathJax · Live preview** or **Local LaTeX · Installed packages**. Equation source and previews are not applied to the slide until you click **Apply equation**.
5. Desktop **Open / Save / Save As** use native file dialogs. Save updates the current `.scislide` file or prompts for a location for a new or imported presentation. Save As lets you choose a new path. The web version downloads the source file.
6. Use **Present** for the slideshow, and **Export** to save all slides as **PowerPoint (.pptx)** or PDF, or the current slide as SVG.

The desktop menu provides New Presentation, Open, Save, Save As, object editing, presentation mode, PowerPoint/PDF/SVG export and keyboard shortcut help. A successful save notification appears after the native file write completes. The web version distinguishes starting a download from completing a save to disk.

**PowerPoint import:** use **Open presentation** or drop one `.pptx` file onto the canvas. The import retains slide dimensions and order, speaker notes, editable text and basic shapes, and supported embedded images. Supported Office Math formulas become editable inline LaTeX. An embedded PNG, JPEG or SVG fallback can preserve a formula's appearance when the formula cannot be converted. The import report lists omitted or simplified content by slide number. Save the result as a `.scislide` file.

**PowerPoint export:** text and shapes remain editable, while equations and figures are embedded graphics. Slides keep their dimensions, order, page numbers and speaker notes. Equation graphics cannot be edited as Office equations. Install the deck's text fonts on the computer running PowerPoint to avoid font substitution. Click builds export in their final state, and videos become static placeholders. Keep a `.scislide` source file to continue editing LaTeX, crops and SciSlide-specific settings. See [Export and presenting](docs/wiki/Export-and-Presenting.md) for details.

## Keyboard Shortcuts

The [Keyboard Shortcut Specification](docs/specifications/keyboard-shortcuts.md) defines the Keynote mapping, current exceptions, context rules, remaining additions and acceptance criteria. The tables below describe the current bindings.

SciSlide detects the host operating system and uses **Command (⌘)** on macOS or **Ctrl** on Ubuntu/Linux and Windows. **Option (⌥)** is the macOS equivalent of **Alt**. Toolbar hints, native menus and **Keyboard shortcuts** show the current platform's bindings. The help dialog's platform tabs change only the reference being displayed.

For supported actions, macOS follows [Keynote](https://support.apple.com/en-gb/guide/keynote/tanfde4a3e6d/mac), Windows follows [PowerPoint](https://support.microsoft.com/en-us/accessibility/powerpoint/use-keyboard-shortcuts-to-create-powerpoint-presentations), and Ubuntu/Linux follows [LibreOffice Impress](https://help.libreoffice.org/latest/en-US/text/simpress/04/01020000.html). SciSlide keeps its own export commands. Linux equation insertion uses **Alt+Shift+E**, following LibreOffice's [Formula Object shortcut](https://help.libreoffice.org/latest/en-US/text/shared/01/04160300.html).

| Action                                 | macOS                         | Ubuntu / Linux                  | Windows               |
| -------------------------------------- | ----------------------------- | ------------------------------- | --------------------- |
| New presentation                       | ⌘+N                           | Ctrl+N                          | Ctrl+N                |
| Open presentation                      | ⌘+O                           | Ctrl+O                          | Ctrl+O                |
| Save                                   | ⌘+S                           | Ctrl+S                          | Ctrl+S                |
| Save as                                | ⌘+Option+Shift+S              | Ctrl+Shift+S                    | Ctrl+Shift+S          |
| Undo                                   | ⌘+Z                           | Ctrl+Z                          | Ctrl+Z                |
| Redo                                   | ⌘+Shift+Z                     | Ctrl+Y                          | Ctrl+Y                |
| Copy / Cut / Paste                     | ⌘+C / X / V                   | Ctrl+C / X / V                  | Ctrl+C / X / V        |
| Select all objects                     | ⌘+A                           | Ctrl+A                          | Ctrl+A                |
| Duplicate selection or slide           | ⌘+D                           | Shift+F3                        | Ctrl+D                |
| Duplicate current slide                | —                             | —                               | Ctrl+Shift+D          |
| Open the new-slide layout chooser      | ⌘+Shift+N                     | Ctrl+M                          | Ctrl+M                |
| Insert equation                        | ⌘+Option+E                    | Alt+Shift+E                     | Alt+=                 |
| Insert/edit inline equation            | ⌘+Shift+M                     | Ctrl+Shift+M                    | Ctrl+Shift+M          |
| Compile with LaTeX (Linux desktop)     | —                             | Ctrl+Shift+Enter                | —                     |
| Group / Ungroup                        | ⌘+Option+G / ⌘+Option+Shift+G | Ctrl+Shift+G / Ctrl+Alt+Shift+G | Ctrl+G / Ctrl+Shift+G |
| Present from first slide               | —                             | F5                              | F5                    |
| Present from current slide             | ⌘+Option+P                    | Shift+F5                        | Shift+F5              |
| Open presenter display                 | —                             | —                               | Alt+F5                |
| Export PDF                             | ⌘+Option+Shift+P              | Ctrl+Alt+P                      | Ctrl+Alt+P            |
| Export current slide as SVG            | ⌘+Option+S                    | Ctrl+Alt+S                      | Ctrl+Alt+S            |
| Keyboard shortcuts                     | ⌘+Shift+/                     | F1                              | F1                    |
| Toggle/focus Inspector                 | ⌘+Option+I                    | Ctrl+Alt+I                      | Ctrl+Alt+I            |
| Toggle/focus Objects & Layers          | ⌘+Shift+L                     | Ctrl+Shift+L                    | Ctrl+Shift+L          |
| Bypass alignment guides while dragging | Hold Option                   | Hold Alt                        | Hold Alt              |

Additional macOS commands:

| Action                                    | Shortcut                            |
| ----------------------------------------- | ----------------------------------- |
| Open the new-slide layout chooser         | ⌘+Shift+N                           |
| Insert equation                           | ⌘+Option+E                          |
| Insert image, SVG or PDF                  | ⌘+Shift+V                           |
| Deselect all objects                      | ⌘+Shift+A                           |
| Lock / Unlock selected objects            | ⌘+L / ⌘+Option+L                    |
| Bring to front / Send to back             | ⌘+Shift+F / ⌘+Shift+B               |
| Bring forward / Send backward one layer   | ⌘+Option+Shift+F / ⌘+Option+Shift+B |
| Zoom in / out                             | ⌘+Shift+> / ⌘+Shift+<               |
| Fit slide to window                       | ⌘+Option+0                          |
| Next / Previous slide while editing       | Page Down / Page Up                 |
| First / Last slide while editing          | Home / End                          |
| Move focused slide up / down              | ⌘+Option+Up / Down                  |
| Move focused slide first / last           | ⌘+Option+Shift+Up / Down            |
| Toggle bold on selected text objects      | ⌘+B                                 |
| Increase / Decrease selected text size    | ⌘ and + / ⌘ and -                   |
| Align selected text left / center / right | ⌘+{ / ⌘+\| / ⌘+}                    |

Additional Windows and Ubuntu/Linux commands:

| Action                                    | Ubuntu / Linux                          | Windows                         |
| ----------------------------------------- | --------------------------------------- | ------------------------------- |
| Bring forward / Send backward one layer   | Ctrl+Num + / Ctrl+-                     | Ctrl+Shift+] / Ctrl+Shift+[     |
| Bring to front / Send to back             | Ctrl+Shift+Num + / Ctrl+Shift+-         | Use Objects & Layers controls   |
| Zoom in / out                             | + / -                                   | Ctrl++ / Ctrl+-                 |
| Fit slide to window                       | Numeric keypad *                        | Ctrl+Alt+O                      |
| Next / Previous slide while editing       | Page Down / Page Up                     | Page Down / Page Up             |
| First / Last slide while editing          | Home / End                              | Home / End                      |
| Move focused slide up / down              | Alt+Shift+Page Up / Alt+Shift+Page Down | Ctrl+Up / Ctrl+Down             |
| Move focused slide to beginning / end     | Alt+Shift+Home / Alt+Shift+End          | Ctrl+Shift+Up / Ctrl+Shift+Down |
| Toggle bold on selected text objects      | Ctrl+B                                  | Ctrl+B                          |
| Increase / Decrease selected text size    | Ctrl+] / Ctrl+[                         | Ctrl+Shift+> / Ctrl+Shift+<     |
| Align selected text left / center / right | Ctrl+L / Ctrl+E / Ctrl+R                | Ctrl+L / Ctrl+E / Ctrl+R        |

Linux **Ctrl+Num +** advances an object by one layer; **Ctrl+Shift+Num +** sends it to the front. **Num +** means numeric-keypad Add; shortcut help and native menus identify that canonical binding explicitly. On a main keyboard, use **Ctrl+=** for one layer forward and **Ctrl+Shift+=** for the front. Bare **+ / -** zoom only outside text fields; the fit shortcut requires the numeric keypad. Linux **Shift+F3** immediately copies the selected objects or, if none are selected, the current slide. SciSlide does not open Impress's duplication options dialog.

On compact Mac keyboards, **Fn+↓ / Fn+↑** send Page Down / Page Up, and **Fn+← / Fn+→** send Home / End. On every platform, **Up / Down** selects slides and **Delete / Backspace** removes the focused slide when a thumbnail has focus. All slide-move shortcuts require thumbnail focus; canvas arrow keys continue moving objects. Hold Up or Down to move continuously through the thumbnails. Delete or Backspace removes one thumbnail per press. Duplication targets the focused thumbnail, selects and focuses the copy, and creates one undoable edit. On the canvas, arrow keys move selected objects by 1 logical document unit; Shift+Arrow moves them by 10. **Shift+click** selects multiple objects, and macOS also accepts **Command+click** to add or remove an object from the selection. Zoom changes in 10% steps between 50% and 150% of the fitted slide size. **Fit** uses the document’s aspect ratio, including 4:3 and portrait documents, and fits it to the available canvas.

When the slide canvas has focus, **Tab / Shift+Tab** selects eligible objects in back-to-front stacking order. A group is one unit; hidden and locked content is skipped. At the first/last object, Tab follows ordinary UI focus order instead of wrapping. Inspector and Objects & Layers have independent visibility; their shortcuts focus the shown pane or return to the canvas when hiding it. These shortcuts leave text fields, dialogs, and playback in control of their input. A polite canvas status announces object selections; double-clicking an equation reveals Inspector and focuses its source.

**Linux equation workflow:** **Alt+Shift+E** (or legacy **Ctrl+Alt+=**) inserts an equation, reveals Inspector and focuses **LATEX SOURCE**. In the Linux desktop app, **Ctrl+Shift+Enter** runs **Compile with LaTeX** for one selected visible, unlocked equation in Local LaTeX mode when installed TeX is ready and the editor is idle. Use it with canvas focus or in the equation Inspector, including source and preamble. It updates the draft preview; **Apply equation** remains a separate action and compilation creates no document undo step. The command stays disabled in the browser and MathJax mode; MathJax already previews live. Notes, inline text, media, thumbnails, dialogs and playback retain their keys; IME composition and held-key repetition do not trigger compilation.

**Desktop menus:** enabled states follow current focus, selection, clipboard/history availability, dialogs and busy operations, using the renderer's shared availability rules. Native text clipboard/history commands remain with the focused field, including modal text controls; disabled application commands do not dispatch.

Text-formatting commands act on whole selected text objects on the canvas. **Enter** edits selected text or inserts a new line while editing. **⌘/Ctrl+Enter** applies an inline text edit and **Esc** cancels it. Save captures the current text. Clipboard, selection, undo/redo and navigation retain their normal text-field behavior in the inline editor and Inspector; composing Korean or other IME text does not trigger canvas commands.

For compatibility, macOS still accepts **⌘+Shift+S** for Save As, **⌘+G / ⌘+Shift+G** for Group/Ungroup and **⌘+Enter** to present from the canvas. PDF export uses **⌘+Option+Shift+P** because **⌘+Option+P** starts the presentation. Windows and Ubuntu/Linux also accept **Ctrl+Shift+Z** for Redo, **Ctrl+Enter** to present from the current slide, and **Ctrl+Shift+/** for shortcut help. Linux keeps **Ctrl+D** as a duplicate alias and accepts **Ctrl+Alt+=** for equation insertion from the [Impress guide](https://books.libreoffice.org/en/IG242/IG2413-KeyboardShortcuts.html). Its slide navigator also accepts **Ctrl+Shift+Up / Down / Home / End** to move the focused slide up, down, first or last. Existing Linux **Ctrl+G** grouping remains available; **Ctrl+Shift+G** now groups, matching Impress.

During a slideshow, **Right / Down / Space / Page Down** advances a build or slide, **Left / Up / Page Up** goes back, **Home / End** selects the first or last slide, and **Esc** exits. Windows and Ubuntu/Linux also accept **Enter** to advance and **Backspace** to go back; Windows accepts **N / P**, and Linux accepts **-** to exit. **F5 / Shift+F5** start from the first / current slide, as in [PowerPoint](https://support.microsoft.com/en-us/accessibility/powerpoint/use-keyboard-shortcuts-to-deliver-powerpoint-presentations) and [Impress](https://books.libreoffice.org/en/IG242/IG2413-KeyboardShortcuts.html). macOS also accepts **Q** to exit when focus is outside text fields and media controls. Audience and presenter use the same routing: editable/media controls retain all keys, including Escape, and focused buttons retain Space/Enter. Plain Escape exits with presentation focus. Hold an arrow key to move continuously through builds and slides. Shift+arrow also repeats, and other playback keys act once per press. Native desktop menus use the same platform bindings; in a browser, use the toolbar when a browser-reserved combination takes precedence.

## Inline Equations in Text

Write `$...$` or `\(...\)` inside a text box to mix words and inline LaTeX, for example:

```text
The field $\chi$ has mass $m_\chi$.
암흑물질 $\chi$의 질량은 $m_\chi$입니다.
```

The rendered text uses MathJax for each formula, with **Document → Deck typography → Inline math font** and the text box's size and color. Inline math defaults to **Latin Modern**, independently of the **Default math font** for separate equation objects. Surrounding words keep their ordinary text font. Inline formulas match the surrounding font's measured lowercase height while preserving their mathematical baseline. Formulas wrap together with the text, tall fractions/scripts expand their own line's spacing, and all formulas remain vectors in SVG/PDF export; ordinary text stays selectable. When editing, the text box shows the original syntax, which is saved as the existing text string in native format 0.5.0.

**Default text font** selects bundled Inter or Nanum Gothic for new text and text using the deck default. Existing text with an explicit font keeps that choice; select it and choose **Use deck text font for selected text** to restore inheritance. The object's **Text font** control also distinguishes **Use deck default** from an explicit font. Body, standalone equation and inline equation fonts are independent.

Use `\$` for a literal dollar sign. Empty or unmatched delimiters and standalone `$$...$$` display spans remain literal text; use an **Equation** object for a standalone display equation. Inline formulas use the bundled MathJax notation/packages, including AMS notation. Installed LaTeX packages and the Local LaTeX renderer apply to separate equation objects. Invalid inline formulas show a diagnostic and stop SVG/PDF export with the text object's name.

Open [the inline math example](examples/inline-math.scislide) to try editable English and Korean text with Greek symbols, fractions and AMS notation.

## Drawing and Groups

Choose **Draw rectangle**, **Draw ellipse**, **Draw line** or **Draw arrow**, then drag across the canvas to draw. Hold **Shift** to constrain a rectangle/ellipse to a square/circle or constrain a line/arrow direction. **Escape** cancels drawing. Select a line or arrow and drag either endpoint to change its direction and length.

The shape Inspector controls stroke color, width and **Solid / Dashed / Dotted** style. Rectangles and ellipses support **No fill** for outlining a region of a scientific figure. Arrowheads can appear at the start, end or both ends of a line, including bidirectional arrows. These shapes remain editable objects and export as vectors in PDF and SVG.

Use **Shift+click** to select several objects, then **Group objects** to keep them together. On Windows use **Ctrl+G / Ctrl+Shift+G** to group/ungroup; on Ubuntu/Linux use **Ctrl+Shift+G / Ctrl+Alt+Shift+G**; on macOS use **⌘+Option+G / ⌘+Option+Shift+G**. macOS also supports **Command+click** for multiple selection. Clicking a grouped member selects the group. Drag the lower-right group handle to scale proportionally or the round handle to rotate around the group center. Hold **Shift** while rotating to snap to 15° increments. **Format → Arrange → Group geometry** also accepts numeric scale and rotation. Duplicate creates an independent group. **Ungroup objects** preserves each object's current position. Groups and their geometry survive save/open and undo/redo.

Smart guides appear while moving an object or selection near another object's matching edges or center, or the slide center. The lines connect the relevant bounds so the alignment is easy to see. Equal-gap guides show distance labels when placing an object between aligned neighbors or continuing an existing row or column; objects may have different widths or heights.

While resizing from a corner, guides help unrotated text, figures, videos, rectangles and ellipses match another independent, unrotated object's width or height and align the resized edge. Figures and videos keep their aspect ratio; hold **Shift** to preserve the ratio when resizing text or ordinary shapes. Matching one dimension may change the other dimension to preserve that ratio. Equation resizing changes font size, and rotated objects do not show resize guides.

Use the smart-guide toolbar control to toggle these aids, or hold **Alt** to bypass them for a gesture. **Snap to 20 px grid** separately enables grid snapping and takes precedence over smart guides. Guides exist only during editing and do not appear in saved decks, thumbnails, presentation mode or exports. Connectors that track attached shapes, freehand paths and a path editor remain future work.

## Editing Conveniences

Drag a slide thumbnail above or below another thumbnail to reorder the presentation. A teal insertion line shows where it will land, and the list scrolls when dragging near its top or bottom edge. The current slide and object selection stay active; page numbers and saved/exported slide order follow the new order. Each move supports Undo/Redo. Press **Escape** or release outside the slide list to cancel, or use the existing **Move slide up/down** buttons.

Use **Copy / Cut / Paste** or **Ctrl+C / Ctrl+X / Ctrl+V** (Cmd on macOS) to reuse selected objects across slides or decks in the same editor session. This object clipboard stays inside SciSlide; text fields retain their normal text clipboard behavior. Pasted objects and groups receive independent IDs, and their figures/videos travel with them; identical media already in the target deck can be reused. Repeated pastes are offset so the copies are easier to select. Locked objects can be copied; Cut leaves locked objects and locked groups intact.

The **OBJECTS & LAYERS** list at the top of the Inspector gives access to covered and hidden objects. Select a row, rename it, show/hide it, lock/unlock it, or move it forward/backward. Hidden objects remain selectable in this list. A group moves through the layer order as one unit.

The toolbar and the Inspector's **ARRANGE** section provide equal horizontal/vertical gaps. The Inspector's **Alignment** icons align text left, center or right within its frame. **Distribute horizontally / vertically** equalizes edge gaps between at least three unlocked objects or groups while keeping the first and last in place. Different object sizes are supported; leave enough room for nonoverlapping gaps.

## Figure Import, Crops and Insets

Choose **Figure** in the toolbar to add a local PNG, JPEG, SVG or PDF file, up to 20 MiB. SVG files retain their sanitized vector content and supported embedded fonts, including SciSlide-exported SVG files. Ordinary scientific-plot styles are preserved; scripts, active content and external resource references are removed. Font loading accepts bounded, embedded TTF/OTF/WOFF/WOFF2 data only; remote fonts and unsupported CSS are rejected. For a PDF, preview the document, choose one page, then insert it as a high-resolution PNG figure. Cancel leaves the presentation unchanged. PDF parsing and rendering use bundled resources locally and work offline; no upload or installed PDF application is required. The selected page image is embedded in the `.scislide` file, so reopening does not require the original PDF.

SVG import support is broader than PDF output support. SVG and PPTX figure graphics retain validated embedded TTF/OTF/WOFF/WOFF2 fonts; PDF additionally embeds normal TrueType faces at supported weights when their glyphs are available. Imported OTF/WOFF/WOFF2 fonts, italic/oblique text, unsupported weights or SVG effects can still stop PDF export. Outline the figure's text or export SVG/PPTX for those cases. See [Export and presenting](docs/wiki/Export-and-Presenting.md) for the format-specific limits.

Select a figure and use **CROP & INSET** in the Inspector. Enter **Left / Top / Width / Height** as percentages of the original image and review the preview. The region must stay inside the image. Choose **Apply crop** to change the selected figure; **Reset crop** restores its full image. Unlock or ungroup the figure before using these controls.

To show a detail alongside the original, choose a region in the preview and click **Create enlarged inset** directly. This adds an independent figure with that region and the same source asset, preserving the original figure's current crop. You do not need to apply the crop first. Move or edit either figure separately; resetting one crop does not change the other. SVG sources retain vector detail in SVG/PDF export, while PNG/JPEG sources remain raster images. **Replace figure** accepts the same PNG/JPEG/SVG/PDF formats and changes only the selected figure's source, preserving its frame, rotation, normalized crop and description. A PDF replacement opens the page chooser before applying a change. Replacement, crop and inset editing require an unlocked, independent figure. PDF pages remain raster images in PDF/SVG export; preserving original PDF vectors is future work.

## Editable Charts

Choose **Insert → Chart** to create a scatter or line chart from a CSV/TSV file or a pasted table with a header row. Select the X and Y columns, add axis labels with units, and choose linear or logarithmic scales. An optional column supplies symmetric vertical error bars. Double-click the chart or choose **Edit chart data** in Format to revise it in place. The `.scislide` file retains the source data, and PDF/SVG exports retain vector graphics.

Use **Add series** to plot up to six series on the same axes. Each series has its own Y column, name, color, line or scatter style, and optional error column. A legend identifies the series.

## Diagrams

Choose **Insert → Diagram** for a process, a single-level hierarchy, or a cycle. Add, remove, or reorder nodes to update the layout. Drag a box in the preview, or move a focused box with the arrow keys, to adjust its position while its connectors follow. **Reset layout** restores automatic placement. Double-click the diagram or choose **Edit diagram** in Format to revise its saved nodes and positions.

### Feynman diagrams

Choose **Insert → Feynman diagram** and load an electron–positron annihilation, Compton scattering, gluon splitting, or vacuum polarization preset. Use a blank preset to start with your own topology. Add endpoints or interaction vertices, then connect them with fermion, photon, gluon, scalar, or ghost lines.

Drag points or move focused points with the arrow keys. Choose a line to edit its endpoints, particle-flow arrow, bend, and labels. **Momentum arrow** adds a separate arrow beside the momentum label and sets its direction. Labels accept notation such as `μ⁺`, `q̄`, and `p₁`. Choose light ink for dark slides. The vector styling is inspired by [TikZ-Feynman](https://tikz.dev/tikz-feynman/documentation).

Double-click the figure or choose **Edit Feynman diagram** in Format to reopen its editable graph. The native deck stores the graph, and the slide exports use the generated vector figure.

## My Equations

Open **My equations** to save formulas with a name, tags, description, source and style. If an equation is selected, its current Inspector draft starts the library editor. Search saved entries, edit them, or choose **Insert into slide** to create an independent equation. The existing **Math package library** remains a separate catalog of bundled notation examples.

The personal library is stored locally in the current web or desktop environment. **Export library / Import library** transfer its JSON file between environments. Desktop export uses a native save dialog; browser export starts a download. MathJax entries show a live preview. Local LaTeX entries retain their engine and preamble; after insertion, explicitly **Compile with LaTeX**, then **Apply equation**. Importing a library does not compile source. Shared deck macros and linked library entries remain future work.

## Presenter Display

Set your displays to **Extend**, open SciSlide on the screen you want to present from, and choose **Present**. The desktop app keeps the current build, next slide, notes, timer and navigation on that screen. It opens the slides fullscreen on the other display. Video plays on the audience screen. Choose **End presentation** or press **Esc** to close the audience window and return to the editor.

In browsers with window management support, allow screen access and pop-ups for automatic placement. Double-click the audience slide if you need fullscreen. With one display, **Present** starts a single-screen slideshow. Choose **Presenter display** to open a separate notes window for manual placement if automatic placement is unavailable.

Move the cursor over the current slide in Presenter display to show a pointer at the same position on the audience slide. The pointer disappears when you leave the preview or change slides.

Use **Pen** to draw on the current slide during playback. Marks appear on the audience screen and remain through reveal steps. Use **Clear drawing** to erase them, or change slides.

## Workspace Recovery and Equation Drafts

SciSlide recovers the committed deck and up to 200 unfinished equation drafts using IndexedDB, with a **100 MiB** recovery-record limit. When IndexedDB is unavailable, it falls back to localStorage, which usually has a smaller quota. The web and desktop environments maintain separate local recovery stores. Storage failures appear in the editor; explicit **Save** remains necessary for a portable source file.

Changing the selected equation or slide preserves its unapplied Inspector draft. Returning to that equation restores the draft; **Apply equation** commits it to the slide and clears its draft record. Recovery also retains draft source, font, size, color, renderer, engine and preamble across restarts. Unapplied drafts and the personal equation library are local workspace data and are not included in a saved `.scislide` file. Unapplied Local LaTeX compilation results may need recompiling after recovery.

## AI Slide Drafts

Open **AI draft** in the Electron desktop app, choose an installed **Codex CLI / Claude Code / Gemini CLI**, enter your topic and choose 1–12 slides. Install and sign in to the CLI in your terminal first. **Refresh AI connections** checks its version and required controls; finding an executable does not prove its account is authenticated. Unsupported CLI versions show a reason. A desktop chatbot app alone is not a CLI connection.

Codex connections are checked by their required isolation and structured-output options rather than a fixed version number, so CLI updates remain usable when those capabilities are preserved. **Codex CLI 0.169.0** has been tested with the installed CLI; **0.160.x** remains covered by adapter regression tests. Generation retains strict configuration validation and read-only sandboxing. **Gemini CLI 0.62.x** remains the reviewed Gemini connection. Claude Code must advertise every required safe-mode, restricted, tool-disabling and structured-output flag. Missing required controls or incompatible configuration produce an error. Gemini connections are unavailable when system settings/defaults prevent SciSlide from verifying the content-only configuration.

After a Codex upgrade, an optional live smoke test can check detection, real generation, editable-slide conversion and MathJax preflight: `SCISLIDE_TEST_CODEX_LIVE=1 pnpm exec vitest run tests/ai-codex-live.test.ts`. It uses the installed CLI's existing login, network and account; normal test runs skip it.

**Generate draft** sends your instructions through that provider's existing login. Optionally include the current slide's visible text, equations and speaker notes; a preview shows the exact context. Figures, video bytes, file paths and local TeX configuration are excluded. Existing provider network requirements, data policies, account limits and any account charges still apply. SciSlide does not store API keys or read credential contents.

Review the generated slides and notes, then click **Insert draft slides** to add them after the current slide. Generated titles, bullet points and MathJax equations are ordinary editable objects. MathJax syntax and equation size are checked before insertion. Scientific claims and citations need review. Invalid output is rejected, and a changed source slide requires a fresh draft. Undo restores the previous deck. The draft's overall title labels its preview and does not rename the presentation.

The host uses fixed provider commands and passes requests through stdin in a private temporary workspace. Codex runs with read-only enforcement and restricted agent integrations; compatible Claude/Gemini modes disable content-generation tools. Gemini reuses existing authentication through private temporary links to known vendor authentication files, or its normal keychain/environment authentication; those links are removed at job completion. User customizations and organization policies can make a connection unavailable. Requests time out after three minutes, output is bounded, and Cancel or closing the dialog terminates the job. Only one generation runs at a time in each editor window.

The web editor shows the desktop requirement and does not launch local programs. Image generation, file/repository access, web research, full-deck replacement, streaming chat and direct API-key setup are later features. Native `.scislide` documents use format version **0.5.0**.

## Korean Text Export

The bundled Nanum Gothic fonts are unchanged static TrueType files from a pinned revision of [Google Fonts](https://github.com/google/fonts/tree/133ccbee9a8b408eb71f31a36ccb9116f5c695ad/ofl/nanumgothic). They use [SIL Open Font License 1.1](third-party-licenses/nanum-gothic/OFL.txt), which permits software bundling and document embedding. The copyright, license, source revision and asset checksums are included in `third-party-licenses/nanum-gothic/`. Korean PDF exports embed subsets of the used fonts; mathematical equations remain vector graphics.

## Slide Templates

In **Format → Document → Linked master**, select another slide in the same presentation as the shared layout source. Its background and fixed artwork update across its linked slides. Title, text, photo and video placeholders share the master’s position and size while each slide keeps its own content. Selecting **None** keeps the current layout as an independent copy.

Open **Choose slide layout** next to **New slide**. **Keynote White** has its own fifteen-layout gallery. The other themes offer **All layouts**, **Scientific** and **Keynote-inspired** filters. Choose a layout or **Blank slide** to insert a new slide after the current slide. Insertion is one undoable edit.

Choose **Customize** on a built-in layout or **Customize blank** to edit a copy on the canvas. Move, resize, style or remove objects, then choose **Save layout → Save as new layout**. Reuse it from **Your layouts** in the gallery. Choose **Edit layout** on a saved layout and use **Save layout → Update** to change the saved template. The editing copy is a slide in the current file. Each slide created from the layout has its own editable copy of the content. **File → User layouts** can also save any current slide. Saved layouts are local and require a document with matching page dimensions.

From **Insert**, add a **Title**, **Text**, **Photo** or **Video placeholder**. Resize or style it like any other canvas object. Double-click a title or text slot to type. Select a photo slot and choose **Figure**, or select a video slot and choose **Insert → Video**, to fill the frame. Empty slots you add this way appear while editing and stay out of the slideshow and exports.

The **Keynote White** theme uses consistent white backgrounds, black typography and generous spacing across its layouts:

| Layout                           | Starting point                                       |
| -------------------------------- | ---------------------------------------------------- |
| **Title**                        | Large title with subtitle and presenter details      |
| **Title & Photo**                | Title and one large photo placeholder                |
| **Title & Photo Alternate**      | An alternate title-and-photo composition             |
| **Title & Bullets**              | A heading followed by concise bullet points          |
| **Bullets**                      | A text-focused list without a separate title         |
| **Title, Bullets & Photo**       | A heading and bullet list beside a photo placeholder |
| **Title, Bullets & Small Video** | Text with a small video placeholder                  |
| **Title, Bullets & Large Video** | A large video placeholder with supporting text       |
| **Section**                      | A section divider                                    |
| **Title Only**                   | One prominent heading                                |
| **Agenda**                       | An ordered presentation outline                      |
| **Statement**                    | A short, oversized message                           |
| **Important Fact**               | A prominent fact or number with an explanation       |
| **Quote**                        | A quotation with attribution                         |
| **Three Photos**                 | Three photo placeholders                             |

These layouts use original editable text and shapes inspired by the supplied Keynote layout reference. Photo and video areas are placeholders; no Apple photographs or other reference-image assets are bundled. Select one **Photo** placeholder frame, icon or label, then choose **Figure** to import your image into that frame. The import retains its position and size, replaces its associated icon/label, and applies a reversible centered crop to fill the frame. Adjust or reset the crop with the existing figure tools. PDF import uses the same frame after you choose a page. Select one **Video** placeholder, then choose **Video** to fill it with a local MP4/WebM file. Without a single matching placeholder selected, imports use their ordinary free-placement behavior.

The video layouts use imported media; live-camera feeds are not supported. Keynote White's default Latin text uses bundled Inter, with the existing Nanum Gothic handling for supported Korean text. This theme is separate from the existing **Minimal White** palette and its layouts.

Open [keynote-white-theme.scislide](examples/keynote-white-theme.scislide) to explore all fifteen layouts as editable native slides. Its media areas remain placeholders ready for your own imports.

The eight **Scientific** layouts provide research-oriented structure:

| Layout                     | Starting point                                             |
| -------------------------- | ---------------------------------------------------------- |
| **Research title**         | Talk title, subtitle, author and affiliation               |
| **Key findings**           | Three findings and one clear takeaway                      |
| **Equation + meaning**     | Editable equation, notation and physical interpretation    |
| **Figure comparison**      | Two figure placeholders with captions                      |
| **Section divider**        | Section number, title and a transition into the next topic |
| **Methods pipeline**       | Three method steps connected by editable arrows            |
| **Results spotlight**      | Large figure placeholder, key metric and interpretation    |
| **Takeaways + next steps** | Closing takeaways and a next-step card                     |

Six **Keynote-inspired** layouts complement the eight Scientific layouts:

| Layout                     | Starting point                                                           |
| -------------------------- | ------------------------------------------------------------------------ |
| **Minimal White**          | Left-aligned title on white with generous whitespace                     |
| **Minimal Black**          | Centered title on black                                                  |
| **Minimal White findings** | Three clean columns on white                                             |
| **Minimal Black findings** | Three clean columns on black                                             |
| **Color Statement**        | A bold statement on deep navy                                            |
| **Figure Showcase**        | An isolated illustration above an uppercase caption on a pale background |

The visual direction references the basic white/black, color and showroom compositions shown in [Apple's official Keynote theme chooser guide](https://support.apple.com/guide/keynote-icloud/create-a-presentation-gil310ef8e21/icloud). SciSlide generates these layouts as original editable text and shape geometry using the deck's body font. Figure Showcase starts with an original orbital illustration made from editable shapes. Replace it with your own image through **Figure**, then remove the illustration objects you no longer need.

Template titles, body text, equations, arrows and shapes become ordinary editable objects with independent IDs. Change the text, or move and delete objects to suit your presentation. Text uses the deck's current body font; equations inherit its equation font and color. Figure comparison and Results spotlight use labeled shapes and instructions as placeholders. Add actual SVG/PNG/JPEG images with **Figure**, position them in those areas, then remove the placeholder objects. Example metrics and scientific text are prompts to replace with your own results. Built-in templates contain no imported assets and do not download external images or additional fonts.

Open [additional-templates.scislide](examples/additional-templates.scislide) for the section, methods, results and closing layouts, or [keynote-inspired-templates.scislide](examples/keynote-inspired-templates.scislide) for the six minimal and showcase layouts. Both are editable native sample decks.

## Page Numbers

Click an empty area of the canvas to open the deck Inspector, then use **PAGE NUMBERS → Show page numbers**. Choose bottom-left/center/right placement, a number or number/last-number format, starting number, size and color. Optionally hide the first slide's number. The number is calculated from current slide order, so inserting, duplicating, deleting or reordering slides updates it automatically. Settings are saved in the source file and can be undone/redone.

New decks show bottom-right numbers starting at 1; older files open without numbers. Hiding the first number keeps the sequence unchanged. With three slides starting at 5, the number/last-number format reads `5 / 7`, `6 / 7`, `7 / 7`. Page numbers appear in the editor, slideshow, PDF and SVG through the same scene. They are separate from ordinary text objects and stay visible during click builds.

## Click Builds and Animation Preparation

Choose **Format → Document → Slide transition** on a slide to set its entry effect. **Fade** and **Push** support durations from 100 to 2000 ms. Push has four directions. Slide transitions play during a slideshow, including split-screen playback. Holding an arrow key bypasses transitions during continuous navigation.

Use **Object motion** on the destination slide to animate matching objects. Duplicating a slide links its corresponding objects for this effect. For objects created separately, enter the same **Motion link** in **Format → Arrange**. Move or resize the destination object to set the end of its motion.

Assign **Main**, **Backup** or **Handout only** in **Format → Document → Slide use**. Sequential playback follows Main slides. Open a Backup slide from the playback controls and use **Return to main** to resume at the original reveal step. **Export handout pages in PDF** includes Main and Handout only slides in document order.

Select an object and open **APPEARANCE STEPS** in the Inspector to leave it visible from slide entry (**step 0**) or reveal it at a numbered click step (**1–100**). Objects sharing a step appear together. Choose **Appear** for an immediate reveal or **Fade in** for a short transition; fade duration is bounded to **100–3000 ms**.

In presentation mode, **Next**, the right arrow or Space reveals the next populated build before moving to the next slide. Unused step numbers do not require extra clicks. Backward navigation returns to a previous build state; moving back to the previous slide shows its final state. The editor and thumbnails always show the complete layout, and saved build settings do not change an object's ordinary visibility or geometry. PDF/SVG export uses the final build state.

This is the foundation for later animation controls. A timeline, exit/move/scale effects, timing chains, per-term equation highlighting and one-page-per-build export are not included yet. Media playback controls do not advance builds.

## Embedded Videos

Click **Video**, choose a local **MP4** or **WebM** file, then move/resize the video like a figure. The **VIDEO** Inspector offers **Play when revealed**, **Loop video**, **Mute audio** and **Show playback controls**. Automatic playback remains subject to the runtime's autoplay policy; manual playback controls remain available when needed. Videos play only while presenting. The editor and thumbnails use a static placeholder; leaving the slide or presentation stops playback.

Videos are embedded in the `.scislide` archive, so a successful native save does not depend on the original file path. Each video is limited to **40 MiB**, the complete saved archive to **64 MiB**, and its expanded resources to **100 MiB**. MP4/WebM are containers: codec support depends on the browser/Electron runtime, and an unsupported video produces a playback error. No transcoding, streaming URL import, trimming, subtitles or video export is provided.

**PDF/SVG export includes a labeled static video placeholder and cannot play the video.** Large media can exceed automatic recovery storage; check save/recovery feedback and save a source file rather than relying on recovery. No video is automatically uploaded or downloaded from a remote service.

## MathJax Equations and AMS Packages

In MathJax mode, choose **STIX Two / Fira Math / Latin Modern** for immediate previews. Open **AMS fonts & symbols / Packages & examples** to browse the package catalog and examples rendered with the current font.

Notation from `amsmath`, `amsfonts`, and `amssymb` is included by default. You can use `\mathbb`, `\mathfrak`, `\mathcal`, `\mathscr`, `\boldsymbol`, `align`, `aligned`, `cases`, matrices, and more. You can also place supported package declarations before the equation. Source is saved unchanged, including declarations.

```latex
\usepackage{amsmath,amsfonts,amssymb}
\mathbb{R}\supset\mathbb{Q}\supset\mathbb{Z}
\qquad \mathfrak{g}\qquad \boldsymbol{\alpha}
```

The default entries are **AMS Math, AMS Fonts, AMS Symbols, mathtools, boldsymbol, newcommand, color, braket, cancel, amscd, cases, empheq, extpfeil, gensymb, textmacros, upgreek**. Because **physics** changes the meaning of some standard commands, it is enabled only for the equation that requests it.

```latex
\usepackage{physics}
\pdv{\psi}{t}=\frac{1}{i\hbar}\hat H\ket{\psi}
```

You can also use `\require{physics}`. Place declarations at the start of the source. Comments are allowed; package options and names outside the supported list produce an error. Macros and physics activation do not affect other equations.

When Fira Math or Latin Modern lacks a symbol, **only that symbol falls back to a STIX Two vector glyph**, and the editor indicates the fallback. MathJax uses bundled mathematical syntax and prepared font data. Reading installed `.sty` files or TeX fonts is handled by Local LaTeX mode. MathJax support follows the [AMS documentation](https://docs.mathjax.org/en/latest/input/tex/extensions/ams.html) and the documentation for each extension.

## Using Installed LaTeX

**v0.6.4 packages support isolated local compilation on Linux and macOS.** Previously published v0.6.3 installers predate the macOS worker. Both platforms require system-installed `latex` or `xelatex`, `dvisvgm`, and `kpsewhich`. Linux also requires `bubblewrap` and `prlimit`. For example, on Debian or Ubuntu:

```sh
sudo apt install texlive-latex-extra texlive-fonts-recommended texlive-science texlive-xetex dvisvgm bubblewrap util-linux
```

On macOS, install MacTeX or BasicTeX with the required packages and `dvisvgm`; the standard `/Library/TeX/texbin` path is detected even when Finder does not inherit the terminal PATH. The app uses the built-in `/usr/bin/sandbox-exec` and checks actual filesystem, network, process-execution and fork restrictions before enabling compilation. The worker has a 20-second wall timeout, CPU/file/open-file limits and a parent watchdog that stops it when resident memory exceeds 768 MiB. It requires no Xcode tools or additional sandbox package.

The app checks the executables and whether isolated execution actually works. If the OS or system policy blocks isolation, local compilation controls remain disabled. MathJax editing and viewing, presenting, and exporting saved equation results remain available.

1. Choose **Local LaTeX · Installed packages** for an equation.
2. Select LaTeX or XeLaTeX under **TeX engine**.
3. Enter packages, macros, and font settings in **PREAMBLE**, and the equation body in **LATEX SOURCE**.
4. Click **Compile with LaTeX** (or **Ctrl+Shift+Enter** in the Linux desktop app). Review the draft preview, then click **Apply equation** to commit it to the slide.

Example LaTeX preamble:

```latex
\usepackage{amsmath,amsfonts,amssymb,physics}
```

Example using an installed OpenType math font with XeLaTeX:

```latex
\usepackage{amsmath}
\usepackage{unicode-math}
\setmathfont{Latin Modern Math}
```

Equations are compiled inside a one-page document generated by the app. Enter the preamble and body separately instead of pasting a complete document with `\documentclass` and `\begin{document}`. LaTeX uses **DVI → SVG**, while XeLaTeX uses **XDV → SVG**, converting glyphs to vector paths. pdfLaTeX and LuaLaTeX execution are not currently provided.

Compilation requires an explicit request through the button or the Linux desktop shortcut above. Opening files, presenting, and exporting do not execute equation source. Changing input or switching equations during compilation cancels the previous job and prevents stale results from being applied. Changes to source, preamble, engine, size, color, or display mode require recompilation. Position and rotation changes reuse the saved result.

On Ubuntu/Linux, detection searches PATH and TeX Live installations under `/usr/local/texlive`, `/opt/texlive` and `~/texlive`. The Local LaTeX panel shows the engine path; **Choose TeX folder…** selects and remembers another binary directory, and **Check again** refreshes detection. `SCISLIDE_TEX_BIN=/path/to/bin scislide` also selects a directory for a terminal launch.

The local worker uses read-only TeX/runtime/font paths and a temporary working directory. Linux also mounts the selected custom TeX Live distribution and its system TeX trees, including installations in a dedicated home subfolder. **Personal `~/texmf` packages and personal font folders are not automatically mounted.** Packages requiring external programs or shell escape remain unsupported. macOS permits reads from verified system TeX/runtime/font locations and writes only to a unique temporary job directory; personal home folders and network access are denied. Windows executable detection is available, but its isolated compiler worker is not implemented.

## Source Files and Portable Equation Results

New `.scislide` files use **`0.5.0`** as their `formatVersion`, retaining drawing/group records and adding optional normalized figure crops. The app reads `0.1.0` through `0.4.0` files, migrates older data, and writes 0.5.0 on the next save. Existing figure frames remain unchanged. Version 0.1.0/0.2.0 files receive disabled page numbering and no click builds; later files retain their existing settings. Opening an existing file does not modify it. **Earlier SciSlide builds that support only format 0.4.0 or below cannot read new 0.5.0 files.** Use Save As to keep an older original if you need it; exporting PDF/SVG provides viewable output, not a downgrade of the editable source.

```text
presentation.scislide
  manifest.json              Resource sizes, SHA-256 hashes and rendering profiles
  document.json              Slides, figure crops, page numbers, builds and editable source
  assets/                    Original/sanitized figures and embedded video files
  renders/<equation-id>.svg   Successful outlined Local LaTeX results
```

Local LaTeX equations retain their source, preamble, engine, result SVG and dimensions, input matching information, compiler and converter versions, and hashes of the dependencies used. SVG results are stored as validated vector shapes without external references, scripts, or text font dependencies. **Valid saved results can be viewed, presented, and exported to PDF/SVG on computers without TeX and in the web editor.** Recompilation requires a supported environment with the necessary packages and fonts. Missing caches or caches that do not match the source produce an error and are rejected during export.

## Implemented Features

- Installed AI CLI discovery, bounded draft generation, slide preview/insertion, cancellation and undo.
- Eight starter themes: the existing fourteen layouts (eight Scientific and six Keynote-inspired), plus a dedicated fifteen-layout Keynote White gallery and blank slides; slide creation, duplication, deletion, reordering, titles, backgrounds, and speaker notes.
- Text, equations, SVG/PNG/JPEG figures, embedded MP4/WebM videos, and drag-drawn rectangles, ellipses, lines and arrows.
- Inline MathJax formulas inside text boxes, with shared baseline/wrapping and vector PDF/SVG output.
- Editable line endpoints, start/end/bidirectional arrowheads, solid/dashed/dotted strokes and unfilled shape outlines.
- Deck-wide dynamic page numbers in the editor, slideshow, PDF and SVG.
- Ordered click-triggered appear/fade builds; editor/thumbnails/static exports show the complete layout.
- Moving, resizing, rotation, opacity, locking, duplication, object copy/cut/paste, and a selectable object/layer list including hidden objects.
- Shift+click multi-selection, flat persistent groups, Inspector text alignment, equal horizontal/vertical distribution, smart movement/resize/equal-gap guides, separate 20 px grid snapping, and keyboard movement.
- Local SVG/PNG/JPEG import and PDF page preview/selection; selected PDF pages become embedded high-resolution PNG figures.
- Reversible figure cropping, enlarged independent insets and replacement preserving layout/crop.
- A local searchable equation library with named/tagged entries and JSON import/export.
- A separate presenter display with notes, click-build previews, navigation and a configurable timer.
- Undo/redo and bounded IndexedDB workspace recovery, with equation drafts and a localStorage fallback.
- ZIP-based source file saving and loading, with checksum validation for assets and equation results.
- MathJax 4.1.3, three equation fonts, and 17 package entries with examples.
- Electron native file operations, menus, and isolated Local LaTeX compilation.
- PowerPoint, PDF and SVG export. PowerPoint retains editable text/shapes, graphics and notes; PDF/SVG retain vector equations and supported SVG figures.

## Current Limitations

- Modern Korean text is supported in the editor, PDF and SVG through bundled **Nanum Gothic Regular/Bold**. No system font installation or remote font request is needed. Text objects containing Korean use Nanum Gothic; Latin-only objects retain Inter. Korean weights 400/500 use Regular and 600/700 use Bold. Decomposed modern Hangul is normalized to NFC for display/export while the editable source is preserved. PDF text remains selectable, and SVG embeds the required font and its license. Unsupported glyphs, including Hanja and standalone old/combining Jamo, still stop PDF export with a clear error; use native equations for mathematical symbols unavailable in the text font. Local LaTeX equation outlines do not extend body-text font coverage.
- PowerPoint export uses graphic equations, static video placeholders and final build states; playable media, PowerPoint animations, and Office equation editing are not implemented. Text fonts are referenced rather than embedded in PPTX.
- Original PDF vector preservation, shared deck macros, linked equation-library entries, citations, collaboration and Beamer conversion are planned. Nested groups, attached connectors, freehand paths and a path editor are also future work. Click builds support appear and fade. Exit effects, timing chains, equation-term highlighting and a timeline are planned.
- Local LaTeX targets system installations on Linux and macOS with functioning isolation. Arbitrary complete documents, home package folders, every TeX distribution path, and every package combination are not guaranteed to work.
- External references and active content in SVG figures are unsupported. PDF export does not support filters, masks, textPath, or some complex SVG effects. These produce an error before export.
- Automatic recovery and the personal library are local to each web or Electron environment. IndexedDB recovery shares identical embedded media across the current workspace and document history. Recovery limits are measured from the complete snapshots and browser storage quotas still apply. Large media decks may need to be saved as SciSlide files.
- The object clipboard is limited to the current SciSlide editor session. The browser presenter display requires pop-ups and BroadcastChannel. Automatic placement also requires browser window management support and screen access.
- The editor renders MathJax SVGs in a Web Worker when available. It loads STIX Two with the equation engine and loads Fira Math or Latin Modern when a deck first uses that font. The offline installer includes all supported font data.

## Development and Validation

```sh
pnpm lint
pnpm typecheck
pnpm test
pnpm test:desktop
pnpm test:release
pnpm build
```

The Verify SciSlide workflow checks React Hooks, type-checks application and test code, builds the editor and CLI, and runs tests for pull requests and branch pushes.

Web tests cover document validation, legacy file migration, ZIP round trips, checksums, SVG sanitization, equation cache matching, and MathJax packages and fonts. Inline-math fixtures cover delimiter handling, original-source round trips, real MathJax glyphs, baseline/wrapping/alignment, unique SVG references, named errors and actual vector PDF output with Korean prose. Regression fixtures also cover object clipboard/locking, layers, alignment/distribution, personal equation libraries, bounded draft recovery, crop/inset round trips, shared crop geometry and actual vector PDF clipping. PDF figure fixtures cover page selection, cancellation, bounded rendering, embedded-page persistence and replacement preserving frame/crop; editor fixtures keep SVG sanitization on the actual import path. Numbering/build state, video resource validation and static video export remain covered. Presenter components cover synchronized previews and timer/navigation behavior. Browser smoke review exercised presenter current/next previews, notes, timer and navigation synchronization; physical two-monitor placement remains unverified. Desktop tests cover input validation for the narrow file and compiler APIs, plus Linux TeX isolation, compilation, cancellation, and resource limits. Running the TeX integration tests requires the tools listed above and a functioning Linux isolation environment. `pnpm build` includes TypeScript checks and a production build.

Electron runtime validation covered sandboxing and context isolation, blocked Node access, the secure local origin, SHA-256, bundled fonts, MathJax, native file operations, and delivery of actual LaTeX vector results. Launching the Linux x64 package from another location also verified Compile → Apply, preservation of unapplied drafts, recompilation after resizing, native save → new presentation → reopen, and PDF/SVG export. These checks do not replace installer validation or complete distribution validation across all three operating systems.

```text
 desktop/main.cjs              Native window, menu, file operations and IPC validation
 desktop/preload.cjs           Narrow renderer-to-desktop API
 desktop/host-utils.cjs        Testable origin, resource and request validation
 desktop/tex.mjs               Installed TeX detection and isolated compiler worker
 scripts/desktop-dev.mjs       Vite + Electron development launcher
 scripts/package-desktop.mjs   Current-platform application packaging
 src/App.tsx                   Editor state, commands and panel composition
 src/hooks/                    Canvas gestures, presentation, recovery, history and local TeX
 src/components/SlideScene.tsx Shared editor, thumbnail and slideshow scene
 src/components/MathSupportDialog.tsx  MathJax package catalog and live examples
 src/components/EquationLibraryDialog.tsx  Personal equation library
 src/components/FigureTools.tsx Crop preview, apply/reset and inset controls
 src/components/PdfFigureDialog.tsx  Local PDF page preview and selection
 src/components/ObjectLayers.tsx  Hidden/covered object selection and layer controls
 src/components/PresenterApp.tsx  Separate presenter display
 src/lib/model.ts              Versioned document model and migration
 src/lib/slide-templates.ts    Editable scientific starter layouts
 src/lib/presentation.ts      Deterministic click-build visibility and navigation
 src/lib/persistence.ts        Native archive, validation, legacy recovery and media import
 src/lib/workspace-recovery.ts Bounded IndexedDB recovery with equation drafts
 src/lib/object-clipboard.ts   Independent object/group/media copying
 src/lib/selection-layout.ts   Alignment and equal edge-gap distribution
 src/lib/figure-editing.ts     Shared crop geometry and inset creation
 src/lib/pdf-figure.ts         Bounded local PDF page rendering
 src/lib/equation-library.ts   Personal library validation and storage
 src/lib/desktop.ts            Typed platform and local compiler contract
 src/lib/equations.ts          MathJax renderer and font profiles
 src/lib/inline-math.ts        Inline delimiter parsing and shared text/math layout
 src/lib/equation-renderer.ts  Renderer selection and saved local-result checks
 src/lib/local-equation-svg.ts Passive outlined SVG validation
 src/lib/export.ts             Vector PDF/SVG exporters and resource preflight
 tests/                        Document, equation, archive and compiler regressions
 docs/specifications/          Project and keyboard shortcut specifications
 docs/references/              Design reference images
 release/v<version>/           Versioned platform installers and checksums
 release/work/v<version>/      Unpacked applications for local verification
 release/archive/              Preserved older local packages and development builds
 public/fonts/                 Bundled Inter and Nanum Gothic TrueType fonts
 third-party-licenses/         Dependency and font license notices
```

## Future Development and Licensing

Priorities include PDF vector import, nested groups, shared deck macros, linked equation-library entries, citations/BibTeX, and more chart types. Attached connectors, freehand paths, more animation effects, a separate asset/cache store, and desktop distribution validation remain follow-up work. Local TeX isolation on Windows, along with access to explicitly selected user package folders, requires separate implementation. See the [project specification](docs/specifications/project.md) for the detailed design and follow-up requirements.

This prototype does not reuse PPTist code. **A project license for the new SciSlide source has not yet been selected.** The license and contribution rules must be finalized before a public release. Bundled dependencies, fonts, and the Electron runtime retain their respective licenses; notices are kept in `third-party-licenses/` and the packaged runtime.
