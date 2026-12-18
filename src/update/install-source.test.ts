import { describe, expect, it } from "vitest";

import {
  INSTALL_SOURCES,
  managerForPath,
  PACKAGE_MARKER,
  PACKAGED_BINARY,
  packageRemoveHint,
  packageUpgradeHint,
  packagedUpdateRefusal,
  parseInstallSource,
  readInstallSource,
  readShadowedPackage,
  shadowedPackageNotice,
} from "./install-source.js";

describe("readInstallSource", () => {
  const marker = (text: string | undefined) => (path: string) =>
    path === PACKAGE_MARKER ? text : undefined;

  it("names the package when the packaged binary runs and the marker says so", () => {
    for (const source of ["deb", "rpm", "aur"] as const) {
      expect(
        readInstallSource({
          platform: "linux",
          execPath: PACKAGED_BINARY,
          readFile: marker(`${source}\n`),
        }),
      ).toBe(source);
    }
  });

  it("ignores the marker for a binary installed anywhere else", () => {
    // An install.sh copy on a machine that also has the package.
    expect(
      readInstallSource({
        platform: "linux",
        execPath: "/home/op/.local/bin/forgeworks-ai",
        readFile: marker("deb\n"),
      }),
    ).toBeUndefined();
    expect(
      readInstallSource({
        platform: "linux",
        execPath: "/usr/bin/node",
        readFile: marker("deb\n"),
      }),
    ).toBeUndefined();
  });

  it("is Linux only", () => {
    expect(
      readInstallSource({
        platform: "darwin",
        execPath: PACKAGED_BINARY,
        readFile: marker("deb\n"),
      }),
    ).toBeUndefined();
  });

  it("is undefined without a marker or with one it does not know", () => {
    expect(
      readInstallSource({
        platform: "linux",
        execPath: PACKAGED_BINARY,
        readFile: marker(undefined),
      }),
    ).toBeUndefined();
    expect(
      readInstallSource({
        platform: "linux",
        execPath: PACKAGED_BINARY,
        readFile: marker("snap\n"),
      }),
    ).toBeUndefined();
  });
});

describe("package managers, known by the binary's path", () => {
  const none = () => undefined;
  const cases: ReadonlyArray<[NodeJS.Platform, string, string]> = [
    ["darwin", "/opt/homebrew/lib/node_modules/@szentigrad3/fai-darwin-arm64/forgeworks-ai", "npm"],
    ["linux", "/home/op/.npm-global/lib/node_modules/@szentigrad3/fai-linux-x64/forgeworks-ai", "npm"],
    [
      "win32",
      "C:\\Users\\op\\AppData\\Roaming\\npm\\node_modules\\@szentigrad3\\fai-win32-x64\\forgeworks-ai.exe",
      "npm",
    ],
    ["darwin", "/opt/homebrew/Cellar/fai/0.7.1/libexec/forgeworks-ai", "homebrew"],
    ["darwin", "/usr/local/Cellar/fai/0.7.1_1/libexec/forgeworks-ai", "homebrew"],
    ["win32", "C:\\Users\\op\\scoop\\apps\\forgeworks-ai\\0.7.1\\forgeworks-ai.exe", "scoop"],
    ["win32", "D:\\tools\\Scoop\\apps\\forgeworks-ai\\current\\forgeworks-ai.exe", "scoop"],
    [
      "win32",
      "C:\\Users\\op\\AppData\\Local\\Microsoft\\WinGet\\Packages\\szentigrad3.ForgeworksAI.CLI_Microsoft.Winget.Source_8wekyb3d8bbwe\\forgeworks-ai.exe",
      "winget",
    ],
    ["win32", "C:\\Users\\op\\AppData\\Local\\Microsoft\\WinGet\\Links\\fai.exe", "winget"],
    // mise, archive's top-level <slug>/ kept or stripped (ATO-1485).
    [
      "linux",
      "/home/op/.local/share/mise/installs/github-szentigrad3-forgeworks-ai/0.8.0/linux-x64/forgeworks-ai",
      "mise",
    ],
    [
      "darwin",
      "/Users/op/.local/share/mise/installs/github-szentigrad3-forgeworks-ai/0.8.0/forgeworks-ai",
      "mise",
    ],
    [
      "win32",
      "C:\\Users\\op\\AppData\\Local\\mise\\installs\\github-szentigrad3-forgeworks-ai\\0.8.0\\forgeworks-ai.exe",
      "mise",
    ],
    // aqua's package directory: <tag>/<asset>/<slug>/forgeworks-ai.
    [
      "linux",
      "/home/op/.local/share/aquaproj-aqua/pkgs/github_release/github.com/szentigrad3/forgeworks-ai/v0.8.0/forgeworks-ai-linux-x64.tar.gz/linux-x64/forgeworks-ai",
      "aqua",
    ],
    [
      "darwin",
      "/Users/op/.local/share/aquaproj-aqua/pkgs/github_release/github.com/szentigrad3/forgeworks-ai/v0.8.0/forgeworks-ai-darwin-arm64.tar.gz/darwin-arm64/forgeworks-ai",
      "aqua",
    ],
    [
      "win32",
      "C:\\Users\\op\\AppData\\Local\\aquaproj-aqua\\pkgs\\github_release\\github.com\\szentigrad3\\forgeworks-ai\\v0.8.0\\forgeworks-ai-win32-x64.zip\\forgeworks-ai.exe",
      "aqua",
    ],
  ];

  it("names the manager from where its copy lives", () => {
    for (const [platform, execPath, source] of cases) {
      expect(managerForPath(platform, execPath), execPath).toBe(source);
      expect(readInstallSource({ platform, execPath, readFile: none }), execPath).toBe(source);
    }
  });

  it("leaves the installers' own copies and anything else alone", () => {
    const others: ReadonlyArray<[NodeJS.Platform, string]> = [
      ["darwin", "/Users/op/.local/bin/forgeworks-ai"],
      ["linux", "/home/op/.local/bin/forgeworks-ai"],
      ["win32", "C:\\Users\\op\\AppData\\Local\\forgeworks-ai\\forgeworks-ai.exe"],
      // Node itself from Homebrew or npm: not our binary.
      ["darwin", "/opt/homebrew/Cellar/node/25.7.0/bin/node"],
      ["darwin", "/opt/homebrew/lib/node_modules/npm/bin/npm-cli.js"],
      // Somebody else's package named like ours.
      ["darwin", "/opt/homebrew/lib/node_modules/@someone/fai-darwin-arm64/forgeworks-ai"],
      // The Windows layouts mean nothing on another platform.
      ["linux", "/home/op/scoop/apps/forgeworks-ai/0.7.1/forgeworks-ai.exe"],
      // Another tool under mise or aqua, even one with our binary's name.
      ["linux", "/home/op/.local/share/mise/installs/node/25.7.0/bin/node"],
      ["linux", "/home/op/.local/share/mise/installs/github-someone-forgeworks-ai/1.0.0/forgeworks-ai"],
      [
        "linux",
        "/home/op/.local/share/aquaproj-aqua/pkgs/github_release/github.com/someone/forgeworks-ai/v1.0.0/a.tar.gz/forgeworks-ai",
      ],
    ];
    for (const [platform, execPath] of others) {
      expect(managerForPath(platform, execPath), execPath).toBeUndefined();
      expect(readInstallSource({ platform, execPath, readFile: none }), execPath).toBeUndefined();
    }
  });

  it("does not take a manager's name from the Linux package marker", () => {
    expect(
      readInstallSource({
        platform: "linux",
        execPath: PACKAGED_BINARY,
        readFile: (path) => (path === PACKAGE_MARKER ? "npm\n" : undefined),
      }),
    ).toBeUndefined();
  });

  it("has a label, an upgrade and a remove command for every source", () => {
    for (const source of INSTALL_SOURCES) {
      expect(packageUpgradeHint(source)).not.toBe("");
      expect(packageRemoveHint(source)).not.toBe("");
      expect(packagedUpdateRefusal(source)).toContain(packageUpgradeHint(source));
    }
    expect(packageUpgradeHint("npm")).toBe("npm install -g forgeworks-ai@latest");
    expect(packageUpgradeHint("homebrew")).toContain("brew upgrade fai");
    expect(packageUpgradeHint("scoop")).toBe("scoop update forgeworks-ai");
    expect(packageUpgradeHint("mise")).toBe("mise upgrade");
    expect(packageUpgradeHint("aqua")).toContain("aqua.yaml");
    expect(packageUpgradeHint("winget")).toBe("winget upgrade szentigrad3.ForgeworksAI.CLI");
  });
});

describe("readShadowedPackage", () => {
  const marker = (text: string | undefined) => (path: string) =>
    path === PACKAGE_MARKER ? text : undefined;

  it("names the package when a copy from elsewhere runs beside it", () => {
    expect(
      readShadowedPackage({
        platform: "linux",
        execPath: "/home/op/.local/bin/forgeworks-ai",
        readFile: marker("deb\n"),
      }),
    ).toBe("deb");
  });

  it("is undefined for the packaged binary itself, off Linux, and without a package", () => {
    expect(
      readShadowedPackage({
        platform: "linux",
        execPath: PACKAGED_BINARY,
        readFile: marker("deb\n"),
      }),
    ).toBeUndefined();
    expect(
      readShadowedPackage({
        platform: "darwin",
        execPath: "/Users/op/.local/bin/forgeworks-ai",
        readFile: marker("deb\n"),
      }),
    ).toBeUndefined();
    expect(
      readShadowedPackage({
        platform: "linux",
        execPath: "/home/op/.local/bin/forgeworks-ai",
        readFile: marker(undefined),
      }),
    ).toBeUndefined();
  });

  it("the notice names the running copy, its directory and the package's path", () => {
    const text = shadowedPackageNotice("rpm", "/home/op/.local/bin/forgeworks-ai");
    expect(text).toContain("the rpm package");
    expect(text).toContain("/usr/bin/forgeworks-ai");
    expect(text).toContain("this updates only /home/op/.local/bin/forgeworks-ai");
    expect(text).toContain("remove /home/op/.local/bin/forgeworks-ai and /home/op/.local/bin/fai");
  });
});

describe("parseInstallSource", () => {
  it("trims and lower-cases, and refuses anything outside the list", () => {
    expect(parseInstallSource(" RPM\n")).toBe("rpm");
    expect(parseInstallSource("flatpak")).toBeUndefined();
    expect(parseInstallSource(undefined)).toBeUndefined();
  });
});

describe("package hints", () => {
  it("name the package manager's own commands", () => {
    expect(packageUpgradeHint("deb")).toContain("apt");
    expect(packageUpgradeHint("rpm")).toContain("dnf");
    expect(packageUpgradeHint("aur")).toContain("forgeworks-ai-bin");
    expect(packageRemoveHint("deb")).toBe("sudo apt remove forgeworks-ai");
    expect(packageRemoveHint("rpm")).toBe("sudo dnf remove forgeworks-ai");
    expect(packageRemoveHint("aur")).toBe("sudo pacman -R forgeworks-ai-bin");
  });

  it("the refusal says who installed it and what to run", () => {
    const text = packagedUpdateRefusal("deb");
    expect(text).toContain("the deb package");
    expect(text).toContain(packageUpgradeHint("deb"));
  });
});
