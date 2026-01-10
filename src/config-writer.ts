import { existsSync } from "node:fs";
import { copyFile, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";

import { info, warn } from "./logger.js";
import { generateMappingConfig, getMappingConfigPath } from "./path-mapping.js";
import type { OnboardingCredentials } from "./setup.js";

export interface ConfigWriteResult {
  mcpJsonPath: string;
  mappingConfigPath: string;
  backedUpMcpJson: boolean;
  backedUpMappingConfig: boolean;
}

function generateMcpJsonContent(
  credentials: OnboardingCredentials,
  frontendUrl: string,
): string {
  const config = {
    mcpServers: {
      "plane-local": {
        command: "npx",
        args: ["mcp-plane-local"],
        env: {
          PLANE_API_KEY: credentials.apiToken,
          PLANE_WORKSPACE_SLUG: credentials.workspaceSlug,
          MCP_PLANE_FRONTEND_URL: frontendUrl,
        },
      },
    },
  };

  return JSON.stringify(config, null, 2);
}

async function backupFile(filePath: string): Promise<boolean> {
  if (!existsSync(filePath)) {
    return false;
  }

  const backupPath = `${filePath}.backup`;
  await copyFile(filePath, backupPath);
  warn(`Existing ${filePath} backed up to ${backupPath}`);
  return true;
}

export async function writeMcpJson(
  credentials: OnboardingCredentials,
  frontendUrl: string,
  cwd: string = process.cwd(),
): Promise<{ path: string; backedUp: boolean }> {
  const mcpJsonPath = join(cwd, ".mcp.json");

  const backedUp = await backupFile(mcpJsonPath);

  const content = generateMcpJsonContent(credentials, frontendUrl);
  await writeFile(mcpJsonPath, content, "utf8");

  // Validate by parsing
  JSON.parse(await readFile(mcpJsonPath, "utf8"));

  info(`Wrote MCP config to ${mcpJsonPath}`);

  return { path: mcpJsonPath, backedUp };
}

export async function writeMappingConfig(
  workspaceSlug: string,
  apiKey?: string,
  cwd: string = process.cwd(),
): Promise<{ path: string; backedUp: boolean }> {
  const configPath = getMappingConfigPath(cwd);

  const backedUp = await backupFile(configPath);

  const content = generateMappingConfig({
    workspaceSlug,
    apiKey,
  });
  await writeFile(configPath, content, "utf8");

  info(`Wrote workspace mapping to ${configPath}`);

  return { path: configPath, backedUp };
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

  // Validate API key first
  const isValid = await validateApiKey(credentials.apiToken, backendUrl);
  if (!isValid) {
    warn("API key validation failed - config files will still be written");
  }

  const mcpResult = await writeMcpJson(credentials, frontendUrl, cwd);
  const mappingResult = await writeMappingConfig(
    credentials.workspaceSlug,
    credentials.apiToken,
    cwd,
  );

  // Warn about sensitive files
  warn(
    "\nSecurity note: .mcp.json and .plane-launcher.toml contain your API key.",
  );
  warn("Add these files to .gitignore to avoid committing credentials:");
  warn("  echo '.mcp.json' >> .gitignore");
  warn("  echo '.plane-launcher.toml' >> .gitignore");

  info("\nConfiguration complete!");
  info("Next steps:");
  info("  1. Add .mcp.json to your Claude Desktop or Cursor configuration");
  info("  2. Run 'plane-launcher' to start the MCP server");

  return {
    mcpJsonPath: mcpResult.path,
    mappingConfigPath: mappingResult.path,
    backedUpMcpJson: mcpResult.backedUp,
    backedUpMappingConfig: mappingResult.backedUp,
  };
}
