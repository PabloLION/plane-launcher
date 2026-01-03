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

  it("parses all remaining CLI options", () => {
    const result = parseCliArgs([
      "node",
      "mcp-plane-local",
      "--container-name",
      "my-plane",
      "--frontend-url",
      "http://front.local",
      "--backend-url",
      "http://back.local",
      "--frontend-port",
      "8080",
      "--mcp-port",
      "9000",
      "--image-tag",
      "v1.0",
      "--health-timeout",
      "60",
      "--log-dir",
      "/var/log/plane",
      "--profile",
      "staging",
    ]);

    expect(result.containerName).toBe("my-plane");
    expect(result.frontendUrl).toBe("http://front.local");
    expect(result.backendUrl).toBe("http://back.local");
    expect(result.frontendPort).toBe(8080);
    expect(result.mcpPort).toBe(9000);
    expect(result.imageTag).toBe("v1.0");
    expect(result.healthTimeoutSeconds).toBe(60);
    expect(result.logDir).toBe("/var/log/plane");
    expect(result.profile).toBe("staging");
  });

  it("returns empty object when no options provided", () => {
    const result = parseCliArgs(["node", "mcp-plane-local"]);

    expect(result.configPath).toBeUndefined();
    expect(result.containerName).toBeUndefined();
    expect(result.frontendUrl).toBeUndefined();
    expect(result.backendUrl).toBeUndefined();
    expect(result.frontendPort).toBeUndefined();
    expect(result.backendPort).toBeUndefined();
    expect(result.mcpPort).toBeUndefined();
    expect(result.imageTag).toBeUndefined();
    expect(result.healthTimeoutSeconds).toBeUndefined();
    expect(result.skipStart).toBeUndefined();
    expect(result.skipHealthCheck).toBeUndefined();
    expect(result.logDir).toBeUndefined();
    expect(result.workspaceSlug).toBeUndefined();
    expect(result.apiKey).toBeUndefined();
    expect(result.profile).toBeUndefined();
  });
});
