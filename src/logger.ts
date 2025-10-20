/* eslint-disable no-console */

export type LogLevel = "info" | "warn" | "error";

const LEVEL_PREFIX: Record<LogLevel, string> = {
  info: "[info]",
  warn: "[warn]",
  error: "[error]",
};

export function log(level: LogLevel, message: string) {
  const prefix = LEVEL_PREFIX[level];
  const line = `${prefix} ${message}`;

  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const info = (message: string) => log("info", message);
export const warn = (message: string) => log("warn", message);
export const error = (message: string) => log("error", message);
