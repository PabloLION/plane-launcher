# MCP Testing Architecture

## Overview

This document explains how MCP (Model Context Protocol) servers are tested and
how we test our launcher's integration with `@makeplane/plane-mcp-server`.

## Architecture

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│  plane-launcher (this project)                                              │
│  ├── Manages Docker/Plane lifecycle                                         │
│  └── Spawns @makeplane/plane-mcp-server                                     │
└─────────────────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  @makeplane/plane-mcp-server (47 tools)                                     │
│  ├── list_projects, create_issue, get_issue, update_issue, etc.             │
│  └── Communicates with Plane API via HTTP                                   │
└─────────────────────────────────────────────────────────────────────────────┘
                           │
                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│  Plane Backend (Docker AIO container)                                       │
│  ├── REST API at http://localhost:9144/api                                  │
│  └── PostgreSQL, Redis, etc.                                                │
└─────────────────────────────────────────────────────────────────────────────┘
```

## Test Categories vs Test Qualifiers

**Test Categories** describe HOW tests run:

| Category    | Browser | Speed      | Isolation                           |
| ----------- | ------- | ---------- | ----------------------------------- |
| Unit        | No      | Fast (ms)  | Full isolation, mocked dependencies |
| Integration | No      | Medium (s) | Real API, no browser                |
| E2E         | Yes     | Slow (min) | Full system, real browser           |

**Test Qualifiers** describe the PURPOSE:

- **Smoke test**: Quick sanity check ("does it catch fire?")
- **Regression test**: Catch regressions from changes
- **Acceptance test**: Verify requirements are met

A "smoke test" can be integration or E2E - it describes purpose, not method.

## Folder Structure

```text
scripts/
└── setup-test-env.ts         # Shared setup script (uses Playwright)

tests/
├── integration/              # API-only tests (no browser)
│   └── mcp.spec.ts           # MCP integration tests
├── e2e/                      # Browser-based tests
│   └── verify.spec.ts        # Visual verification
├── smoke-test.ts             # Smoke test orchestrator (entry point)
└── utils.ts                  # Shared utilities
```

### Why This Structure?

1. **Setup is NOT a test category** - it's a prerequisite script
2. **Integration tests** are API-only, no browser in the tests themselves
3. **E2E tests** use Playwright browser for visual verification
4. **Smoke test** is an orchestrator that runs setup + integration + e2e

### Setup Script Rationale

Plane's initial setup requires browser interaction (no API available for):

- First admin account creation (god-mode)
- First workspace creation
- API token generation

We have a shared setup script that both integration and E2E tests use:

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│   SETUP SCRIPT (standalone, shared)                                         │
│   scripts/setup-test-env.ts                                                 │
│   ┌───────────────────────────────────────────────────────────────────┐    │
│   │  • Uses Playwright to set up instance via browser                  │    │
│   │  • Creates workspace, API token                                    │    │
│   │  • Saves to .env.test.local                                        │    │
│   │  • Idempotent (skips if already done)                              │    │
│   └───────────────────────────────────────────────────────────────────┘    │
│                          │                                                  │
│            ┌─────────────┴─────────────┐                                   │
│            ▼                           ▼                                    │
│   ┌─────────────────────┐    ┌─────────────────────┐                       │
│   │  INTEGRATION TESTS  │    │      E2E TESTS      │                       │
│   │  tests/integration/ │    │     tests/e2e/      │                       │
│   ├─────────────────────┤    ├─────────────────────┤                       │
│   │  • MCP API tests    │    │  • Visual verify    │                       │
│   │  • No browser       │    │  • Full user flows  │                       │
│   │  • Fast             │    │  • Slow             │                       │
│   │  • Reads .env       │    │  • Uses browser     │                       │
│   └─────────────────────┘    └─────────────────────┘                       │
└─────────────────────────────────────────────────────────────────────────────┘
```

This avoids the anti-pattern of "integration tests depending on E2E tests".

## Testing Layers

### Layer 1: Unit Tests

Test launcher components in isolation:

- `src/config.test.ts` - Configuration resolution
- `src/docker.test.ts` - Docker lifecycle (mocked)
- `src/mcp.test.ts` - MCP server spawning (mocked)
- `src/launcher.test.ts` - Error handling

### Layer 2: Integration Tests

Test MCP server tools against a running Plane instance (no browser):

- `tests/integration/mcp.spec.ts` - MCP API tests

Prerequisites:

- Plane running (via Docker AIO)
- `.env.test.local` with API key (created by setup script)

### Layer 3: E2E Tests

Test visual verification in browser:

- `tests/e2e/verify.spec.ts` - Verify MCP-created issues in UI

## npm Scripts

```json
{
  "setup:test-env": "tsx scripts/setup-test-env.ts --timestamp",
  "setup:test-env:headed": "tsx scripts/setup-test-env.ts --timestamp --headed",
  "setup:test-env:reuse": "tsx scripts/setup-test-env.ts",
  "setup:test-env:reuse:headed": "tsx scripts/setup-test-env.ts --headed",
  "test:integration": "playwright test tests/integration/",
  "test:e2e": "playwright test tests/e2e/",
  "smoke": "FRESH_DB=true tsx tests/smoke-test.ts"
}
```

## How MCP Testing Works

### Key Insight: Mock Clients, Not Real AI Agents

MCP servers are tested using **programmatic mock clients**, not actual AI agents
like Claude or Codex. The official `@modelcontextprotocol/sdk` provides:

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
    PLANE_API_HOST_URL: "http://localhost:9144",
    PLANE_API_KEY: "your-api-key",
    PLANE_WORKSPACE_SLUG: "plane-launcher-test",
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

## Test Flow Example

```typescript
// 1. Connect to MCP server
const client = await connectToMcpServer({
  apiUrl: "http://localhost:9144",
  apiKey: process.env.PLANE_API_KEY,
  workspaceSlug: "plane-launcher-test",
});

// 2. List available tools
const tools = await client.listTools();
expect(tools).toContainEqual(
  expect.objectContaining({ name: "list_projects" }),
);

// 3. Test read operations
const projects = await client.callTool({ name: "get_projects", arguments: {} });
expect(projects.content).toBeDefined();

// 4. Test write operations (create and complete)
const issue = await client.callTool({
  name: "create_issue",
  arguments: {
    project_id: "...",
    issue_data: { name: "MCP Integration Test Issue" },
  },
});

// 5. Mark as done
const states = await client.callTool({
  name: "list_states",
  arguments: { project_id: "..." },
});
const doneState = states.find((s) => s.group === "completed");
await client.callTool({
  name: "update_issue",
  arguments: {
    project_id: "...",
    issue_id: issue.id,
    issue_data: { state: doneState.id },
  },
});

// 6. Create verification issue with nonce
const verificationIssue = await client.callTool({
  name: "create_issue",
  arguments: {
    project_id: "...",
    issue_data: { name: `Smoke Test Verification [${nonce}]` },
  },
});
```

## Development Workspaces

The project uses two separate Plane workspaces:

| Workspace           | Slug                  | Purpose               |
| ------------------- | --------------------- | --------------------- |
| Plane Launcher      | `plane-launcher`      | Project management    |
| Plane Launcher Test | `plane-launcher-test` | Automated smoke tests |

### Configuration Files

- **`.mcp.json`** - MCP server config for project management (uses
  `plane-launcher` workspace)
- **`.env.test.local`** - Test credentials, auto-generated (uses
  `plane-launcher-test` workspace)

### Setup Script

The setup script (`scripts/setup-test-env.ts`) creates the test workspace and
API token:

```bash
# Create fresh timestamped workspace (default)
npm run setup:test-env

# Reuse existing workspace (faster for iteration)
npm run setup:test-env:reuse
```

This generates `.env.test.local` with credentials. By default, each run creates
a new timestamped workspace. Use `:reuse` to skip workspace creation during
iterative development.

## Environment Setup for Integration Tests

Integration tests depend on environment configuration. This is standard
practice:

- `.env.test.local` - Local test credentials (created by setup script)
- CI secrets - Injected as environment variables in CI/CD

Sources:

- [Microsoft - Integration Tests in ASP.NET Core](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)
- [Spring Framework - Integration Testing](https://docs.spring.io/spring-framework/docs/4.2.x/spring-framework-reference/html/integration-testing.html)
- [HyperTest - Integration Testing Best Practices 2024](https://www.hypertest.co/integration-testing/integration-testing-best-practices)

## Tools and Libraries

| Tool                              | Purpose                         | URL                                                            |
| --------------------------------- | ------------------------------- | -------------------------------------------------------------- |
| `@modelcontextprotocol/sdk`       | Official SDK with Client/Server | [npm](https://www.npmjs.com/package/@modelcontextprotocol/sdk) |
| `@modelcontextprotocol/inspector` | Interactive debugging           | [GitHub](https://github.com/modelcontextprotocol/inspector)    |
| `@playwright/test`                | E2E browser testing             | [Playwright](https://playwright.dev/)                          |

## References

- [MCP Specification](https://modelcontextprotocol.io/specification/2025-06-18)
- [TypeScript SDK](https://github.com/modelcontextprotocol/typescript-sdk)
- [Pytest Best Practices - Organizing Tests](https://pytest-with-eric.com/pytest-best-practices/pytest-organize-tests/)
- [Medium - E2E Tests Project Structure](https://medium.com/jagaad/e2e-tests-project-structure-organizing-c1b688e852a5)
