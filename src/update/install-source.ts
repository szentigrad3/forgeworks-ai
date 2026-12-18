import { readFileSync } from "node:fs";

/**
 * Who installed this forgeworks-ai.
 *
 * A Linux package (the deb, the rpm, the AUR's `forgeworks-ai-bin`) puts the
 * whole redistributable tree, the binary and the asset directories the
 * runtime resolves next to it, under {@link PACKAGE_DIR}, symlinks
 * `/usr/bin/forgeworks-ai` and `/usr/bin/fai` into it, and leaves a marker
 * naming the package format beside the binary. The package manager owns
 * those files and updates them with the rest of the system, so a self-update
 * must not rename over them: dpkg's or rpm's database would no longer match
 * the disk, and a non-root run would only fail on permissions halfway through.
 *
 * `process.execPath` is the resolved target of the `/usr/bin` symlink (Node
 * reads `/proc/self/exe`), which is why the test is against the real path
 * under `/usr/lib`. A copy installed anywhere else, the installer's
 * `~/.local/bin` say, stays the installer's even with a package on the same
 * machine.
 *
 * npm, Homebrew, Scoop and winget own their copy the same way: their upgrade
 * replaces it and their uninstall removes it, so a self-update would only be
 * undone (or fight the manager's own bookkeeping). They leave no marker; the
 * binary's path says which one installed it ({@link managerForPath}).
 * The tool managers mise and aqua are the same case: they unpack the release
 * archive into a versioned directory of their own and pin that version, so
 * a self-update would swap the binary behind their back and they would go on
 * reporting the old version (ATO-1485).
 */
export const PACKAGE_DIR = "/usr/lib/forgeworks-ai";
export const PACKAGED_BINARY = `${PACKAGE_DIR}/forgeworks-ai`;
export const PACKAGE_MARKER = `${PACKAGE_DIR}/install-source`;

/** The Linux packages, which leave the marker under {@link PACKAGE_DIR}. */
export const LINUX_PACKAGE_SOURCES = ["deb", "rpm", "aur"] as const;

/**
 * The package managers outside Linux, recognised by where they put the
 * binary (no marker: none of them runs a script of ours at install time
 * that every one of them would honour). See {@link MANAGED_PATHS}.
 */
export const MANAGER_SOURCES = [
  "npm",
  "homebrew",
  "scoop",
  "winget",
  "mise",
  "aqua",
] as const;

export const INSTALL_SOURCES = [...LINUX_PACKAGE_SOURCES, ...MANAGER_SOURCES] as const;
export type InstallSource = (typeof INSTALL_SOURCES)[number];
type ManagerSource = (typeof MANAGER_SOURCES)[number];

const LABELS: Record<InstallSource, string> = {
  deb: "the deb package",
  rpm: "the rpm package",
  aur: "the AUR package forgeworks-ai-bin",
  npm: "npm (the forgeworks-ai package)",
  homebrew: "Homebrew (the fai formula)",
  scoop: "Scoop (the forgeworks-ai manifest)",
  winget: "winget (szentigrad3.ForgeworksAI.CLI)",
  mise: "mise (the github:szentigrad3/forgeworks-ai tool)",
  aqua: "aqua (the szentigrad3/forgeworks-ai package)",
};

const UPGRADE: Record<InstallSource, string> = {
  deb: "sudo apt update && sudo apt install --only-upgrade forgeworks-ai",
  rpm: "sudo dnf upgrade forgeworks-ai",
  aur: "yay -Syu forgeworks-ai-bin (or your AUR helper)",
  npm: "npm install -g forgeworks-ai@latest",
  homebrew: "brew update && brew upgrade fai",
  scoop: "scoop update forgeworks-ai",
  winget: "winget upgrade szentigrad3.ForgeworksAI.CLI",
  mise: "mise upgrade",
  aqua: "raise the szentigrad3/forgeworks-ai version in aqua.yaml, then run aqua install",
};

const REMOVE: Record<InstallSource, string> = {
  deb: "sudo apt remove forgeworks-ai",
  rpm: "sudo dnf remove forgeworks-ai",
  aur: "sudo pacman -R forgeworks-ai-bin",
  npm: "npm uninstall -g forgeworks-ai",
  homebrew: "brew uninstall fai",
  scoop: "scoop uninstall forgeworks-ai",
  winget: "winget uninstall szentigrad3.ForgeworksAI.CLI",
  mise: "remove the tool from mise.toml, then run mise prune",
  aqua: "remove szentigrad3/forgeworks-ai from aqua.yaml, then run aqua rm szentigrad3/forgeworks-ai",
};

/**
 * Where each package manager keeps the binary, as `process.execPath` sees it
 * (the resolved path: Node resolves the `bin` symlink on macOS and Linux, and
 * a Scoop shim starts the real exe). Matched against the path with `\` turned
 * into `/`, case-insensitively on Windows. Every pattern names our own
 * package, so a binary of the same name from anywhere else never matches:
 *
 *   npm      <prefix>/node_modules/@szentigrad3/fai-<slug>/forgeworks-ai[.exe]
 *            (the launcher package's platform dependency; packaging/npm)
 *   homebrew <prefix>/Cellar/fai/<version>/libexec/forgeworks-ai
 *   scoop    <root>/apps/forgeworks-ai/<version|current>/forgeworks-ai.exe
 *   winget   .../WinGet/Packages/szentigrad3.ForgeworksAI.CLI_<source>/forgeworks-ai.exe,
 *            or its alias under .../WinGet/Links/
 *   mise     <data dir>/installs/<backend>-szentigrad3-forgeworks-ai-<version>/[<slug>/]forgeworks-ai[.exe]
 *            (the tool `github:szentigrad3/forgeworks-ai`, or `ubi:`/`aqua:`;
 *            the data dir is ~/.local/share/mise, %LOCALAPPDATA%\mise or $MISE_DATA_DIR)
 *   aqua     <root>/pkgs/github_release/github.com/szentigrad3/forgeworks-ai/<tag>/<asset>/[<slug>/]forgeworks-ai[.exe]
 *            (the root is ~/.local/share/aquaproj-aqua, %LOCALAPPDATA%\aquaproj-aqua or $AQUA_ROOT_DIR)
 */
const MANAGED_PATHS: ReadonlyArray<{
  source: ManagerSource;
  platforms: readonly NodeJS.Platform[];
  pattern: RegExp;
}> = [
  {
    source: "npm",
    platforms: ["darwin", "linux", "win32"],
    pattern: /\/node_modules\/@szentigrad3\/fai-[a-z0-9-]+\/forgeworks-ai(\.exe)?$/i,
  },
  {
    source: "homebrew",
    platforms: ["darwin", "linux"],
    pattern: /\/Cellar\/fai\/[^/]+\/libexec\/forgeworks-ai$/,
  },
  {
    source: "scoop",
    platforms: ["win32"],
    pattern: /\/apps\/forgeworks-ai\/[^/]+\/forgeworks-ai\.exe$/i,
  },
  {
    source: "winget",
    platforms: ["win32"],
    pattern:
      /\/winget\/(packages\/szentigrad3\.forgeworksai\.cli_[^/]+\/forgeworks-ai|links\/(forgeworks-ai|fai))\.exe$/i,
  },
  {
    source: "mise",
    platforms: ["darwin", "linux", "win32"],
    pattern:
      /\/installs\/(github|ubi|aqua)-szentigrad3-forgeworks-ai\/[^/]+\/(.+\/)?forgeworks-ai(\.exe)?$/i,
  },
  {
    source: "aqua",
    platforms: ["darwin", "linux", "win32"],
    pattern:
      /\/pkgs\/github_release\/github\.com\/szentigrad3\/forgeworks-ai\/[^/]+\/(.+\/)?forgeworks-ai(\.exe)?$/i,
  },
];

/** The package manager whose layout `execPath` sits in, if any. */
export function managerForPath(
  platform: NodeJS.Platform,
  execPath: string,
): ManagerSource | undefined {
  const path = platform === "win32" ? execPath.replace(/\\/g, "/") : execPath;
  return MANAGED_PATHS.find(
    (entry) => entry.platforms.includes(platform) && entry.pattern.test(path),
  )?.source;
}

/** Narrow the marker's text to a known source, else `undefined`. */
export function parseInstallSource(raw: unknown): InstallSource | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim().toLowerCase();
  return INSTALL_SOURCES.find((source) => source === value);
}

export interface ReadInstallSourceInput {
  readonly platform: NodeJS.Platform;
  readonly execPath: string;
  /** Returns the file's text, or `undefined` when it cannot be read. */
  readonly readFile: (path: string) => string | undefined;
}

/**
 * The package that installed the binary at `execPath`, or `undefined` when no
 * package did. Pure apart from the injected read, so a test can run it for
 * any path on any host.
 */
export function readInstallSource(
  input: ReadInstallSourceInput,
): InstallSource | undefined {
  const managed = managerForPath(input.platform, input.execPath);
  if (managed) return managed;
  if (input.platform !== "linux" || input.execPath !== PACKAGED_BINARY) {
    return undefined;
  }
  return parseLinuxPackageSource(input.readFile(PACKAGE_MARKER));
}

/** The marker names a Linux package only; a manager is known by its path. */
function parseLinuxPackageSource(raw: unknown): InstallSource | undefined {
  const source = parseInstallSource(raw);
  return (LINUX_PACKAGE_SOURCES as readonly string[]).includes(source ?? "")
    ? source
    : undefined;
}

function readTextFile(path: string): string | undefined {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return undefined;
  }
}

/** {@link readInstallSource} for the running process. */
export function detectInstallSource(
  platform: NodeJS.Platform = process.platform,
  execPath: string = process.execPath,
): InstallSource | undefined {
  return readInstallSource({ platform, execPath, readFile: readTextFile });
}

/**
 * The package installed on this machine while a binary from somewhere else
 * runs: an install.sh copy in `~/.local/bin`, say, which comes first on the
 * usual PATH. The two never write each other's files, so nothing is refused;
 * but a self-update of that copy leaves the package where it was and the
 * package manager's upgrade never reaches the copy, so the caller tells the
 * operator which one it is touching. `undefined` when there is no package or
 * when the packaged binary itself runs.
 */
export function readShadowedPackage(
  input: ReadInstallSourceInput,
): InstallSource | undefined {
  if (input.platform !== "linux" || input.execPath === PACKAGED_BINARY) {
    return undefined;
  }
  return parseLinuxPackageSource(input.readFile(PACKAGE_MARKER));
}

/** {@link readShadowedPackage} for the running process. */
export function detectShadowedPackage(
  platform: NodeJS.Platform = process.platform,
  execPath: string = process.execPath,
): InstallSource | undefined {
  return readShadowedPackage({ platform, execPath, readFile: readTextFile });
}

export function installSourceLabel(source: InstallSource): string {
  return LABELS[source];
}

/** The command that updates a packaged forgeworks-ai. */
export function packageUpgradeHint(source: InstallSource): string {
  return UPGRADE[source];
}

/** The command that removes a packaged forgeworks-ai. */
export function packageRemoveHint(source: InstallSource): string {
  return REMOVE[source];
}

/**
 * Why a self-update is refused on a packaged install, and what to run
 * instead. One wording for the CLI, the TUI and the thrown error.
 */
export function packagedUpdateRefusal(source: InstallSource): string {
  return (
    `this forgeworks-ai was installed by ${installSourceLabel(source)}; ` +
    `update it with the package manager:\n  ${packageUpgradeHint(source)}`
  );
}

/**
 * What a self-update of a non-packaged copy does on a machine that also has
 * the package ({@link readShadowedPackage}): names both so the operator can
 * tell which copy they keep.
 */
export function shadowedPackageNotice(
  source: InstallSource,
  execPath: string,
): string {
  const dir = execPath.slice(0, execPath.lastIndexOf("/")) || "/";
  return (
    `note: ${installSourceLabel(source)} also installed forgeworks-ai ` +
    `(/usr/bin/forgeworks-ai); this updates only ${execPath}, which runs ` +
    `because ${dir} comes first on PATH. To run the package's copy instead, ` +
    `remove ${dir}/forgeworks-ai and ${dir}/fai.`
  );
}
