# Backlog

Future enhancements and improvements for plane-launcher. Items are categorized
by priority.

## In Progress

### Path-to-Project Mapping

**Context:** The MCP server requires `project_id` (UUID) on every tool call but
maintains no "current project" state. Agents must either be told the project
UUID upfront or query `get_projects` and match by name. This creates friction
for developers working across multiple projects in different directories.

**Enhancement:** Implement automatic project discovery based on current working
directory:

1. **Refactor:** Rename `src/onboarding.ts` → extract `generateWorkspaceSlug` to
   `src/slug.ts` (file is incorrectly named for its path-hashing purpose).

2. **Local mapping file** (`~/.mcp-plane-local/project-paths.toml`):

   ```toml
   [projects]
   "/Users/dev/repos/frontend" = "uuid-for-frontend-project"
   "/Users/dev/repos/backend" = "uuid-for-backend-project"
   "/Users/dev/repos/mobile" = "uuid-for-mobile-project"
   ```

3. **Environment variable injection**: Read `PWD` or `CWD` at startup, look up
   in mapping, and pass `PLANE_PROJECT_ID` to MCP server environment (if
   supported) or expose via a new tool.

4. **CLI commands** for managing mappings:
   - `plane-launcher link <project-id>` - Link current directory to a project
   - `plane-launcher unlink` - Remove current directory mapping
   - `plane-launcher projects` - List all path mappings

5. **Fallback behavior**: If no mapping found, agents use `get_projects` as
   before.

**Open questions:**

- Should mapping support glob patterns for monorepos? (e.g.,
  `/repos/monorepo/*`)
- Should we cache project list locally to enable name-to-UUID resolution?

**Status:** In Progress

---

## High Priority

### Remove Credential Duplication from Global Config

**Context:** The global `config.toml` stores `workspace_slug` and `api_key`, which
duplicates the per-directory `.plane-launcher.toml`. This causes confusion about
which file is authoritative and risks overwriting user settings on re-setup.

**Enhancement:**

1. Global `config.toml` should only store launcher settings (ports, timeouts,
   Docker options)
2. Per-directory `.plane-launcher.toml` stores workspace credentials
3. Don't overwrite existing global config during setup - preserve user settings
4. Remove `workspace_slug` and `api_key` from global config generation

**Status:** Ready for implementation

---

### `default_project_id` - Collected but Unused

**Context:** During setup, we prompt users to select a default project and store
it in `.plane-launcher.toml`. However, this value is never read back or passed to
the MCP server - it's collected but unused.

**Open questions:**

1. Why do we need a default project ID?
2. What MCP tools would use it? (create_issue without specifying project?)
3. Does the upstream `@makeplane/plane-mcp-server` support this env var?
4. Should we remove the prompt if we don't use it?

**Possible enhancement (if needed):**

1. Read `default_project_id` from `.plane-launcher.toml` at startup
2. Pass it as `PLANE_DEFAULT_PROJECT_ID` env var to the MCP server
3. Update `.mcp.json` generation to include the default project ID

**Status:** Research needed - clarify use case before implementation

---

### MCP Connection Debug Logging

**Context:** When `/mcp` reconnect fails in Claude Code, users see only "Failed
to reconnect to plane-local" with no diagnostic information. Even in debug mode,
no additional details are shown.

**Enhancement:**

1. Add `--debug` or `--verbose` flag to launcher for detailed logging
2. Log MCP server spawn attempts, stderr, and exit codes
3. Write connection failures to error log file (like other errors)
4. Consider adding a `plane-launcher diagnose` command that checks:
   - Docker status
   - Plane health
   - Config file validity
   - API key validation

**Status:** Ready for implementation

---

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

## Medium Priority

### Consolidate Config Files (`.plane-launcher.toml` vs `.mcp.json`)

**Context:** Per-directory configuration is split across two files:

- `.mcp.json` - Read by Claude/Cursor to launch MCP server (contains API key,
  workspace slug in env vars)
- `.plane-launcher.toml` - Read by our launcher for path-to-workspace mapping
  (contains same credentials plus `default_project_id`)

This creates redundancy and confusion about which file to edit.

**Enhancement:** Consider consolidating:

1. Option A: Read credentials from `.mcp.json` env vars, eliminate
   `.plane-launcher.toml`
2. Option B: Keep `.plane-launcher.toml` for extra fields only
   (`default_project_id`), read credentials from `.mcp.json`
3. Option C: Use `.mcp.json` with custom fields for our launcher-specific config

**Open questions:**

- Does `.mcp.json` spec allow custom fields?
- Can we support parent-directory lookup with `.mcp.json`?

**Status:** Research needed

---

### Multi-Account Support

**Context:** Currently all users share the same agent account (`agent@plane.local`).
This causes issues when multiple agents or users work with the same Plane instance.

**Enhancement:** Support different account types with appropriate visibility:

1. **Admin account**: Can see and manage all workspaces
2. **User account**: Can see all workspaces they have access to
3. **Agent accounts**: Each agent sees only its assigned workspace
4. Different agents should use unique names to avoid registration conflicts
   (e.g., `agent-project-a@plane.local`, `agent-project-b@plane.local`)

**Implementation:**

1. Add `--agent-name` flag to setup command
2. Generate unique agent email from workspace slug
3. Store agent identity in per-directory config
4. Document account hierarchy and permissions

**Status:** Ready for design

---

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

**Enhancement:** ~~Investigate if the MCP server could support dynamic workspace
routing within a single session, allowing AI agents to work across workspaces
without restarting.~~

**Status:** Non-goal - MCP protocol doesn't transmit client working directory;
would require upstream changes to Plane MCP server or complex proxy layer.
See Epic 7 Story 7.2 for details.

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
