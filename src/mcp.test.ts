import { afterEach, describe, expect, it, vi } from "vitest";

const spawnMock = vi.hoisted(() => vi.fn());
const onceMock = vi.hoisted(() => vi.fn());

vi.mock("node:child_process", () => ({ spawn: spawnMock }));
vi.mock("node:events", () => ({ once: onceMock }));

describe("launchMcpServer", () => {
  afterEach(() => {
    spawnMock.mockReset();
    onceMock.mockReset();
    vi.restoreAllMocks();
  });

  it("passes env and resolves on zero exit", async () => {
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);
    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") return Promise.resolve([0, null]);
      return new Promise(() => {});
    });

    const { launchMcpServer } = await import("./mcp.js");

    await expect(
      launchMcpServer({ env: { MCP_PORT: "9999", TEST_KEY: "abc" } }),
    ).resolves.not.toThrow();

    expect(spawnMock).toHaveBeenCalled();
    const [, , options] = spawnMock.mock.calls[0];
    expect(options.env.MCP_PORT).toBe("9999");
    expect(options.env.TEST_KEY).toBe("abc");
  });

  it("rejects on non-zero exit", async () => {
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);
    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") return Promise.resolve([1, null]);
      return new Promise(() => {});
    });

    const { launchMcpServer } = await import("./mcp.js");

    await expect(launchMcpServer({})).rejects.toThrow();
  });

  it("forwards SIGINT to child process", async () => {
    vi.resetModules();
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);

    // Capture the signal handlers registered on process
    const signalHandlers: Partial<
      Record<NodeJS.Signals, NodeJS.SignalsListener>
    > = {};
    const originalOn = process.on.bind(process);
    const originalOff = process.off.bind(process);

    vi.spyOn(process, "on").mockImplementation(
      (event: string | symbol, handler: NodeJS.SignalsListener) => {
        if (event === "SIGINT" || event === "SIGTERM") {
          signalHandlers[event] = handler;
        }
        return originalOn(event as NodeJS.Signals, handler);
      },
    );

    vi.spyOn(process, "off").mockImplementation(
      (event: string | symbol, handler: NodeJS.SignalsListener) => {
        if (event === "SIGINT" || event === "SIGTERM") {
          delete signalHandlers[event];
        }
        return originalOff(event as NodeJS.Signals, handler);
      },
    );

    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") {
        // Simulate signal being sent before exit
        setTimeout(() => {
          if (signalHandlers.SIGINT) {
            // Node.js passes the signal name as argument to signal handlers
            signalHandlers.SIGINT("SIGINT");
          }
        }, 10);
        return new Promise((resolve) =>
          setTimeout(() => resolve([0, null]), 50),
        );
      }
      return new Promise(() => {});
    });

    const { launchMcpServer } = await import("./mcp.js");
    await launchMcpServer({});

    expect(child.kill).toHaveBeenCalledWith("SIGINT");
  });

  it("does not kill child if already killed", async () => {
    vi.resetModules();
    const child = { killed: true, kill: vi.fn() };
    spawnMock.mockReturnValue(child);

    const signalHandlers: Partial<
      Record<NodeJS.Signals, NodeJS.SignalsListener>
    > = {};
    vi.spyOn(process, "on").mockImplementation(
      (event: string | symbol, handler: NodeJS.SignalsListener) => {
        if (event === "SIGINT" || event === "SIGTERM") {
          signalHandlers[event] = handler;
        }
        return process;
      },
    );

    vi.spyOn(process, "off").mockImplementation(() => process);

    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") {
        setTimeout(() => {
          if (signalHandlers.SIGINT) {
            signalHandlers.SIGINT("SIGINT");
          }
        }, 10);
        return new Promise((resolve) =>
          setTimeout(() => resolve([0, null]), 50),
        );
      }
      return new Promise(() => {});
    });

    const { launchMcpServer } = await import("./mcp.js");
    await launchMcpServer({});

    expect(child.kill).not.toHaveBeenCalled();
  });

  it("rejects when child emits error event", async () => {
    vi.resetModules();
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);

    onceMock.mockImplementation((_emitter, event) => {
      if (event === "error") {
        return Promise.resolve([new Error("spawn ENOENT")]);
      }
      // Exit never resolves - error wins the race
      return new Promise(() => {});
    });

    const { launchMcpServer } = await import("./mcp.js");

    await expect(launchMcpServer({})).rejects.toThrow("spawn ENOENT");
  });

  it("includes signal in error message when process killed by signal", async () => {
    vi.resetModules();
    const child = { killed: false, kill: vi.fn() };
    spawnMock.mockReturnValue(child);
    onceMock.mockImplementation((_emitter, event) => {
      if (event === "exit") {
        // Exit with null code but SIGTERM signal
        return Promise.resolve([null, "SIGTERM"]);
      }
      return new Promise(() => {});
    });

    const { launchMcpServer } = await import("./mcp.js");

    await expect(launchMcpServer({})).rejects.toThrow("signal SIGTERM");
  });
});
