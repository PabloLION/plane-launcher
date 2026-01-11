import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { info, warn } from "./logger.js";
import type { OnboardingCredentials } from "./setup.js";

export interface ConfigWriteResult {
  mcpJsonPath: string;
  merged: boolean;
}

export class ConfigWriteError extends Error {
  constructor(
    message: string,
    public readonly code: string,
  ) {
    super(message);
    this.name = "ConfigWriteError";
  }
}

interface McpServerEntry {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  [key: string]: unknown;
}

interface McpJsonConfig {
  mcpServers?: Record<string, McpServerEntry>;
  [key: string]: unknown;
}

function generatePlaneLocalEntry(
  credentials: OnboardingCredentials,
  frontendUrl: string,
): McpServerEntry {
  return {
    command: "npx",
    args: ["mcp-plane-local"],
    env: {
      PLANE_API_KEY: credentials.apiToken,
      PLANE_WORKSPACE_SLUG: credentials.workspaceSlug,
      MCP_PLANE_FRONTEND_URL: frontendUrl,
    },
  };
}

async function readExistingConfig(filePath: string): Promise<McpJsonConfig> {
  try {
    const content = await readFile(filePath, "utf8");
    return JSON.parse(content) as McpJsonConfig;
  } catch {
    return {};
  }
}

function validateCredentials(credentials: OnboardingCredentials): void {
  if (!credentials.workspaceSlug || credentials.workspaceSlug.trim() === "") {
    throw new ConfigWriteError(
      "Cannot write config: workspace_slug is empty or missing",
      "E_EMPTY_WORKSPACE_SLUG",
    );
  }

  if (!credentials.apiToken || credentials.apiToken.trim() === "") {
    throw new ConfigWriteError(
      "Cannot write config: API token is empty or missing",
      "E_EMPTY_API_TOKEN",
    );
  }
}

export async function writeMcpJson(
  credentials: OnboardingCredentials,
  frontendUrl: string,
  cwd: string = process.cwd(),
): Promise<{ path: string; merged: boolean }> {
  const mcpJsonPath = join(cwd, ".mcp.json");

  // Validate credentials before any file operations
  validateCredentials(credentials);

  // Read existing config to preserve other MCP servers
  const existingConfig = await readExistingConfig(mcpJsonPath);
  const hadExistingServers =
    existingConfig.mcpServers &&
    Object.keys(existingConfig.mcpServers).length > 0;

  // Merge: preserve existing structure, add/update plane-local
  const mergedConfig: McpJsonConfig = {
    ...existingConfig,
    mcpServers: {
      ...existingConfig.mcpServers,
      "plane-local": generatePlaneLocalEntry(credentials, frontendUrl),
    },
  };

  const content = JSON.stringify(mergedConfig, null, 2);
  await writeFile(mcpJsonPath, content, "utf8");

  const otherServers = Object.keys(existingConfig.mcpServers || {}).filter(
    (k) => k !== "plane-local",
  );
  if (otherServers.length > 0) {
    info(`Preserved existing MCP servers: ${otherServers.join(", ")}`);
  }

  info(`Wrote MCP config to ${mcpJsonPath}`);

  return { path: mcpJsonPath, merged: Boolean(hadExistingServers) };
}

export async function validateApiKey(
  apiToken: string,
  backendUrl: string,
): Promise<boolean> {
  try {
    const res = await fetch(`${backendUrl}/api/v1/users/me/`, {
      headers: { "X-API-Key": apiToken },
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function writeConfigs(
  credentials: OnboardingCredentials,
  frontendUrl: string,
  backendUrl: string,
  cwd: string = process.cwd(),
): Promise<ConfigWriteResult> {
  info("Writing configuration files...");

  // Validate API key first - block write on failure
  const isValid = await validateApiKey(credentials.apiToken, backendUrl);
  if (!isValid) {
    throw new ConfigWriteError(
      "API key validation failed. Please provide a valid API key.",
      "E_INVALID_API_KEY",
    );
  }

  const mcpResult = await writeMcpJson(credentials, frontendUrl, cwd);

  // Warn about sensitive files
  warn("\nSecurity note: .mcp.json contains your API key.");
  warn("Add this file to .gitignore to avoid committing credentials:");
  warn("  echo '.mcp.json' >> .gitignore");

  info("\nConfiguration complete!");
  info("Next steps:");
  info("  1. Add .mcp.json to your Claude Desktop or Cursor configuration");
  info("  2. Run 'plane-launcher' to start the MCP server");

  return {
    mcpJsonPath: mcpResult.path,
    merged: mcpResult.merged,
  };
}
