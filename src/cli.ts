import { Command } from "commander";

import pkg from "../package.json" with { type: "json" };

import type { LauncherConfig } from "./types.js";

type CliPartialConfig = Partial<LauncherConfig> & { configPath?: string };

export interface ParsedArgs {
  command: "run" | "setup" | "link";
  config: CliPartialConfig;
}

export function parseCliArgs(argv = process.argv): ParsedArgs {
  // Check for subcommands before Commander parses (to avoid subcommand issues)
  const isSetup = argv.includes("setup");
  const isLink = argv.includes("link");
  const filteredArgv = argv.filter((arg) => arg !== "setup" && arg !== "link");

  const program = new Command();

  program
    .name("mcp-plane-local")
    .description(pkg.description)
    .version(pkg.version)
    .exitOverride() // Throw instead of calling process.exit
    .option("-c, --config <path>", "Path to config TOML file")
    .option("--container-name <name>", "Docker container name")
    .option("--frontend-url <url>", "Plane frontend URL")
    .option("--backend-url <url>", "Plane backend URL")
    .option("--frontend-port <number>", "Host port for Plane UI", Number)
    .option("--backend-port <number>", "Host port for Plane API", Number)
    .option("--mcp-port <number>", "Host port for MCP server", Number)
    .option("--image-tag <tag>", "Plane image tag")
    .option(
      "--health-timeout <seconds>",
      "Seconds to wait for Plane health",
      Number,
    )
    .option("--skip-start", "Do not auto-start Plane when health check fails")
    .option("--skip-health-check", "Skip health checks and auto-start logic")
    .option("--log-dir <path>", "Directory for structured error logs")
    .option("--workspace-slug <slug>", "Plane workspace slug")
    .option("--api-key <key>", "Plane API key")
    .option("-p, --profile <name>", "Select a named profile from config")
    .option("--headed", "Show browser window during onboarding")
    .argument("[command]", "Command to run (setup or default: run)");

  program.parse(filteredArgv);
  const opts = program.opts();

  const result: CliPartialConfig = {};
  if (opts.config) result.configPath = opts.config;
  if (opts.containerName) result.containerName = opts.containerName;
  if (opts.frontendUrl) result.frontendUrl = opts.frontendUrl;
  if (opts.backendUrl) result.backendUrl = opts.backendUrl;
  if (opts.frontendPort !== undefined) result.frontendPort = opts.frontendPort;
  if (opts.backendPort !== undefined) result.backendPort = opts.backendPort;
  if (opts.mcpPort !== undefined) result.mcpPort = opts.mcpPort;
  if (opts.imageTag) result.imageTag = opts.imageTag;
  if (opts.healthTimeout !== undefined)
    result.healthTimeoutSeconds = opts.healthTimeout;
  if (opts.skipStart !== undefined) result.skipStart = Boolean(opts.skipStart);
  if (opts.skipHealthCheck !== undefined)
    result.skipHealthCheck = Boolean(opts.skipHealthCheck);
  if (opts.logDir) result.logDir = opts.logDir;
  if (opts.workspaceSlug) result.workspaceSlug = opts.workspaceSlug;
  if (opts.apiKey) result.apiKey = opts.apiKey;
  if (opts.profile) result.profile = opts.profile;
  if (opts.headed !== undefined) result.headed = Boolean(opts.headed);

  const command = isSetup ? "setup" : isLink ? "link" : "run";
  return { command, config: result };
}
