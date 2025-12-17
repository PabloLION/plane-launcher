import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const execMock = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({ execFile: execMock }));

const homeBackup = process.env.HOME;
const tempDirs: string[] = [];

function makeHome(): string {
  const dir = mkdtempSync(join(tmpdir(), "mcp-plane-docker-"));
  tempDirs.push(dir);
  process.env.HOME = dir;
  return dir;
}

describe("docker lifecycle", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    execMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("skips docker work when skipHealthCheck is true", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, _args, cb) => cb(null, "", ""));
    vi.stubGlobal("fetch", vi.fn());

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const result = await ensurePlaneContainers({
      ...config,
      skipHealthCheck: true,
    });

    expect(result).toEqual({ startedPlane: false, reusedPlane: false });
    expect(execMock).not.toHaveBeenCalled();

    rmSync(home, { recursive: true, force: true });
  });

  it("reuses running container when healthy", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const a = args as string[];
      // AIO uses single container named "plane-singleton"
      const stdout = a.includes("ps") ? "plane-singleton\n" : "";
      cb(null, stdout, "");
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const result = await ensurePlaneContainers(config);

    expect(result.startedPlane).toBe(false);
    expect(result.reusedPlane).toBe(true);
    expect(execMock).toHaveBeenCalledOnce();

    rmSync(home, { recursive: true, force: true });
  });

  it("starts compose when not running and skipStart is false", async () => {
    const home = makeHome();
    const composeCalls: string[][] = [];
    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "", "");
      } else {
        composeCalls.push(list);
        cb(null, "", "");
      }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const result = await ensurePlaneContainers(config);

    expect(result.startedPlane).toBe(true);
    expect(composeCalls.length).toBe(1);
    const composeFile = join(home, ".mcp-plane-local", "docker", "compose.yaml");
    expect(existsSync(composeFile)).toBe(true);
    const content = readFileSync(composeFile, "utf8");
    // AIO image maps frontend port to internal port 80
    expect(content).toContain(`${config.frontendPort}:80`);
    expect(content).toContain("plane-aio-community");
    expect(content).toContain(config.containerName);

    rmSync(home, { recursive: true, force: true });
  });

  it("fails fast when not running and skipStart is true", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, _args, cb) => cb(null, "", ""));
    vi.stubGlobal("fetch", vi.fn());

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    await expect(ensurePlaneContainers({ ...config, skipStart: true })).rejects.toThrow();

    rmSync(home, { recursive: true, force: true });
  });

  it("surfaces clear error when docker compose fails (e.g. missing images)", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "", "");
      } else if (list.includes("compose")) {
        cb(new Error("pull access denied, repository does not exist"), "", "");
      } else {
        cb(null, "", "");
      }
    });
    vi.stubGlobal("fetch", vi.fn());

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    await expect(ensurePlaneContainers(config)).rejects.toThrow(/Failed to start Plane stack/);

    rmSync(home, { recursive: true, force: true });
  });
});

afterAll(() => {
  process.env.HOME = homeBackup;
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
