import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Mock logger
vi.mock("./logger.js", () => ({
  warn: vi.fn(),
}));

import { retryWithBackoff } from "./retry.js";

describe("retryWithBackoff", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns result immediately on first success", async () => {
    const operation = vi.fn().mockResolvedValue("success");

    const resultPromise = retryWithBackoff(operation);
    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(result).toBe("success");
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it("retries on null result and succeeds", async () => {
    const operation = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("success");

    const resultPromise = retryWithBackoff(operation);
    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(result).toBe("success");
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it("returns null after max retries exhausted", async () => {
    const operation = vi.fn().mockResolvedValue(null);

    const resultPromise = retryWithBackoff(operation, { maxRetries: 2 });
    await vi.runAllTimersAsync();
    const result = await resultPromise;

    expect(result).toBeNull();
    // Initial attempt + 2 retries = 3 calls
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it("uses exponential backoff delays", async () => {
    const operation = vi.fn().mockResolvedValue(null);
    const delays: number[] = [];

    // Track actual delays between calls
    let lastCallTime = 0;
    operation.mockImplementation(() => {
      const now = Date.now();
      if (lastCallTime > 0) {
        delays.push(now - lastCallTime);
      }
      lastCallTime = now;
      return Promise.resolve(null);
    });

    const resultPromise = retryWithBackoff(operation, {
      maxRetries: 3,
      initialDelayMs: 1000,
      maxDelayMs: 10000,
    });
    await vi.runAllTimersAsync();
    await resultPromise;

    // Expected delays: 1000, 2000, 4000
    expect(delays).toEqual([1000, 2000, 4000]);
  });

  it("respects maxDelayMs cap", async () => {
    const operation = vi.fn().mockResolvedValue(null);
    const delays: number[] = [];

    let lastCallTime = 0;
    operation.mockImplementation(() => {
      const now = Date.now();
      if (lastCallTime > 0) {
        delays.push(now - lastCallTime);
      }
      lastCallTime = now;
      return Promise.resolve(null);
    });

    const resultPromise = retryWithBackoff(operation, {
      maxRetries: 4,
      initialDelayMs: 1000,
      maxDelayMs: 3000,
    });
    await vi.runAllTimersAsync();
    await resultPromise;

    // Expected: 1000, 2000, 3000 (capped), 3000 (capped)
    expect(delays).toEqual([1000, 2000, 3000, 3000]);
  });

  it("uses custom operation label in logs", async () => {
    const { warn } = await import("./logger.js");
    const operation = vi
      .fn()
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce("success");

    const resultPromise = retryWithBackoff(operation, {
      operationLabel: "Custom operation",
    });
    await vi.runAllTimersAsync();
    await resultPromise;

    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("Custom operation"),
    );
  });
});
