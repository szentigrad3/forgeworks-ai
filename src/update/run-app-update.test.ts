import { describe, it, expect } from "vitest";
import {
  canSelfUpdate,
  buildUpdateInvocation,
  formatInstallFailure,
} from "./run-app-update.js";

describe("canSelfUpdate", () => {
  it("allows the installed binary on POSIX", () => {
    expect(canSelfUpdate("linux", "/home/u/.local/bin/forgeworks-ai")).toBe(
      true,
    );
    expect(canSelfUpdate("darwin", "/Users/u/.local/bin/forgeworks-ai")).toBe(
      true,
    );
  });

  it("allows the installed binary on Windows", () => {
    expect(
      canSelfUpdate(
        "win32",
        "C:\\Users\\u\\AppData\\Local\\forgeworks-ai\\forgeworks-ai.exe",
      ),
    ).toBe(true);
  });

  it("rejects dev runtimes (node / tsx)", () => {
    expect(canSelfUpdate("linux", "/usr/bin/node")).toBe(false);
    expect(canSelfUpdate("win32", "C:\\Program Files\\nodejs\\node.exe")).toBe(
      false,
    );
    expect(canSelfUpdate("darwin", "/opt/homebrew/bin/tsx")).toBe(false);
  });

  it("rejects unrelated binaries", () => {
    expect(canSelfUpdate("linux", "/usr/bin/bash")).toBe(false);
  });
});

describe("buildUpdateInvocation", () => {
  it("builds a POSIX sh invocation against install.sh", () => {
    const inv = buildUpdateInvocation({
      platform: "linux",
      repo: "szentigrad3/forgeworks-ai",
      installDir: "/home/u/.local/bin",
      baseEnv: {},
    });
    expect(inv.command).toBe("sh");
    expect(inv.args[0]).toBe("-c");
    expect(inv.args[1]).toContain("install.sh");
    expect(inv.args[1]).toContain("curl -fsSL");
    expect(inv.args[1]).toContain("| sh");
    expect(inv.env.FORGEWORKS_INSTALL_DIR).toBe("/home/u/.local/bin");
    expect(inv.env.FORGEWORKS_NO_PATH).toBe("1");
    expect(inv.env.FORGEWORKS_REPO).toBe("szentigrad3/forgeworks-ai");
    expect(inv.env.FORGEWORKS_VERSION).toBeUndefined();
    expect(inv.env.FORGEWORKS_EXPECTED_SHA256).toBeUndefined();
  });

  it("hands the signed archive digest to the installer (ATO-680)", () => {
    const sha = "a".repeat(64);
    for (const platform of ["linux", "win32"] as const) {
      const inv = buildUpdateInvocation({
        platform,
        repo: "szentigrad3/forgeworks-ai",
        installDir: "/opt/x",
        expectedSha256: sha,
        baseEnv: {},
      });
      expect(inv.env.FORGEWORKS_EXPECTED_SHA256).toBe(sha);
    }
  });

  it("builds a Windows powershell invocation against install.ps1", () => {
    const inv = buildUpdateInvocation({
      platform: "win32",
      repo: "szentigrad3/forgeworks-ai",
      installDir: "C:\\Users\\u\\AppData\\Local\\forgeworks-ai",
      baseEnv: {},
    });
    // No %SystemRoot% to resolve against: fall back to the bare name.
    expect(inv.command).toBe("powershell.exe");
    expect(inv.args).toContain("-NoProfile");
    expect(inv.args).toContain("-Command");
    const psCommand = inv.args[inv.args.length - 1];
    expect(psCommand).toContain("install.ps1");
    expect(psCommand).toContain("irm ");
    expect(psCommand).toContain("| iex");
    expect(inv.env.FORGEWORKS_INSTALL_DIR).toBe(
      "C:\\Users\\u\\AppData\\Local\\forgeworks-ai",
    );
    expect(inv.env.FORGEWORKS_NO_PATH).toBe("1");
  });

  // Regression: the user's PATH decides what a bare `powershell.exe` means,
  // and a trimmed or 2.0-engine shell there breaks the installer while the
  // same update works from cmd (issue #174). Name the system copy outright.
  it("runs the system PowerShell by absolute path when SystemRoot is set", () => {
    const inv = buildUpdateInvocation({
      platform: "win32",
      repo: "szentigrad3/forgeworks-ai",
      installDir: "C:\\Users\\u\\AppData\\Local\\forgeworks-ai",
      baseEnv: { SystemRoot: "C:\\Windows" },
    });
    expect(inv.command).toBe(
      "C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    );
    expect(inv.args).toContain("-NoProfile");
    expect(inv.args[inv.args.length - 1]).toContain("install.ps1");
  });

  it("accepts an upper-case SYSTEMROOT spelling", () => {
    const inv = buildUpdateInvocation({
      platform: "win32",
      repo: "szentigrad3/forgeworks-ai",
      installDir: "C:\\x",
      baseEnv: { SYSTEMROOT: "D:\\Windows" },
    });
    expect(inv.command).toBe(
      "D:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe",
    );
  });

  it("leaves the POSIX invocation untouched when SystemRoot is present", () => {
    const inv = buildUpdateInvocation({
      platform: "darwin",
      repo: "szentigrad3/forgeworks-ai",
      installDir: "/usr/local/bin",
      baseEnv: { SystemRoot: "C:\\Windows" },
    });
    expect(inv.command).toBe("sh");
  });

  it("pins a version when provided", () => {
    const inv = buildUpdateInvocation({
      platform: "win32",
      repo: "szentigrad3/forgeworks-ai",
      installDir: "C:\\x",
      version: "v0.1.60",
      baseEnv: {},
    });
    expect(inv.env.FORGEWORKS_VERSION).toBe("v0.1.60");
  });

  it("preserves the base environment", () => {
    const inv = buildUpdateInvocation({
      platform: "linux",
      repo: "owner/repo",
      installDir: "/x",
      baseEnv: { HOME: "/home/u", PATH: "/usr/bin" },
    });
    expect(inv.env.HOME).toBe("/home/u");
    expect(inv.env.PATH).toBe("/usr/bin");
    expect(inv.env.FORGEWORKS_REPO).toBe("owner/repo");
  });
});

describe("formatInstallFailure", () => {
  it("should attach the installer's own reason to the exit code", () => {
    const message = formatInstallFailure(1, [
      "downloading forgeworks-ai-win32-x64.zip from szentigrad3/forgeworks-ai ...",
      "error: download failed: https://github.com/o/r/releases/latest/download/a.zip",
    ]);
    expect(message).toContain("install script exited with code 1");
    expect(message).toContain("error: download failed:");
    expect(message.split("\n")).toHaveLength(3);
  });

  it("should say so explicitly when the installer produced no output", () => {
    expect(formatInstallFailure(1, [])).toBe(
      "install script exited with code 1 (no output)",
    );
  });

  it("should render a null exit code (killed by signal) without crashing", () => {
    expect(formatInstallFailure(null, ["boom"])).toContain(
      "exited with code unknown",
    );
  });
});
