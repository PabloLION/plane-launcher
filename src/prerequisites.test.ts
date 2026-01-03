import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDefaultConfig } from "./config.js";
import {
  checkMcpConfigExists,
  checkTokenExists,
  detectPrerequisites,
} from "./prerequisites.js";

// Mock node:child_process to avoid actual docker calls
vi.mock("node:child_process", () => ({
  execFile: vi.fn((cmd, args, callback) => {
    // Simulate docker not running
    callback(new Error("Docker not available"), "", "");
  }),
}));

// Mock the docker module
vi.mock("./docker.js", () => ({
  checkPlaneStatus: vi.fn().mockResolvedValue({
    containersRunning: false,
    healthReady: false,
  }),
}));

describe("checkTokenExists", () => {
  it("returns true when apiKey is set", () => {
    const config = { ...buildDefaultConfig(), apiKey: "test-key" };
    expect(checkTokenExists(config)).toBe(true);
  });

  it("returns false when apiKey is undefined", () => {
    const config = { ...buildDefaultConfig() };
    (config as { apiKey?: string }).apiKey = undefined;
    expect(checkTokenExists(config)).toBe(false);
  });

  it("returns false when apiKey is empty string", () => {
    const config = { ...buildDefaultConfig(), apiKey: "" };
    expect(checkTokenExists(config)).toBe(false);
  });

  it("returns false when apiKey is whitespace only", () => {
    const config = { ...buildDefaultConfig(), apiKey: "   " };
    expect(checkTokenExists(config)).toBe(false);
  });
});

describe("checkMcpConfigExists", () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `prereq-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  it("returns true when .mcp.json exists", async () => {
    await writeFile(join(testDir, ".mcp.json"), "{}");
    expect(checkMcpConfigExists(testDir)).toBe(true);
  });

  it("returns false when .mcp.json does not exist", () => {
    expect(checkMcpConfigExists(testDir)).toBe(false);
  });
});

describe("detectPrerequisites", () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `prereq-detect-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  it("returns needsConfigGeneration true when .mcp.json missing", async () => {
    const config = buildDefaultConfig();
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.mcpConfigExists).toBe(false);
    expect(result.needsConfigGeneration).toBe(true);
  });

  it("returns needsConfigGeneration false when .mcp.json exists", async () => {
    await writeFile(join(testDir, ".mcp.json"), "{}");
    const config = buildDefaultConfig();
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.mcpConfigExists).toBe(true);
    expect(result.needsConfigGeneration).toBe(false);
  });

  it("returns needsBrowserOnboarding true when no token", async () => {
    const config = buildDefaultConfig();
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.tokenExists).toBe(false);
    expect(result.needsBrowserOnboarding).toBe(true);
  });

  it("returns allReady false when prerequisites missing", async () => {
    const config = buildDefaultConfig();
    const result = await detectPrerequisites(config, testDir);

    expect(result.allReady).toBe(false);
  });

  it("returns dockerRunning false when docker is not available", async () => {
    const config = buildDefaultConfig();
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.dockerRunning).toBe(false);
  });

  it("returns hasManualCredentials true when both apiKey and workspaceSlug provided", async () => {
    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-api-key",
      workspaceSlug: "test-workspace",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.hasManualCredentials).toBe(true);
  });

  it("returns hasManualCredentials false when only apiKey provided", async () => {
    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-api-key",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.hasManualCredentials).toBe(false);
  });

  it("returns hasManualCredentials false when only workspaceSlug provided", async () => {
    const config = {
      ...buildDefaultConfig(),
      workspaceSlug: "test-workspace",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.hasManualCredentials).toBe(false);
  });

  it("returns needsBrowserOnboarding false when hasManualCredentials true", async () => {
    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-api-key",
      workspaceSlug: "test-workspace",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.hasManualCredentials).toBe(true);
    expect(result.needsBrowserOnboarding).toBe(false);
  });
});
