import { afterEach, describe, expect, it, vi } from "vitest";

import { error, info, log, warn } from "./logger.js";

describe("logger", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("logs info messages to console.log", () => {
    const spy = vi.spyOn(console, "log").mockImplementation(() => {});
    info("test info message");
    expect(spy).toHaveBeenCalledWith("[info] test info message");
  });

  it("logs warn messages to console.warn", () => {
    const spy = vi.spyOn(console, "warn").mockImplementation(() => {});
    warn("test warning message");
    expect(spy).toHaveBeenCalledWith("[warn] test warning message");
  });

  it("logs error messages to console.error", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    error("test error message");
    expect(spy).toHaveBeenCalledWith("[error] test error message");
  });

  it("uses correct prefix for each level", () => {
    const logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    log("info", "msg");
    log("warn", "msg");
    log("error", "msg");

    expect(logSpy).toHaveBeenCalledWith("[info] msg");
    expect(warnSpy).toHaveBeenCalledWith("[warn] msg");
    expect(errorSpy).toHaveBeenCalledWith("[error] msg");
  });
});
