#!/usr/bin/env node

import { mkdir, writeFile } from "node:fs/promises";
import { basename } from "node:path";

import { buildDefaultConfig } from "./config.js";
import { ensurePlaneContainers } from "./docker.js";
import { launchMcpServer } from "./mcp.js";
import { error, info } from "./logger.js";
import type { JsonErrorPayload } from "./types.js";

async function writeErrorFile(errorDir: string, payload: JsonErrorPayload) {
  await mkdir(errorDir, { recursive: true });
  const fileName = `error-${Date.now()}.json`;
  const filePath = `${errorDir}/${fileName}`;
  await writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");
  return filePath;
}

async function main() {
  const config = buildDefaultConfig();
  info(`Using configuration file: ${config.configPath}`);

  const launchResult = await ensurePlaneContainers();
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

main().catch(async (err) => {
  const config = buildDefaultConfig();
  const payload: JsonErrorPayload = {
    timestamp: new Date().toISOString(),
    message: err instanceof Error ? err.message : "Unknown error",
    details: err instanceof Error ? { stack: err.stack } : err,
  };

  try {
    const path = await writeErrorFile(config.errorDir, payload);
    error(`Fatal error encountered. Details written to ${basename(path)}.`);
    process.exitCode = 1;
  } catch (writeErr) {
    error(`Fatal error and failed to write error file: ${writeErr}`);
    process.exitCode = 1;
  }
});
