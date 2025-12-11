import { describe, expect, it } from "vitest";

import { parseCliArgs } from "./cli.js";

describe("parseCliArgs", () => {
  it("parses numeric and boolean flags", () => {
    const args = [
      "node",
      "mcp-plane-local",
      "--backend-port",
      "7777",
      "--skip-start",
      "--skip-health-check",
      "--config",
      "/tmp/custom.toml",
    ];
    const result = parseCliArgs(args);
    expect(result.backendPort).toBe(7777);
    expect(result.skipStart).toBe(true);
    expect(result.skipHealthCheck).toBe(true);
    expect(result.configPath).toBe("/tmp/custom.toml");
  });

  it("parses optional slug and api key", () => {
    const result = parseCliArgs([
      "node",
      "mcp-plane-local",
      "--workspace-slug",
      "demo",
      "--api-key",
      "secret",
    ]);

    expect(result.workspaceSlug).toBe("demo");
    expect(result.apiKey).toBe("secret");
  });
});
