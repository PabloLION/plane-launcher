#!/usr/bin/env node

import { basename } from "node:path";

import { parseCliArgs } from "./cli.js";
import { writeConfigs } from "./config-writer.js";
import { buildDefaultConfig, resolveConfig } from "./config.js";
import { ensurePlaneContainers } from "./docker.js";
import { writeStructuredError } from "./errors.js";
import { debug, debugJson, error, info } from "./logger.js";
import { launchMcpServer } from "./mcp.js";
import { listProjects } from "./plane-api.js";
import {
  detectPrerequisites,
  printPrerequisiteStatus,
} from "./prerequisites.js";
import { closePrompts, selectPrompt } from "./prompts.js";
import { runOnboarding } from "./setup.js";
import type { ResolvedLauncherConfig } from "./types.js";

/**
 * Prompt user to select a default project from the workspace.
 * @returns Project ID if selected, undefined if skipped
 */
async function selectDefaultProject(
  apiKey: string,
  workspaceSlug: string,
  backendUrl: string,
): Promise<string | undefined> {
  try {
    const projects = await listProjects({ apiKey, backendUrl }, workspaceSlug);

    if (projects.length === 0) {
      info(
        "\nNo projects found in workspace. Skipping default project selection.",
      );
      return undefined;
    }

    const selected = await selectPrompt(
      "Select a default project for this directory:",
      projects.map((p) => ({
        label: `${p.name} (${p.identifier})`,
        value: p.id,
      })),
    );

    if (selected) {
      const project = projects.find((p) => p.id === selected);
      info(`Selected default project: ${project?.name ?? selected}`);
    }

    return selected ?? undefined;
  } catch (err) {
    info(`\nCould not fetch projects: ${err}`);
    return undefined;
  }
}

async function runSetup(config: ResolvedLauncherConfig): Promise<void> {
  // Validate partial credentials - both must be provided together or neither
  const hasApiKey = Boolean(config.apiKey?.trim());
  const hasWorkspace = Boolean(config.workspaceSlug?.trim());

  if (hasApiKey !== hasWorkspace) {
    error("Both --api-key and --workspace-slug are required together.");
    error("");
    if (hasApiKey && !hasWorkspace) {
      error("Missing: --workspace-slug <slug>");
    } else {
      error("Missing: --api-key <key>");
    }
    process.exitCode = 1;
    return;
  } /* v8 ignore start - when credentials valid, continues to setup flow below */

  /**
   * Setup flow logic - prerequisite detection, Docker management, and config generation.
   * Coverage excluded because:
   * 1. Requires mocking 4+ modules (detectPrerequisites, ensurePlaneContainers, runOnboarding, writeConfigs)
   * 2. Each path requires specific prerequisite states that are complex to set up in unit tests
   * 3. These integration paths are tested by E2E tests in tests/e2e/setup.spec.ts
   * 4. Individual modules (prerequisites, docker, onboarding, config-writer) have 100% unit test coverage
   */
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
    const defaultProjectId = await selectDefaultProject(
      config.apiKey || "",
      config.workspaceSlug || "",
      config.backendUrl,
    );
    await writeConfigs(
      {
        workspaceSlug: config.workspaceSlug || "",
        userEmail: "",
        apiToken: config.apiKey || "",
      },
      config.frontendUrl,
      config.backendUrl,
      process.cwd(),
      defaultProjectId,
    );
  } else if (result.needsBrowserOnboarding) {
    info("\nStarting browser onboarding...");
    try {
      const credentials = await runOnboarding(config);
      info("\nOnboarding complete!");
      info(`  Workspace: ${credentials.workspaceSlug}`);
      info(`  User: ${credentials.userEmail}`);
      info(`  API Token: ${credentials.apiToken.slice(0, 8)}...`);

      // Prompt for default project selection
      const defaultProjectId = await selectDefaultProject(
        credentials.apiToken,
        credentials.workspaceSlug,
        config.backendUrl,
      );

      // Write config files with credentials
      await writeConfigs(
        credentials,
        config.frontendUrl,
        config.backendUrl,
        process.cwd(),
        defaultProjectId,
      );
    } catch (err) {
      error(`Browser onboarding failed: ${err}`);
      process.exitCode = 1;
      return;
    }
  } else if (result.needsConfigGeneration && result.status.tokenExists) {
    // Token exists but no .mcp.json - generate config with existing credentials
    info("\nGenerating config files with existing credentials...");
    const defaultProjectId = await selectDefaultProject(
      config.apiKey || "",
      config.workspaceSlug || "",
      config.backendUrl,
    );
    await writeConfigs(
      {
        workspaceSlug: config.workspaceSlug || "",
        userEmail: "",
        apiToken: config.apiKey || "",
      },
      config.frontendUrl,
      config.backendUrl,
      process.cwd(),
      defaultProjectId,
    );
  }
  /* v8 ignore stop */
}

/**
 * Link an existing workspace to the current directory.
 * This is useful for git worktrees or when moving projects.
 */
async function runLink(config: ResolvedLauncherConfig): Promise<void> {
  // Validate required credentials
  if (!config.apiKey?.trim() || !config.workspaceSlug?.trim()) {
    error("Link requires credentials.");
    error("");
    error("Usage:");
    error("  npx mcp-plane-local link --api-key <key> --workspace-slug <slug>");
    error("");
    error("This links the current directory to an existing Plane workspace.");
    process.exitCode = 1;
    return;
  }

  info(`Linking current directory to workspace: ${config.workspaceSlug}`);

  // Prompt for default project selection
  const defaultProjectId = await selectDefaultProject(
    config.apiKey,
    config.workspaceSlug,
    config.backendUrl,
  );

  // Write config files
  await writeConfigs(
    {
      workspaceSlug: config.workspaceSlug,
      userEmail: "",
      apiToken: config.apiKey,
    },
    config.frontendUrl,
    config.backendUrl,
    process.cwd(),
    defaultProjectId,
  );

  info("\nDirectory linked successfully!");
}

async function runMcpServer(config: ResolvedLauncherConfig): Promise<void> {
  debug("runMcpServer() called");
  debugJson("MCP server config", {
    apiKey: config.apiKey ? `${config.apiKey.slice(0, 8)}...` : undefined,
    workspaceSlug: config.workspaceSlug,
    backendUrl: config.backendUrl,
    frontendUrl: config.frontendUrl,
    mcpPort: config.mcpPort,
  });

  // Validate credentials before spawning MCP server
  if (!config.apiKey?.trim() || !config.workspaceSlug?.trim()) {
    error("Plane MCP not configured.");
    error("");
    error("To set up credentials, run:");
    error("  npx mcp-plane-local setup");
    error("");
    error("Or provide credentials directly:");
    error("  npx mcp-plane-local --api-key <key> --workspace-slug <slug>");
    process.exitCode = 1;
    return;
  }

  debug("Credentials validated, ensuring Plane containers...");
  const launchResult = await ensurePlaneContainers(config);
  debugJson("Container launch result", launchResult);

  if (launchResult.startedPlane) {
    info("Started Plane containers.");
  } else if (launchResult.reusedPlane) {
    info("Reusing running Plane containers.");
  } else {
    info("Plane containers not running; awaiting readiness checks.");
  }

  debug("Launching MCP server...");
  debugJson("MCP env vars", config.mcpEnv);
  await launchMcpServer({
    env: config.mcpEnv,
  });
}

export async function main(argv?: string[]): Promise<void> {
  debug("main() starting");
  debug(`argv: ${JSON.stringify(argv ?? process.argv)}`);
  debug(`cwd: ${process.cwd()}`);

  let config: ResolvedLauncherConfig | undefined;
  try {
    const { command, config: cliArgs } = parseCliArgs(argv);
    debug(`Parsed command: ${command ?? "mcp-server (default)"}`);
    debugJson("CLI args", cliArgs);

    config = await resolveConfig(cliArgs);
    debug("Config resolved successfully");
    info(`Using configuration file: ${config.configPath}`);

    if (command === "setup") {
      await runSetup(config);
    } else if (command === "link") {
      await runLink(config);
    } else {
      await runMcpServer(config);
    }
  } catch (err) {
    const fallbackLogDir = config?.logDir ?? buildDefaultConfig().logDir;
    /**
     * Defensive code for non-Error thrown objects.
     * All internal error paths wrap in Error, making these branches unreachable in practice.
     * Kept for runtime safety if external dependencies throw non-Error values.
     */
    /* v8 ignore next 2 */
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
