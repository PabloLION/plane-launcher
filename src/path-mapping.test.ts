import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import {
  findMappingConfig,
  generateMappingConfig,
  getMappingConfigPath,
  loadMappingConfig,
  resolveWorkspaceFromPath,
} from "./path-mapping.js";

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), "plane-path-mapping-"));
  tempDirs.push(dir);
  return dir;
}

describe("findMappingConfig", () => {
  it("finds config in current directory", () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, 'workspace_slug = "test"');

    const result = findMappingConfig(dir);
    expect(result).toBe(configPath);
  });

  it("finds config in parent directory", () => {
    const root = makeTempDir();
    const child = join(root, "subdir");
    mkdirSync(child, { recursive: true });

    const configPath = join(root, ".plane-launcher.toml");
    writeFileSync(configPath, 'workspace_slug = "test"');

    const result = findMappingConfig(child);
    expect(result).toBe(configPath);
  });

  it("finds config in grandparent directory", () => {
    const root = makeTempDir();
    const child = join(root, "level1", "level2");
    mkdirSync(child, { recursive: true });

    const configPath = join(root, ".plane-launcher.toml");
    writeFileSync(configPath, 'workspace_slug = "test"');

    const result = findMappingConfig(child);
    expect(result).toBe(configPath);
  });

  it("returns null when no config found", () => {
    const dir = makeTempDir();
    // No config file created

    const result = findMappingConfig(dir);
    expect(result).toBeNull();
  });

  it("returns closest config when multiple exist", () => {
    const root = makeTempDir();
    const child = join(root, "subdir");
    mkdirSync(child, { recursive: true });

    // Create configs at both levels
    writeFileSync(
      join(root, ".plane-launcher.toml"),
      'workspace_slug = "root"',
    );
    writeFileSync(
      join(child, ".plane-launcher.toml"),
      'workspace_slug = "child"',
    );

    const result = findMappingConfig(child);
    expect(result).toBe(join(child, ".plane-launcher.toml"));
  });
});

describe("loadMappingConfig", () => {
  it("loads valid config with all fields", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(
      configPath,
      [
        'workspace_slug = "my-workspace"',
        'default_project_id = "proj-123"',
        'api_key = "secret-key"',
      ].join("\n"),
    );

    const result = await loadMappingConfig(configPath);

    expect(result.workspaceSlug).toBe("my-workspace");
    expect(result.defaultProjectId).toBe("proj-123");
    expect(result.apiKey).toBe("secret-key");
  });

  it("loads config with only required fields", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, 'workspace_slug = "minimal"');

    const result = await loadMappingConfig(configPath);

    expect(result.workspaceSlug).toBe("minimal");
    expect(result.defaultProjectId).toBeUndefined();
    expect(result.apiKey).toBeUndefined();
  });

  it("throws when workspace_slug is missing", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, 'default_project_id = "proj-123"');

    await expect(loadMappingConfig(configPath)).rejects.toThrow(
      "Missing required field 'workspace_slug'",
    );
  });

  it("ignores unknown keys", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(
      configPath,
      [
        'workspace_slug = "test"',
        'unknown_key = "ignored"',
        "another_unknown = 123",
      ].join("\n"),
    );

    const result = await loadMappingConfig(configPath);

    expect(result.workspaceSlug).toBe("test");
    // Should not throw and unknown keys are ignored
  });

  it("throws on invalid TOML syntax", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, "invalid = = = toml");

    await expect(loadMappingConfig(configPath)).rejects.toThrow();
  });
});

describe("resolveWorkspaceFromPath", () => {
  it("resolves workspace from config in cwd", async () => {
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(
      configPath,
      ['workspace_slug = "resolved-ws"', 'api_key = "resolved-key"'].join("\n"),
    );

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

    const configPath = join(root, ".plane-launcher.toml");
    writeFileSync(configPath, 'workspace_slug = "parent-ws"');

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
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, 'only_project = "missing-workspace"');

    await expect(resolveWorkspaceFromPath(dir)).rejects.toThrow(
      "Failed to load workspace mapping",
    );
  });
});

describe("getMappingConfigPath", () => {
  it("returns correct config path for directory", () => {
    const result = getMappingConfigPath("/home/user/project");

    expect(result).toBe("/home/user/project/.plane-launcher.toml");
  });
});

describe("generateMappingConfig", () => {
  it("generates config with all fields", () => {
    const result = generateMappingConfig({
      workspaceSlug: "my-ws",
      defaultProjectId: "proj-abc",
      apiKey: "key-xyz",
    });

    expect(result).toContain('workspace_slug = "my-ws"');
    expect(result).toContain('default_project_id = "proj-abc"');
    expect(result).toContain('api_key = "key-xyz"');
    expect(result).toContain("# Plane Launcher workspace mapping");
  });

  it("generates config with only required fields", () => {
    const result = generateMappingConfig({
      workspaceSlug: "minimal-ws",
    });

    expect(result).toContain('workspace_slug = "minimal-ws"');
    expect(result).not.toContain("default_project_id");
    expect(result).not.toContain("api_key");
  });

  it("generates valid TOML that can be parsed", async () => {
    const generated = generateMappingConfig({
      workspaceSlug: "roundtrip",
      defaultProjectId: "proj-rt",
    });

    // Write and read back
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, generated);

    const parsed = await loadMappingConfig(configPath);

    expect(parsed.workspaceSlug).toBe("roundtrip");
    expect(parsed.defaultProjectId).toBe("proj-rt");
  });

  it("escapes double quotes in values", async () => {
    const generated = generateMappingConfig({
      workspaceSlug: 'workspace-with-"quotes"',
      apiKey: 'key-with-"special"-chars',
    });

    // Should contain escaped quotes
    expect(generated).toContain(
      'workspace_slug = "workspace-with-\\"quotes\\""',
    );
    expect(generated).toContain('api_key = "key-with-\\"special\\"-chars"');

    // Verify it parses correctly
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, generated);

    const parsed = await loadMappingConfig(configPath);
    expect(parsed.workspaceSlug).toBe('workspace-with-"quotes"');
    expect(parsed.apiKey).toBe('key-with-"special"-chars');
  });

  it("escapes backslashes in values", async () => {
    const generated = generateMappingConfig({
      workspaceSlug: "workspace\\with\\backslashes",
    });

    // Should contain escaped backslashes
    expect(generated).toContain(
      'workspace_slug = "workspace\\\\with\\\\backslashes"',
    );

    // Verify it parses correctly
    const dir = makeTempDir();
    const configPath = join(dir, ".plane-launcher.toml");
    writeFileSync(configPath, generated);

    const parsed = await loadMappingConfig(configPath);
    expect(parsed.workspaceSlug).toBe("workspace\\with\\backslashes");
  });
});

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
