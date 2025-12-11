import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";

import { parse as parseToml } from "toml";

import { info } from "./logger.js";
import type { LauncherConfig, ResolvedLauncherConfig } from "./types.js";

const DEFAULT_CONTAINER_NAME = "plane-singleton";
const DEFAULT_FRONTEND_PORT = 9144;
const DEFAULT_BACKEND_PORT = 9145;
const DEFAULT_MCP_PORT = 9143;
const DEFAULT_FRONTEND_URL = `http://localhost:${DEFAULT_FRONTEND_PORT}`;
const DEFAULT_BACKEND_URL = `http://localhost:${DEFAULT_BACKEND_PORT}`;
const DEFAULT_IMAGE_TAG = "latest";
const DEFAULT_HEALTH_TIMEOUT_SECONDS = 60;
const CONFIG_HOME = join(homedir(), ".mcp-plane-local");
const DEFAULT_CONFIG_PATH = join(CONFIG_HOME, "config.toml");
const DEFAULT_ERROR_DIR = join(CONFIG_HOME, "errors");

type PartialConfig = Partial<LauncherConfig> & { configPath?: string };

const TOML_KEY_MAP: Record<string, keyof LauncherConfig | "configPath"> = {
  container_name: "containerName",
  frontend_url: "frontendUrl",
  backend_url: "backendUrl",
  frontend_port: "frontendPort",
  backend_port: "backendPort",
  mcp_port: "mcpPort",
  image_tag: "imageTag",
  health_timeout: "healthTimeoutSeconds",
  skip_start: "skipStart",
  skip_health_check: "skipHealthCheck",
  log_dir: "logDir",
  workspace_slug: "workspaceSlug",
  api_key: "apiKey",
  config_path: "configPath",
};

const ENV_KEY_MAP: Record<string, keyof LauncherConfig> = {
  PLANE_API_KEY: "apiKey",
  PLANE_WORKSPACE_SLUG: "workspaceSlug",
  MCP_PLANE_CONTAINER_NAME: "containerName",
  MCP_PLANE_FRONTEND_PORT: "frontendPort",
  MCP_PLANE_BACKEND_PORT: "backendPort",
  MCP_PLANE_MCP_PORT: "mcpPort",
  MCP_PLANE_IMAGE_TAG: "imageTag",
  MCP_PLANE_HEALTH_TIMEOUT: "healthTimeoutSeconds",
  MCP_PLANE_SKIP_START: "skipStart",
  MCP_PLANE_SKIP_HEALTH_CHECK: "skipHealthCheck",
  MCP_PLANE_LOG_DIR: "logDir",
  MCP_PLANE_FRONTEND_URL: "frontendUrl",
  MCP_PLANE_BACKEND_URL: "backendUrl",
};

function expandHome(input: string): string {
  if (input.startsWith("~/")) {
    return join(homedir(), input.slice(2));
  }
  if (input === "~") {
    return homedir();
  }
  return input;
}

function parsePort(value: unknown, field: string): number {
  if (value === undefined || value === null) {
    throw new Error(`Missing required port for ${field}`);
  }

  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) {
    throw new Error(`Invalid port for ${field}: ${value}`);
  }

  return parsed;
}

function trimTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

export function buildDefaultConfig(): ResolvedLauncherConfig {
  const readinessUrl = `${DEFAULT_BACKEND_URL}/api/health`;

  return {
    containerName: DEFAULT_CONTAINER_NAME,
    frontendUrl: DEFAULT_FRONTEND_URL,
    backendUrl: DEFAULT_BACKEND_URL,
    frontendPort: DEFAULT_FRONTEND_PORT,
    backendPort: DEFAULT_BACKEND_PORT,
    mcpPort: DEFAULT_MCP_PORT,
    imageTag: DEFAULT_IMAGE_TAG,
    healthTimeoutSeconds: DEFAULT_HEALTH_TIMEOUT_SECONDS,
    skipStart: false,
    skipHealthCheck: false,
    logDir: DEFAULT_ERROR_DIR,
    configPath: DEFAULT_CONFIG_PATH,
    mcpEnv: {
      MCP_PORT: String(DEFAULT_MCP_PORT),
      PLANE_API_HOST_URL: DEFAULT_BACKEND_URL,
    },
    readinessUrl,
    readinessTimeoutMs: DEFAULT_HEALTH_TIMEOUT_SECONDS * 1000,
  };
}

function normalizeTomlConfig(raw: Record<string, unknown>): PartialConfig {
  const result: PartialConfig = {};
  for (const [key, value] of Object.entries(raw)) {
    const mappedKey = TOML_KEY_MAP[key];
    if (!mappedKey) {
      continue;
    }
    // @ts-expect-error dynamic assignment
    result[mappedKey] = value as never;
  }
  return result;
}

async function readTomlConfig(path: string): Promise<PartialConfig> {
  if (!existsSync(path)) {
    return {};
  }

  const content = await readFile(path, "utf8");
  const parsed = parseToml(content);
  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Invalid TOML structure in ${path}`);
  }

  return normalizeTomlConfig(parsed as Record<string, unknown>);
}

function readEnvConfig(): PartialConfig {
  const result: PartialConfig = {};

  for (const [envKey, configKey] of Object.entries(ENV_KEY_MAP)) {
    const value = process.env[envKey];
    if (value === undefined) continue;

    if (configKey.endsWith("Port") || configKey === "healthTimeoutSeconds") {
      // @ts-expect-error dynamic assignment with coercion
      result[configKey] = Number(value);
      continue;
    }

    if (configKey === "skipStart" || configKey === "skipHealthCheck") {
      // @ts-expect-error dynamic assignment
      result[configKey] = value === "true";
      continue;
    }

    // @ts-expect-error dynamic assignment
    result[configKey] = value as never;
  }

  return result;
}

function finalizeConfig(partial: LauncherConfig): ResolvedLauncherConfig {
  const backendUrl = trimTrailingSlash(partial.backendUrl);
  const readinessUrl = `${backendUrl}/api/health`;
  const readinessTimeoutMs = partial.healthTimeoutSeconds * 1000;

  const env: Record<string, string> = {
    MCP_PORT: String(partial.mcpPort),
    PLANE_API_HOST_URL: backendUrl,
  };

  if (partial.apiKey) {
    env.PLANE_API_KEY = partial.apiKey;
  }
  if (partial.workspaceSlug) {
    env.PLANE_WORKSPACE_SLUG = partial.workspaceSlug;
  }

  return {
    ...partial,
    backendUrl,
    readinessUrl,
    readinessTimeoutMs,
    mcpEnv: env,
  };
}

function coerceAndValidate(config: PartialConfig): LauncherConfig {
  const containerName = config.containerName?.trim() || DEFAULT_CONTAINER_NAME;
  const frontendPort = parsePort(config.frontendPort ?? DEFAULT_FRONTEND_PORT, "frontendPort");
  const backendPort = parsePort(config.backendPort ?? DEFAULT_BACKEND_PORT, "backendPort");
  const mcpPort = parsePort(config.mcpPort ?? DEFAULT_MCP_PORT, "mcpPort");
  const healthTimeoutSeconds = parsePort(
    config.healthTimeoutSeconds ?? DEFAULT_HEALTH_TIMEOUT_SECONDS,
    "healthTimeoutSeconds",
  );

  const frontendUrl =
    config.frontendUrl === DEFAULT_FRONTEND_URL && frontendPort !== DEFAULT_FRONTEND_PORT
      ? `http://localhost:${frontendPort}`
      : (config.frontendUrl ?? `http://localhost:${frontendPort}`);

  const backendUrl =
    config.backendUrl === DEFAULT_BACKEND_URL && backendPort !== DEFAULT_BACKEND_PORT
      ? `http://localhost:${backendPort}`
      : (config.backendUrl ?? `http://localhost:${backendPort}`);

  const logDir = config.logDir ? expandHome(config.logDir) : DEFAULT_ERROR_DIR;
  const configPath = config.configPath ? expandHome(config.configPath) : DEFAULT_CONFIG_PATH;

  if (!logDir.trim()) {
    throw new Error("log_dir cannot be empty");
  }

  return {
    containerName,
    frontendUrl,
    backendUrl,
    frontendPort,
    backendPort,
    mcpPort,
    imageTag: config.imageTag ?? DEFAULT_IMAGE_TAG,
    healthTimeoutSeconds,
    skipStart: config.skipStart ?? false,
    skipHealthCheck: config.skipHealthCheck ?? false,
    logDir,
    configPath,
    workspaceSlug: config.workspaceSlug,
    apiKey: config.apiKey,
    mcpEnv: {},
  };
}

export async function resolveConfig(
  cliOverrides: PartialConfig = {},
): Promise<ResolvedLauncherConfig> {
  const defaults = buildDefaultConfig();

  const configPath = cliOverrides.configPath ?? defaults.configPath;
  const fileConfig = await readTomlConfig(configPath);
  const envConfig = readEnvConfig();

  const merged: PartialConfig = {
    ...defaults,
    ...fileConfig,
    ...envConfig,
    ...cliOverrides,
  };

  const validated = coerceAndValidate(merged);
  const resolved = finalizeConfig(validated);

  info(
    `Resolved ports: MCP ${resolved.mcpPort}, frontend ${resolved.frontendPort}, ` +
      `backend ${resolved.backendPort}. Backend URL: ${resolved.backendUrl}. ` +
      `Skip health check: ${resolved.skipHealthCheck}. Skip start: ${resolved.skipStart}.`,
  );

  return resolved;
}
