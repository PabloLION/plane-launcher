import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { expect, test } from "@playwright/test";
import { formatTimestamp, getMcpConfig, getTestNonce } from "../utils.js";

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
 *
 * IMPORTANT: Config is loaded in beforeAll, not at module level, so that
 * setup tests can create the API token first.
 */

test.describe("MCP Server Integration", () => {
  let client: Client;
  let transport: StdioClientTransport;
  let mcpConfig: ReturnType<typeof getMcpConfig>;

  test.beforeAll(async () => {
    // Load config at test time (after setup tests have run)
    mcpConfig = getMcpConfig();

    console.log("MCP Test Configuration (loaded at test time):");
    console.log(`  PLANE_API_HOST_URL: ${mcpConfig.apiHostUrl}`);
    console.log(
      `  PLANE_API_KEY: ${mcpConfig.apiKey ? `${mcpConfig.apiKey.substring(0, 15)}...` : "NOT SET"}`,
    );
    console.log(`  PLANE_WORKSPACE_SLUG: ${mcpConfig.workspaceSlug}`);
    console.log(`  Has API key: ${mcpConfig.hasApiKey ? "yes" : "no"}`);

    if (!mcpConfig.hasApiKey) {
      console.log("Skipping MCP client setup - no API key available");
      return;
    }

    // Create transport to spawn the MCP server
    transport = new StdioClientTransport({
      command: "npx",
      args: ["-y", "@makeplane/plane-mcp-server"],
      env: {
        ...process.env,
        PLANE_API_HOST_URL: mcpConfig.apiHostUrl,
        PLANE_API_KEY: mcpConfig.apiKey ?? "",
        PLANE_WORKSPACE_SLUG: mcpConfig.workspaceSlug,
      },
      stderr: "pipe", // Capture stderr for debugging
    });

    // Create MCP client
    client = new Client(
      { name: "mcp-test-client", version: "1.0.0" },
      { capabilities: {} },
    );

    // Connect to the server
    await client.connect(transport);
  });

  test.afterAll(async () => {
    if (client) {
      await transport?.close();
    }
  });

  test("should connect and list available tools", async () => {
    test.skip(!client, "No API key available - MCP client not connected");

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
    test.skip(!client, "No API key available - MCP client not connected");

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
    test.skip(!client, "No API key available - MCP client not connected");

    const result = await client.callTool({
      name: "get_projects",
      arguments: {},
    });

    expect(result.content).toBeDefined();

    // Log full response for debugging
    const content = result.content as Array<{ type: string; text?: string }>;
    console.log(
      "MCP get_projects response:",
      content[0]?.text?.substring(0, 500),
    );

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

  test("should create, complete, and verify issue with nonce", async () => {
    test.skip(!client, "No API key available - MCP client not connected");

    // Get nonce for this test run (shared with smoke test)
    const nonce = getTestNonce();
    console.log(`Test nonce: ${nonce}`);

    // First, get a project to create the issue in
    const projectsResult = await client.callTool({
      name: "get_projects",
      arguments: {},
    });

    const projectsContent = projectsResult.content as Array<{
      type: string;
      text?: string;
    }>;
    const responseText = projectsContent[0].text ?? "[]";
    const projectsData = JSON.parse(responseText);

    // Handle both array and object formats
    const projects = Array.isArray(projectsData)
      ? projectsData
      : (projectsData.results ?? []);

    // Skip if no projects exist
    if (projects.length === 0) {
      test.skip(true, "No projects available - skipping issue creation test");
      return;
    }

    const projectId = projects[0].id;

    // Step 1: Create initial issue
    const initialIssueTitle = `MCP Test Issue - ${Date.now()}`;
    console.log(`Step 1: Creating initial issue in project ${projectId}`);
    const createResult = await client.callTool({
      name: "create_issue",
      arguments: {
        project_id: projectId,
        issue_data: {
          name: initialIssueTitle,
          description_html:
            "<p>This issue was created by the MCP integration test.</p>",
        },
      },
    });

    if (createResult.isError) {
      const errorContent = createResult.content as Array<{
        type: string;
        text?: string;
      }>;
      console.error("MCP create_issue error:", errorContent[0]?.text);
    }
    expect(createResult.isError).not.toBe(true);

    const createContent = createResult.content as Array<{
      type: string;
      text?: string;
    }>;
    const createdIssue = JSON.parse(createContent[0].text ?? "{}");
    expect(createdIssue.id).toBeDefined();
    console.log(
      `Created issue: ${createdIssue.sequence_id} - ${createdIssue.name}`,
    );

    // Step 2: Mark issue as done (update state)
    console.log("Step 2: Marking issue as done");
    const statesResult = await client.callTool({
      name: "list_states",
      arguments: { project_id: projectId },
    });

    if (statesResult.isError) {
      const errorContent = statesResult.content as Array<{
        type: string;
        text?: string;
      }>;
      console.error("Failed to get states:", errorContent[0]?.text);
    }
    expect(statesResult.isError).not.toBe(true);

    const statesContent = statesResult.content as Array<{
      type: string;
      text?: string;
    }>;
    const statesData = JSON.parse(statesContent[0].text ?? "[]");
    const states = Array.isArray(statesData)
      ? statesData
      : (statesData.results ?? []);
    console.log(
      "Available states:",
      states.map(
        (s: { name: string; group: string }) => `${s.name} (${s.group})`,
      ),
    );

    // Find a "done" or "completed" state
    const doneState = states.find(
      (s: { name: string; group: string }) =>
        s.group === "completed" || s.name.toLowerCase().includes("done"),
    );
    expect(doneState).toBeDefined();
    console.log(`Found done state: ${doneState.name} (id: ${doneState.id})`);

    // Update the issue to done state
    const updateResult = await client.callTool({
      name: "update_issue",
      arguments: {
        project_id: projectId,
        issue_id: createdIssue.id,
        issue_data: { state: doneState.id },
      },
    });

    if (updateResult.isError) {
      const errorContent = updateResult.content as Array<{
        type: string;
        text?: string;
      }>;
      console.error("Failed to update issue:", errorContent[0]?.text);
    }
    expect(updateResult.isError).not.toBe(true);
    console.log(
      `Issue ${createdIssue.sequence_id} marked as: ${doneState.name}`,
    );

    // Step 3: Get the completion timestamp
    const completionTime = formatTimestamp();
    console.log(`Step 3: Completion timestamp: ${completionTime}`);

    // Step 4: Create final verification issue with nonce and timestamp
    const verificationTitle = `Smoke Test Verification [${nonce}] - ${completionTime}`;
    console.log(`Step 4: Creating verification issue with nonce: ${nonce}`);

    const verifyResult = await client.callTool({
      name: "create_issue",
      arguments: {
        project_id: projectId,
        issue_data: {
          name: verificationTitle,
          description_html: `<p>Smoke test verification issue.</p><p>Nonce: <strong>${nonce}</strong></p><p>Timestamp: ${completionTime}</p>`,
        },
      },
    });

    if (verifyResult.isError) {
      const errorContent = verifyResult.content as Array<{
        type: string;
        text?: string;
      }>;
      console.error(
        "MCP create verification issue error:",
        errorContent[0]?.text,
      );
    }
    expect(verifyResult.isError).not.toBe(true);

    const verifyContent = verifyResult.content as Array<{
      type: string;
      text?: string;
    }>;
    const verificationIssue = JSON.parse(verifyContent[0].text ?? "{}");
    expect(verificationIssue.id).toBeDefined();
    expect(verificationIssue.name).toContain(nonce);

    console.log(
      `Created verification issue: ${verificationIssue.sequence_id} - ${verificationIssue.name}`,
    );

    // Step 5: Verify we can retrieve the issue and it contains the nonce
    if (
      verificationIssue.project__identifier &&
      verificationIssue.sequence_id
    ) {
      const getResult = await client.callTool({
        name: "get_issue_using_readable_identifier",
        arguments: {
          project_identifier: verificationIssue.project__identifier,
          issue_identifier: String(verificationIssue.sequence_id),
        },
      });

      expect(getResult.isError).not.toBe(true);

      const getContent = getResult.content as Array<{
        type: string;
        text?: string;
      }>;
      const retrievedIssue = JSON.parse(getContent[0].text ?? "{}");

      expect(retrievedIssue.name).toContain(nonce);
      console.log(
        `Verified issue ${verificationIssue.project__identifier}-${verificationIssue.sequence_id} contains nonce: ${nonce}`,
      );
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
