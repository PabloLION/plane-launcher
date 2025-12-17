import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, describe, expect, it } from "vitest";

import { resolveConfig } from "./config.js";

const tempDirs: string[] = [];

function makeTempDir() {
  const dir = mkdtempSync(join(tmpdir(), "mcp-plane-config-"));
  tempDirs.push(dir);
  return dir;
}

describe("config resolution", () => {
  it("applies defaults when no file/env/cli provided", async () => {
    const tmp = makeTempDir();
    const result = await resolveConfig({ configPath: join(tmp, "none") });

    expect(result.mcpPort).toBe(9143);
    expect(result.frontendPort).toBe(9144);
    // AIO image serves backend on same port as frontend
    expect(result.backendPort).toBe(9144);
    // Health check uses root URL for AIO setup
    expect(result.readinessUrl.endsWith("/")).toBe(true);
    expect(result.mcpEnv.PLANE_API_HOST_URL).toBe(result.backendUrl);
  });

  it("honors precedence: defaults < file < env < cli", async () => {
    const tmp = makeTempDir();
    const tomlPath = join(tmp, "config.toml");
    writeFileSync(
      tomlPath,
      [
        'container_name = "from-file"',
        "backend_port = 9999",
        'image_tag = "filetag"',
        'log_dir = "~/file-errors"',
      ].join("\n"),
    );

    const originalEnv = { ...process.env };
    process.env.MCP_PLANE_IMAGE_TAG = "envtag";
    process.env.MCP_PLANE_SKIP_HEALTH_CHECK = "true";

    const result = await resolveConfig({
      configPath: tomlPath,
      backendPort: 7777,
    });

    process.env = originalEnv;

    expect(result.containerName).toBe("from-file");
    expect(result.imageTag).toBe("envtag");
    expect(result.backendPort).toBe(7777);
    expect(result.skipHealthCheck).toBe(true);
    expect(result.backendUrl).toBe("http://localhost:7777");
    expect(result.logDir.includes("file-errors")).toBe(true);
  });

  it("includes optional slug and api key in MCP env", async () => {
    const tmp = makeTempDir();
    const result = await resolveConfig({
      configPath: join(tmp, "none"),
      workspaceSlug: "sluggy",
      apiKey: "secret-key",
    });

    expect(result.mcpEnv.PLANE_WORKSPACE_SLUG).toBe("sluggy");
    expect(result.mcpEnv.PLANE_API_KEY).toBe("secret-key");
  });
});

describe("profile resolution", () => {
  it("applies profile overrides when --profile is specified", async () => {
    const tmp = makeTempDir();
    const tomlPath = join(tmp, "config.toml");
    writeFileSync(
      tomlPath,
      [
        "backend_port = 9000",
        "",
        "[profile.client_a]",
        'backend_url = "http://client-a.local:8000"',
        'api_key = "key_a"',
        "backend_port = 8000",
      ].join("\n"),
    );

    const result = await resolveConfig({
      configPath: tomlPath,
      profile: "client_a",
    });

    expect(result.backendUrl).toBe("http://client-a.local:8000");
    expect(result.apiKey).toBe("key_a");
    expect(result.backendPort).toBe(8000);
    expect(result.activeProfile).toBe("client_a");
  });

  it("errors when profile is not found", async () => {
    const tmp = makeTempDir();
    const tomlPath = join(tmp, "config.toml");
    writeFileSync(tomlPath, "backend_port = 9000\n");

    await expect(
      resolveConfig({
        configPath: tomlPath,
        profile: "nonexistent",
      }),
    ).rejects.toThrow('Profile "nonexistent" not found');
  });

  it("maintains precedence: defaults < file < profile < env < cli", async () => {
    const tmp = makeTempDir();
    const tomlPath = join(tmp, "config.toml");
    writeFileSync(
      tomlPath,
      [
        'image_tag = "file-tag"',
        "backend_port = 9000",
        "",
        "[profile.test]",
        'image_tag = "profile-tag"',
        "backend_port = 8000",
      ].join("\n"),
    );

    const originalEnv = { ...process.env };
    process.env.MCP_PLANE_IMAGE_TAG = "env-tag";

    const result = await resolveConfig({
      configPath: tomlPath,
      profile: "test",
      backendPort: 7000,
    });

    process.env = originalEnv;

    // profile overrides file (backend_port 8000 > 9000), but env overrides profile
    expect(result.imageTag).toBe("env-tag");
    // CLI overrides everything
    expect(result.backendPort).toBe(7000);
    expect(result.activeProfile).toBe("test");
  });

  it("works without profile (backward compatible)", async () => {
    const tmp = makeTempDir();
    const tomlPath = join(tmp, "config.toml");
    writeFileSync(
      tomlPath,
      ["backend_port = 9000", "", "[profile.unused]", "backend_port = 8000"].join("\n"),
    );

    const result = await resolveConfig({
      configPath: tomlPath,
    });

    expect(result.backendPort).toBe(9000);
    expect(result.activeProfile).toBeUndefined();
  });
});

afterAll(() => {
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
