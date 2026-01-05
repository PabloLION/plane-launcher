/**
 * Shared test utilities for integration and E2E tests.
 *
 * Includes reliability utilities:
 * - retry() - Retry async operations with exponential backoff
 * - waitForPlaneHealth() - Poll Plane until healthy
 * - withTimeout() - Add timeout to any promise
 */

import * as fs from "node:fs";
import * as path from "node:path";

/**
 * Options for retry utility
 */
export interface RetryOptions {
  /** Maximum number of attempts (default: 3) */
  maxAttempts?: number;
  /** Initial delay in ms (default: 1000) */
  initialDelayMs?: number;
  /** Multiplier for exponential backoff (default: 2) */
  backoffMultiplier?: number;
  /** Maximum delay in ms (default: 30000) */
  maxDelayMs?: number;
  /** Optional callback on each retry */
  onRetry?: (attempt: number, error: Error) => void;
}

/**
 * Retry an async operation with exponential backoff.
 *
 * @example
 * const result = await retry(
 *   () => fetchWithTimeout(url),
 *   { maxAttempts: 5, initialDelayMs: 2000 }
 * );
 */
export async function retry<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const {
    maxAttempts = 3,
    initialDelayMs = 1000,
    backoffMultiplier = 2,
    maxDelayMs = 30000,
    onRetry,
  } = options;

  let lastError: Error | undefined;
  let delayMs = initialDelayMs;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));

      if (attempt === maxAttempts) {
        break;
      }

      onRetry?.(attempt, lastError);
      await sleep(delayMs);
      delayMs = Math.min(delayMs * backoffMultiplier, maxDelayMs);
    }
  }

  throw lastError ?? new Error("Retry failed with unknown error");
}

/**
 * Sleep for specified milliseconds.
 */
export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Add timeout to any promise.
 *
 * @example
 * const result = await withTimeout(fetchData(), 5000, "Fetch timed out");
 */
export async function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  message = "Operation timed out",
): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | undefined;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => reject(new Error(message)), timeoutMs);
  });

  try {
    return await Promise.race([promise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      clearTimeout(timeoutId);
    }
  }
}

/**
 * Check if Plane is healthy by hitting the health endpoint.
 */
export async function checkPlaneHealth(
  baseUrl = "http://localhost:9144",
): Promise<boolean> {
  try {
    const response = await fetch(`${baseUrl}/`, { method: "GET" });
    // Plane returns HTML page when healthy
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Wait for Plane to become healthy.
 *
 * @param baseUrl - Plane frontend URL
 * @param timeoutMs - Maximum time to wait (default: 120000 = 2 minutes)
 * @param intervalMs - Check interval (default: 5000 = 5 seconds)
 */
export async function waitForPlaneHealth(
  baseUrl = "http://localhost:9144",
  timeoutMs = 120000,
  intervalMs = 5000,
): Promise<void> {
  const startTime = Date.now();

  while (Date.now() - startTime < timeoutMs) {
    if (await checkPlaneHealth(baseUrl)) {
      return;
    }
    await sleep(intervalMs);
  }

  throw new Error(`Plane not healthy after ${timeoutMs}ms`);
}

/**
 * Test credentials for the Plane instance.
 * These are used only for local E2E testing.
 */
export const TEST_ADMIN = {
  firstName: "Test",
  lastName: "Admin",
  email: "admin@test.local",
  company: "Test Company",
  password: "TestPassword123!",
};

/**
 * Test user account (same as admin for simplicity).
 */
export const TEST_USER = {
  email: "admin@test.local",
  password: "TestPassword123!",
};

/**
 * Path to store the API key for MCP tests.
 */
export const API_KEY_FILE = path.join(process.cwd(), ".env.test.local");

/**
 * Generate a readable nonce for smoke test verification.
 * Format: smoke-{random6chars}
 */
export function generateNonce(): string {
  const chars = "abcdefghijklmnopqrstuvwxyz0123456789";
  let random = "";
  for (let i = 0; i < 6; i++) {
    random += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `smoke-${random}`;
}

/**
 * Format timestamp as readable string.
 */
export function formatTimestamp(date: Date = new Date()): string {
  return date.toISOString().replace("T", " ").replace("Z", " UTC");
}

/**
 * Get nonce from environment (set by smoke-test.ts).
 * Falls back to generating a new one if not set.
 */
export function getTestNonce(): string {
  return process.env.SMOKE_TEST_NONCE ?? generateNonce();
}

/**
 * Get timestamp from environment (set by smoke-test.ts).
 * Falls back to current time if not set.
 */
export function getTestTimestamp(): string {
  return process.env.SMOKE_TEST_TIMESTAMP ?? formatTimestamp();
}

/**
 * Load environment variables from .env.test.local file if it exists.
 * This file is created by the setup tests with the API key.
 */
export function loadEnvFile(): Record<string, string> {
  const env: Record<string, string> = {};

  if (fs.existsSync(API_KEY_FILE)) {
    const content = fs.readFileSync(API_KEY_FILE, "utf-8");
    for (const line of content.split("\n")) {
      // Skip comments and empty lines
      if (line.startsWith("#") || !line.trim()) continue;
      const [key, ...valueParts] = line.split("=");
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join("=").trim();
      }
    }
  }

  return env;
}

/**
 * Get MCP configuration from environment and .env.test.local file.
 */
export function getMcpConfig() {
  const envFromFile = loadEnvFile();

  return {
    apiHostUrl:
      process.env.PLANE_API_HOST_URL ??
      envFromFile.PLANE_API_HOST_URL ??
      "http://localhost:9144",
    apiKey: process.env.PLANE_API_KEY ?? envFromFile.PLANE_API_KEY,
    workspaceSlug:
      process.env.PLANE_WORKSPACE_SLUG ??
      envFromFile.PLANE_WORKSPACE_SLUG ??
      "plane-launcher-test",
    hasApiKey: !!(process.env.PLANE_API_KEY ?? envFromFile.PLANE_API_KEY),
  };
}

/**
 * Save API key and related config to .env.test.local file.
 */
export function saveApiKey(apiKey: string, workspaceSlug: string): void {
  const envContent = `# Generated by E2E setup tests - do not commit
PLANE_API_KEY=${apiKey}
PLANE_WORKSPACE_SLUG=${workspaceSlug}
PLANE_API_HOST_URL=http://localhost:9144
`;
  fs.writeFileSync(API_KEY_FILE, envContent);
}
