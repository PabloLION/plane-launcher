import { afterEach, describe, expect, it, vi } from "vitest";

import { error, info, log, warn } from "./logger.js";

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
