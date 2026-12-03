import {
  chmod,
  cp,
  lstat,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { linuxDisplayArguments } from "./launch-desktop.mjs";
import {
  assertReleaseVersion,
  assertNoSymlinkParents,
  defaultAppDirectory,
  publishReleaseEntries,
} from "./release-layout.mjs";

const projectRoot = fileURLToPath(new URL("../", import.meta.url));
const platforms = new Set(["darwin", "linux", "win32"]);
const architectures = new Set(["arm64", "x64"]);

// Packager shares appVersion between Info.plist and the app manifest.
// Use Apple's numeric format only in the bundle metadata.
async function normalizeMacBundleVersions(buildPath, version) {
  const nativeVersion = version.split("-")[0].split(".").slice(0, 3).join(".");
  const contents = path.join(buildPath, "SciSlide.app", "Contents");
  const frameworks = path.join(contents, "Frameworks");
  const helpers = (await readdir(frameworks, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name.endsWith(".app"))
    .map((entry) => path.join(frameworks, entry.name, "Contents"));
  for (const directory of [contents, ...helpers]) {
    const filename = path.join(directory, "Info.plist");
    const plist = await readFile(filename, "utf8");
    let normalized = plist;
    for (const key of ["CFBundleShortVersionString", "CFBundleVersion"]) {
      const entry = new RegExp(`(<key>${key}</key>\\s*<string>)([^<]+)(</string>)`);
      if (entry.exec(plist)?.[2] !== version)
        throw new Error(`Unexpected ${key} in ${filename}`);
      normalized = normalized.replace(entry, (_match, open, _version, close) =>
        `${open}${nativeVersion}${close}`,
      );
    }
    await writeFile(filename, normalized);
  }
}

const unixResolveLauncher = `scislide_launcher=$0
case "$scislide_launcher" in
  */*) ;;
  *) scislide_launcher=$(command -v "$scislide_launcher") ;;
esac
while [ -L "$scislide_launcher" ]; do
  scislide_dir=$(CDPATH= cd -P -- "$(dirname "$scislide_launcher")" && pwd)
  scislide_link=$(readlink "$scislide_launcher")
  case "$scislide_link" in
    /*) scislide_launcher=$scislide_link ;;
    *) scislide_launcher=$scislide_dir/$scislide_link ;;
  esac
done
scislide_dir=$(CDPATH= cd -P -- "$(dirname "$scislide_launcher")" && pwd)
`;

function unixLaunchBody(binary, entry, platform) {
  return `scislide_binary=${binary}
scislide_entry=${entry}
case "\${1:-}" in
  schema|create|inspect|validate|apply|unpack|pack|export)
    ELECTRON_RUN_AS_NODE=1 exec "$scislide_binary" "$scislide_entry" "$@"
    ;;
esac
for scislide_argument in "$@"; do
  case "$scislide_argument" in
    --update|--check-update|--help|-h|--version|--cli)
      ELECTRON_RUN_AS_NODE=1 exec "$scislide_binary" "$scislide_entry" "$@"
      ;;
  esac
done
${platform === "linux" ? linuxDisplayArguments : ""}exec "$scislide_binary" "$@"
`;
}

/** The system command enters Node mode only for explicit CLI requests. */
export function linuxInstalledLauncher() {
  return `#!/bin/sh
set -eu
${unixLaunchBody('"/opt/scislide/scislide"', '"/opt/scislide/resources/scislide-cli/desktop/update-cli.mjs"', "linux")}`;
}

function unixPortableLauncher(platform, installed = false) {
  const binary =
    platform === "darwin"
      ? installed
        ? '"$scislide_dir/../../../MacOS/scislide"'
        : '"$scislide_dir/../SciSlide.app/Contents/MacOS/scislide"'
      : '"$scislide_dir/../scislide"';
  const entry =
    platform === "darwin"
      ? installed
        ? '"$scislide_dir/../desktop/update-cli.mjs"'
        : '"$scislide_dir/../SciSlide.app/Contents/Resources/scislide-cli/desktop/update-cli.mjs"'
      : '"$scislide_dir/../resources/scislide-cli/desktop/update-cli.mjs"';
  return `#!/bin/sh
set -eu
${unixResolveLauncher}${unixLaunchBody(binary, entry, platform)}`;
}

const windowsLauncher = [
  "@echo off",
  "setlocal EnableExtensions DisableDelayedExpansion",
  'set "scislide_dir=%~dp0"',
  'set "scislide_cli="',
  ...[
    "schema",
    "create",
    "inspect",
    "validate",
    "apply",
    "unpack",
    "pack",
    "export",
  ].map((command) => `if "%~1"=="${command}" set "scislide_cli=1"`),
  "if defined scislide_cli goto scislide_launch",
  ":scislide_scan",
  'if "%~1"=="" goto scislide_empty_argument',
  'if "%~1"=="--update" set "scislide_cli=1"',
  'if "%~1"=="--check-update" set "scislide_cli=1"',
  'if "%~1"=="--help" set "scislide_cli=1"',
  'if "%~1"=="-h" set "scislide_cli=1"',
  'if "%~1"=="--version" set "scislide_cli=1"',
  'if "%~1"=="--cli" set "scislide_cli=1"',
  "if defined scislide_cli goto scislide_launch",
  "shift",
  "goto scislide_scan",
  ":scislide_empty_argument",
  'if "%1"=="" goto scislide_launch',
  "shift",
  "goto scislide_scan",
  ":scislide_launch",
  "if not defined scislide_cli goto scislide_gui",
  'set "ELECTRON_RUN_AS_NODE=1"',
  '"%scislide_dir%..\\scislide.exe" "%scislide_dir%..\\resources\\scislide-cli\\desktop\\update-cli.mjs" %*',
  "exit /b %errorlevel%",
  ":scislide_gui",
  'start "" /wait "%scislide_dir%..\\scislide.exe" %*',
  "exit /b %errorlevel%",
  "",
].join("\r\n");

async function cliSources(root) {
  const files = {};
  for (const name of ["update-cli.mjs", "update.mjs"]) {
    const filename = path.join(root, "desktop", name);
    const stat = await exists(filename);
    if (!stat?.isFile() || stat.isSymbolicLink())
      throw new Error(
        `Desktop CLI requires a regular source file: desktop/${name}`,
      );
    files[`desktop/${name}`] = await readFile(filename);
  }
  for (const name of ["agent.cjs", "THIRD_PARTY_NOTICES.txt"]) {
    const filename = path.join(root, "dist-cli", name);
    const stat = await exists(filename);
    if (!stat?.isFile() || stat.isSymbolicLink() || !stat.size)
      throw new Error(
        `Desktop CLI requires a nonempty regular agent bundle file: dist-cli/${name}. Build the agent CLI before packaging.`,
      );
    files[name] = await readFile(filename);
  }
  await readCliFonts(path.join(root, "public", "fonts"), files);
  return files;
}

async function readCliFonts(directory, files, relative = "fonts") {
  const stat = await exists(directory);
  if (!stat?.isDirectory() || stat.isSymbolicLink())
    throw new Error(
      "Desktop CLI requires a regular font directory: public/fonts",
    );
  const entries = await readdir(directory, { withFileTypes: true });
  if (!entries.length)
    throw new Error("Desktop CLI requires bundled font files: public/fonts");
  for (const entry of entries) {
    const filename = path.join(directory, entry.name);
    const key = `${relative}/${entry.name}`;
    if (entry.isDirectory()) await readCliFonts(filename, files, key);
    else if (entry.isFile()) {
      const font = await lstat(filename);
      if (!font.isFile() || font.isSymbolicLink() || !font.size)
        throw new Error(`Desktop CLI requires regular nonempty fonts: ${key}`);
      files[key] = await readFile(filename);
    } else {
      throw new Error(
        `Desktop CLI fonts cannot contain links or special files: ${key}`,
      );
    }
  }
}

async function installCli(app, platform, pkg, files) {
  const resources =
    platform === "darwin"
      ? path.join(app, "SciSlide.app", "Contents", "Resources")
      : path.join(app, "resources");
  const cli = path.join(resources, "scislide-cli");
  await mkdir(path.join(cli, "desktop"), { recursive: true });
  await writeFile(
    path.join(cli, "package.json"),
    JSON.stringify({ name: pkg.name, version: pkg.version }),
  );
  for (const [name, contents] of Object.entries(files)) {
    await mkdir(path.dirname(path.join(cli, name)), { recursive: true });
    await writeFile(path.join(cli, name), contents);
  }
  const bin = path.join(app, "bin");
  await mkdir(bin, { recursive: true });
  if (platform === "win32") {
    await writeFile(path.join(bin, "scislide.cmd"), windowsLauncher);
  } else {
    const launcher = path.join(bin, "scislide");
    await writeFile(launcher, unixPortableLauncher(platform));
    await chmod(launcher, 0o755);
    if (platform === "darwin") {
      const installed = path.join(cli, "bin", "scislide");
      await mkdir(path.dirname(installed), { recursive: true });
      await writeFile(installed, unixPortableLauncher(platform, true));
      await chmod(installed, 0o755);
    }
  }
}

export function parsePackagingOptions(args, defaults = {}) {
  const options = {
    platform: defaults.platform ?? process.platform,
    arch: defaults.arch ?? process.arch,
    out: defaults.out,
    overwrite: false,
    help: false,
  };
  const seen = new Set();
  for (let index = 0; index < args.length; index++) {
    const argument = args[index];
    if (argument === "--help" || argument === "-h") {
      options.help = true;
      continue;
    }
    if (argument === "--overwrite") {
      options.overwrite = true;
      continue;
    }
    const match = /^--(platform|arch|out)(?:=(.*))?$/.exec(argument);
    if (!match) throw new Error(`Unknown packaging argument: ${argument}`);
    const [, name, inlineValue] = match;
    if (seen.has(name))
      throw new Error(`Duplicate packaging argument: --${name}`);
    seen.add(name);
    const value = inlineValue ?? args[++index];
    if (!value || value.startsWith("--") || value.includes("\0")) {
      throw new Error(`--${name} requires a value.`);
    }
    options[name] = value;
  }
  if (!platforms.has(options.platform)) {
    throw new Error("--platform must be darwin, linux, or win32.");
  }
  if (!architectures.has(options.arch)) {
    throw new Error("--arch must be arm64 or x64.");
  }
  return options;
}

function isWithin(parent, child) {
  const relative = path.relative(parent, child);
  return (
    relative === "" ||
    (!relative.startsWith(`..${path.sep}`) &&
      relative !== ".." &&
      !path.isAbsolute(relative))
  );
}

async function exists(file) {
  try {
    return await lstat(file);
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

/** Use the pinned Electron dependency's hashes for cached and downloaded runtimes. */
async function trustedElectronChecksums(root, version, platform, arch) {
  if (
    typeof version !== "string" ||
    !/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z][0-9A-Za-z.-]*)?$/.test(
      version,
    )
  )
    throw new Error(
      "The Electron dependency must have a valid runtime version.",
    );
  const filename = path.join(
    root,
    "node_modules",
    "electron",
    "checksums.json",
  );
  const stat = await exists(filename);
  if (
    !stat?.isFile() ||
    stat.isSymbolicLink() ||
    !stat.size ||
    stat.size > 1024 * 1024
  )
    throw new Error(
      "The Electron dependency must supply a regular, bounded checksums.json file.",
    );
  let checksums;
  try {
    checksums = JSON.parse(await readFile(filename, "utf8"));
  } catch (error) {
    throw new Error(
      "The Electron dependency checksums.json is not valid JSON.",
      { cause: error },
    );
  }
  if (
    !checksums ||
    typeof checksums !== "object" ||
    Array.isArray(checksums) ||
    !Object.keys(checksums).length ||
    Object.keys(checksums).length > 512
  )
    throw new Error("The Electron dependency checksum map is invalid.");
  for (const [name, hash] of Object.entries(checksums)) {
    if (
      !/^[A-Za-z0-9][A-Za-z0-9._+-]{0,199}$/.test(name) ||
      typeof hash !== "string" ||
      !/^[a-f0-9]{64}$/.test(hash)
    )
      throw new Error(
        "The Electron dependency checksum map contains an invalid filename or SHA-256 digest.",
      );
  }
  const archive = `electron-v${version}-${platform}-${arch}.zip`;
  if (!Object.hasOwn(checksums, archive))
    throw new Error(
      `The Electron dependency has no trusted checksum for ${archive}.`,
    );
  // Restrict the downloader to the archive derived from the selected dependency
  // version and platform. @electron/get still verifies the cached bytes.
  return { [archive]: checksums[archive] };
}

async function validateStagedApp(stagedOutput, stagedApp, platform) {
  const resources =
    platform === "darwin"
      ? path.join(stagedApp, "SciSlide.app", "Contents", "Resources")
      : path.join(stagedApp, "resources");
  const relativeResources = path.relative(stagedApp, resources).split(path.sep);
  const directories = [stagedOutput, stagedApp];
  let directory = stagedApp;
  for (const part of relativeResources) {
    directory = path.join(directory, part);
    directories.push(directory);
  }
  for (const filename of directories) {
    const stat = await exists(filename);
    if (!stat?.isDirectory() || stat.isSymbolicLink())
      throw new Error(
        `Packager output must contain regular staged app directories: ${filename}`,
      );
  }
  if (
    (await realpath(stagedOutput)) !== stagedOutput ||
    (await realpath(stagedApp)) !== stagedApp
  )
    throw new Error("Packager output escaped its staging directory.");
  const entries = await readdir(stagedOutput);
  if (entries.length !== 1 || entries[0] !== path.basename(stagedApp))
    throw new Error(
      "Packager must produce only the expected single staged app directory.",
    );
  const archive = path.join(resources, "app.asar");
  const stat = await exists(archive);
  if (!stat?.isFile() || stat.isSymbolicLink())
    throw new Error(
      `Packager output is missing a regular app archive: ${archive}`,
    );
  return resources;
}

async function appDestination(appDirectory, platform, overwrite) {
  const existing = await exists(appDirectory);
  if (!existing) return null;
  if (existing.isSymbolicLink() || !existing.isDirectory())
    throw new Error(
      `Refusing to replace a non-directory or symlink: ${appDirectory}`,
    );
  if (!overwrite)
    throw new Error(
      `Output already exists: ${appDirectory}. Use --overwrite to replace this generated app.`,
    );
  const archive =
    platform === "darwin"
      ? path.join(
          appDirectory,
          "SciSlide.app",
          "Contents",
          "Resources",
          "app.asar",
        )
      : path.join(appDirectory, "resources", "app.asar");
  await assertNoSymlinkParents(path.dirname(archive));
  if (!(await exists(archive))?.isFile())
    throw new Error(
      `Refusing to replace an unrecognized app directory: ${appDirectory}`,
    );
  return existing;
}

async function assertEmptySidecars(stagedApp, resources, platform) {
  const destinations = [
    path.join(stagedApp, "bin"),
    path.join(stagedApp, "README.md"),
    path.join(stagedApp, "examples"),
    path.join(resources, "scislide-cli"),
    ...(platform === "darwin"
      ? [path.join(resources, "README.md"), path.join(resources, "examples")]
      : []),
  ];
  for (const destination of destinations)
    if (await exists(destination))
      throw new Error(
        `Packager output contains an unexpected CLI or example destination: ${destination}`,
      );
}

export async function packageDesktop(options = {}, dependencies = {}) {
  const root = await realpath(options.root ?? projectRoot);
  const target = parsePackagingOptions([], options);
  target.overwrite = options.overwrite ?? false;
  if (typeof target.overwrite !== "boolean") {
    throw new Error("overwrite must be a boolean.");
  }
  const pkg = JSON.parse(
    await readFile(path.join(root, "package.json"), "utf8"),
  );
  assertReleaseVersion(pkg.version);
  const electron = JSON.parse(
    await readFile(
      path.join(root, "node_modules", "electron", "package.json"),
      "utf8",
    ),
  );
  const runtimeChecksums = await trustedElectronChecksums(
    root,
    electron.version,
    target.platform,
    target.arch,
  );
  const cliPayload = await cliSources(root);
  const requestedOutput = path.resolve(
    root,
    target.out ?? defaultAppDirectory(root, pkg.version),
  );
  for (const input of [
    "dist",
    "dist-cli",
    "desktop",
    "third-party-licenses",
    "examples",
    "node_modules",
    "public",
  ]) {
    if (isWithin(path.join(root, input), requestedOutput)) {
      throw new Error(
        "The output directory must be outside the packaged inputs and node_modules.",
      );
    }
  }
  await mkdir(requestedOutput, { recursive: true });
  const output = await realpath(requestedOutput);
  for (const input of [
    "dist",
    "dist-cli",
    "desktop",
    "third-party-licenses",
    "examples",
    "node_modules",
    "public",
  ]) {
    const source = await realpath(path.join(root, input));
    if (isWithin(source, output)) {
      throw new Error(
        "The output directory must be outside the packaged inputs and node_modules.",
      );
    }
  }
  const appDirectory = path.join(
    output,
    `SciSlide-${target.platform}-${target.arch}`,
  );
  if (isWithin(appDirectory, root)) {
    throw new Error(
      "The output app directory cannot contain the source project.",
    );
  }
  const existing = await appDestination(
    appDirectory,
    target.platform,
    target.overwrite,
  );

  const usage = path.join(
    root,
    "desktop",
    target.platform === "darwin"
      ? "MACOS.md"
      : target.platform === "win32"
        ? "WINDOWS.md"
        : "USAGE.md",
  );
  await readFile(usage, "utf8");
  const stage = await mkdtemp(path.join(os.tmpdir(), "scislide-package-"));
  let stagedOutput;
  try {
    stagedOutput = await mkdtemp(
      path.join(output, ".scislide-package-output-"),
    );
    // Vite bundles renderer dependencies into dist; the desktop host uses only Electron and Node built-ins.
    for (const name of ["dist", "desktop", "third-party-licenses"]) {
      await cp(path.join(root, name), path.join(stage, name), {
        recursive: true,
        filter: (source) => !/\.test\.(?:cjs|mjs)$/.test(source),
      });
    }
    await writeFile(
      path.join(stage, "package.json"),
      JSON.stringify({
        name: pkg.name,
        productName: "SciSlide",
        version: pkg.version,
        description: pkg.description,
        main: pkg.main,
        private: true,
      }),
    );
    const packageApp =
      dependencies.packager ?? (await import("@electron/packager")).packager;
    const apps = await packageApp({
      dir: stage,
      out: stagedOutput,
      name: "SciSlide",
      executableName: "scislide",
      platform: target.platform,
      arch: target.arch,
      electronVersion: electron.version,
      download: { checksums: runtimeChecksums },
      appBundleId: "com.scislide.app",
      appCategoryType: "public.app-category.productivity",
      ...(target.platform === "darwin"
        ? {
            ...(pkg.version.includes("-")
              ? {
                  afterComplete: [
                    ({ buildPath }) => normalizeMacBundleVersions(buildPath, pkg.version),
                  ],
                }
              : {}),
            extendInfo: {
              CFBundleDocumentTypes: [
                {
                  CFBundleTypeName: "SciSlide presentation",
                  CFBundleTypeRole: "Editor",
                  LSHandlerRank: "Owner",
                  LSItemContentTypes: ["com.scislide.presentation"],
                },
              ],
              UTExportedTypeDeclarations: [
                {
                  UTTypeIdentifier: "com.scislide.presentation",
                  UTTypeDescription: "SciSlide presentation",
                  UTTypeConformsTo: ["public.data", "public.content"],
                  UTTypeTagSpecification: {
                    "public.filename-extension": ["scislide"],
                    "public.mime-type": "application/x-scislide",
                  },
                },
              ],
            },
          }
        : {}),
      overwrite: false,
      asar: true,
      prune: false,
    });
    const stagedApp = path.join(stagedOutput, path.basename(appDirectory));
    if (
      !Array.isArray(apps) ||
      apps.length !== 1 ||
      typeof apps[0] !== "string" ||
      path.resolve(apps[0]) !== stagedApp
    )
      throw new Error(
        "Packager must return the expected single app inside its staging directory.",
      );
    const resources = await validateStagedApp(
      stagedOutput,
      stagedApp,
      target.platform,
    );
    await assertEmptySidecars(stagedApp, resources, target.platform);
    {
      const app = stagedApp;
      await installCli(app, target.platform, pkg, cliPayload);
      await cp(usage, path.join(app, "README.md"));
      await cp(path.join(root, "examples"), path.join(app, "examples"), {
        recursive: true,
      });
      if (target.platform === "darwin") {
        // A .pkg installs the .app alone, so its usage notes and editable examples also live inside it.
        const resources = path.join(
          app,
          "SciSlide.app",
          "Contents",
          "Resources",
        );
        await cp(usage, path.join(resources, "README.md"));
        await cp(
          path.join(root, "examples"),
          path.join(resources, "examples"),
          { recursive: true },
        );
      }
    }
    await validateStagedApp(stagedOutput, stagedApp, target.platform);
    const current = await appDestination(
      appDirectory,
      target.platform,
      target.overwrite,
    );
    if (
      !existing !== !current ||
      (existing &&
        current &&
        (existing.dev !== current.dev ||
          existing.ino !== current.ino ||
          existing.size !== current.size ||
          existing.mtimeMs !== current.mtimeMs))
    )
      throw new Error(
        `Output changed while the desktop app was being prepared: ${appDirectory}`,
      );
    const publish = dependencies.publishReleaseEntries ?? publishReleaseEntries;
    await publish(
      [{ source: stagedApp, destination: appDirectory, kind: "directory" }],
      { overwrite: target.overwrite },
    );
    return [appDirectory];
  } finally {
    // Only remove the unique directory created for this invocation, including on failed packaging.
    await Promise.all([
      rm(stage, { recursive: true, force: true }),
      ...(stagedOutput
        ? [rm(stagedOutput, { recursive: true, force: true })]
        : []),
    ]);
  }
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    const options = parsePackagingOptions(process.argv.slice(2));
    if (options.help) {
      console.log(
        "Usage: node scripts/package-desktop.mjs [--platform=darwin|linux|win32] [--arch=arm64|x64] [--out=directory] [--overwrite]",
      );
      console.log(
        "Defaults to the current platform and architecture under release/work/v<VERSION>. Relative --out paths resolve from the project root.",
      );
    } else {
      for (const app of await packageDesktop(options))
        console.log(`Desktop app: ${app}`);
    }
  } catch (error) {
    console.error(`Desktop packaging failed: ${error.message}`);
    process.exitCode = 1;
  }
}
