# MCP Testing Architecture

## Overview

This document explains how MCP (Model Context Protocol) servers are tested
and how we test our launcher's integration with `@makeplane/plane-mcp-server`.

## Architecture

```text
┌─────────────────────────────────────────────────────────┐
│  plane-launcher (this project)                          │
│  ├── Manages Docker/Plane lifecycle                     │
│  └── Spawns @makeplane/plane-mcp-server                 │
└─────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│  @makeplane/plane-mcp-server (36 tools)                 │
│  ├── list_projects, create_issue, get_issue, etc.       │
│  └── Communicates with Plane API via HTTP               │
└─────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────┐
│  Plane Backend (Docker AIO container)                   │
│  ├── REST API at http://localhost:9144/api              │
│  └── PostgreSQL, Redis, etc.                            │
└─────────────────────────────────────────────────────────┘
```

## Testing Layers

### Layer 1: Unit Tests (Current)

Test launcher components in isolation:

- `src/config.test.ts` - Configuration resolution
- `src/docker.test.ts` - Docker lifecycle (mocked)
- `src/mcp.test.ts` - MCP server spawning (mocked)
- `src/launcher.test.ts` - Error handling

### Layer 2: E2E UI Tests (Current)

Test Plane UI functionality with Playwright:

- `e2e/setup.spec.ts` - Instance setup, account creation
- `e2e/smoke.spec.ts` - Login, workspace/project creation, issue creation

### Layer 3: MCP Integration Tests (To Implement)

Test MCP server tools against a running Plane instance.

## How MCP Testing Works

### Key Insight: Mock Clients, Not Real AI Agents

MCP servers are tested using **programmatic mock clients**, not actual AI
agents like Claude or Codex. The official `@modelcontextprotocol/sdk` provides:

- `Client` class - Connect to and interact with MCP servers
- `InMemoryTransport` - In-process communication for fast unit tests
- `StdioClientTransport` - Connect to servers via stdio (for integration tests)

### Testing Approaches

#### 1. InMemoryTransport (Unit Tests)

For testing MCP server logic without subprocess overhead:

```typescript
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
const client = new Client({ name: "test-client", version: "1.0.0" });
await client.connect(clientTransport);

// Call tools
const result = await client.callTool({ name: "list_projects", arguments: {} });
```

#### 2. StdioClientTransport (Integration Tests)

For testing against the actual MCP server process:

```typescript
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const transport = new StdioClientTransport({
  command: "npx",
  args: ["-y", "@makeplane/plane-mcp-server"],
  env: {
    PLANE_API_URL: "http://localhost:9144",
    PLANE_API_KEY: "your-api-key",
    PLANE_WORKSPACE_SLUG: "smoke-test",
  },
});

const client = new Client({ name: "test-client", version: "1.0.0" });
await client.connect(transport);
```

#### 3. MCP Inspector (Manual Testing)

Interactive debugging tool:

```bash
npx @modelcontextprotocol/inspector npx -y @makeplane/plane-mcp-server
```

## Our MCP Testing Strategy

### Prerequisites

1. Plane running (via Docker AIO)
2. Workspace and project created (via E2E setup tests)
3. API key generated for authentication

### Test Flow

```typescript
// 1. Connect to MCP server
const client = await connectToMcpServer({
  apiUrl: "http://localhost:9144",
  apiKey: process.env.PLANE_API_KEY,
  workspaceSlug: "smoke-test",
});

// 2. List available tools
const tools = await client.listTools();
expect(tools).toContainEqual(expect.objectContaining({ name: "list_projects" }));

// 3. Test read operations
const projects = await client.callTool({ name: "list_projects", arguments: {} });
expect(projects.content).toBeDefined();

// 4. Test write operations
const issue = await client.callTool({
  name: "create_issue",
  arguments: {
    project_id: "...",
    title: "MCP Integration Test Issue",
  },
});

// 5. Verify via read
const issues = await client.callTool({
  name: "list_issues",
  arguments: { project_id: "..." },
});
expect(issues).toContainEqual(
  expect.objectContaining({ title: "MCP Integration Test Issue" }),
);
```

### Test Categories

1. **Connection Tests**: Server starts, client connects, tools listed
2. **Read Operations**: list_projects, list_issues, get_issue
3. **Write Operations**: create_issue, update_issue
4. **Error Handling**: Invalid inputs, missing permissions

## Tools and Libraries

| Tool | Purpose | URL |
|------|---------|-----|
| `@modelcontextprotocol/sdk` | Official SDK with Client/Server | [npm](https://www.npmjs.com/package/@modelcontextprotocol/sdk) |
| `@modelcontextprotocol/inspector` | Interactive debugging | [GitHub](https://github.com/modelcontextprotocol/inspector) |
| `mcp-testing-kit` | Testing utilities | [GitHub](https://github.com/thoughtspot/mcp-testing-kit) |

## References

- [MCP Specification](https://modelcontextprotocol.io/specification/2025-06-18)
- [TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [MCP Testing Guide](https://mcpcat.io/guides/writing-unit-tests-mcp-servers/)
- [E2E Testing Example](https://github.com/mkusaka/mcp-server-e2e-testing-example)
