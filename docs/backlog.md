# Backlog

Future enhancements and improvements for plane-launcher. Items are categorized
by priority.

## In Progress

### Epic 6: User Onboarding

**Epic:** [docs/prd/epic-6.user-onboarding.md](prd/epic-6.user-onboarding.md)

Streamlined onboarding for first-time users. Handles workspace creation, API
token generation, and config file setup automatically.

| Story | Title                      | Status | Issue  |
| ----- | -------------------------- | ------ | ------ |
| 6.1   | Playwright onboarding flow | Draft  | DEV-11 |
| 6.2   | Manual credential flags    | Draft  | DEV-9  |
| 6.3   | CLI-only fallback          | Draft  | DEV-8  |

---

## High Priority

### Path-to-Project Mapping

**Context:** The MCP server requires `project_id` (UUID) on every tool call but
maintains no "current project" state. Agents must either be told the project
UUID upfront or query `get_projects` and match by name. This creates friction
for developers working across multiple projects in different directories.

**Enhancement:** Implement automatic project discovery based on current working
directory:

1. **Local mapping file** (`~/.mcp-plane-local/project-paths.toml`):

   ```toml
   [projects]
   "/Users/dev/repos/frontend" = "uuid-for-frontend-project"
   "/Users/dev/repos/backend" = "uuid-for-backend-project"
   "/Users/dev/repos/mobile" = "uuid-for-mobile-project"
   ```

2. **Environment variable injection**: Read `PWD` or `CWD` at startup, look up
   in mapping, and pass `PLANE_PROJECT_ID` to MCP server environment (if
   supported) or expose via a new tool.

3. **CLI commands** for managing mappings:
   - `plane-launcher link <project-id>` - Link current directory to a project
   - `plane-launcher unlink` - Remove current directory mapping
   - `plane-launcher projects` - List all path mappings

4. **Fallback behavior**: If no mapping found, agents use `get_projects` as
   before.

**Open questions:**

- Should mapping support glob patterns for monorepos? (e.g.,
  `/repos/monorepo/*`)
- Should we cache project list locally to enable name-to-UUID resolution?

**Status:** Ready for design

## Medium Priority

### HTTP Transport Support for MCP

**Context:** The `mcp_port` (default 9143) configuration exists but is currently
unused. The MCP server communicates via stdio, which is the standard transport
for local tools.

**Enhancement:** When `@makeplane/plane-mcp-server` adds Streamable HTTP
transport support, update the launcher to:

1. Detect transport mode (stdio vs HTTP) from configuration or server
   capabilities
2. If HTTP mode, start the MCP server with the configured port
3. Update health checks to verify HTTP endpoint availability
4. Document the new transport option

**Reference:** MCP specification supports multiple transports:

- **stdio** (current): Direct process communication, used for local tools
- **Streamable HTTP** (future): HTTP-based transport for remote scenarios

**Status:** Blocked - waiting for upstream MCP server to add HTTP support

---

## Low Priority

### Multi-Workspace Routing

**Context:** The current implementation connects to a single Plane workspace at
a time via `PLANE_WORKSPACE_SLUG`. Users with multiple workspaces must use
profiles to switch.

**Enhancement:** Investigate if the MCP server could support dynamic workspace
routing within a single session, allowing AI agents to work across workspaces
without restarting.

**Status:** Research needed

---

### Container Cleanup on Failed Start

**Context:** If Docker compose starts but health checks never pass, containers
may be left in a partially running state.

**Enhancement:** Add optional cleanup logic:

1. Track containers started by this launcher session
2. On health timeout, offer to stop/remove partial containers
3. Add `--cleanup-on-fail` flag to enable automatic cleanup

**Status:** Nice-to-have

---

## Completed

_Items move here when implemented._

---

## Format

Each backlog item should include:

- **Title**: Brief description
- **Context**: Why this matters
- **Enhancement**: What needs to be done
- **Status**: Current state (Research needed / Blocked / Ready / In Progress)
