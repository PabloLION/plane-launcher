/* eslint-disable no-console */

export type LogLevel = "info" | "warn" | "error" | "debug";

const LEVEL_PREFIX: Record<LogLevel, string> = {
  info: "[info]",
  warn: "[warn]",
  error: "[error]",
  debug: "[debug]",
};

/**
 * Check if debug mode is enabled via DEBUG env var.
 * Accepts: DEBUG=1, DEBUG=true, DEBUG=mcp-plane-local, DEBUG=*
 */
function isDebugEnabled(): boolean {
  const debug = process.env.DEBUG;
  if (!debug) return false;
  return (
    debug === "1" ||
    debug === "true" ||
    debug === "*" ||
    debug.includes("mcp-plane-local")
  );
}

const debugEnabled = isDebugEnabled();

/**
 * All log output goes to stderr to keep stdout clean for structured output.
 * This is critical for MCP mode where stdout is used for JSON-RPC messages.
 */
export function log(level: LogLevel, message: string) {
  // Skip debug messages unless DEBUG is enabled
  if (level === "debug" && !debugEnabled) return;

  const prefix = LEVEL_PREFIX[level];
  const line = `${prefix} ${message}`;
  console.error(line);
}

export const info = (message: string) => log("info", message);
export const warn = (message: string) => log("warn", message);
export const error = (message: string) => log("error", message);

/**
 * Debug logging - only outputs when DEBUG env var is set.
 * Use for detailed diagnostic information during troubleshooting.
 */
export const debug = (message: string) => log("debug", message);

/**
 * Debug log an object as JSON for inspection.
 */
export function debugJson(label: string, obj: unknown): void {
  if (!debugEnabled) return;
  try {
    const json = JSON.stringify(obj, null, 2);
    debug(`${label}:\n${json}`);
  } catch {
    debug(`${label}: [unserializable object]`);
  }
}
