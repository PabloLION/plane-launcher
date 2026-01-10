import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import { info, warn } from "./logger.js";

/** Config file name for per-directory mapping */
const MCP_CONFIG_NAME = ".mcp.json";

/** Maximum directory levels to traverse upward */
const MAX_TRAVERSAL_DEPTH = 50;

/**
 * Per-directory workspace mapping configuration.
 * Extracted from .mcp.json env vars.
 */
export interface WorkspaceMapping {
  workspaceSlug: string;
  apiKey?: string;
}

/**
 * Result of workspace resolution.
 */
export interface WorkspaceResolution {
  /** Resolved workspace slug */
  workspaceSlug: string;
  /** API key (if stored in config file) */
  apiKey?: string;
  /** Path to the config file that was used */
  configPath: string;
}

/**
 * Find the nearest .mcp.json by walking up the directory tree.
 *
 * @param startDir - Directory to start searching from
 * @returns Path to config file, or null if not found
 */
export function findMcpConfig(startDir: string): string | null {
  let currentDir = startDir;
  let depth = 0;

  while (depth < MAX_TRAVERSAL_DEPTH) {
    const configPath = join(currentDir, MCP_CONFIG_NAME);

    if (existsSync(configPath)) {
      return configPath;
    }

    const parentDir = dirname(currentDir);

    // Reached filesystem root
    if (parentDir === currentDir) {
      return null;
    }

    currentDir = parentDir;
    depth++;
  }

  warn(
    `Exceeded max traversal depth (${MAX_TRAVERSAL_DEPTH}) searching for ${MCP_CONFIG_NAME}`,
  );
  return null;
}

/**
 * Load and parse workspace credentials from .mcp.json file.
 *
 * @param configPath - Path to the .mcp.json file
 * @returns Parsed workspace mapping
 * @throws Error if file is invalid or missing required fields
 */
export async function loadMcpConfig(
  configPath: string,
): Promise<WorkspaceMapping> {
  const content = await readFile(configPath, "utf8");
  const parsed = JSON.parse(content);

  if (typeof parsed !== "object" || parsed === null) {
    throw new Error(`Invalid JSON structure in ${configPath}`);
  }

  // Extract from mcpServers.plane-local.env
  const planeLocalEnv = parsed?.mcpServers?.["plane-local"]?.env;

  if (!planeLocalEnv || typeof planeLocalEnv !== "object") {
    throw new Error(`Missing mcpServers.plane-local.env in ${configPath}`);
  }

  const workspaceSlug = planeLocalEnv.PLANE_WORKSPACE_SLUG;
  const apiKey = planeLocalEnv.PLANE_API_KEY;

  if (!workspaceSlug || typeof workspaceSlug !== "string") {
    throw new Error(`Missing PLANE_WORKSPACE_SLUG in ${configPath}`);
  }

  return {
    workspaceSlug,
    apiKey: typeof apiKey === "string" ? apiKey : undefined,
  };
}

/**
 * Resolve workspace configuration from the current working directory.
 * Walks up the directory tree to find the nearest .mcp.json.
 *
 * @param cwd - Current working directory (defaults to process.cwd())
 * @returns Resolved workspace info, or null if no config found
 */
export async function resolveWorkspaceFromPath(
  cwd: string = process.cwd(),
): Promise<WorkspaceResolution | null> {
  const configPath = findMcpConfig(cwd);

  if (!configPath) {
    return null;
  }

  try {
    const mapping = await loadMcpConfig(configPath);

    info(`Resolved workspace "${mapping.workspaceSlug}" from ${configPath}`);

    return {
      workspaceSlug: mapping.workspaceSlug,
      apiKey: mapping.apiKey,
      configPath,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to load workspace mapping: ${message}`);
  }
}

/**
 * Get the expected config file path for a directory.
 * Used by setup command to know where to write the config.
 *
 * @param dir - Directory path
 * @returns Full path to .mcp.json
 */
export function getMcpConfigPath(dir: string): string {
  return join(dir, MCP_CONFIG_NAME);
}
