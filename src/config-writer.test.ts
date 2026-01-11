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
  ConfigWriteError,
  validateApiKey,
  writeConfigs,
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
    expect(result.merged).toBe(false);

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

  it("merges with existing .mcp.json preserving other servers", async () => {
    // Create existing file with other MCP servers
    const existingConfig = {
      mcpServers: {
        github: { command: "npx", args: ["@github/mcp"] },
        context7: { command: "npx", args: ["context7-mcp"] },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(existingConfig, null, 2),
    );

    const result = await writeMcpJson(
      credentials,
      "http://localhost:9144",
      testDir,
    );

    expect(result.merged).toBe(true);

    const content = await readFile(result.path, "utf8");
    const parsed = JSON.parse(content);

    // plane-local should be added
    expect(parsed.mcpServers["plane-local"]).toBeDefined();
    expect(parsed.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      credentials.apiToken,
    );

    // Other servers should be preserved
    expect(parsed.mcpServers.github).toEqual(existingConfig.mcpServers.github);
    expect(parsed.mcpServers.context7).toEqual(
      existingConfig.mcpServers.context7,
    );
  });

  it("updates existing plane-local entry while preserving others", async () => {
    // Create existing file with plane-local and other servers
    const existingConfig = {
      mcpServers: {
        "plane-local": {
          command: "npx",
          args: ["old-command"],
          env: { OLD_KEY: "old-value" },
        },
        github: { command: "npx", args: ["@github/mcp"] },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(existingConfig, null, 2),
    );

    const result = await writeMcpJson(
      credentials,
      "http://localhost:9144",
      testDir,
    );

    expect(result.merged).toBe(true);

    const content = await readFile(result.path, "utf8");
    const parsed = JSON.parse(content);

    // plane-local should be updated with new values
    expect(parsed.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      credentials.apiToken,
    );
    expect(parsed.mcpServers["plane-local"].env.OLD_KEY).toBeUndefined();

    // github should still be there
    expect(parsed.mcpServers.github).toEqual(existingConfig.mcpServers.github);
  });

  it("handles malformed existing .mcp.json gracefully", async () => {
    // Create malformed JSON file
    await writeFile(join(testDir, ".mcp.json"), "{ invalid json }");

    const result = await writeMcpJson(
      credentials,
      "http://localhost:9144",
      testDir,
    );

    // Malformed JSON is treated as empty config (no existing servers to preserve)
    expect(result.merged).toBe(false);

    const content = await readFile(result.path, "utf8");
    const parsed = JSON.parse(content);

    expect(parsed.mcpServers["plane-local"]).toBeDefined();
  });

  it("throws error when workspace_slug is empty", async () => {
    const invalidCredentials: OnboardingCredentials = {
      workspaceSlug: "",
      userEmail: "agent@plane.local",
      apiToken: "test-api-token",
    };

    await expect(
      writeMcpJson(invalidCredentials, "http://localhost:9144", testDir),
    ).rejects.toMatchObject({
      name: "ConfigWriteError",
      code: "E_EMPTY_WORKSPACE_SLUG",
      message: expect.stringContaining("workspace_slug is empty or missing"),
    });

    // Verify no file was written
    expect(existsSync(join(testDir, ".mcp.json"))).toBe(false);
  });

  it("throws error when api_token is empty", async () => {
    const invalidCredentials: OnboardingCredentials = {
      workspaceSlug: "test-workspace",
      userEmail: "agent@plane.local",
      apiToken: "",
    };

    await expect(
      writeMcpJson(invalidCredentials, "http://localhost:9144", testDir),
    ).rejects.toMatchObject({
      name: "ConfigWriteError",
      code: "E_EMPTY_API_TOKEN",
      message: expect.stringContaining("API token is empty or missing"),
    });
  });

  it("throws error when credentials are whitespace-only", async () => {
    const whitespaceWorkspace: OnboardingCredentials = {
      workspaceSlug: "   ",
      userEmail: "agent@plane.local",
      apiToken: "test-api-token",
    };

    await expect(
      writeMcpJson(whitespaceWorkspace, "http://localhost:9144", testDir),
    ).rejects.toMatchObject({
      code: "E_EMPTY_WORKSPACE_SLUG",
    });

    const whitespaceToken: OnboardingCredentials = {
      workspaceSlug: "test-workspace",
      userEmail: "agent@plane.local",
      apiToken: "   ",
    };

    await expect(
      writeMcpJson(whitespaceToken, "http://localhost:9144", testDir),
    ).rejects.toMatchObject({
      code: "E_EMPTY_API_TOKEN",
    });
  });

  it("preserves non-mcpServers properties in existing config", async () => {
    // Create existing file with extra properties
    const existingConfig = {
      version: "1.0.0",
      mcpServers: {
        github: { command: "npx", args: ["@github/mcp"] },
      },
      settings: { theme: "dark" },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(existingConfig, null, 2),
    );

    await writeMcpJson(credentials, "http://localhost:9144", testDir);

    const content = await readFile(join(testDir, ".mcp.json"), "utf8");
    const parsed = JSON.parse(content);

    // Extra properties should be preserved
    expect(parsed.version).toBe("1.0.0");
    expect(parsed.settings).toEqual({ theme: "dark" });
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

  it("writes .mcp.json when API validation succeeds", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    const result = await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    expect(result.mcpJsonPath).toBe(join(testDir, ".mcp.json"));
    expect(result.merged).toBe(false);

    // Verify file was written
    expect(existsSync(result.mcpJsonPath)).toBe(true);

    // Verify info messages were logged
    expect(mockInfo).toHaveBeenCalledWith("Writing configuration files...");
    expect(mockInfo).toHaveBeenCalledWith("\nConfiguration complete!");
    expect(mockInfo).toHaveBeenCalledWith("Next steps:");
  });

  it("throws error when API validation fails", async () => {
    mockFetch.mockResolvedValue({ ok: false, status: 401 });

    await expect(
      writeConfigs(
        credentials,
        "http://localhost:9144",
        "http://localhost:8000",
        testDir,
      ),
    ).rejects.toMatchObject({
      name: "ConfigWriteError",
      code: "E_INVALID_API_KEY",
      message: expect.stringContaining("API key validation failed"),
    });

    // Config file should NOT be written
    expect(existsSync(join(testDir, ".mcp.json"))).toBe(false);
  });

  it("merges with existing .mcp.json when present", async () => {
    mockFetch.mockResolvedValue({ ok: true });

    // Create existing file with other MCP servers
    const existingConfig = {
      mcpServers: {
        github: { command: "npx", args: ["@github/mcp"] },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(existingConfig, null, 2),
    );

    const result = await writeConfigs(
      credentials,
      "http://localhost:9144",
      "http://localhost:8000",
      testDir,
    );

    expect(result.merged).toBe(true);

    const content = await readFile(join(testDir, ".mcp.json"), "utf8");
    const parsed = JSON.parse(content);

    // Both servers should exist
    expect(parsed.mcpServers["plane-local"]).toBeDefined();
    expect(parsed.mcpServers.github).toEqual(existingConfig.mcpServers.github);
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
      "\nSecurity note: .mcp.json contains your API key.",
    );
    expect(mockWarn).toHaveBeenCalledWith(
      "Add this file to .gitignore to avoid committing credentials:",
    );
  });
});

describe("ConfigWriteError", () => {
  it("has correct name and code", () => {
    const error = new ConfigWriteError("Test message", "E_TEST");

    expect(error.name).toBe("ConfigWriteError");
    expect(error.code).toBe("E_TEST");
    expect(error.message).toBe("Test message");
  });
});
