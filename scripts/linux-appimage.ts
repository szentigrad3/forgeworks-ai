/**
 * Builds an installable Linux AppImage for the forgeworks-ai CLI from a
 * release bundle produced by `scripts/package-bundle.ts`.
 *
 *   npx tsx scripts/linux-appimage.ts build --bundle bundle/linux-x64 --out dist/appimage --version 0.12.0
 *
 * The AppDir layout:
 *
 *   AppDir/
 *     usr/bin/forgeworks-ai          → shell script launching usr/lib/forgeworks-ai/forgeworks-ai
 *     usr/lib/forgeworks-ai/         → the whole release bundle tree
 *     forgeworks-ai.desktop          → desktop entry
 *     icon.svg                       → ACP registry icon
 *     AppRun                         → launches usr/bin/forgeworks-ai
 *
 * If `appimagetool` is on PATH it packs `AppDir/` into a
 * `forgeworks-ai-<version>-x86_64.AppImage`; otherwise only the AppDir is
 * produced with instructions for finishing.
 *
 * No network access, no signing, no publishing here.
 */
import {
  chmodSync,
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { argv, exit, stderr, stdout } from "node:process";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const ROOT = resolve(fileURLToPath(new URL("..", import.meta.url)));

function fail(message: string): never {
  stderr.write(`linux-appimage: ${message}\n`);
  exit(1);
}

function option(name: string, fallback: string): string | undefined {
  const at = argv.indexOf(`--${name}`);
  if (at < 0) return fallback;
  const value = argv[at + 1];
  if (value === undefined || value.startsWith("--")) fail(`--${name} needs a value`);
  return value;
}

function run(command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}): string {
  const res = spawnSync(command, args, { encoding: "utf8", maxBuffer: 1 << 26, ...options });
  if (res.error) fail(`${command}: ${res.error.message}`);
  if (res.status !== 0) fail(`${command} ${args.join(" ")} failed:\n${res.stderr ?? ""}`);
  return res.stdout;
}

const version = option("version", (JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version: string }).version)!;

function appDirName(): string {
  return `forgeworks-ai-${version}-x86_64`;
}

function cpRecursive(src: string, dst: string): void {
  const st = statSync(src);
  if (st.isDirectory()) {
    mkdirSync(dst, { recursive: true });
    for (const entry of readdirSync(src)) {
      cpRecursive(join(src, entry), join(dst, entry));
    }
  } else {
    mkdirSync(join(dst, ".."), { recursive: true });
    copyFileSync(src, dst);
    try { chmodSync(dst, st.mode); } catch { /* best effort */ }
  }
}

function build(): void {
  const bundle = resolve(option("bundle", join(ROOT, "bundle", "linux-x64"))!);
  if (!existsSync(bundle)) fail(`bundle ${bundle} missing; run package-bundle.ts first`);
  if (!existsSync(join(bundle, "forgeworks-ai"))) fail(`${bundle}/forgeworks-ai missing`);

  const out = resolve(option("out", join(ROOT, "dist", "appimage"))!);
  const appdir = join(out, appDirName(), "AppDir");
  rmSync(appdir, { recursive: true, force: true });
  mkdirSync(appdir, { recursive: true });

  // usr/lib/forgeworks-ai/ holds the entire bundle tree.
  const libDir = join(appdir, "usr", "lib", "forgeworks-ai");
  mkdirSync(libDir, { recursive: true });
  for (const entry of readdirSync(bundle)) {
    cpRecursive(join(bundle, entry), join(libDir, entry));
  }
  chmodSync(join(libDir, "forgeworks-ai"), 0o755);

  // usr/bin/forgeworks-ai → shell script launching usr/lib/forgeworks-ai/forgeworks-ai
  const binDir = join(appdir, "usr", "bin");
  mkdirSync(binDir, { recursive: true });
  writeFileSync(
    join(binDir, "forgeworks-ai"),
    `#!/bin/sh\nexec "$(dirname "$0")/../lib/forgeworks-ai/forgeworks-ai" "$@"\n`,
    { mode: 0o755 },
  );

  // forgeworks-ai.desktop
  writeFileSync(
    join(appdir, "forgeworks-ai.desktop"),
    `[Desktop Entry]\n` +
      `Name=Forgeworks AI\n` +
      `Comment=Local-first AI agent for the terminal\n` +
      `Exec=forgeworks-ai tui\n` +
      `Icon=forgeworks-ai\n` +
      `Terminal=true\n` +
      `Type=Application\n` +
      `Categories=Utility;Development;\n` +
      `Keywords=ai;agent;llm;forgeworks;\n`,
    "utf8",
  );

  // icon.svg from the ACP registry icon
  const iconSrc = join(ROOT, "packaging", "acp-registry", "icon.svg");
  if (existsSync(iconSrc)) {
    copyFileSync(iconSrc, join(appdir, "icon.svg"));
  }

  // AppRun
  writeFileSync(
    join(appdir, "AppRun"),
    `#!/bin/sh\nexec "$(dirname "$0")/usr/bin/forgeworks-ai" "$@"\n`,
    { mode: 0o755 },
  );

  stdout.write(`AppDir ready: ${appdir}\n`);

  // Try appimagetool
  const appImagePath = join(out, `${appDirName()}.AppImage`);
  let tool: string | null = null;
  try {
    tool = run("which", ["appimagetool"]).trim() || null;
  } catch { /* appimagetool not on PATH */ }

  if (!tool) {
    stdout.write(
      `appimagetool not found on PATH. AppDir is at ${appdir};\n` +
        `  download appimagetool and run:\n` +
        `    appimagetool "${appdir}" "${appImagePath}"\n`,
    );
    return;
  }
  run(tool, [appdir, appImagePath]);
  stdout.write(`AppImage ready: ${appImagePath}\n`);
}

const command = argv[2];
if (command === "build") build();
else fail("usage: linux-appimage.ts build [--bundle <dir>] [--out <dir>] [--version X.Y.Z]");
