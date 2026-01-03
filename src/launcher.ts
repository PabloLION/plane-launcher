#!/usr/bin/env node

import { basename } from "node:path";

import { parseCliArgs } from "./cli.js";
import { buildDefaultConfig, resolveConfig } from "./config.js";
import { ensurePlaneContainers } from "./docker.js";
import { writeStructuredError } from "./errors.js";
import { error, info } from "./logger.js";
import { launchMcpServer } from "./mcp.js";
import {
  detectPrerequisites,
  printPrerequisiteStatus,
} from "./prerequisites.js";
import type { ResolvedLauncherConfig } from "./types.js";

async function runInit(config: ResolvedLauncherConfig): Promise<void> {
  info("Checking prerequisites...");
  const result = await detectPrerequisites(config);
  printPrerequisiteStatus(result);

  if (result.allReady) {
    info("\nNo further setup needed.");
    return;
  }

  if (result.needsBrowserOnboarding) {
    info("\nBrowser onboarding required (Story 6.2 - not yet implemented).");
  }

  if (result.needsConfigGeneration) {
    info("\nConfig generation required (Story 6.3 - not yet implemented).");
  }
}

async function runMcpServer(config: ResolvedLauncherConfig): Promise<void> {
  const launchResult = await ensurePlaneContainers(config);
  if (launchResult.startedPlane) {
    info("Started Plane containers.");
  } else if (launchResult.reusedPlane) {
    info("Reusing running Plane containers.");
  } else {
    info("Plane containers not running; awaiting readiness checks.");
  }

  await launchMcpServer({
    env: config.mcpEnv,
  });
}

export async function main(argv?: string[]): Promise<void> {
  let config: ResolvedLauncherConfig | undefined;
  try {
    const { command, config: cliArgs } = parseCliArgs(argv);
    config = await resolveConfig(cliArgs);
    info(`Using configuration file: ${config.configPath}`);

    if (command === "init") {
      await runInit(config);
    } else {
      await runMcpServer(config);
    }
  } catch (err) {
    const fallbackLogDir = config?.logDir ?? buildDefaultConfig().logDir;
    const message = err instanceof Error ? err.message : "Unknown error";
    const details = err instanceof Error ? { stack: err.stack } : err;

    try {
      const path = await writeStructuredError(fallbackLogDir, message, {
        component: "launcher",
        details,
      });
      error(`Fatal error. Details written to ${basename(path)}.`);
    } catch (writeErr) {
      error(`Fatal error and failed to write error file: ${writeErr}`);
    } finally {
      process.exitCode = 1;
    }
  }
}

/**
 * Entry point check - runs main() only when this file is executed directly
 * (not when imported as a module).
 *
 * This pattern allows tests to import main() without auto-execution.
 * Coverage is excluded because:
 * 1. This is the CLI entry point, tested by E2E/smoke tests
 * 2. Unit tests import this module, so isMainModule is always false in tests
 * 3. Testing this would require subprocess execution, which is E2E scope
 */
/* v8 ignore next 4 */
const isMainModule = import.meta.url === `file://${process.argv[1]}`;
if (isMainModule) {
  main();
}
