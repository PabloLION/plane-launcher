import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";

import { describe, expect, it } from "vitest";

import { writeStructuredError } from "./errors.js";

describe("writeStructuredError", () => {
  it("writes JSON with required and optional fields", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mcp-plane-errors-"));
    const path = await writeStructuredError(dir, "boom", {
      code: "E_TEST",
      component: "unit",
      retryable: true,
    });

    expect(existsSync(path)).toBe(true);
    const payload = JSON.parse(readFileSync(path, "utf8"));
    expect(payload.message).toBe("boom");
    expect(payload.code).toBe("E_TEST");
    expect(payload.component).toBe("unit");
    expect(payload.retryable).toBe(true);
    expect(payload.timestamp).toBeDefined();

    rmSync(dir, { recursive: true, force: true });
  });

  it("creates log directory if absent", async () => {
    const base = mkdtempSync(join(tmpdir(), "mcp-plane-errors-"));
    const nestedDir = join(base, "nested", "errors");

    expect(existsSync(nestedDir)).toBe(false);

    const path = await writeStructuredError(nestedDir, "test error");

    expect(existsSync(nestedDir)).toBe(true);
    expect(existsSync(path)).toBe(true);

    rmSync(base, { recursive: true, force: true });
  });

  it("uses error-<epoch>.json filename pattern", async () => {
    const dir = mkdtempSync(join(tmpdir(), "mcp-plane-errors-"));
    const before = Date.now();

    const path = await writeStructuredError(dir, "test");

    const after = Date.now();
    const filename = basename(path);

    expect(filename).toMatch(/^error-\d+\.json$/);

    const epochStr = filename.replace("error-", "").replace(".json", "");
    const epoch = Number(epochStr);
    expect(epoch).toBeGreaterThanOrEqual(before);
    expect(epoch).toBeLessThanOrEqual(after);

    rmSync(dir, { recursive: true, force: true });
  });
});
