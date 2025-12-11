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
});
