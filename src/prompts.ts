/**
 * Simple interactive prompts for CLI.
 * Uses Node.js readline for terminal input.
 *
 * IMPORTANT: The readline interface is lazily initialized to avoid
 * consuming stdin when running in MCP server mode (stdio passthrough).
 */

import { type Interface, createInterface } from "node:readline";

import { info } from "./logger.js";

let rl: Interface | null = null;

/**
 * Get or create the readline interface.
 * Lazily initialized to avoid consuming stdin in MCP mode.
 */
function getReadline(): Interface {
  if (!rl) {
    rl = createInterface({
      input: process.stdin,
      output: process.stdout,
    });
  }
  return rl;
}

function question(prompt: string): Promise<string> {
  return new Promise((resolve) => {
    getReadline().question(prompt, (answer) => {
      resolve(answer.trim());
    });
  });
}

export interface SelectOption<T> {
  label: string;
  value: T;
}

/**
 * Prompt user to select from a list of options.
 * @returns Selected option value, or null if cancelled
 */
export async function selectPrompt<T>(
  message: string,
  options: SelectOption<T>[],
): Promise<T | null> {
  if (options.length === 0) {
    return null;
  }

  info(`\n${message}`);
  options.forEach((opt, i) => {
    info(`  ${i + 1}. ${opt.label}`);
  });
  info("  0. Skip (no default)");

  const answer = await question("\nEnter number: ");
  const index = Number.parseInt(answer, 10);

  if (Number.isNaN(index) || index < 0 || index > options.length) {
    info("Invalid selection, skipping.");
    return null;
  }

  if (index === 0) {
    return null;
  }

  return options[index - 1].value;
}

/**
 * Prompt user to confirm an action.
 * @returns true if user confirms, false otherwise
 */
export async function confirmPrompt(message: string): Promise<boolean> {
  const answer = await question(`${message} (y/N): `);
  return answer.toLowerCase() === "y" || answer.toLowerCase() === "yes";
}

/**
 * Close the readline interface.
 * Call this when done with prompts.
 */
export function closePrompts(): void {
  if (rl) {
    rl.close();
    rl = null;
  }
}
