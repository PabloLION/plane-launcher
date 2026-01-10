import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Hoisted mocks for proper initialization
const { mockInfo, mockWarn } = vi.hoisted(() => {
  return {
    mockInfo: vi.fn(),
    mockWarn: vi.fn(),
  };
});

// Mock the logger module
vi.mock("./logger.js", () => ({
  info: mockInfo,
  warn: mockWarn,
}));

// Mock global fetch
const mockFetch = vi.fn();
vi.stubGlobal("fetch", mockFetch);

import {
  updateConfigToml,
  validateApiKey,
  writeConfigs,
  writeMappingConfig,
  writeMcpJson,
} from "./config-writer.js";
import type { OnboardingCredentials } from "./setup.js";

describe("writeMcpJson", () => {
  let testDir: string;
  const credentials: OnboardingCredentials = {
    workspaceSlug: "test-workspace-abcd",
    userEmail: "agent@plane.local",
    apiToken: "test-api-token-12345",
  };

  beforeEach(async () => {
    testDir = join(tmpdir(), `config-writer-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  it("writes valid .mcp.json file", async () => {
    const result = await writeMcpJson(
      credentials,
      "http://localhost:9144",
      testDir,
    );

    expect(result.path).toBe(join(testDir, ".mcp.json"));
    expect(result.backedUp).toBe(false);

    const content = await readFile(result.path, "utf8");
    const parsed = JSON.parse(content);

    expect(parsed.mcpServers["plane-local"]).toBeDefined();
    expect(parsed.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      credentials.apiToken,
    );
    expect(parsed.mcpServers["plane-local"].env.PLANE_WORKSPACE_SLUG).toBe(
      credentials.workspaceSlug,
    );
  });

  it("backs up existing .mcp.json file", async () => {
    // Create existing file
    await writeFile(join(testDir, ".mcp.json"), '{"existing": true}');

    const result = await writeMcpJson(
      credentials,
      "http://localhost:9144",
      testDir,
    );

    expect(result.backedUp).toBe(true);
    expect(existsSync(join(testDir, ".mcp.json.backup"))).toBe(true);

    const backupContent = await readFile(
      join(testDir, ".mcp.json.backup"),
      "utf8",
    );
    expect(JSON.parse(backupContent)).toEqual({ existing: true });
  });
});

describe("updateConfigToml", () => {
  let testDir: string;
  const credentials: OnboardingCredentials = {
    workspaceSlug: "test-workspace-abcd",
    userEmail: "agent@plane.local",
    apiToken: "test-api-token-12345",
  };

  beforeEach(async () => {
    testDir = join(tmpdir(), `config-toml-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  it("writes config.toml with credentials", async () => {
    const path = await updateConfigToml(credentials, testDir);

    expect(path).toContain("config.toml");

    const content = await readFile(path, "utf8");

    expect(content).toContain(
      `workspace_slug = "${credentials.workspaceSlug}"`,
    );
    expect(content).toContain(`api_key = "${credentials.apiToken}"`);
    expect(content).toContain(`original_path = "${testDir}"`);
  });
});

describe("writeMappingConfig", () => {
  let testDir: string;

  beforeEach(async () => {
    testDir = join(tmpdir(), `mapping-config-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  it("writes .plane-launcher.toml with workspace slug", async () => {
    const result = await writeMappingConfig(
      "my-workspace",
      undefined,
      undefined,
      testDir,
    );

    expect(result.path).toBe(join(testDir, ".plane-launcher.toml"));
    expect(result.backedUp).toBe(false);

    const content = await readFile(result.path, "utf8");
    expect(content).toContain('workspace_slug = "my-workspace"');
  });

  it("writes .plane-launcher.toml with all fields", async () => {
    const result = await writeMappingConfig(
      "my-workspace",
      "api-key-123",
      "project-456",
      testDir,
    );

    const content = await readFile(result.path, "utf8");
    expect(content).toContain('workspace_slug = "my-workspace"');
    expect(content).toContain('api_key = "api-key-123"');
    expect(content).toContain('default_project_id = "project-456"');
  });

  it("backs up existing .plane-launcher.toml", async () => {
    // Create existing file
    await writeFile(
      join(testDir, ".plane-launcher.toml"),
      'workspace_slug = "old"',
    );

    const result = await writeMappingConfig(
      "new-workspace",
      undefined,
      undefined,
      testDir,
    );

    expect(result.backedUp).toBe(true);
    expect(existsSync(join(testDir, ".plane-launcher.toml.backup"))).toBe(true);

    const backupContent = await readFile(
      join(testDir, ".plane-launcher.toml.backup"),
      "utf8",
    );
    expect(backupContent).toContain('workspace_slug = "old"');
  });
});

describe("validateApiKey", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("returns true when API returns OK", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    const result = await validateApiKey(
      "test-api-token",
      "http://localhost:8000",
    );

    expect(result).toBe(true);
    expect(mockFetch).toHaveBeenCalledWith(
      "http://localhost:8000/api/v1/users/me/",
      expect.objectContaining({
        headers: { "X-API-Key": "test-api-token" },
      }),
    );
  });

  it("returns false when API returns not OK", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 401 });

    const result = await validateApiKey(
      "invalid-token",
      "http://localhost:8000",
    );

    expect(result).toBe(false);
  });

  it("returns false when fetch throws an error", async () => {
    mockFetch.mockRejectedValue(new Error("Network error"));

    const result = await validateApiKey(
      "test-api-token",
      "http://localhost:8000",
    );

    expect(result).toBe(false);
  });
});

describe("writeConfigs", () => {
  let testDir: string;
  const credentials: OnboardingCredentials = {
    workspaceSlug: "test-workspace-abcd",
    userEmail: "agent@plane.local",
    apiToken: "test-api-token-12345",
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    testDir = join(tmpdir(), `write-configs-test-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  it("writes all config files when API validation succeeds", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    const result = await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    expect(result.mcpJsonPath).toBe(join(testDir, ".mcp.json"));
    expect(result.configTomlPath).toContain("config.toml");
    expect(result.mappingConfigPath).toBe(
      join(testDir, ".plane-launcher.toml"),
    );
    expect(result.backedUpMcpJson).toBe(false);
    expect(result.backedUpMappingConfig).toBe(false);

    // Verify files were written
    expect(existsSync(result.mcpJsonPath)).toBe(true);
    expect(existsSync(result.configTomlPath)).toBe(true);
    expect(existsSync(result.mappingConfigPath)).toBe(true);

    // Verify info messages were logged
    expect(mockInfo).toHaveBeenCalledWith("Writing configuration files...");
    expect(mockInfo).toHaveBeenCalledWith("\nConfiguration complete!");
    expect(mockInfo).toHaveBeenCalledWith("Next steps:");
  });

  it("writes config files with warning when API validation fails", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 401 });

    const result = await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    // Config files should still be written
    expect(result.mcpJsonPath).toBe(join(testDir, ".mcp.json"));
    expect(existsSync(result.mcpJsonPath)).toBe(true);

    // Warning should be logged
    expect(mockWarn).toHaveBeenCalledWith(
      "API key validation failed - config files will still be written",
    );
  });

  it("backs up existing .mcp.json when present", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    // Create existing file
    await writeFile(join(testDir, ".mcp.json"), '{"existing": true}');

    const result = await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    expect(result.backedUpMcpJson).toBe(true);
    expect(existsSync(join(testDir, ".mcp.json.backup"))).toBe(true);
  });

  it("logs next steps after writing configs", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    expect(mockInfo).toHaveBeenCalledWith(
      "  1. Add .mcp.json to your Claude Desktop or Cursor configuration",
    );
    expect(mockInfo).toHaveBeenCalledWith(
      "  2. Run 'plane-launcher' to start the MCP server",
    );
  });

  it("warns about sensitive files and gitignore", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    expect(mockWarn).toHaveBeenCalledWith(
      "\nSecurity note: .mcp.json and .plane-launcher.toml contain your API key.",
    );
    expect(mockWarn).toHaveBeenCalledWith(
      "Add these files to .gitignore to avoid committing credentials:",
    );
  });
});
