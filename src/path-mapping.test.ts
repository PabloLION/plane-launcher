import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  findMcpConfig,
  getMcpConfigPath,
  loadMcpConfig,
  resolveWorkspaceFromPath,
} from "./path-mapping.js";

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), "plane-path-mapping-"));
  tempDirs.push(dir);
  return dir;
}

/** Helper to create a valid .mcp.json with credentials */
function createMcpJson(
  dir: string,
  workspaceSlug: string,
  apiKey?: string,
): string {
  const configPath = join(dir, ".mcp.json");
  const config = {
    mcpServers: {
      "plane-local": {
        command: "npx",
        args: ["mcp-plane-local"],
        env: {
          PLANE_WORKSPACE_SLUG: workspaceSlug,
          ...(apiKey && { PLANE_API_KEY: apiKey }),
        },
      },
    },
  };
  writeFileSync(configPath, JSON.stringify(config, null, 2));
  return configPath;
}

describe("findMcpConfig", () => {
  it("finds config in current directory", () => {
    const dir = makeTempDir();
    const configPath = createMcpJson(dir, "test");

    const result = findMcpConfig(dir);
    expect(result).toBe(configPath);
  });

  it("finds config in parent directory", () => {
    const root = makeTempDir();
    const child = join(root, "subdir");
    mkdirSync(child, { recursive: true });

    const configPath = createMcpJson(root, "test");

    const result = findMcpConfig(child);
    expect(result).toBe(configPath);
  });

  it("finds config in grandparent directory", () => {
    const root = makeTempDir();
    const child = join(root, "level1", "level2");
    mkdirSync(child, { recursive: true });

    const configPath = createMcpJson(root, "test");

    const result = findMcpConfig(child);
    expect(result).toBe(configPath);
  });

  it("returns null when no config found", () => {
    const dir = makeTempDir();
    // No config file created

    const result = findMcpConfig(dir);
    expect(result).toBeNull();
  });

  it("returns closest config when multiple exist", () => {
    const root = makeTempDir();
    const child = join(root, "subdir");
    mkdirSync(child, { recursive: true });

    // Create configs at both levels
    createMcpJson(root, "root");
    const childConfig = createMcpJson(child, "child");

    const result = findMcpConfig(child);
    expect(result).toBe(childConfig);
  });
});

describe("loadMcpConfig", () => {
  it("loads valid config with all fields", async () => {
    const dir = makeTempDir();
    const configPath = createMcpJson(dir, "my-workspace", "secret-key");

    const result = await loadMcpConfig(configPath);

    expect(result.workspaceSlug).toBe("my-workspace");
    expect(result.apiKey).toBe("secret-key");
  });

  it("loads config with only required fields", async () => {
    const dir = makeTempDir();
    const configPath = createMcpJson(dir, "minimal");

    const result = await loadMcpConfig(configPath);

    expect(result.workspaceSlug).toBe("minimal");
    expect(result.apiKey).toBeUndefined();
  });

  it("throws when PLANE_WORKSPACE_SLUG is missing", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".mcp.json");
    const config = {
      mcpServers: {
        "plane-local": {
          command: "npx",
          args: ["mcp-plane-local"],
          env: {
            PLANE_API_KEY: "some-key",
          },
        },
      },
    };
    writeFileSync(configPath, JSON.stringify(config));

    await expect(loadMcpConfig(configPath)).rejects.toThrow(
      "Missing PLANE_WORKSPACE_SLUG",
    );
  });

  it("throws when mcpServers.plane-local.env is missing", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".mcp.json");
    const config = {
      mcpServers: {
        "plane-local": {
          command: "npx",
        },
      },
    };
    writeFileSync(configPath, JSON.stringify(config));

    await expect(loadMcpConfig(configPath)).rejects.toThrow(
      "Missing mcpServers.plane-local.env",
    );
  });

  it("throws on invalid JSON syntax", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".mcp.json");
    writeFileSync(configPath, "invalid { json");

    await expect(loadMcpConfig(configPath)).rejects.toThrow("Invalid JSON");
  });

  it("throws on non-object JSON root", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".mcp.json");
    writeFileSync(configPath, '"just a string"');

    await expect(loadMcpConfig(configPath)).rejects.toThrow(
      "Invalid JSON structure",
    );
  });

  it("throws with readable message on file not found", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, "nonexistent.json");

    await expect(loadMcpConfig(configPath)).rejects.toThrow(
      "Config file not found",
    );
  });
});

describe("resolveWorkspaceFromPath", () => {
  it("resolves workspace from config in cwd", async () => {
    const dir = makeTempDir();
    const configPath = createMcpJson(dir, "resolved-ws", "resolved-key");

    const result = await resolveWorkspaceFromPath(dir);

    expect(result).not.toBeNull();
    expect(result?.workspaceSlug).toBe("resolved-ws");
    expect(result?.apiKey).toBe("resolved-key");
    expect(result?.configPath).toBe(configPath);
  });

  it("resolves workspace from parent directory", async () => {
    const root = makeTempDir();
    const child = join(root, "deep", "nested");
    mkdirSync(child, { recursive: true });

    const configPath = createMcpJson(root, "parent-ws");

    const result = await resolveWorkspaceFromPath(child);

    expect(result).not.toBeNull();
    expect(result?.workspaceSlug).toBe("parent-ws");
    expect(result?.configPath).toBe(configPath);
  });

  it("returns null when no config found", async () => {
    const dir = makeTempDir();

    const result = await resolveWorkspaceFromPath(dir);

    expect(result).toBeNull();
  });

  it("throws on malformed config file", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".mcp.json");
    // Missing PLANE_WORKSPACE_SLUG
    const config = {
      mcpServers: {
        "plane-local": {
          env: { PLANE_API_KEY: "key" },
        },
      },
    };
    writeFileSync(configPath, JSON.stringify(config));

    await expect(resolveWorkspaceFromPath(dir)).rejects.toThrow(
      "Failed to load workspace mapping",
    );
  });
});

describe("getMcpConfigPath", () => {
  it("returns correct config path for directory", () => {
    const result = getMcpConfigPath("/home/user/project");

    expect(result).toBe("/home/user/project/.mcp.json");
  });
});

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
