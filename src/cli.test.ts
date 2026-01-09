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
    expect(result.command).toBe("run");
    expect(result.config.backendPort).toBe(7777);
    expect(result.config.skipStart).toBe(true);
    expect(result.config.skipHealthCheck).toBe(true);
    expect(result.config.configPath).toBe("/tmp/custom.toml");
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

    expect(result.config.workspaceSlug).toBe("demo");
    expect(result.config.apiKey).toBe("secret");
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

    expect(result.config.containerName).toBe("my-plane");
    expect(result.config.frontendUrl).toBe("http://front.local");
    expect(result.config.backendUrl).toBe("http://back.local");
    expect(result.config.frontendPort).toBe(8080);
    expect(result.config.mcpPort).toBe(9000);
    expect(result.config.imageTag).toBe("v1.0");
    expect(result.config.healthTimeoutSeconds).toBe(60);
    expect(result.config.logDir).toBe("/var/log/plane");
    expect(result.config.profile).toBe("staging");
  });

  it("returns empty config when no options provided", () => {
    const result = parseCliArgs(["node", "mcp-plane-local"]);

    expect(result.command).toBe("run");
    expect(result.config.configPath).toBeUndefined();
    expect(result.config.containerName).toBeUndefined();
    expect(result.config.frontendUrl).toBeUndefined();
    expect(result.config.backendUrl).toBeUndefined();
    expect(result.config.frontendPort).toBeUndefined();
    expect(result.config.backendPort).toBeUndefined();
    expect(result.config.mcpPort).toBeUndefined();
    expect(result.config.imageTag).toBeUndefined();
    expect(result.config.healthTimeoutSeconds).toBeUndefined();
    expect(result.config.skipStart).toBeUndefined();
    expect(result.config.skipHealthCheck).toBeUndefined();
    expect(result.config.logDir).toBeUndefined();
    expect(result.config.workspaceSlug).toBeUndefined();
    expect(result.config.apiKey).toBeUndefined();
    expect(result.config.profile).toBeUndefined();
  });

  it("parses setup command", () => {
    const result = parseCliArgs(["node", "mcp-plane-local", "setup"]);

    expect(result.command).toBe("setup");
  });

  it("parses link command", () => {
    const result = parseCliArgs([
      "node",
      "mcp-plane-local",
      "link",
      "--api-key",
      "token123",
      "--workspace-slug",
      "my-workspace",
    ]);

    expect(result.command).toBe("link");
    expect(result.config.apiKey).toBe("token123");
    expect(result.config.workspaceSlug).toBe("my-workspace");
  });

  it("parses --headed flag", () => {
    const result = parseCliArgs([
      "node",
      "mcp-plane-local",
      "setup",
      "--headed",
    ]);

    expect(result.command).toBe("setup");
    expect(result.config.headed).toBe(true);
  });

  it("defaults to run command", () => {
    const result = parseCliArgs(["node", "mcp-plane-local"]);

    expect(result.command).toBe("run");
  });
});
