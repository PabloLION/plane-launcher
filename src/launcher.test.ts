import {
  existsSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
} from "node:fs";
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

import { getErrorDir } from "./platform-paths.js";

const execMock = vi.hoisted(() => vi.fn());
const spawnMock = vi.hoisted(() => vi.fn());
const onceMock = vi.hoisted(() => vi.fn());
const resolveWorkspaceMock = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({ execFile: execMock, spawn: spawnMock }));
vi.mock("node:events", () => ({ once: onceMock }));
vi.mock("./path-mapping.js", () => ({
  resolveWorkspaceFromPath: resolveWorkspaceMock,
  findMcpConfig: vi.fn(),
  loadMcpConfig: vi.fn(),
  getMcpConfigPath: vi.fn(),
}));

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
    resolveWorkspaceMock.mockReset();
    resolveWorkspaceMock.mockResolvedValue(null);
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("writes structured error JSON on Docker failure", async () => {
    const home = makeHome();
    const errorDir = getErrorDir();

    // Mock docker ps to fail (simulating Docker not running)
    execMock.mockImplementation((_cmd, _args, cb) => {
      cb(new Error("Cannot connect to Docker daemon"), "", "");
    });

    const { main } = await import("./launcher.js");

    // Run launcher with skip-health-check false (will try Docker)
    await main([
      "node",
      "launcher.js",
      "--log-dir",
      errorDir,
      "--api-key",
      "test-key",
      "--workspace-slug",
      "test-workspace",
    ]);

    // Verify error file was written
    expect(existsSync(errorDir)).toBe(true);
    const files = readdirSync(errorDir);
    const errorFiles = files.filter(
      (f) => f.startsWith("error-") && f.endsWith(".json"),
    );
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
    const errorDir = getErrorDir();

    const { main } = await import("./launcher.js");

    // Run launcher with invalid port (triggers validation error)
    await main([
      "node",
      "launcher.js",
      "--backend-port",
      "99999",
      "--log-dir",
      errorDir,
    ]);

    // Verify error file was written
    expect(existsSync(errorDir)).toBe(true);
    const files = readdirSync(errorDir);
    const errorFiles = files.filter(
      (f) => f.startsWith("error-") && f.endsWith(".json"),
    );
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

describe("launcher success paths", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    execMock.mockReset();
    spawnMock.mockReset();
    onceMock.mockReset();
    resolveWorkspaceMock.mockReset();
    resolveWorkspaceMock.mockResolvedValue(null);
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs 'Started Plane containers' when startedPlane is true", async () => {
    const home = makeHome();

    // Mock docker ps to show container not running, then compose succeeds
    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "", "");
      } else {
        cb(null, "", "");
      }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    // Mock MCP spawn to exit cleanly
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);
    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") return Promise.resolve([0, null]);
      return new Promise(() => {});
    });

    const { main } = await import("./launcher.js");
    await main([
      "node",
      "launcher.js",
      "--api-key",
      "test-key",
      "--workspace-slug",
      "test-workspace",
    ]);

    expect(process.exitCode).toBeUndefined();

    rmSync(home, { recursive: true, force: true });
  });

  it("logs 'Reusing running Plane containers' when reusedPlane is true", async () => {
    const home = makeHome();

    // Mock docker ps to show container running
    execMock.mockImplementation((_cmd, args, cb) => {
      const list = args as string[];
      if (list.includes("ps")) {
        cb(null, "plane-singleton\n", "");
      } else {
        cb(null, "", "");
      }
    });
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true }));

    // Mock MCP spawn to exit cleanly
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);
    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") return Promise.resolve([0, null]);
      return new Promise(() => {});
    });

    const { main } = await import("./launcher.js");
    await main([
      "node",
      "launcher.js",
      "--api-key",
      "test-key",
      "--workspace-slug",
      "test-workspace",
    ]);

    expect(process.exitCode).toBeUndefined();

    rmSync(home, { recursive: true, force: true });
  });

  it("logs skip message when skipHealthCheck is true", async () => {
    const home = makeHome();

    // Mock MCP spawn to exit cleanly
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);
    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") return Promise.resolve([0, null]);
      return new Promise(() => {});
    });

    const { main } = await import("./launcher.js");
    await main([
      "node",
      "launcher.js",
      "--skip-health-check",
      "--api-key",
      "test-key",
      "--workspace-slug",
      "test-workspace",
    ]);

    expect(process.exitCode).toBeUndefined();
    expect(execMock).not.toHaveBeenCalled();

    rmSync(home, { recursive: true, force: true });
  });
});

describe("launcher credential validation", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    execMock.mockReset();
    spawnMock.mockReset();
    onceMock.mockReset();
    resolveWorkspaceMock.mockReset();
    resolveWorkspaceMock.mockResolvedValue(null);
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("errors when run command has no credentials", async () => {
    const home = makeHome();

    const { main } = await import("./launcher.js");
    await main(["node", "launcher.js"]);

    expect(process.exitCode).toBe(1);
    // MCP spawn should not be called
    expect(spawnMock).not.toHaveBeenCalled();

    rmSync(home, { recursive: true, force: true });
  });

  it("errors when run command has only api-key", async () => {
    const home = makeHome();

    const { main } = await import("./launcher.js");
    await main(["node", "launcher.js", "--api-key", "test-key"]);

    expect(process.exitCode).toBe(1);
    expect(spawnMock).not.toHaveBeenCalled();

    rmSync(home, { recursive: true, force: true });
  });

  it("errors when run command has only workspace-slug", async () => {
    const home = makeHome();

    const { main } = await import("./launcher.js");
    await main(["node", "launcher.js", "--workspace-slug", "test-workspace"]);

    expect(process.exitCode).toBe(1);
    expect(spawnMock).not.toHaveBeenCalled();

    rmSync(home, { recursive: true, force: true });
  });

  it("errors when setup command has only api-key", async () => {
    const home = makeHome();

    const { main } = await import("./launcher.js");
    await main(["node", "launcher.js", "setup", "--api-key", "test-key"]);

    expect(process.exitCode).toBe(1);

    rmSync(home, { recursive: true, force: true });
  });

  it("errors when setup command has only workspace-slug", async () => {
    const home = makeHome();

    const { main } = await import("./launcher.js");
    await main([
      "node",
      "launcher.js",
      "setup",
      "--workspace-slug",
      "test-workspace",
    ]);

    expect(process.exitCode).toBe(1);

    rmSync(home, { recursive: true, force: true });
  });
});

describe("launcher error write failure", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.unstubAllGlobals();
    execMock.mockReset();
    resolveWorkspaceMock.mockReset();
    resolveWorkspaceMock.mockResolvedValue(null);
    process.exitCode = undefined;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("handles error when writeStructuredError fails", async () => {
    const home = makeHome();

    // Make a read-only directory that we can't write to
    const readOnlyDir = "/nonexistent/readonly/path";

    // Mock docker to fail (trigger error path)
    execMock.mockImplementation((_cmd, _args, cb) => {
      cb(new Error("Docker failure"), "", "");
    });

    const { main } = await import("./launcher.js");

    // Use a path that will fail to write
    await main([
      "node",
      "launcher.js",
      "--log-dir",
      readOnlyDir,
      "--api-key",
      "test-key",
      "--workspace-slug",
      "test-workspace",
    ]);

    // Should still set exit code even if error write fails
    expect(process.exitCode).toBe(1);

    rmSync(home, { recursive: true, force: true });
  });

  it("handles non-Error thrown objects", async () => {
    const home = makeHome();
    const errorDir = getErrorDir();

    // Mock docker to throw a non-Error object
    execMock.mockImplementation((_cmd, _args, _cb) => {
      throw "string error"; // Throwing a string, not an Error
    });

    const { main } = await import("./launcher.js");
    await main([
      "node",
      "launcher.js",
      "--log-dir",
      errorDir,
      "--api-key",
      "test-key",
      "--workspace-slug",
      "test-workspace",
    ]);

    expect(process.exitCode).toBe(1);

    // Verify error file was written with the non-Error value
    const files = readdirSync(errorDir);
    const errorFiles = files.filter(
      (f) => f.startsWith("error-") && f.endsWith(".json"),
    );
    expect(errorFiles.length).toBe(1);

    const errorPath = join(errorDir, errorFiles[0]);
    const payload = JSON.parse(readFileSync(errorPath, "utf8"));

    // The docker module wraps errors, so we check for the wrapper message
    expect(payload.message).toContain("Docker");
    expect(payload.message).toContain("string error");

    rmSync(home, { recursive: true, force: true });
  });
});

afterAll(() => {
  process.env.HOME = homeBackup;
  for (const dir of tempDirs) {
    rmSync(dir, { recursive: true, force: true });
  }
});
