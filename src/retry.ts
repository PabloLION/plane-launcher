/**
 * Retry utility with exponential backoff.
 * Used for transient error handling per NFR6.
 */

import { warn } from "./logger.js";

export interface RetryConfig {
  /** Maximum retry attempts (default: 3) */
  maxRetries?: number;
  /** Initial delay in milliseconds (default: 1000) */
  initialDelayMs?: number;
  /** Maximum delay in milliseconds (default: 10000) */
  maxDelayMs?: number;
  /** Label for logging (default: "operation") */
  operationLabel?: string;
}

const DEFAULT_CONFIG: Required<RetryConfig> = {
  maxRetries: 3,
  initialDelayMs: 1000,
  maxDelayMs: 10000,
  operationLabel: "operation",
};

/**
 * Sleep for specified milliseconds.
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Calculate exponential backoff delay.
 * Formula: min(initialDelay * 2^attempt, maxDelay)
 */
function calculateDelay(
  attempt: number,
  initialDelayMs: number,
  maxDelayMs: number,
): number {
  const delay = initialDelayMs * 2 ** attempt;
  return Math.min(delay, maxDelayMs);
}

/**
 * Retry an async operation with exponential backoff.
 *
 * @param operation - Async function to retry. Return null to signal failure
 *                    (will trigger retry). Any non-null return is success.
 * @param config - Retry configuration
 * @returns Result of operation or null after all retries exhausted
 */
export async function retryWithBackoff<T>(
  operation: () => Promise<T | null>,
  config: RetryConfig = {},
): Promise<T | null> {
  const { maxRetries, initialDelayMs, maxDelayMs, operationLabel } = {
    ...DEFAULT_CONFIG,
    ...config,
  };

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const result = await operation();

    if (result !== null) {
      return result;
    }

    // Don't wait after the last attempt
    if (attempt < maxRetries) {
      const delay = calculateDelay(attempt, initialDelayMs, maxDelayMs);
      warn(
        `${operationLabel} failed, retry ${attempt + 1}/${maxRetries} in ${delay}ms`,
      );
      await sleep(delay);
    }
  }

  warn(`${operationLabel} failed after ${maxRetries} retries`);
  return null;
}
