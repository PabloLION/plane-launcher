import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { updateConfigToml, writeMcpJson } from "./config-writer.js";
import type { OnboardingCredentials } from "./onboarding.js";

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
