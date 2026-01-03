import { spawn } from "node:child_process";
import { once } from "node:events";

import { error, info } from "./logger.js";

export interface McpLaunchOptions {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
}

export async function launchMcpServer(
  options: McpLaunchOptions,
): Promise<void> {
  const command = options.command ?? "npx";
  const args = options.args ?? ["-y", "@makeplane/plane-mcp-server"];
  const child = spawn(command, args, {
    stdio: "inherit",
    env: {
      ...process.env,
      ...options.env,
    },
  });

  const forward = (signal: NodeJS.Signals) => {
    if (!child.killed) {
      child.kill(signal);
    }
  };

  process.on("SIGINT", forward);
  process.on("SIGTERM", forward);

  try {
    await Promise.race([
      once(child, "error").then(([err]) => {
        throw err;
      }),
      once(child, "exit").then(([code, signal]) => {
        if (code === 0) {
          info("MCP server exited cleanly.");
          return;
        }
        throw new Error(
          `MCP server exited with code ${code ?? "null"} signal ${signal ?? "none"}`,
        );
      }),
    ]);
  } finally {
    process.off("SIGINT", forward);
    process.off("SIGTERM", forward);
  }
}
