import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";

import type { JsonErrorPayload } from "./types.js";

export interface ErrorContext {
  component?: string;
  code?: string;
  type?: string;
  retryable?: boolean;
  details?: unknown;
}

export async function writeStructuredError(
  logDir: string,
  message: string,
  context: ErrorContext = {},
): Promise<string> {
  await mkdir(logDir, { recursive: true });
  const payload: JsonErrorPayload = {
    timestamp: new Date().toISOString(),
    message,
    ...context,
  };

  const fileName = `error-${Date.now()}.json`;
  const filePath = join(logDir, fileName);
  await writeFile(filePath, JSON.stringify(payload, null, 2), "utf8");
  return filePath;
}
