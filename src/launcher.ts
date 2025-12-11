#!/usr/bin/env node

import { basename } from "node:path";

import { parseCliArgs } from "./cli.js";
import { buildDefaultConfig, resolveConfig } from "./config.js";
import { ensurePlaneContainers } from "./docker.js";
import { writeStructuredError } from "./errors.js";
import { error, info } from "./logger.js";
import { launchMcpServer } from "./mcp.js";
import type { ResolvedLauncherConfig } from "./types.js";

async function main() {
  let config: ResolvedLauncherConfig | undefined;
  try {
    const cliArgs = parseCliArgs();
    config = await resolveConfig(cliArgs);
    info(`Using configuration file: ${config.configPath}`);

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

main();
