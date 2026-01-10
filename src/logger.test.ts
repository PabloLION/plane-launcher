import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { debug, debugJson, error, info, log, warn } from "./logger.js";

describe("logger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs all messages to stderr (console.error) to keep stdout clean for MCP", () => {
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    info("info message");
    warn("warning message");
    error("error message");

    expect(errorSpy).toHaveBeenNthCalledWith(1, "[info] info message");
    expect(errorSpy).toHaveBeenNthCalledWith(2, "[warn] warning message");
    expect(errorSpy).toHaveBeenNthCalledWith(3, "[error] error message");
  });

  it("uses correct prefix for each log level", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    log("info", "msg");
    log("warn", "msg");
    log("error", "msg");

    expect(spy).toHaveBeenNthCalledWith(1, "[info] msg");
    expect(spy).toHaveBeenNthCalledWith(2, "[warn] msg");
    expect(spy).toHaveBeenNthCalledWith(3, "[error] msg");
  });
});

describe("debug logging", () => {
  const originalDebug = process.env.DEBUG;

  beforeEach(() => {
    vi.resetModules();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    if (originalDebug === undefined) {
      process.env.DEBUG = "";
    } else {
      process.env.DEBUG = originalDebug;
    }
  });

  it("debug() is silent when DEBUG is not set", async () => {
    process.env.DEBUG = "";
    const { debug: debugFn } = await import("./logger.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    debugFn("should not appear");

    expect(spy).not.toHaveBeenCalled();
  });

  it("debug() outputs when DEBUG=1", async () => {
    process.env.DEBUG = "1";
    const { debug: debugFn } = await import("./logger.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    debugFn("test message");

    expect(spy).toHaveBeenCalledWith("[debug] test message");
  });

  it("debug() outputs when DEBUG=mcp-plane-local", async () => {
    process.env.DEBUG = "mcp-plane-local";
    const { debug: debugFn } = await import("./logger.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    debugFn("test message");

    expect(spy).toHaveBeenCalledWith("[debug] test message");
  });

  it("debug() outputs when DEBUG=*", async () => {
    process.env.DEBUG = "*";
    const { debug: debugFn } = await import("./logger.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    debugFn("test message");

    expect(spy).toHaveBeenCalledWith("[debug] test message");
  });

  it("debugJson() outputs formatted JSON when DEBUG is set", async () => {
    process.env.DEBUG = "1";
    const { debugJson: debugJsonFn } = await import("./logger.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    debugJsonFn("config", { key: "value", count: 42 });

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("[debug] config:"),
    );
    expect(spy).toHaveBeenCalledWith(expect.stringContaining('"key": "value"'));
  });

  it("debugJson() is silent when DEBUG is not set", async () => {
    process.env.DEBUG = "";
    const { debugJson: debugJsonFn } = await import("./logger.js");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    debugJsonFn("config", { key: "value" });

    expect(spy).not.toHaveBeenCalled();
  });
});
