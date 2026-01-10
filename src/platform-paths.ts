/**
 * Platform-specific configuration path resolution.
 *
 * Uses platform-appropriate directories:
 * - Linux: $XDG_CONFIG_HOME/mcp-plane-local or ~/.config/mcp-plane-local
 * - macOS: ~/Library/Application Support/mcp-plane-local
 * - Windows: %APPDATA%/mcp-plane-local
 */

import { homedir, platform } from "node:os";
import { join } from "node:path";

const APP_NAME = "mcp-plane-local";

/**
 * Get the platform-appropriate configuration directory.
 * @returns Absolute path to the config directory
 */
export function getConfigDir(): string {
  const os = platform();

  switch (os) {
    case "darwin":
      // macOS: ~/Library/Application Support/mcp-plane-local
      return join(homedir(), "Library", "Application Support", APP_NAME);

    case "win32":
      // Windows: %APPDATA%/mcp-plane-local
      return join(
        process.env.APPDATA || join(homedir(), "AppData", "Roaming"),
        APP_NAME,
      );

    default:
      // Linux and others: XDG Base Directory Specification
      // $XDG_CONFIG_HOME/mcp-plane-local or ~/.config/mcp-plane-local
      return join(
        process.env.XDG_CONFIG_HOME || join(homedir(), ".config"),
        APP_NAME,
      );
  }
}

/**
 * Get the path to the main config file.
 * @returns Absolute path to config.toml
 */
export function getConfigPath(): string {
  return join(getConfigDir(), "config.toml");
}

/**
 * Get the path to the error logs directory.
 * @returns Absolute path to errors directory
 */
export function getErrorDir(): string {
  return join(getConfigDir(), "errors");
}
