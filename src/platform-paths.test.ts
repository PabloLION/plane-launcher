import { homedir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock os.platform
const mockPlatform = vi.fn();
vi.mock("node:os", async () => {
  const actual = await vi.importActual<typeof import("node:os")>("node:os");
  return {
    ...actual,
    platform: () => mockPlatform(),
  };
});

import { getConfigDir, getConfigPath, getErrorDir } from "./platform-paths.js";

describe("getConfigDir", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns macOS Application Support path on darwin", () => {
    mockPlatform.mockReturnValue("darwin");

    const result = getConfigDir();

    expect(result).toBe(
      join(homedir(), "Library", "Application Support", "mcp-plane-local"),
    );
  });

  it("returns APPDATA path on Windows", () => {
    mockPlatform.mockReturnValue("win32");
    process.env.APPDATA = "/mock/appdata";

    const result = getConfigDir();

    expect(result).toBe(join("/mock/appdata", "mcp-plane-local"));
  });

  it("returns fallback AppData path on Windows without APPDATA env", () => {
    mockPlatform.mockReturnValue("win32");
    process.env.APPDATA = "";

    const result = getConfigDir();

    expect(result).toBe(
      join(homedir(), "AppData", "Roaming", "mcp-plane-local"),
    );
  });

  it("returns XDG_CONFIG_HOME path on Linux when set", () => {
    mockPlatform.mockReturnValue("linux");
    process.env.XDG_CONFIG_HOME = "/custom/config";

    const result = getConfigDir();

    expect(result).toBe("/custom/config/mcp-plane-local");
  });

  it("returns ~/.config path on Linux without XDG_CONFIG_HOME", () => {
    mockPlatform.mockReturnValue("linux");
    process.env.XDG_CONFIG_HOME = "";

    const result = getConfigDir();

    expect(result).toBe(join(homedir(), ".config", "mcp-plane-local"));
  });

  it("uses XDG path for unknown platforms", () => {
    mockPlatform.mockReturnValue("freebsd");
    process.env.XDG_CONFIG_HOME = "";

    const result = getConfigDir();

    expect(result).toBe(join(homedir(), ".config", "mcp-plane-local"));
  });
});

describe("getConfigPath", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns config.toml in config directory", () => {
    mockPlatform.mockReturnValue("linux");
    process.env.XDG_CONFIG_HOME = "";

    const result = getConfigPath();

    expect(result).toBe(
      join(homedir(), ".config", "mcp-plane-local", "config.toml"),
    );
  });
});

describe("getErrorDir", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns errors directory in config directory", () => {
    mockPlatform.mockReturnValue("darwin");

    const result = getErrorDir();

    expect(result).toBe(
      join(
        homedir(),
        "Library",
        "Application Support",
        "mcp-plane-local",
        "errors",
      ),
    );
  });
});
