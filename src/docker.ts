import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

import { debug, error, info, warn } from "./logger.js";
import type {
  LaunchResult,
  PlaneStatus,
  ResolvedLauncherConfig,
} from "./types.js";

const COMPOSE_DIR = join(homedir(), ".mcp-plane-local", "docker");

/**
 * Get the compose file path for a given container name.
 * Each container name gets its own compose file to ensure test/prod isolation.
 * e.g., "plane-singleton" -> "compose-plane-singleton.yaml"
 */
export function getComposePath(containerName: string): string {
  return join(COMPOSE_DIR, `compose-${containerName}.yaml`);
}

function getContainerName(config: ResolvedLauncherConfig) {
  return config.containerName;
}

function renderCompose(config: ResolvedLauncherConfig): string {
  const name = getContainerName(config);
  // Volume prefix derived from container name to ensure test/prod isolation
  // e.g., "plane-singleton" -> "plane_singleton", "plane-test" -> "plane_test"
  const volumePrefix = name.replace(/-/g, "_");
  // AIO image bundles Plane services but needs external PostgreSQL, Redis, RabbitMQ, MinIO
  return `version: "3.9"
services:
  plane-db:
    container_name: ${name}-db
    image: postgres:15.7-alpine
    restart: unless-stopped
    environment:
      POSTGRES_USER: plane
      POSTGRES_PASSWORD: plane
      POSTGRES_DB: plane
    volumes:
      - ${volumePrefix}_db:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U plane -d plane"]
      interval: 5s
      timeout: 5s
      retries: 5

  plane-redis:
    container_name: ${name}-redis
    image: valkey/valkey:7.2.11-alpine
    restart: unless-stopped
    volumes:
      - ${volumePrefix}_redis:/data
    healthcheck:
      test: ["CMD", "valkey-cli", "ping"]
      interval: 5s
      timeout: 5s
      retries: 5

  plane-mq:
    container_name: ${name}-mq
    image: rabbitmq:3.13.6-management-alpine
    restart: unless-stopped
    environment:
      RABBITMQ_DEFAULT_USER: plane
      RABBITMQ_DEFAULT_PASS: plane
      RABBITMQ_DEFAULT_VHOST: plane
    volumes:
      - ${volumePrefix}_mq:/var/lib/rabbitmq
    healthcheck:
      test: ["CMD", "rabbitmq-diagnostics", "check_running"]
      interval: 10s
      timeout: 10s
      retries: 5

  plane-minio:
    container_name: ${name}-minio
    image: minio/minio:latest
    restart: unless-stopped
    command: server /data --console-address ":9001"
    environment:
      MINIO_ROOT_USER: plane
      MINIO_ROOT_PASSWORD: planeminio
    volumes:
      - ${volumePrefix}_minio:/data
    healthcheck:
      test: ["CMD", "mc", "ready", "local"]
      interval: 5s
      timeout: 5s
      retries: 5

  plane:
    container_name: ${name}
    image: makeplane/plane-aio-community:${config.imageTag}
    restart: unless-stopped
    ports:
      - "${config.frontendPort}:80"
    depends_on:
      plane-db:
        condition: service_healthy
      plane-redis:
        condition: service_healthy
      plane-mq:
        condition: service_healthy
      plane-minio:
        condition: service_started
    environment:
      DOMAIN_NAME: localhost
      WEB_URL: http://localhost:${config.frontendPort}
      SITE_ADDRESS: ":80"
      DATABASE_URL: postgresql://plane:plane@plane-db:5432/plane
      REDIS_URL: redis://plane-redis:6379
      AMQP_URL: amqp://plane:plane@plane-mq:5672/plane
      AWS_REGION: us-east-1
      AWS_ACCESS_KEY_ID: plane
      AWS_SECRET_ACCESS_KEY: planeminio
      AWS_S3_BUCKET_NAME: plane-uploads
      AWS_S3_ENDPOINT_URL: http://plane-minio:9000
      USE_MINIO: "1"
      SECRET_KEY: plane-local-secret-key-change-in-production

volumes:
  ${volumePrefix}_db:
  ${volumePrefix}_redis:
  ${volumePrefix}_mq:
  ${volumePrefix}_minio:
`;
}

async function ensureComposeFile(composePath: string, content: string) {
  await mkdir(COMPOSE_DIR, { recursive: true });
  if (existsSync(composePath)) {
    const current = await readFile(composePath, "utf8");
    if (current === content) return;
  }
  await writeFile(composePath, content, "utf8");
  info(`Wrote compose file to ${composePath}`);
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
    throw new Error(
      `Failed to check docker status; is Docker running? ${String(err)}`,
    );
  }
}

async function startCompose(
  composePath: string,
  stackName: string,
): Promise<void> {
  await execFileAsync("docker", [
    "compose",
    "-f",
    composePath,
    "-p",
    stackName,
    "up",
    "-d",
  ]);
}

async function waitForHealth(
  readinessUrl: string,
  timeoutMs: number,
): Promise<void> {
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
  throw new Error(
    `Plane backend not healthy after ${Math.round(timeoutMs / 1000)}s`,
  );
}

export async function ensurePlaneContainers(
  config: ResolvedLauncherConfig,
): Promise<LaunchResult> {
  debug("ensurePlaneContainers() called");
  debug(`Container name: ${config.containerName}`);
  debug(`Readiness URL: ${config.readinessUrl}`);
  debug(`Timeout: ${config.readinessTimeoutMs}ms`);

  if (config.skipHealthCheck) {
    info("Skipping health checks and Docker management per config.");
    return { startedPlane: false, reusedPlane: false };
  }

  const containerName = getContainerName(config);
  const running = await isContainerRunning(containerName);
  debug(`Container running: ${running}`);

  if (running) {
    try {
      debug("Container running, checking health...");
      await waitForHealth(config.readinessUrl, config.readinessTimeoutMs);
      info("Plane is already running and healthy; reusing.");
      return { startedPlane: false, reusedPlane: true };
    } catch (err) {
      debug(`Health check failed: ${err}`);
      if (config.skipStart) {
        throw new Error(
          `Plane not healthy and skip_start=true; aborting. ${String(err)}`,
        );
      }
      warn("Plane running but not healthy; attempting restart.");
    }
  } else if (config.skipStart) {
    throw new Error("Plane is not running and skip_start=true; aborting.");
  }

  const composePath = getComposePath(containerName);
  const composeContent = renderCompose(config);
  await ensureComposeFile(composePath, composeContent);
  info("Starting Plane stack via docker compose...");
  // Use container name as stack name to ensure test/prod isolation
  const stackName = containerName.replace(/-/g, "_");
  try {
    await startCompose(composePath, stackName);
  } catch (err) {
    throw new Error(`Failed to start Plane stack: ${String(err)}`);
  }

  await waitForHealth(config.readinessUrl, config.readinessTimeoutMs);
  info("Plane backend reported healthy.");
  return { startedPlane: true, reusedPlane: false };
}

export async function checkPlaneStatus(
  config: ResolvedLauncherConfig,
): Promise<PlaneStatus> {
  const containerName = getContainerName(config);
  const containersRunning = await isContainerRunning(containerName);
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
