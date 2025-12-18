import * as fs from "node:fs";
import * as path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { expect, test } from "@playwright/test";

/**
 * MCP Integration Tests
 *
 * These tests verify that the MCP server can connect to a running Plane instance
 * and execute tools correctly.
 *
 * Prerequisites:
 * - Plane must be running (via Docker AIO)
 * - API key must be available (either via env var or .env.test.local file)
 * - Workspace must exist (created by setup tests)
 *
 * The tests use the official MCP SDK to connect to @makeplane/plane-mcp-server
 * as a mock client, NOT an actual AI agent.
 */

/**
 * Load environment variables from .env.test.local file if it exists.
 * This file is created by the setup tests with the API key.
 */
function loadEnvFile(): Record<string, string> {
  const envFile = path.join(process.cwd(), ".env.test.local");
  const env: Record<string, string> = {};

  if (fs.existsSync(envFile)) {
    const content = fs.readFileSync(envFile, "utf-8");
    for (const line of content.split("\n")) {
      // Skip comments and empty lines
      if (line.startsWith("#") || !line.trim()) continue;
      const [key, ...valueParts] = line.split("=");
      if (key && valueParts.length > 0) {
        env[key.trim()] = valueParts.join("=").trim();
      }
    }
  }

  return env;
}

const envFromFile = loadEnvFile();

// MCP server uses PLANE_API_HOST_URL (not PLANE_API_URL)
const PLANE_API_HOST_URL =
  process.env.PLANE_API_HOST_URL ?? envFromFile.PLANE_API_HOST_URL ?? "http://localhost:9144";
const PLANE_API_KEY = process.env.PLANE_API_KEY ?? envFromFile.PLANE_API_KEY;
const PLANE_WORKSPACE_SLUG =
  process.env.PLANE_WORKSPACE_SLUG ?? envFromFile.PLANE_WORKSPACE_SLUG ?? "smoke-test";

// Log configuration for debugging
console.log("MCP Test Configuration:");
console.log(`  PLANE_API_HOST_URL: ${PLANE_API_HOST_URL}`);
console.log(
  `  PLANE_API_KEY: ${PLANE_API_KEY ? `${PLANE_API_KEY.substring(0, 15)}...` : "NOT SET"}`,
);
console.log(`  PLANE_WORKSPACE_SLUG: ${PLANE_WORKSPACE_SLUG}`);
console.log(`  Loaded from file: ${Object.keys(envFromFile).length > 0 ? "yes" : "no"}`);

// Skip all MCP tests if no API key is configured
const skipMcpTests = !PLANE_API_KEY;

test.describe("MCP Server Integration", () => {
  test.skip(skipMcpTests, "PLANE_API_KEY not set - skipping MCP tests");

  let client: Client;
  let transport: StdioClientTransport;

  test.beforeAll(async () => {
    if (skipMcpTests) return;

    // Create transport to spawn the MCP server
    transport = new StdioClientTransport({
      command: "npx",
      args: ["-y", "@makeplane/plane-mcp-server"],
      env: {
        ...process.env,
        PLANE_API_HOST_URL,
        PLANE_API_KEY: PLANE_API_KEY ?? "",
        PLANE_WORKSPACE_SLUG,
      },
      stderr: "pipe", // Capture stderr for debugging
    });

    // Create MCP client
    client = new Client({ name: "mcp-test-client", version: "1.0.0" }, { capabilities: {} });

    // Connect to the server
    await client.connect(transport);
  });

  test.afterAll(async () => {
    if (client) {
      await transport?.close();
    }
  });

  test("should connect and list available tools", async () => {
    const result = await client.listTools();

    expect(result.tools).toBeDefined();
    expect(result.tools.length).toBeGreaterThan(0);

    // Verify some expected tools exist
    const toolNames = result.tools.map((t) => t.name);
    expect(toolNames).toContain("get_user");
    expect(toolNames).toContain("get_projects");
    expect(toolNames).toContain("create_issue");

    console.log(`Found ${result.tools.length} MCP tools`);
  });

  test("should get current user info", async () => {
    const result = await client.callTool({
      name: "get_user",
      arguments: {},
    });

    expect(result.content).toBeDefined();

    // Log error details if present
    if (result.isError) {
      const content = result.content as Array<{ type: string; text?: string }>;
      console.error("MCP tool error:", content[0]?.text);
    }

    expect(result.isError).not.toBe(true);

    // Parse the result - MCP returns content array with text
    const content = result.content as Array<{ type: string; text?: string }>;
    expect(content.length).toBeGreaterThan(0);
    expect(content[0].type).toBe("text");

    console.log("User info retrieved successfully");
  });

  test("should list projects", async () => {
    const result = await client.callTool({
      name: "get_projects",
      arguments: {},
    });

    expect(result.content).toBeDefined();

    // Log full response for debugging
    const content = result.content as Array<{ type: string; text?: string }>;
    console.log("MCP get_projects response:", content[0]?.text?.substring(0, 500));

    if (result.isError) {
      console.error("MCP tool error:", content[0]?.text);
    }

    expect(result.isError).not.toBe(true);
    expect(content.length).toBeGreaterThan(0);

    // Parse the JSON response - handle both array and object formats
    const responseText = content[0].text ?? "[]";
    const projectsData = JSON.parse(responseText);
    const projectCount = Array.isArray(projectsData)
      ? projectsData.length
      : (projectsData.results?.length ?? 0);
    console.log(`Found ${projectCount} projects`);
  });

  test("should create and retrieve an issue", async () => {
    // First, get a project to create the issue in
    const projectsResult = await client.callTool({
      name: "get_projects",
      arguments: {},
    });

    const projectsContent = projectsResult.content as Array<{ type: string; text?: string }>;
    const responseText = projectsContent[0].text ?? "[]";
    const projectsData = JSON.parse(responseText);

    // Handle both array and object formats
    const projects = Array.isArray(projectsData) ? projectsData : (projectsData.results ?? []);

    // Skip if no projects exist
    if (projects.length === 0) {
      test.skip(true, "No projects available - skipping issue creation test");
      return;
    }

    const projectId = projects[0].id;
    const testIssueTitle = `MCP Integration Test - ${Date.now()}`;

    // Create an issue - MCP expects issue_data wrapper
    console.log(`Creating issue in project ${projectId}`);
    const createResult = await client.callTool({
      name: "create_issue",
      arguments: {
        project_id: projectId,
        issue_data: {
          name: testIssueTitle,
          description_html: "<p>This issue was created by the MCP integration test.</p>",
        },
      },
    });

    // Log error details if present
    if (createResult.isError) {
      const errorContent = createResult.content as Array<{ type: string; text?: string }>;
      console.error("MCP create_issue error:", errorContent[0]?.text);
    }

    expect(createResult.isError).not.toBe(true);

    const createContent = createResult.content as Array<{ type: string; text?: string }>;
    const createdIssue = JSON.parse(createContent[0].text ?? "{}");

    expect(createdIssue.id).toBeDefined();
    expect(createdIssue.name).toBe(testIssueTitle);

    console.log(`Created issue: ${createdIssue.sequence_id} - ${createdIssue.name}`);

    // Verify we can retrieve the issue by readable identifier
    if (createdIssue.project__identifier && createdIssue.sequence_id) {
      const getResult = await client.callTool({
        name: "get_issue_using_readable_identifier",
        arguments: {
          project_identifier: createdIssue.project__identifier,
          issue_identifier: String(createdIssue.sequence_id),
        },
      });

      expect(getResult.isError).not.toBe(true);

      const getContent = getResult.content as Array<{ type: string; text?: string }>;
      const retrievedIssue = JSON.parse(getContent[0].text ?? "{}");

      expect(retrievedIssue.name).toBe(testIssueTitle);
      console.log("Issue retrieved successfully via readable identifier");
    }
  });
});

test.describe("MCP Server Health", () => {
  test("should verify MCP server can be spawned", async () => {
    // This test just verifies the server starts - doesn't need API key
    const transport = new StdioClientTransport({
      command: "npx",
      args: ["-y", "@makeplane/plane-mcp-server"],
      env: {
        ...process.env,
        // Use dummy values - server should still initialize
        PLANE_API_URL: "http://localhost:9144",
        PLANE_API_KEY: "test-key",
        PLANE_WORKSPACE_SLUG: "test",
      },
      stderr: "pipe",
    });

    const client = new Client(
      { name: "health-check-client", version: "1.0.0" },
      { capabilities: {} },
    );

    try {
      // Just verify we can connect and list tools
      await client.connect(transport);

      const result = await client.listTools();
      expect(result.tools.length).toBeGreaterThan(0);

      console.log("MCP server spawned and responded successfully");
    } finally {
      await transport.close();
    }
  });
});
