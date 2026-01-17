import { existsSync } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { buildDefaultConfig } from "./config.js";

// Hoisted mocks for proper initialization
const { mockExecFile, mockCheckPlaneStatus, mockInfo, mockWarn } = vi.hoisted(
  () => {
    return {
      mockExecFile: vi.fn(),
      mockCheckPlaneStatus: vi.fn(),
      mockInfo: vi.fn(),
      mockWarn: vi.fn(),
    };
  },
);

// Mock node:child_process
vi.mock("node:child_process", () => ({
  execFile: mockExecFile,
}));

// Mock the docker module
vi.mock("./docker.js", () => ({
  checkPlaneStatus: mockCheckPlaneStatus,
}));

// Mock the logger module
vi.mock("./logger.js", () => ({
  info: mockInfo,
  warn: mockWarn,
}));

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

import {
  type PrerequisiteResult,
  checkDockerRunning,
  checkMcpConfigExists,
  checkPlaneHealthy,
  checkTokenExists,
  checkWorkspaceExists,
  detectPrerequisites,
  printPrerequisiteStatus,
} from "./prerequisites.js";

describe("checkDockerRunning", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true when docker info succeeds", async () => {
    mockExecFile.mockImplementation(
      (
        _cmd: string,
        _args: string[],
        callback: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        callback(null, "Docker info output", "");
      },
    );

    const result = await checkDockerRunning();
    expect(result).toBe(true);
    expect(mockExecFile).toHaveBeenCalledWith(
      "docker",
      ["info"],
      expect.any(Function),
    );
  });

  it("returns false when docker info fails", async () => {
    mockExecFile.mockImplementation(
      (
        _cmd: string,
        _args: string[],
        callback: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        callback(new Error("Docker not running"), "", "");
      },
    );

    const result = await checkDockerRunning();
    expect(result).toBe(false);
  });
});

describe("checkPlaneHealthy", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns healthy status when checkPlaneStatus succeeds", async () => {
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: true,
      healthReady: true,
    });

    const config = buildDefaultConfig();
    const result = await checkPlaneHealthy(config);

    expect(result).toEqual({ running: true, healthy: true });
  });

  it("returns not healthy when plane is not healthy", async () => {
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: true,
      healthReady: false,
    });

    const config = buildDefaultConfig();
    const result = await checkPlaneHealthy(config);

    expect(result).toEqual({ running: true, healthy: false });
  });

  it("returns not running when containers are not running", async () => {
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: false,
      healthReady: false,
    });

    const config = buildDefaultConfig();
    const result = await checkPlaneHealthy(config);

    expect(result).toEqual({ running: false, healthy: false });
  });

  it("returns false for both when checkPlaneStatus throws", async () => {
    mockCheckPlaneStatus.mockRejectedValue(new Error("Docker error"));

    const config = buildDefaultConfig();
    const result = await checkPlaneHealthy(config);

    expect(result).toEqual({ running: false, healthy: false });
  });
});

describe("checkWorkspaceExists", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns 'unknown' when apiKey is missing", async () => {
    const config = { ...buildDefaultConfig(), workspaceSlug: "test-workspace" };
    (config as { apiKey?: string }).apiKey = undefined;

    const result = await checkWorkspaceExists(config);
    expect(result).toBe("unknown");
  });

  it("returns 'unknown' when workspaceSlug is missing", async () => {
    const config = { ...buildDefaultConfig(), apiKey: "test-key" };

    const result = await checkWorkspaceExists(config);
    expect(result).toBe("unknown");
  });

  it("returns 'exists' when API returns 200 OK with valid workspace", async () => {
    const mockWorkspace = {
      id: "ws-123",
      slug: "test-workspace",
      name: "Test",
    };
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockWorkspace),
    });

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };

    const result = await checkWorkspaceExists(config);

    expect(result).toBe("exists");
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/workspaces/test-workspace/",
      expect.objectContaining({
        headers: { "X-API-Key": "test-key" },
      }),
    );
  });

  it("returns 'does_not_exist' when API returns 404", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 404 });

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };

    const result = await checkWorkspaceExists(config);
    expect(result).toBe("does_not_exist");
  });

  it("returns 'unknown' when API returns 500", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 500 });

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };

    const result = await checkWorkspaceExists(config);
    expect(result).toBe("unknown");
  });

  it("returns 'unknown' when fetch throws an error", async () => {
    mockFetch.mockRejectedValue(new Error("Network error"));

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };

    const result = await checkWorkspaceExists(config);
    expect(result).toBe("unknown");
  });
});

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

  it("calls checkPlaneHealthy when docker is running", async () => {
    // Setup docker to return success
    mockExecFile.mockImplementation(
      (
        _cmd: string,
        _args: string[],
        callback: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        callback(null, "Docker info", "");
      },
    );
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: true,
      healthReady: true,
    });

    const config = buildDefaultConfig();
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.dockerRunning).toBe(true);
    expect(result.status.planeRunning).toBe(true);
    expect(result.status.planeHealthy).toBe(true);
    expect(mockCheckPlaneStatus).toHaveBeenCalled();
  });

  it("calls checkWorkspaceExists when docker running and plane healthy with credentials", async () => {
    mockExecFile.mockImplementation(
      (
        _cmd: string,
        _args: string[],
        callback: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        callback(null, "Docker info", "");
      },
    );
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: true,
      healthReady: true,
    });
    const mockWorkspace = { id: "ws-1", slug: "test-workspace", name: "Test" };
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockWorkspace),
    });

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-api-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.workspaceExists).toBe("exists");
    expect(mockFetch).toHaveBeenCalled();
  });

  it("returns allReady true when all prerequisites are met", async () => {
    // Create .mcp.json file
    await writeFile(join(testDir, ".mcp.json"), "{}");

    mockExecFile.mockImplementation(
      (
        _cmd: string,
        _args: string[],
        callback: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        callback(null, "Docker info", "");
      },
    );
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: true,
      healthReady: true,
    });
    const mockWorkspace = { id: "ws-1", slug: "test-workspace", name: "Test" };
    mockFetch.mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve(mockWorkspace),
    });

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-api-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.allReady).toBe(true);
    expect(result.status.dockerRunning).toBe(true);
    expect(result.status.planeHealthy).toBe(true);
    expect(result.status.tokenExists).toBe(true);
    expect(result.status.workspaceExists).toBe("exists");
    expect(result.status.mcpConfigExists).toBe(true);
  });

  it("returns allReady true when hasManualCredentials even if workspaceExists is unknown", async () => {
    await writeFile(join(testDir, ".mcp.json"), "{}");

    mockExecFile.mockImplementation(
      (
        _cmd: string,
        _args: string[],
        callback: (err: Error | null, stdout: string, stderr: string) => void,
      ) => {
        callback(null, "Docker info", "");
      },
    );
    mockCheckPlaneStatus.mockResolvedValue({
      containersRunning: true,
      healthReady: true,
    });
    // Fetch fails, so workspaceExists is null
    mockFetch.mockRejectedValue(new Error("Network error"));

    const config = {
      ...buildDefaultConfig(),
      apiKey: "test-api-key",
      workspaceSlug: "test-workspace",
      backendUrl: "http://localhost:8000",
    };
    const result = await detectPrerequisites(config, testDir);

    expect(result.status.workspaceExists).toBe("unknown");
    expect(result.hasManualCredentials).toBe(true);
    expect(result.allReady).toBe(true);
  });
});

describe("printPrerequisiteStatus", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("prints all ready message when allReady is true", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "exists",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: true,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      "\nAll prerequisites satisfied. Ready to use.",
    );
  });

  it("prints docker not running when docker is down", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: false,
        planeRunning: false,
        planeHealthy: false,
        workspaceExists: "unknown",
        tokenExists: false,
        mcpConfigExists: false,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: true,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("Docker daemon not running"),
    );
    expect(mockWarn).toHaveBeenCalledWith("  - Start Docker daemon");
  });

  it("prints plane container status when docker is running", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: false,
        planeHealthy: false,
        workspaceExists: "unknown",
        tokenExists: false,
        mcpConfigExists: false,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: true,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("Plane container not running"),
    );
    expect(mockWarn).toHaveBeenCalledWith(
      "  - Start Plane containers (run `plane-launcher` first)",
    );
  });

  it("prints plane health status when plane is running", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: false,
        workspaceExists: "unknown",
        tokenExists: false,
        mcpConfigExists: false,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: true,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("Plane health not ready"),
    );
  });

  it("prints plane health ready when healthy", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "unknown",
        tokenExists: false,
        mcpConfigExists: false,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: true,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("Plane health ready"),
    );
  });

  it("prints workspace check inconclusive when workspaceExists is unknown", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "unknown",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      "  - Workspace check inconclusive (no token, error, or Plane not healthy)",
    );
  });

  it("prints workspace exists when workspaceExists is 'exists'", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "exists",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: true,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("Workspace exists"),
    );
  });

  it("prints workspace not found when workspaceExists is 'does_not_exist'", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "does_not_exist",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("Workspace not found"),
    );
  });

  it("prints token status correctly", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "unknown",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining("API token configured"),
    );
  });

  it("prints mcp config status correctly", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "exists",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: true,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining(".mcp.json exists"),
    );
  });

  it("prints mcp config not found when missing", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "exists",
        tokenExists: true,
        mcpConfigExists: false,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: true,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      expect.stringContaining(".mcp.json not found"),
    );
    expect(mockWarn).toHaveBeenCalledWith("  - Generate .mcp.json config");
  });

  it("prints manual credentials message when hasManualCredentials is true", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "unknown",
        tokenExists: true,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: false,
      needsConfigGeneration: false,
      hasManualCredentials: true,
      allReady: true,
    };

    printPrerequisiteStatus(result);

    expect(mockInfo).toHaveBeenCalledWith(
      "\n  ✓ Manual credentials provided (--api-key and --workspace-slug)",
    );
  });

  it("prints browser onboarding warning when needed", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: true,
        planeRunning: true,
        planeHealthy: true,
        workspaceExists: "unknown",
        tokenExists: false,
        mcpConfigExists: true,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: false,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockWarn).toHaveBeenCalledWith(
      "  - Complete browser onboarding or provide --api-key and --workspace-slug",
    );
  });

  it("prints all warnings when multiple prerequisites missing", () => {
    const result: PrerequisiteResult = {
      status: {
        dockerRunning: false,
        planeRunning: false,
        planeHealthy: false,
        workspaceExists: "unknown",
        tokenExists: false,
        mcpConfigExists: false,
      },
      needsBrowserOnboarding: true,
      needsConfigGeneration: true,
      hasManualCredentials: false,
      allReady: false,
    };

    printPrerequisiteStatus(result);

    expect(mockWarn).toHaveBeenCalledWith("\nSome prerequisites are missing:");
    expect(mockWarn).toHaveBeenCalledWith("  - Start Docker daemon");
    expect(mockWarn).toHaveBeenCalledWith(
      "  - Complete browser onboarding or provide --api-key and --workspace-slug",
    );
    expect(mockWarn).toHaveBeenCalledWith("  - Generate .mcp.json config");
  });
});
