# Backlog

Future enhancements and improvements for plane-launcher. Items are categorized
by priority.

## In Progress

### Epic 6: User Onboarding

**Epic:** [docs/prd/epic-6.user-onboarding.md](prd/epic-6.user-onboarding.md)

Streamlined onboarding for first-time users. Handles workspace creation, API
token generation, and config file setup automatically.

| Story | Title                         | Status | Issue  |
| ----- | ----------------------------- | ------ | ------ |
| 6.1   | Smart Prerequisites Detection | Draft  | -      |
| 6.2   | Playwright Browser Onboarding | Draft  | DEV-11 |
| 6.3   | Config File Generation        | Draft  | -      |
| 6.4   | Manual Credential CLI Flags   | Draft  | DEV-9  |

---

## High Priority

### Workspace Migration on Folder Move

**Context:** Workspace slug is generated from folder name + 4-char path hash
(e.g., `myapp-f8a2`). If user moves the project folder, the hash changes and the
workspace mapping breaks.

**Enhancement:** Detect folder path changes and offer migration:

1. Store original folder path in config alongside workspace slug.
2. On startup, compare current path hash with stored path.
3. If mismatch detected, prompt user:
   - Option A: Update workspace slug to new hash (creates new workspace)
   - Option B: Keep existing workspace (update stored path)
   - Option C: Migrate issues from old workspace to new (if both exist)
4. Add `plane-launcher migrate` command for manual migration.

**Status:** Ready for design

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

### CLI-Only Onboarding Fallback (DEV-8)

**Context:** Story 6.3 was planned for headless environments where browser
automation isn't possible.

**Enhancement:** Interactive CLI prompts to guide users through manual setup
when no browser is available.

**Status:** Blocked - requires API for workspace/token creation which Plane
doesn't provide. Browser automation is mandatory for initial setup.

---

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
