#!/usr/bin/env tsx
/**
 * Database Restoration Script
 *
 * Restores a Plane database from a pg_dump backup file.
 * Handles the complex dependency order and schema conflicts.
 *
 * Usage:
 *   npx tsx scripts/restore-db.ts <backup-file>
 *   npx tsx scripts/restore-db.ts .backups/plane-backup-20260107-194336.sql
 *
 * Options:
 *   --container <name>  Container name prefix (default: plane-singleton)
 *   --dry-run           Show what would be done without executing
 *   --force             Skip confirmation prompt
 */

import { exec, execSync } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { promisify } from "node:util";

const execAsync = promisify(exec);

// Tables to restore in dependency order
// Order matters: parent tables before child tables with foreign keys
const RESTORE_ORDER = [
  // Core identity tables (usually auto-restored, but listed for completeness)
  "users",
  "workspaces",

  // Instance configuration
  "instances",
  "instance_admins",
  "instance_configurations",

  // User profiles and accounts
  "profiles",
  "accounts",

  // Workspace membership
  "workspace_members",
  "workspace_member_invites",

  // Project foundation
  "states",
  "labels",
  "projects",
  "project_members",
  "project_member_invites",
  "project_deploy_boards",

  // Cycles and modules (before issues that reference them)
  "cycles",
  "modules",

  // Issues and related
  "issues",
  "issue_assignees",
  "issue_labels",
  "issue_comments",
  "issue_activities",
  "issue_reactions",
  "issue_links",
  "issue_attachments",

  // Cycle/module associations
  "cycle_issues",
  "module_issues",

  // Views and preferences
  "issue_views",
  "workspace_user_properties",
  "project_member_rates",
];

interface RestoreOptions {
  backupFile: string;
  containerName: string;
  dryRun: boolean;
  force: boolean;
}

function parseArgs(): RestoreOptions {
  const args = process.argv.slice(2);
  const options: RestoreOptions = {
    backupFile: "",
    containerName: "plane-singleton",
    dryRun: false,
    force: false,
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--container" && args[i + 1]) {
      options.containerName = args[++i];
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--force") {
      options.force = true;
    } else if (!arg.startsWith("-")) {
      options.backupFile = arg;
    }
  }

  return options;
}

function printUsage(): void {
  console.log(`
Usage: npx tsx scripts/restore-db.ts <backup-file> [options]

Arguments:
  backup-file          Path to pg_dump backup file (.sql)

Options:
  --container <name>   Container name prefix (default: plane-singleton)
  --dry-run            Show what would be done without executing
  --force              Skip confirmation prompt

Examples:
  npx tsx scripts/restore-db.ts .backups/plane-backup-20260107-194336.sql
  npx tsx scripts/restore-db.ts backup.sql --container plane-test --dry-run
`);
}

async function checkDockerRunning(): Promise<boolean> {
  try {
    await execAsync("docker info", { timeout: 10000 });
    return true;
  } catch {
    return false;
  }
}

async function checkContainerRunning(containerName: string): Promise<boolean> {
  try {
    const { stdout } = await execAsync(
      `docker ps --filter "name=${containerName}-db" --format "{{.Names}}"`,
    );
    return stdout.trim().includes(`${containerName}-db`);
  } catch {
    return false;
  }
}

async function psql(
  containerName: string,
  command: string,
  database = "plane",
): Promise<string> {
  const { stdout } = await execAsync(
    `docker exec ${containerName}-db psql -U plane -d ${database} -c "${command.replace(/"/g, '\\"')}"`,
  );
  return stdout;
}

async function psqlFile(
  containerName: string,
  filePath: string,
): Promise<string> {
  const { stdout, stderr } = await execAsync(
    `cat "${filePath}" | docker exec -i ${containerName}-db psql -U plane -d plane 2>&1`,
  );
  return stdout + stderr;
}

function extractTableData(backupFile: string, tableName: string): string {
  const tempFile = path.join(os.tmpdir(), `restore-${tableName}.sql`);

  // Use awk to extract COPY statement for specific table
  try {
    execSync(
      `awk '/^COPY public.${tableName} /,/^\\\\\\.$/' "${backupFile}" > "${tempFile}"`,
      { stdio: "pipe" },
    );

    // Check if file has content (more than just empty lines)
    const content = fs.readFileSync(tempFile, "utf-8").trim();
    if (!content || content === "\\.") {
      fs.unlinkSync(tempFile);
      return "";
    }

    return tempFile;
  } catch {
    return "";
  }
}

async function getTableCount(
  containerName: string,
  tableName: string,
): Promise<number> {
  try {
    const result = await psql(
      containerName,
      `SELECT COUNT(*) FROM ${tableName}`,
    );
    const match = result.match(/(\d+)/);
    return match ? Number.parseInt(match[1], 10) : 0;
  } catch {
    return -1; // Table might not exist
  }
}

async function restoreTable(
  containerName: string,
  backupFile: string,
  tableName: string,
  dryRun: boolean,
): Promise<{ success: boolean; rows: number; error?: string }> {
  const tempFile = extractTableData(backupFile, tableName);

  if (!tempFile) {
    return { success: true, rows: 0 }; // No data for this table
  }

  if (dryRun) {
    const lines = fs.readFileSync(tempFile, "utf-8").split("\n").length - 2; // Subtract COPY header and \. footer
    fs.unlinkSync(tempFile);
    return { success: true, rows: Math.max(0, lines) };
  }

  try {
    const output = await psqlFile(containerName, tempFile);
    fs.unlinkSync(tempFile);

    // Check for COPY success message
    const copyMatch = output.match(/COPY (\d+)/);
    if (copyMatch) {
      return { success: true, rows: Number.parseInt(copyMatch[1], 10) };
    }

    // Check for errors
    if (output.includes("ERROR:")) {
      // Extract first error
      const errorMatch = output.match(/ERROR:[^\n]+/);
      const error = errorMatch ? errorMatch[0] : "Unknown error";

      // Some errors are acceptable (duplicates on retry)
      if (error.includes("duplicate key") || error.includes("already exists")) {
        return { success: true, rows: 0, error: "skipped (already exists)" };
      }

      return { success: false, rows: 0, error };
    }

    return { success: true, rows: 0 };
  } catch (err) {
    fs.unlinkSync(tempFile);
    return {
      success: false,
      rows: 0,
      error: err instanceof Error ? err.message : "Unknown error",
    };
  }
}

async function fixDuplicateInstances(containerName: string): Promise<void> {
  // Check for multiple instance records
  const result = await psql(
    containerName,
    "SELECT id, is_setup_done FROM instances",
  );

  if (result.includes("f") && result.includes("t")) {
    // Has both setup and non-setup instances - remove the non-setup one
    console.log("  Fixing duplicate instance records...");
    await psql(
      containerName,
      "DELETE FROM instances WHERE is_setup_done = false",
    );
  }
}

async function waitForApi(
  baseUrl: string,
  timeoutSeconds: number,
): Promise<boolean> {
  const startTime = Date.now();
  const timeoutMs = timeoutSeconds * 1000;

  while (Date.now() - startTime < timeoutMs) {
    try {
      const response = await fetch(`${baseUrl}/api/v1/users/me/`, {
        headers: { "X-API-Key": "health-check" },
      });

      // Any non-502/503/504 response means API is ready
      if (![502, 503, 504].includes(response.status)) {
        return true;
      }
    } catch {
      // Connection errors expected during startup
    }

    await new Promise((resolve) => setTimeout(resolve, 2000));
    process.stdout.write(".");
  }

  return false;
}

async function main(): Promise<void> {
  const options = parseArgs();

  if (!options.backupFile) {
    printUsage();
    process.exit(1);
  }

  // Validate backup file
  if (!fs.existsSync(options.backupFile)) {
    console.error(`Error: Backup file not found: ${options.backupFile}`);
    process.exit(1);
  }

  const backupPath = path.resolve(options.backupFile);
  const backupSize = (fs.statSync(backupPath).size / 1024 / 1024).toFixed(2);

  console.log("=== Plane Database Restoration ===");
  console.log("");
  console.log(`Backup file: ${backupPath}`);
  console.log(`Backup size: ${backupSize} MB`);
  console.log(`Container: ${options.containerName}`);
  console.log(`Mode: ${options.dryRun ? "DRY RUN" : "LIVE"}`);
  console.log("");

  // Check Docker
  if (!(await checkDockerRunning())) {
    console.error("Error: Docker is not running");
    process.exit(1);
  }

  // Check container
  if (!(await checkContainerRunning(options.containerName))) {
    console.error(
      `Error: Database container ${options.containerName}-db is not running`,
    );
    console.error(
      `Start the stack first: node dist/launcher.js --container-name ${options.containerName}`,
    );
    process.exit(1);
  }

  // Confirmation prompt
  if (!options.force && !options.dryRun) {
    console.log("WARNING: This will modify the database.");
    console.log("Press Ctrl+C to cancel, or Enter to continue...");
    await new Promise<void>((resolve) => {
      process.stdin.setRawMode?.(false);
      process.stdin.resume();
      process.stdin.once("data", () => resolve());
    });
  }

  // Get current counts
  console.log("Current database state:");
  for (const table of ["workspaces", "projects", "issues", "users"]) {
    const count = await getTableCount(options.containerName, table);
    console.log(`  ${table}: ${count >= 0 ? count : "N/A"}`);
  }
  console.log("");

  // Restore tables in order
  console.log("Restoring tables...");
  const results: { table: string; rows: number; status: string }[] = [];

  for (const table of RESTORE_ORDER) {
    process.stdout.write(`  ${table}... `);

    const result = await restoreTable(
      options.containerName,
      backupPath,
      table,
      options.dryRun,
    );

    if (result.rows > 0) {
      console.log(`${result.rows} rows`);
      results.push({ table, rows: result.rows, status: "restored" });
    } else if (result.error) {
      console.log(result.error);
      results.push({ table, rows: 0, status: result.error });
    } else {
      console.log("no data");
      results.push({ table, rows: 0, status: "empty" });
    }

    if (!result.success && !result.error?.includes("skipped")) {
      console.error(`    Failed to restore ${table}: ${result.error}`);
    }
  }

  // Fix instance duplicates
  if (!options.dryRun) {
    await fixDuplicateInstances(options.containerName);
  }

  // Summary
  console.log("");
  console.log("=== Restoration Summary ===");

  const restored = results.filter((r) => r.rows > 0);
  const totalRows = restored.reduce((sum, r) => sum + r.rows, 0);

  console.log(`Tables with data: ${restored.length}`);
  console.log(`Total rows restored: ${totalRows}`);
  console.log("");

  // Final counts
  console.log("Final database state:");
  for (const table of ["workspaces", "projects", "issues", "users"]) {
    const count = await getTableCount(options.containerName, table);
    console.log(`  ${table}: ${count >= 0 ? count : "N/A"}`);
  }

  if (options.dryRun) {
    console.log("");
    console.log("(Dry run - no changes were made)");
  } else {
    console.log("");
    console.log("Restoration complete!");
    console.log("");
    console.log("Note: You may need to restart the Plane container:");
    console.log(
      `  docker compose -f ~/.mcp-plane-local/docker/compose-${options.containerName}.yaml restart plane`,
    );
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
