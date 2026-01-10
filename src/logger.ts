/* eslint-disable no-console */

export type LogLevel = "info" | "warn" | "error";

const LEVEL_PREFIX: Record<LogLevel, string> = {
  info: "[info]",
  warn: "[warn]",
  error: "[error]",
};

/**
 * All log output goes to stderr to keep stdout clean for structured output.
 * This is critical for MCP mode where stdout is used for JSON-RPC messages.
 */
export function log(level: LogLevel, message: string) {
  const prefix = LEVEL_PREFIX[level];
  const line = `${prefix} ${message}`;
  console.error(line);
}

export const info = (message: string) => log("info", message);
export const warn = (message: string) => log("warn", message);
export const error = (message: string) => log("error", message);
