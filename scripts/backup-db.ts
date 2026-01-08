#!/usr/bin/env tsx
/**
 * Database Backup Script
 *
 * Creates a pg_dump backup of the Plane database.
 *
 * Usage:
 *   npx tsx scripts/backup-db.ts
 *   npx tsx scripts/backup-db.ts --output my-backup.sql
 *   npx tsx scripts/backup-db.ts --container plane-test
 *
 * Options:
 *   --output <file>     Output file path (default: .backups/plane-backup-{timestamp}.sql)
 *   --container <name>  Container name prefix (default: plane-singleton)
 */

import { exec } from "node:child_process";
import * as fs from "node:fs";
import * as path from "node:path";
import { promisify } from "node:util";

const execAsync = promisify(exec);

interface BackupOptions {
  outputFile: string;
  containerName: string;
}

function parseArgs(): BackupOptions {
  const args = process.argv.slice(2);
  const options: BackupOptions = {
    outputFile: "",
    containerName: "plane-singleton",
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === "--output" && args[i + 1]) {
      options.outputFile = args[++i];
    } else if (arg === "--container" && args[i + 1]) {
      options.containerName = args[++i];
    }
  }

  // Default output file with timestamp
  if (!options.outputFile) {
    const timestamp = new Date()
      .toISOString()
      .replace(/[:-]/g, "")
      .replace("T", "-")
      .slice(0, 15);
    options.outputFile = `.backups/plane-backup-${timestamp}.sql`;
  }

  return options;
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

async function getTableCounts(
  containerName: string,
): Promise<Record<string, number>> {
  const tables = ["workspaces", "projects", "issues", "users", "states"];
  const counts: Record<string, number> = {};

  for (const table of tables) {
    try {
      const { stdout } = await execAsync(
        `docker exec ${containerName}-db psql -U plane -d plane -t -c "SELECT COUNT(*) FROM ${table}"`,
      );
      counts[table] = Number.parseInt(stdout.trim(), 10) || 0;
    } catch {
      counts[table] = -1;
    }
  }

  return counts;
}

async function main(): Promise<void> {
  const options = parseArgs();

  console.log("=== Plane Database Backup ===");
  console.log("");
  console.log(`Container: ${options.containerName}`);
  console.log(`Output: ${options.outputFile}`);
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
    process.exit(1);
  }

  // Show current database state
  console.log("Current database state:");
  const counts = await getTableCounts(options.containerName);
  for (const [table, count] of Object.entries(counts)) {
    console.log(`  ${table}: ${count >= 0 ? count : "N/A"}`);
  }
  console.log("");

  // Ensure output directory exists
  const outputDir = path.dirname(options.outputFile);
  if (outputDir && !fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
    console.log(`Created directory: ${outputDir}`);
  }

  // Create backup
  console.log("Creating backup...");
  const outputPath = path.resolve(options.outputFile);

  try {
    await execAsync(
      `docker exec ${options.containerName}-db pg_dump -U plane -d plane > "${outputPath}"`,
      { maxBuffer: 100 * 1024 * 1024 }, // 100MB buffer
    );

    const stats = fs.statSync(outputPath);
    const sizeMB = (stats.size / 1024 / 1024).toFixed(2);

    console.log("");
    console.log("=== Backup Complete ===");
    console.log(`File: ${outputPath}`);
    console.log(`Size: ${sizeMB} MB`);
    console.log("");
    console.log("To restore this backup:");
    console.log(`  npx tsx scripts/restore-db.ts ${options.outputFile}`);
  } catch (err) {
    console.error("Backup failed:", err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
