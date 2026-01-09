import { exec } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";

const execAsync = promisify(exec);

/**
 * E2E Tests for the `plane-launcher setup` command
 *
 * These tests verify the Epic 6 user onboarding features:
 * - Prerequisites detection
 * - Manual credentials bypass (--api-key, --workspace-slug)
 * - Config file generation (.mcp.json)
 * - Partial credential validation
 *
 * Prerequisites:
 * - Docker must be running
 * - Plane containers should be available (for health checks)
 */

const LAUNCHER_PATH = join(process.cwd(), "dist", "launcher.js");

// Increase test timeout for setup command tests (Docker operations can be slow)
test.describe("plane-launcher setup", () => {
  test.setTimeout(180000); // 3 minutes

  let testDir: string;

  test.beforeEach(async () => {
    testDir = join(tmpdir(), `setup-e2e-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should detect prerequisites correctly", async () => {
    // Run setup command with manual credentials to avoid browser onboarding
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "test" --workspace-slug "test"`,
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
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "${testApiKey}" --workspace-slug "${testWorkspace}"`,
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
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "key" --workspace-slug "ws"`,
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
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "test-api-key" --workspace-slug "test-slug"`,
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

  test("should respect --headed flag with credentials", async () => {
    // This test verifies the flag is accepted without error when combined with credentials
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "key" --workspace-slug "ws" --headed`,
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
      expect(output).toContain("--headed");
      expect(output).toContain("setup");
    } catch (error) {
      // Help might exit with code 0 or 1 depending on implementation
      const execError = error as { stdout?: string; stderr?: string };
      const output = (execError.stdout || "") + (execError.stderr || "");
      expect(output).toContain("--api-key");
    }
  });
});

test.describe("plane-launcher setup credential validation", () => {
  test.setTimeout(30000); // 30 seconds

  let testDir: string;

  test.beforeEach(async () => {
    testDir = join(tmpdir(), `setup-cred-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should error when only --api-key provided", async () => {
    // Use --config to isolate from user's real config
    const isolatedConfig = join(testDir, "config.toml");
    try {
      await execAsync(
        `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --config "${isolatedConfig}" --api-key "test-key"`,
        { timeout: 10000 },
      );
      // Should not reach here
      expect(true).toBe(false);
    } catch (error) {
      const execError = error as { stdout?: string; stderr?: string };
      const output = (execError.stdout || "") + (execError.stderr || "");
      expect(output).toContain(
        "Both --api-key and --workspace-slug are required together",
      );
      expect(output).toContain("Missing: --workspace-slug");
    }
  });

  test("should error when only --workspace-slug provided", async () => {
    // Use --config to isolate from user's real config
    const isolatedConfig = join(testDir, "config.toml");
    try {
      await execAsync(
        `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --config "${isolatedConfig}" --workspace-slug "test-ws"`,
        { timeout: 10000 },
      );
      // Should not reach here
      expect(true).toBe(false);
    } catch (error) {
      const execError = error as { stdout?: string; stderr?: string };
      const output = (execError.stdout || "") + (execError.stderr || "");
      expect(output).toContain(
        "Both --api-key and --workspace-slug are required together",
      );
      expect(output).toContain("Missing: --api-key");
    }
  });
});

test.describe("plane-launcher run credential validation", () => {
  test.setTimeout(30000); // 30 seconds

  let testDir: string;

  test.beforeEach(async () => {
    testDir = join(tmpdir(), `run-cred-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should error when run without credentials", async () => {
    // Use --config to isolate from user's real config
    const isolatedConfig = join(testDir, "config.toml");
    try {
      await execAsync(
        `cd "${testDir}" && node "${LAUNCHER_PATH}" --config "${isolatedConfig}"`,
        {
          timeout: 10000,
        },
      );
      // Should not reach here
      expect(true).toBe(false);
    } catch (error) {
      const execError = error as { stdout?: string; stderr?: string };
      const output = (execError.stdout || "") + (execError.stderr || "");
      expect(output).toContain("Plane MCP not configured");
      expect(output).toContain("npx mcp-plane-local setup");
    }
  });
});

test.describe("plane-launcher setup with Plane running", () => {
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
    testDir = join(tmpdir(), `setup-plane-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should detect Plane health status", async () => {
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "key" --workspace-slug "ws"`,
      { timeout: 120000 },
    );
    const output = stdout + stderr;

    // Should show Plane health check
    expect(output).toContain("Plane");
    // Either running or not running
    expect(output).toMatch(/Plane.*running|Plane.*not running|Plane health/);
  });
});

test.describe("plane-launcher setup with existing workspace", () => {
  test.setTimeout(60000); // 1 minute

  let testDir: string;

  test.beforeEach(async () => {
    testDir = join(tmpdir(), `setup-reuse-${Date.now()}`);
    await mkdir(testDir, { recursive: true });
  });

  test.afterEach(async () => {
    if (existsSync(testDir)) {
      await rm(testDir, { recursive: true });
    }
  });

  test("should detect existing .mcp.json with complete config", async () => {
    // Create a complete existing config
    const existingConfig = {
      mcpServers: {
        "plane-local": {
          command: "npx",
          args: ["mcp-plane-local"],
          env: {
            PLANE_API_KEY: "existing-api-key-12345",
            PLANE_WORKSPACE_SLUG: "existing-workspace",
            MCP_PLANE_FRONTEND_URL: "http://localhost:9144",
          },
        },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(existingConfig, null, 2),
    );

    // Use --config to isolate from user's real config
    const isolatedConfig = join(testDir, "config.toml");
    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --config "${isolatedConfig}" --api-key "new-key" --workspace-slug "new-ws"`,
      { timeout: 30000 },
    );
    const output = stdout + stderr;

    // Should detect existing config
    expect(output).toContain("All prerequisites satisfied");
    expect(output).toContain("No setup needed");

    // Original config should be preserved
    const savedConfig = JSON.parse(
      await readFile(join(testDir, ".mcp.json"), "utf8"),
    );
    expect(savedConfig.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      "existing-api-key-12345",
    );
    expect(savedConfig.mcpServers["plane-local"].env.PLANE_WORKSPACE_SLUG).toBe(
      "existing-workspace",
    );
  });

  test("should skip setup when .mcp.json exists even with incomplete plane-local config", async () => {
    // Create config with plane-local but missing PLANE_WORKSPACE_SLUG
    // Setup should still skip because .mcp.json exists and manual credentials provided
    const incompleteConfig = {
      mcpServers: {
        "plane-local": {
          command: "npx",
          args: ["mcp-plane-local"],
          env: {
            PLANE_API_KEY: "existing-key",
            // Missing PLANE_WORKSPACE_SLUG - but that's OK, manual credentials provided
          },
        },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(incompleteConfig, null, 2),
    );

    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "new-key" --workspace-slug "new-ws"`,
      { timeout: 30000 },
    );
    const output = stdout + stderr;

    // Should detect existing config and skip setup (preserving original)
    expect(output).toContain("All prerequisites satisfied");
    expect(output).toContain("No setup needed");

    // Original config should be preserved (not overwritten)
    const savedConfig = JSON.parse(
      await readFile(join(testDir, ".mcp.json"), "utf8"),
    );
    expect(savedConfig.mcpServers["plane-local"].env.PLANE_API_KEY).toBe(
      "existing-key",
    );
  });

  test("should skip setup when any .mcp.json exists with manual credentials", async () => {
    // Design decision: If .mcp.json exists (even without plane-local), we don't modify it.
    // Rationale: .mcp.json is a project file that may be version-controlled.
    // The manual credentials (--api-key, --workspace-slug) are stored in the global
    // config at ~/.mcp-plane-local/config.toml instead.
    // TODO: Consider warning the user that plane-local isn't in their .mcp.json
    const multiServerConfig = {
      mcpServers: {
        "other-server": {
          command: "npx",
          args: ["other-mcp"],
          env: { OTHER_KEY: "other-value" },
        },
      },
    };
    await writeFile(
      join(testDir, ".mcp.json"),
      JSON.stringify(multiServerConfig, null, 2),
    );

    const { stdout, stderr } = await execAsync(
      `cd "${testDir}" && node "${LAUNCHER_PATH}" setup --api-key "plane-key" --workspace-slug "plane-ws"`,
      { timeout: 30000 },
    );
    const output = stdout + stderr;

    // Should detect existing config and skip setup
    expect(output).toContain("All prerequisites satisfied");
    expect(output).toContain("No setup needed");

    // Original config should be preserved (plane-local NOT added)
    const savedConfig = JSON.parse(
      await readFile(join(testDir, ".mcp.json"), "utf8"),
    );
    expect(savedConfig.mcpServers["other-server"]).toBeDefined();
    expect(savedConfig.mcpServers["other-server"].env.OTHER_KEY).toBe(
      "other-value",
    );
    // plane-local should NOT have been added since setup was skipped
    expect(savedConfig.mcpServers["plane-local"]).toBeUndefined();
  });
});
