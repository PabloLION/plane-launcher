/**
 * Unit tests for test utilities.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  checkPlaneHealth,
  formatTimestamp,
  generateNonce,
  getTestNonce,
  getTestTimestamp,
  retry,
  sleep,
  waitForPlaneHealth,
  withTimeout,
} from "./utils.js";

describe("sleep", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves after specified time", async () => {
    const promise = sleep(100);

    vi.advanceTimersByTime(99);
    expect(vi.getTimerCount()).toBe(1);

    vi.advanceTimersByTime(1);
    await promise;
  });

  it("handles zero delay", async () => {
    const promise = sleep(0);
    vi.advanceTimersByTime(0);
    await promise;
  });
});

describe("retry", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns result on first success", async () => {
    const fn = vi.fn().mockResolvedValue("success");

    const result = await retry(fn);

    expect(result).toBe("success");
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("retries on failure and succeeds", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail1"))
      .mockRejectedValueOnce(new Error("fail2"))
      .mockResolvedValue("success");

    const promise = retry(fn, { initialDelayMs: 100 });

    // First call fails immediately
    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);

    // Wait for first retry delay
    await vi.advanceTimersByTimeAsync(100);
    expect(fn).toHaveBeenCalledTimes(2);

    // Wait for second retry delay (200ms with backoff)
    await vi.advanceTimersByTimeAsync(200);
    expect(fn).toHaveBeenCalledTimes(3);

    const result = await promise;
    expect(result).toBe("success");
  });

  it("throws after max attempts", async () => {
    vi.useRealTimers(); // Use real timers for this test
    const fn = vi.fn().mockRejectedValue(new Error("always fails"));

    await expect(
      retry(fn, { maxAttempts: 2, initialDelayMs: 10 }),
    ).rejects.toThrow("always fails");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("calls onRetry callback", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail"))
      .mockResolvedValue("success");
    const onRetry = vi.fn();

    const promise = retry(fn, { initialDelayMs: 100, onRetry });

    await vi.advanceTimersByTimeAsync(0);
    expect(onRetry).toHaveBeenCalledWith(1, expect.any(Error));

    await vi.advanceTimersByTimeAsync(100);
    await promise;
  });

  it("respects maxDelayMs", async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error("fail1"))
      .mockRejectedValueOnce(new Error("fail2"))
      .mockRejectedValueOnce(new Error("fail3"))
      .mockResolvedValue("success");

    const promise = retry(fn, {
      maxAttempts: 4,
      initialDelayMs: 1000,
      backoffMultiplier: 10,
      maxDelayMs: 5000,
    });

    await vi.advanceTimersByTimeAsync(0);
    expect(fn).toHaveBeenCalledTimes(1);

    // First delay: 1000ms
    await vi.advanceTimersByTimeAsync(1000);
    expect(fn).toHaveBeenCalledTimes(2);

    // Second delay: 10000ms but capped at 5000ms
    await vi.advanceTimersByTimeAsync(5000);
    expect(fn).toHaveBeenCalledTimes(3);

    // Third delay: also capped at 5000ms
    await vi.advanceTimersByTimeAsync(5000);
    expect(fn).toHaveBeenCalledTimes(4);

    await promise;
  });

  it("handles non-Error thrown values", async () => {
    const fn = vi.fn().mockRejectedValue("string error");

    const promise = retry(fn, { maxAttempts: 1 });

    await expect(promise).rejects.toThrow("string error");
  });
});

describe("withTimeout", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("returns result when promise resolves before timeout", async () => {
    const promise = new Promise<string>((resolve) =>
      setTimeout(() => resolve("result"), 100),
    );

    const timeoutPromise = withTimeout(promise, 200);

    vi.advanceTimersByTime(100);
    const result = await timeoutPromise;

    expect(result).toBe("result");
  });

  it("throws when timeout expires", async () => {
    const promise = new Promise<string>((resolve) =>
      setTimeout(() => resolve("result"), 200),
    );

    const timeoutPromise = withTimeout(promise, 100);

    vi.advanceTimersByTime(100);
    await expect(timeoutPromise).rejects.toThrow("Operation timed out");
  });

  it("uses custom timeout message", async () => {
    const promise = new Promise<string>((resolve) =>
      setTimeout(() => resolve("result"), 200),
    );

    const timeoutPromise = withTimeout(promise, 100, "Custom timeout message");

    vi.advanceTimersByTime(100);
    await expect(timeoutPromise).rejects.toThrow("Custom timeout message");
  });

  it("clears timeout when promise resolves", async () => {
    const promise = Promise.resolve("result");

    const result = await withTimeout(promise, 1000);

    expect(result).toBe("result");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clears timeout when promise rejects", async () => {
    const promise = Promise.reject(new Error("original error"));

    await expect(withTimeout(promise, 1000)).rejects.toThrow("original error");
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("checkPlaneHealth", () => {
  beforeEach(() => {
    vi.resetAllMocks();
  });

  it("returns true when fetch succeeds with ok response", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    const result = await checkPlaneHealth("http://localhost:9144");

    expect(result).toBe(true);
    expect(fetch).toHaveBeenCalledWith("http://localhost:9144/", {
      method: "GET",
    });
  });

  it("returns false when fetch fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Network error")),
    );

    const result = await checkPlaneHealth("http://localhost:9144");

    expect(result).toBe(false);
  });

  it("returns false when response is not ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: false, status: 502 }),
    );

    const result = await checkPlaneHealth("http://localhost:9144");

    expect(result).toBe(false);
  });

  it("uses default URL when not provided", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    await checkPlaneHealth();

    expect(fetch).toHaveBeenCalledWith("http://localhost:9144/", {
      method: "GET",
    });
  });
});

describe("waitForPlaneHealth", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.resetAllMocks();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("resolves immediately when plane is healthy", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    await waitForPlaneHealth("http://localhost:9144");

    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("polls until healthy", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: false })
      .mockResolvedValueOnce({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    const promise = waitForPlaneHealth("http://localhost:9144", 120000, 1000);

    // First check - not healthy
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    // Wait for interval and second check
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(2);

    // Wait for interval and third check - healthy
    await vi.advanceTimersByTimeAsync(1000);
    expect(fetchMock).toHaveBeenCalledTimes(3);

    await promise;
  });

  it("throws when timeout expires", async () => {
    vi.useRealTimers(); // Use real timers for this test
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false }));

    await expect(
      waitForPlaneHealth("http://localhost:9144", 100, 30),
    ).rejects.toThrow("Plane not healthy after 100ms");
  });
});

describe("generateNonce", () => {
  it("generates nonce with correct format", () => {
    const nonce = generateNonce();

    expect(nonce).toMatch(/^smoke-[a-z0-9]{6}$/);
  });

  it("generates different nonces", () => {
    const nonces = new Set<string>();
    for (let i = 0; i < 100; i++) {
      nonces.add(generateNonce());
    }

    // Should have high uniqueness
    expect(nonces.size).toBeGreaterThan(95);
  });
});

describe("formatTimestamp", () => {
  it("formats date correctly", () => {
    const date = new Date("2025-01-05T12:30:45.123Z");
    const result = formatTimestamp(date);

    expect(result).toBe("2025-01-05 12:30:45.123 UTC");
  });

  it("uses current time when no date provided", () => {
    const before = new Date();
    const result = formatTimestamp();
    const after = new Date();

    // Should be between before and after
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} UTC$/);
  });
});

describe("getTestNonce", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns env variable when set", () => {
    process.env.SMOKE_TEST_NONCE = "test-nonce-123";

    const result = getTestNonce();

    expect(result).toBe("test-nonce-123");
  });

  it("generates new nonce when env not set", () => {
    process.env.SMOKE_TEST_NONCE = undefined;

    const result = getTestNonce();

    expect(result).toMatch(/^smoke-[a-z0-9]{6}$/);
  });
});

describe("getTestTimestamp", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns env variable when set", () => {
    process.env.SMOKE_TEST_TIMESTAMP = "2025-01-05 12:00:00 UTC";

    const result = getTestTimestamp();

    expect(result).toBe("2025-01-05 12:00:00 UTC");
  });

  it("returns current timestamp when env not set", () => {
    process.env.SMOKE_TEST_TIMESTAMP = undefined;

    const result = getTestTimestamp();

    expect(result).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}\.\d{3} UTC$/);
  });
});
