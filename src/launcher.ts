#!/usr/bin/env node

import { basename } from "node:path";

import { parseCliArgs } from "./cli.js";
import { writeConfigs } from "./config-writer.js";
import { buildDefaultConfig, resolveConfig } from "./config.js";
import { ensurePlaneContainers } from "./docker.js";
import { writeStructuredError } from "./errors.js";
import { error, info } from "./logger.js";
import { launchMcpServer } from "./mcp.js";
import { runOnboarding } from "./onboarding.js";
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
    info("\nAll prerequisites satisfied. No setup needed.");
    return;
  }

  if (!result.status.dockerRunning) {
    error("Docker is not running. Please start Docker and try again.");
    process.exitCode = 1;
    return;
  }

  if (!result.status.planeHealthy) {
    info("\nPlane is not running. Starting Plane first...");
    await ensurePlaneContainers(config);
  }

  if (result.hasManualCredentials && result.needsConfigGeneration) {
    // Manual credentials provided via CLI - skip browser, just write config
    info("\nUsing manual credentials (--api-key and --workspace-slug)...");
    await writeConfigs(
      {
        workspaceSlug: config.workspaceSlug || "",
        userEmail: "",
        apiToken: config.apiKey || "",
      },
      config.frontendUrl,
      config.backendUrl,
    );
  } else if (result.needsBrowserOnboarding) {
    info("\nStarting browser onboarding...");
    try {
      const credentials = await runOnboarding(config);
      info("\nOnboarding complete!");
      info(`  Workspace: ${credentials.workspaceSlug}`);
      info(`  User: ${credentials.userEmail}`);
      info(`  API Token: ${credentials.apiToken.slice(0, 8)}...`);

      // Write config files with credentials
      await writeConfigs(credentials, config.frontendUrl, config.backendUrl);
    } catch (err) {
      error(`Browser onboarding failed: ${err}`);
      process.exitCode = 1;
      return;
    }
  } else if (result.needsConfigGeneration && result.status.tokenExists) {
    // Token exists but no .mcp.json - generate config with existing credentials
    info("\nGenerating config files with existing credentials...");
    await writeConfigs(
      {
        workspaceSlug: config.workspaceSlug || "",
        userEmail: "",
        apiToken: config.apiKey || "",
      },
      config.frontendUrl,
      config.backendUrl,
    );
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
