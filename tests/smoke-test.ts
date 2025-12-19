#!/usr/bin/env tsx
/**
 * Smoke test script - builds, starts Plane, and runs E2E/smoke tests
 *
 * This TypeScript version replaces smoke-test.sh for cross-platform compatibility.
 *
 * Environment variables:
 *   FRESH_DB=true   - Wipe database volumes for fresh instance (default: true)
 *   SKIP_E2E=true   - Skip E2E tests, just open browser (quick mode)
 *   HEADED=true     - Run tests with visible browser (default: true)
 *   FRONTEND_PORT   - Port for Plane frontend (default: 9144)
 *   TIMEOUT         - Health check timeout in seconds (default: 120)
 *
 * Usage:
 *   npm run smoke         # Full smoke test with fresh DB (default)
 *   npm run smoke:quick   # Quick mode: just start and open browser
 *   npm run smoke:keep-db # Full smoke test, reuse existing database
 */

import { type ChildProcess, exec, spawn } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";

const execAsync = promisify(exec);

// Configuration
const FRONTEND_PORT = process.env.FRONTEND_PORT ?? "9144";
const FRONTEND_URL = `http://localhost:${FRONTEND_PORT}`;
const TIMEOUT = Number.parseInt(process.env.TIMEOUT ?? "120", 10);
const SKIP_E2E = process.env.SKIP_E2E === "true";
const FRESH_DB = process.env.FRESH_DB === "true";
const HEADED = process.env.HEADED !== "false"; // Default true
const COMPOSE_FILE = path.join(os.homedir(), ".mcp-plane-local/docker/compose.yaml");

// State
let launcherProcess: ChildProcess | null = null;

/**
 * Generate a readable nonce for smoke test verification.
 * Format: smoke-{random6chars}
 */
export function generateNonce(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let random = "";
  for (let i = 0; i < 6; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `smoke-${random}`;
}

/**
 * Format timestamp as readable string.
 */
export function formatTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace("T", " ").replace("Z", " UTC");
}

/**
 * Check if Docker engine is running.
 */
async function checkDockerEngine(): Promise<boolean> {
  try {
    await execAsync("docker info", { timeout: 10000 });
    return true;
  } catch {
    return false;
  }
}

/**
 * Run a command and stream output.
 */
async function runCommand(
  command: string,
  args: string[],
  options: { env?: NodeJS.ProcessEnv; silent?: boolean } = {},
): Promise<number> {
  return new Promise((resolve, reject) => {
    const proc = spawn(command, args, {
      stdio: options.silent ? "pipe" : "inherit",
      env: { ...process.env, ...options.env },
      shell: true,
    });

    proc.on("close", (code) => {
      resolve(code ?? 0);
    });

    proc.on("error", (err) => {
      reject(err);
    });
  });
}

/**
 * Wait for URL to respond with success status.
 */
async function waitForUrl(url: string, timeoutSeconds: number): Promise<boolean> {
  const startTime = Date.now();
  const timeoutMs = timeoutSeconds * 1000;

  while (Date.now() - startTime < timeoutMs) {
    try {
      const response = await fetch(url);
      if (response.ok || response.status === 301 || response.status === 302) {
        return true;
      }
    } catch {
      // Ignore fetch errors, keep trying
    }
    await new Promise((resolve) => setTimeout(resolve, 2000));
    process.stdout.write(".");
  }

  return false;
}

/**
 * Open URL in default browser.
 */
async function openBrowser(url: string): Promise<void> {
  const platform = os.platform();
  try {
    if (platform === "darwin") {
      await execAsync(`open "${url}"`);
    } else if (platform === "win32") {
      await execAsync(`start "${url}"`);
    } else {
      await execAsync(`xdg-open "${url}"`);
    }
  } catch {
    console.log(`      Please open: ${url}`);
  }
}

/**
 * Cleanup function to kill launcher on exit.
 */
function cleanup(): void {
  console.log("");
  console.log("Cleaning up...");
  if (launcherProcess) {
    launcherProcess.kill();
    launcherProcess = null;
  }
}

/**
 * Main smoke test function.
 */
async function main(): Promise<void> {
  // Register cleanup handlers
  process.on("SIGINT", () => {
    cleanup();
    process.exit(0);
  });
  process.on("SIGTERM", () => {
    cleanup();
    process.exit(0);
  });

  console.log("=== MCP Plane Local Smoke Test ===");
  console.log("");
  console.log(`Mode: ${SKIP_E2E ? "Quick (skip tests)" : "Full smoke test"}`);
  console.log(`Fresh DB: ${FRESH_DB}`);
  console.log(`Headed browser: ${HEADED}`);
  console.log("");

  // Generate nonce for this test run
  const nonce = generateNonce();
  const timestamp = formatTimestamp();
  console.log(`Smoke test nonce: ${nonce}`);
  console.log(`Smoke test timestamp: ${timestamp}`);
  console.log("");

  // Step 0: Check Docker engine
  console.log("[0/7] Checking Docker engine...");
  const dockerRunning = await checkDockerEngine();
  if (!dockerRunning) {
    console.error("ERROR: Docker engine is not running.");
    console.error("Please start Docker Desktop or the Docker daemon and try again.");
    process.exit(1);
  }
  console.log("      Docker engine is running.");
  console.log("");

  // Step 0.5: Fresh DB - wipe volumes if requested
  if (FRESH_DB && fs.existsSync(COMPOSE_FILE)) {
    console.log("[0.5/7] Wiping database volumes for fresh start...");
    try {
      await execAsync(`docker compose -f "${COMPOSE_FILE}" down -v`);
      console.log("      Volumes cleared.");
    } catch {
      console.log("      No volumes to clear.");
    }
    console.log("");
  }

  // Step 1: Build
  console.log("[1/7] Building project...");
  const buildResult = await runCommand("npm", ["run", "build"]);
  if (buildResult !== 0) {
    console.error("Build failed");
    process.exit(1);
  }
  console.log("");

  // Step 2: Run unit tests
  console.log("[2/7] Running unit tests...");
  const testResult = await runCommand("npm", ["test"]);
  if (testResult !== 0) {
    console.error("Unit tests failed");
    process.exit(1);
  }
  console.log("");

  // Step 3: Build Docker image (optional)
  console.log("[3/7] Building Docker image...");
  if (dockerRunning) {
    const dockerBuildResult = await runCommand("npm", ["run", "docker:build"]);
    if (dockerBuildResult !== 0) {
      console.log("      Docker image build failed (continuing anyway)");
    }
  } else {
    console.log("      Skipping Docker image build");
  }
  console.log("");

  // Step 4: Start launcher and wait for Plane
  console.log("[4/7] Starting Plane stack...");
  console.log("      This may take a while on first run (pulling images)...");
  console.log(`      Timeout: ${TIMEOUT}s`);
  console.log("");

  // Run launcher in background
  launcherProcess = spawn("node", ["dist/launcher.js", "--health-timeout", String(TIMEOUT)], {
    stdio: "inherit",
    detached: false,
  });

  // Wait for frontend to be ready
  console.log(`      Waiting for frontend at ${FRONTEND_URL} ...`);
  const frontendReady = await waitForUrl(FRONTEND_URL, TIMEOUT);
  console.log("");

  if (!frontendReady) {
    console.error("      Timeout waiting for frontend");
    cleanup();
    process.exit(1);
  }
  console.log("      Frontend ready!");

  // For fresh DB, wait extra time for migrations
  if (FRESH_DB) {
    console.log("      Waiting 60s for database migrations on fresh instance...");
    await new Promise((resolve) => setTimeout(resolve, 60000));
  }
  console.log("");

  // Step 5: Run tests or open browser
  if (SKIP_E2E) {
    console.log("[5/7] Skipping E2E tests (quick mode)");
    console.log("[6/7] Opening browser...");
    await openBrowser(FRONTEND_URL);

    console.log("");
    console.log("=== Smoke Test Complete (Quick Mode) ===");
    console.log("");
    console.log(`Plane UI: ${FRONTEND_URL}`);
    console.log("MCP port: 9143");
    console.log("");
    console.log("Press Ctrl+C to stop the launcher and cleanup.");

    // Wait for launcher (blocks until Ctrl+C)
    await new Promise(() => {});
  } else {
    console.log("[5/7] Running tests...");

    // Set nonce and timestamp as environment variables for tests
    const testEnv = {
      SMOKE_TEST_NONCE: nonce,
      SMOKE_TEST_TIMESTAMP: timestamp,
    };

    // Build headed flag
    const headedArgs = HEADED ? ["--headed"] : [];

    // Create test-results directory
    if (!fs.existsSync("test-results")) {
      fs.mkdirSync("test-results", { recursive: true });
    }

    // Run integration tests first (setup + MCP)
    console.log("      Running integration tests...");
    const integrationResult = await runCommand(
      "npx",
      ["playwright", "test", "tests/integration/", ...headedArgs],
      { env: testEnv },
    );

    if (integrationResult !== 0) {
      console.log(`      Integration tests failed with exit code: ${integrationResult}`);
    }

    // Run E2E smoke tests
    console.log("      Running E2E smoke tests...");
    const smokeResult = await runCommand(
      "npx",
      ["playwright", "test", "tests/e2e/", ...headedArgs],
      { env: testEnv },
    );

    console.log("[6/7] Tests completed.");
    console.log("");

    // Show results
    if (integrationResult === 0 && smokeResult === 0) {
      console.log("=== Smoke Test PASSED ===");
    } else {
      console.log("=== Smoke Test completed with issues ===");
      if (integrationResult !== 0) {
        console.log(`  - Integration tests: FAILED (exit ${integrationResult})`);
      }
      if (smokeResult !== 0) {
        console.log(`  - Smoke tests: FAILED (exit ${smokeResult})`);
      }
    }

    console.log("");
    console.log(`Smoke test nonce was: ${nonce}`);
    console.log(`Plane UI: ${FRONTEND_URL}`);
    console.log("MCP port: 9143");
    console.log("");

    // Step 7: Wait for user confirmation before cleanup
    console.log("[7/7] Waiting for confirmation...");
    console.log("");
    console.log("Press Enter to stop Plane and cleanup, or Ctrl+C to keep running.");

    // Wait for Enter key
    await new Promise<void>((resolve) => {
      process.stdin.setRawMode?.(false);
      process.stdin.resume();
      process.stdin.once("data", () => {
        resolve();
      });
    });

    cleanup();

    // Exit with appropriate code
    if (integrationResult !== 0 || smokeResult !== 0) {
      process.exit(1);
    }
  }
}

// Run main function
main().catch((err) => {
  console.error("Fatal error:", err);
  cleanup();
  process.exit(1);
});
