import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { error, info, warn } from "./logger.js";
import type { LaunchResult, PlaneStatus, ResolvedLauncherConfig } from "./types.js";

const COMPOSE_DIR = join(homedir(), ".mcp-plane-local", "docker");
const COMPOSE_PATH = join(COMPOSE_DIR, "compose.yaml");

function composeContainerNames(config: ResolvedLauncherConfig) {
  return {
    backend: `${config.containerName}-backend`,
    frontend: `${config.containerName}-frontend`,
  };
}

function renderCompose(config: ResolvedLauncherConfig): string {
  const names = composeContainerNames(config);
  return `version: "3.9"
services:
  plane-backend:
    container_name: ${names.backend}
    image: makeplane/plane-backend:${config.imageTag}
    ports:
      - "${config.backendPort}:8000"
  plane-frontend:
    container_name: ${names.frontend}
    image: makeplane/plane-frontend:${config.imageTag}
    ports:
      - "${config.frontendPort}:3000"
    depends_on:
      - plane-backend
`;
}

async function ensureComposeFile(content: string) {
  await mkdir(COMPOSE_DIR, { recursive: true });
  if (existsSync(COMPOSE_PATH)) {
    const current = await readFile(COMPOSE_PATH, "utf8");
    if (current === content) return;
  }
  await writeFile(COMPOSE_PATH, content, "utf8");
  info(`Wrote compose file to ${COMPOSE_PATH}`);
}

async function isContainerRunning(name: string): Promise<boolean> {
  try {
    const { stdout } = await execFileAsync("docker", [
      "ps",
      "--filter",
      `name=${name}`,
      "--format",
      "{{.Names}}",
    ]);
    return stdout.trim().length > 0;
  } catch (err) {
    throw new Error(`Failed to check docker status; is Docker running? ${String(err)}`);
  }
}

async function startCompose(): Promise<void> {
  await execFileAsync("docker", ["compose", "-f", COMPOSE_PATH, "up", "-d"]);
}

async function waitForHealth(readinessUrl: string, timeoutMs: number): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  const delay = 1000;

  while (Date.now() < deadline) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const res = await fetch(readinessUrl, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) return;
      warn(`Health check not ready (${res.status}); retrying...`);
    } catch (err) {
      warn(`Health check failed; retrying... (${String(err)})`);
    }
    await new Promise((r) => setTimeout(r, delay));
  }
  throw new Error(`Plane backend not healthy after ${Math.round(timeoutMs / 1000)}s`);
}

export async function ensurePlaneContainers(config: ResolvedLauncherConfig): Promise<LaunchResult> {
  if (config.skipHealthCheck) {
    info("Skipping health checks and Docker management per config.");
    return { startedPlane: false, reusedPlane: false };
  }

  const names = composeContainerNames(config);
  const running = await isContainerRunning(names.backend);
  if (running) {
    try {
      await waitForHealth(config.readinessUrl, config.readinessTimeoutMs);
      info("Plane is already running and healthy; reusing.");
      return { startedPlane: false, reusedPlane: true };
    } catch (err) {
      if (config.skipStart) {
        throw new Error(`Plane not healthy and skip_start=true; aborting. ${String(err)}`);
      }
      warn("Plane running but not healthy; attempting restart.");
    }
  } else if (config.skipStart) {
    throw new Error("Plane is not running and skip_start=true; aborting.");
  }

  const composeContent = renderCompose(config);
  await ensureComposeFile(composeContent);
  info("Starting Plane stack via docker compose...");
  try {
    await startCompose();
  } catch (err) {
    throw new Error(`Failed to start Plane stack: ${String(err)}`);
  }

  await waitForHealth(config.readinessUrl, config.readinessTimeoutMs);
  info("Plane backend reported healthy.");
  return { startedPlane: true, reusedPlane: false };
}

export async function checkPlaneStatus(config: ResolvedLauncherConfig): Promise<PlaneStatus> {
  const names = composeContainerNames(config);
  const containersRunning = await isContainerRunning(names.backend);
  if (!containersRunning) {
    return { containersRunning: false, healthReady: false };
  }
  try {
    await waitForHealth(config.readinessUrl, 5000);
    return { containersRunning: true, healthReady: true };
  } catch {
    return { containersRunning: true, healthReady: false };
  }
}

function execFileAsync(command: string, args: string[]) {
  return new Promise<{ stdout: string; stderr: string }>((resolve, reject) => {
    execFile(command, args, (err, stdout, stderr) => {
      if (err) return reject(err);
      resolve({ stdout, stderr });
    });
  });
}
