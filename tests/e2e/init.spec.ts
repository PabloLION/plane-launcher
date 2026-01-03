import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";

const execAsync = promisify(exec);

/**
 * E2E Tests for the `plane-launcher init` command
 *
 * These tests verify the Epic 6 user onboarding features:
 * - Prerequisites detection
 * - Manual credentials bypass (--api-key, --workspace-slug)
 * - Config file generation (.mcp.json)
 *
 * Prerequisites:
 * - Docker must be running
 * - Plane containers should be available (for health checks)
 */

const LAUNCHER_PATH = join(process.cwd(), "dist", "launcher.js");

// Increase test timeout for init command tests (Docker operations can be slow)
test.describe("plane-launcher init", () => {
  test.setTimeout(180000); // 3 minutes

  let testDir: string;

  test.beforeEach(async () => {
    testDir = join(tmpdir(), `init-e2e-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should detect prerequisites correctly", async () => {
    // Run init command with manual credentials to avoid browser onboarding
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" init --api-key "test" --workspace-slug "test"`,
      { timeout: 120000 },
    );
    const output = stdout + stderr;

    // Should show prerequisites check
    expect(output).toContain("Checking prerequisites...");
    expect(output).toContain("Prerequisites check:");
    expect(output).toContain("Docker daemon");
  });

  test("should skip browser onboarding with --api-key and --workspace-slug", async () => {
    const testApiKey = "test-key-12345";
    const testWorkspace = "test-workspace";

    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" init --api-key "${testApiKey}" --workspace-slug "${testWorkspace}"`,
      { timeout: 120000 },
    );
    const output = stdout + stderr;

    // Should detect manual credentials
    expect(output).toContain("Manual credentials provided");

    // Should write config files
    expect(output).toContain("Using manual credentials");
    expect(output).toContain("Configuration complete!");

    // Verify .mcp.json was created with correct content
    const mcpJsonPath = join(testDir, ".mcp.json");
    expect(existsSync(mcpJsonPath)).toBe(true);

    const mcpContent = JSON.parse(await readFile(mcpJsonPath, "utf8"));
    expect(mcpContent.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      testApiKey,
    );
    expect(mcpContent.mcpServers["plane-local"].env.PLANE_WORKSPACE_SLUG).toBe(
      testWorkspace,
    );
  });

  test("should detect when all prerequisites satisfied", async () => {
    // Create existing .mcp.json to simulate all prerequisites met
    const existingContent = {
      mcpServers: {
        "plane-local": {
          command: "npx",
          args: ["mcp-plane-local"],
          env: { PLANE_API_KEY: "existing-key" },
        },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(existingContent),
    );

    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" init --api-key "key" --workspace-slug "ws"`,
      { timeout: 120000 },
    );
    const output = stdout + stderr;

    // When all prerequisites are met, should indicate no setup needed
    expect(output).toContain("All prerequisites satisfied");
    expect(output).toContain("No setup needed");

    // Original .mcp.json should remain unchanged
    const content = JSON.parse(
      await readFile(join(testDir, ".mcp.json"), "utf8"),
    );
    expect(content.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      "existing-key",
    );
  });

  test("should generate valid .mcp.json structure", async () => {
    await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" init --api-key "test-api-key" --workspace-slug "test-slug"`,
      { timeout: 120000 },
    );

    const mcpJsonPath = join(testDir, ".mcp.json");
    const content = JSON.parse(await readFile(mcpJsonPath, "utf8"));

    // Verify structure matches MCP config format
    expect(content.mcpServers).toBeDefined();
    expect(content.mcpServers["plane-local"]).toBeDefined();
    expect(content.mcpServers["plane-local"].command).toBe("npx");
    expect(content.mcpServers["plane-local"].args).toContain("mcp-plane-local");
    expect(content.mcpServers["plane-local"].env).toBeDefined();
    expect(content.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      "test-api-key",
    );
    expect(content.mcpServers["plane-local"].env.PLANE_WORKSPACE_SLUG).toBe(
      "test-slug",
    );
    expect(
      content.mcpServers["plane-local"].env.MCP_PLANE_FRONTEND_URL,
    ).toContain("http://localhost");
  });

  test("should respect --headless flag", async () => {
    // This test verifies the flag is accepted without error
    // Actual headless behavior tested via unit tests
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" init --api-key "key" --workspace-slug "ws" --headless`,
      { timeout: 120000 },
    );
    const output = stdout + stderr;

    // Should not error out
    expect(output).toContain("Configuration complete!");
    expect(existsSync(join(testDir, ".mcp.json"))).toBe(true);
  });

  test("should show help with --help flag", async () => {
    // The --help flag might cause exit, capture that
    try {
      const { stdout, stderr } = await execAsync(
        `node "${LAUNCHER_PATH}" --help`,
        { timeout: 10000 },
      );
      const output = stdout + stderr;

      expect(output).toContain("--api-key");
      expect(output).toContain("--workspace-slug");
      expect(output).toContain("--headless");
      expect(output).toContain("init");
    } catch (error) {
      // Help might exit with code 0 or 1 depending on implementation
      const execError = error as { stdout?: string; stderr?: string };
      const output = (execError.stdout || "") + (execError.stderr || "");
      expect(output).toContain("--api-key");
    }
  });
});

test.describe("plane-launcher init with Plane running", () => {
  test.skip(() => {
    // Skip if Docker/Plane not available - this is for CI environments
    try {
      const result = require("node:child_process").execSync("docker info", {
        timeout: 5000,
      });
      return !result;
    } catch {
      return true;
    }
  }, "Docker not running - skipping Plane integration tests");

  let testDir: string;

  test.beforeEach(async () => {
    testDir = join(tmpdir(), `init-plane-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should detect Plane health status", async () => {
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" init --api-key "key" --workspace-slug "ws"`,
      { timeout: 120000 },
    );
    const output = stdout + stderr;

    // Should show Plane health check
    expect(output).toContain("Plane");
    // Either running or not running
    expect(output).toMatch(/Plane.*running|Plane.*not running|Plane health/);
  });
});
