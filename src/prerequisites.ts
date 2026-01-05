import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";

import { checkPlaneStatus } from "./docker.js";
import { info, warn } from "./logger.js";
import type { ResolvedLauncherConfig } from "./types.js";

export interface PrerequisiteStatus {
  dockerRunning: boolean;
  planeRunning: boolean;
  planeHealthy: boolean;
  workspaceExists: boolean | null;
  tokenExists: boolean;
  mcpConfigExists: boolean;
}

export interface PrerequisiteResult {
  status: PrerequisiteStatus;
  needsBrowserOnboarding: boolean;
  needsConfigGeneration: boolean;
  hasManualCredentials: boolean;
  allReady: boolean;
}

function execFileAsync(command: string, args: string[]) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    execFile(command, args, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve({ stdout, stderr });
    });
  });
}

export async function checkDockerRunning(): Promise<boolean> {
  try {
    await execFileAsync("docker", ["info"]);
    return true;
  } catch {
    return false;
  }
}

export async function checkPlaneHealthy(
  config: ResolvedLauncherConfig,
): Promise<{ running: boolean; healthy: boolean }> {
  try {
    const status = await checkPlaneStatus(config);
    return { running: status.containersRunning, healthy: status.healthReady };
  } catch {
    return { running: false, healthy: false };
  }
}

export async function checkWorkspaceExists(
  config: ResolvedLauncherConfig,
): Promise<boolean | null> {
  if (!config.apiKey || !config.workspaceSlug) {
    return null;
  }

  try {
    const url = `${config.backendUrl}/api/v1/workspaces/${config.workspaceSlug}/`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);

    const res = await fetch(url, {
      headers: { "X-API-Key": config.apiKey },
      signal: controller.signal,
    });
    clearTimeout(timer);

    return res.ok;
  } catch {
    return null;
  }
}

export function checkTokenExists(config: ResolvedLauncherConfig): boolean {
  return Boolean(config.apiKey && config.apiKey.trim().length > 0);
}

export function checkMcpConfigExists(cwd: string = process.cwd()): boolean {
  return existsSync(join(cwd, ".mcp.json"));
}

export async function detectPrerequisites(
  config: ResolvedLauncherConfig,
  cwd: string = process.cwd(),
): Promise<PrerequisiteResult> {
  const dockerRunning = await checkDockerRunning();
  const planeStatus = dockerRunning
    ? await checkPlaneHealthy(config)
    : { running: false, healthy: false };
  const tokenExists = checkTokenExists(config);
  const workspaceExists =
    dockerRunning && planeStatus.healthy
      ? await checkWorkspaceExists(config)
      : null;
  const mcpConfigExists = checkMcpConfigExists(cwd);

  const status: PrerequisiteStatus = {
    dockerRunning,
    planeRunning: planeStatus.running,
    planeHealthy: planeStatus.healthy,
    workspaceExists,
    tokenExists,
    mcpConfigExists,
  };

  // Check if user provided both credentials manually (via CLI or config)
  const hasManualCredentials =
    Boolean(config.apiKey?.trim()) && Boolean(config.workspaceSlug?.trim());

  // Skip browser onboarding if manual credentials provided OR workspace verified
  const needsBrowserOnboarding =
    !hasManualCredentials &&
    (!tokenExists || workspaceExists === false || workspaceExists === null);
  const needsConfigGeneration = !mcpConfigExists;
  const allReady =
    dockerRunning &&
    planeStatus.healthy &&
    tokenExists &&
    (workspaceExists === true || hasManualCredentials) &&
    mcpConfigExists;

  return {
    status,
    needsBrowserOnboarding,
    needsConfigGeneration,
    hasManualCredentials,
    allReady,
  };
}

export function printPrerequisiteStatus(result: PrerequisiteResult): void {
  const { status } = result;

  info("Prerequisites check:");
  info(
    `  ${status.dockerRunning ? "✓" : "✗"} Docker daemon ${status.dockerRunning ? "running" : "not running"}`,
  );

  if (status.dockerRunning) {
    info(
      `  ${status.planeRunning ? "✓" : "✗"} Plane container ${status.planeRunning ? "running" : "not running"}`,
    );
    if (status.planeRunning) {
      info(
        `  ${status.planeHealthy ? "✓" : "✗"} Plane health ${status.planeHealthy ? "ready" : "not ready"}`,
      );
    }
  }

  info(
    `  ${status.tokenExists ? "✓" : "✗"} API token ${status.tokenExists ? "configured" : "not configured"}`,
  );

  if (status.workspaceExists === null) {
    info("  - Workspace check skipped (no token or Plane not healthy)");
  } else {
    info(
      `  ${status.workspaceExists ? "✓" : "✗"} Workspace ${status.workspaceExists ? "exists" : "not found"}`,
    );
  }

  info(
    `  ${status.mcpConfigExists ? "✓" : "✗"} .mcp.json ${status.mcpConfigExists ? "exists" : "not found"}`,
  );

  if (result.hasManualCredentials) {
    info("\n  ✓ Manual credentials provided (--api-key and --workspace-slug)");
  }

  if (result.allReady) {
    info("\nAll prerequisites satisfied. Ready to use.");
  } else {
    warn("\nSome prerequisites are missing:");
    if (!status.dockerRunning) {
      warn("  - Start Docker daemon");
    }
    if (status.dockerRunning && !status.planeHealthy) {
      warn("  - Start Plane containers (run `plane-launcher` first)");
    }
    if (result.needsBrowserOnboarding) {
      warn(
        "  - Complete browser onboarding or provide --api-key and --workspace-slug",
      );
    }
    if (result.needsConfigGeneration) {
      warn("  - Generate .mcp.json config");
    }
  }
}
