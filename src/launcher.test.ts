import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const execMock = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({ execFile: execMock, spawn: vi.fn() }));

const homeBackup = process.env.HOME;
const tempDirs: string[] = [];

function makeHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "mcp-plane-launcher-"));
  tempDirs.push(dir);
  process.env.HOME = dir;
  return dir;
}

describe("launcher error integration", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    execMock.mockReset();
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes structured error JSON on Docker failure", async () => {
    const home = makeHome();
    const errorDir = join(home, ".mcp-plane-local", "errors");

    // Mock docker ps to fail (simulating Docker not running)
    execMock.mockImplementation((_cmd, _args, cb) => {
      cb(new Error("Cannot connect to Docker daemon"), "", "");
    });

    const { main } = await import("./launcher.js");

    // Run launcher with skip-health-check false (will try Docker)
    await main(["node", "launcher.js", "--log-dir", errorDir]);

    // Verify error file was written
    expect(existsSync(errorDir)).toBe(true);
    const files = readdirSync(errorDir);
    const errorFiles = files.filter((f) => f.startsWith("error-") && f.endsWith(".json"));
    expect(errorFiles.length).toBe(1);

    // Verify error content
    const errorPath = join(errorDir, errorFiles[0]);
    const payload = JSON.parse(readFileSync(errorPath, "utf8"));

    expect(payload.timestamp).toBeDefined();
    expect(payload.message).toContain("Docker");
    expect(payload.component).toBe("launcher");
    expect(payload.details).toBeDefined();

    // Verify exit code was set
    expect(process.exitCode).toBe(1);

    rmSync(home, { recursive: true, force: true });
  });

  it("writes error with correct fields on config validation failure", async () => {
    const home = makeHome();
    const errorDir = join(home, ".mcp-plane-local", "errors");

    const { main } = await import("./launcher.js");

    // Run launcher with invalid port (triggers validation error)
    await main(["node", "launcher.js", "--backend-port", "99999", "--log-dir", errorDir]);

    // Verify error file was written
    expect(existsSync(errorDir)).toBe(true);
    const files = readdirSync(errorDir);
    const errorFiles = files.filter((f) => f.startsWith("error-") && f.endsWith(".json"));
    expect(errorFiles.length).toBe(1);

    // Verify error content has required fields
    const errorPath = join(errorDir, errorFiles[0]);
    const payload = JSON.parse(readFileSync(errorPath, "utf8"));

    expect(payload.timestamp).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(payload.message).toBeTruthy();
    expect(payload.component).toBe("launcher");

    expect(process.exitCode).toBe(1);

    rmSync(home, { recursive: true, force: true });
  });
});

afterAll(() => {
  process.env.HOME = homeBackup;
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
