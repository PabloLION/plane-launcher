import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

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
    // Compose file is now named by container: compose-{containerName}.yaml
    const composeFile = join(
      home,
      ".mcp-plane-local",
      "docker",
      `compose-${config.containerName}.yaml`,
    );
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

    await expect(
      ensurePlaneContainers({ ...config, skipStart: true }),
    ).rejects.toThrow();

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

    await expect(ensurePlaneContainers(config)).rejects.toThrow(
      /Failed to start Plane stack/,
    );

    rmSync(home, { recursive: true, force: true });
  });

  it("retries health check when fetch fails then succeeds", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "", "");
      } else {
        cb(null, "", "");
      }
    });

    let fetchAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        fetchAttempts++;
        if (fetchAttempts < 3) {
          return Promise.reject(new Error("Connection refused"));
        }
        return Promise.resolve({ ok: true });
      }),
    );

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const result = await ensurePlaneContainers(config);

    expect(result.startedPlane).toBe(true);
    expect(fetchAttempts).toBeGreaterThanOrEqual(3);

    rmSync(home, { recursive: true, force: true });
  });

  it("retries health check when response is not ok then succeeds", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "", "");
      } else {
        cb(null, "", "");
      }
    });

    let fetchAttempts = 0;
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        fetchAttempts++;
        if (fetchAttempts < 2) {
          return Promise.resolve({ ok: false, status: 503 });
        }
        return Promise.resolve({ ok: true });
      }),
    );

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const result = await ensurePlaneContainers(config);

    expect(result.startedPlane).toBe(true);
    expect(fetchAttempts).toBeGreaterThanOrEqual(2);

    rmSync(home, { recursive: true, force: true });
  });

  it("fails when running but unhealthy and skipStart is true", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const a = args as string[];
      const stdout = a.includes("ps") ? "plane-singleton\n" : "";
      cb(null, stdout, "");
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Connection refused")),
    );

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = {
      ...buildDefaultConfig(),
      skipStart: true,
      readinessTimeoutMs: 100,
    };

    await expect(ensurePlaneContainers(config)).rejects.toThrow(
      /Plane not healthy and skip_start=true/,
    );

    rmSync(home, { recursive: true, force: true });
  });

  it("logs warning when running but unhealthy and attempts restart", async () => {
    const home = makeHome();
    let afterRestart = false;
    let isFirstPsCheck = true;
    execMock.mockImplementation((_cmd, args, cb) => {
      const a = args as string[];
      if (a.includes("ps")) {
        if (isFirstPsCheck) {
          isFirstPsCheck = false;
          cb(null, "plane-singleton\n", ""); // First: container running
        } else {
          cb(null, "", ""); // After restart: container not running
        }
      } else if (a.includes("compose")) {
        afterRestart = true; // Mark that compose was called (restart happened)
        cb(null, "", "");
      } else {
        cb(null, "", "");
      }
    });

    // Capture console.error to verify the warning message (logger outputs to stderr)
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(() => {
        // Before restart: always fail. After restart: succeed.
        if (!afterRestart) {
          return Promise.reject(new Error("Connection refused"));
        }
        return Promise.resolve({ ok: true });
      }),
    );

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = {
      ...buildDefaultConfig(),
      skipStart: false,
      readinessTimeoutMs: 100, // Short timeout so it fails quickly
    };

    const result = await ensurePlaneContainers(config);

    // After restart, container is started fresh
    expect(result.startedPlane).toBe(true);
    // Verify the warning was logged about unhealthy state
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("Plane running but not healthy"),
    );

    errorSpy.mockRestore();
    rmSync(home, { recursive: true, force: true });
  });

  it("skips writing compose file when content is unchanged", async () => {
    const home = makeHome();
    const composeDir = join(home, ".mcp-plane-local", "docker");

    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "", "");
      } else {
        cb(null, "", "");
      }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    const { ensurePlaneContainers } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();
    // Compose file is now named by container: compose-{containerName}.yaml
    const composePath = join(
      composeDir,
      `compose-${config.containerName}.yaml`,
    );

    // First run - creates the compose file
    await ensurePlaneContainers(config);

    // Get the mtime after first write
    const { statSync } = await import("node:fs");
    const originalMtime = statSync(composePath).mtimeMs;

    // Small delay to ensure mtime would change if file was rewritten
    await new Promise((r) => setTimeout(r, 10));

    // Reset modules to ensure fresh import
    vi.resetModules();
    const { ensurePlaneContainers: ensurePlaneContainers2 } = await import(
      "./docker.js"
    );

    // Second run - should skip writing since content is same
    await ensurePlaneContainers2(config);

    const newMtime = statSync(composePath).mtimeMs;

    // File should not have been modified
    expect(newMtime).toBe(originalMtime);

    rmSync(home, { recursive: true, force: true });
  });
});

describe("checkPlaneStatus", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    execMock.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("returns not running when container is not found", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, _args, cb) => cb(null, "", ""));
    vi.stubGlobal("fetch", vi.fn());

    const { checkPlaneStatus } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const status = await checkPlaneStatus(config);

    expect(status.containersRunning).toBe(false);
    expect(status.healthReady).toBe(false);

    rmSync(home, { recursive: true, force: true });
  });

  it("returns running and healthy when container is up and health passes", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const a = args as string[];
      const stdout = a.includes("ps") ? "plane-singleton\n" : "";
      cb(null, stdout, "");
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    const { checkPlaneStatus } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    const config = buildDefaultConfig();

    const status = await checkPlaneStatus(config);

    expect(status.containersRunning).toBe(true);
    expect(status.healthReady).toBe(true);

    rmSync(home, { recursive: true, force: true });
  });

  it("returns running but not healthy when container is up but health fails", async () => {
    const home = makeHome();
    execMock.mockImplementation((_cmd, args, cb) => {
      const a = args as string[];
      const stdout = a.includes("ps") ? "plane-singleton\n" : "";
      cb(null, stdout, "");
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockRejectedValue(new Error("Connection refused")),
    );

    const { checkPlaneStatus } = await import("./docker.js");
    const { buildDefaultConfig } = await import("./config.js");
    // checkPlaneStatus uses a hardcoded 5000ms timeout internally,
    // but that's within its waitForHealth call. We just need to wait for it.
    const config = buildDefaultConfig();

    const status = await checkPlaneStatus(config);

    expect(status.containersRunning).toBe(true);
    expect(status.healthReady).toBe(false);

    rmSync(home, { recursive: true, force: true });
  }, 10000);
});

afterAll(() => {
  process.env.HOME = homeBackup;
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
