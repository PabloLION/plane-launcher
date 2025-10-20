import { homedir } from "node:os";
import { join } from "node:path";

import type { LauncherConfig } from "./types.js";

const DEFAULT_CONTAINER_NAME = "plane-singleton";
const DEFAULT_HEALTH_URL = "http://localhost:8000/api/health";
const CONFIG_HOME = join(homedir(), ".mcp-plane-local");
const DEFAULT_CONFIG_PATH = join(CONFIG_HOME, "config.toml");
const ERROR_DIR = join(CONFIG_HOME, "errors");

export function buildDefaultConfig(): LauncherConfig {
  return {
    dockerSocketPath: process.env.DOCKER_HOST,
    containerName: DEFAULT_CONTAINER_NAME,
    readinessUrl: DEFAULT_HEALTH_URL,
    readinessTimeoutMs: 60_000,
    mcpEnv: {},
    configPath: DEFAULT_CONFIG_PATH,
    errorDir: ERROR_DIR,
  };
}
