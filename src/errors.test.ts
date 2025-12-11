import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
});
