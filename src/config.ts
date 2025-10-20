import { homedir } from "node:os";
import { join } from "node:path";

import type { ResolvedLauncherConfig } from "./types.js";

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
