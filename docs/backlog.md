# Backlog

> **Note**: All issues are tracked in
> [Plane DEV project](http://localhost:9144/plane-launcher/projects/433cf9df-1e48-4108-80c0-c3352dc83deb/issues/).
> This file provides context for blocked items, non-goals, and current
> priorities.

## Current Priorities (High)

### DEV-31: Workspace migration on folder move

When a project folder is moved/renamed, the workspace association breaks. Need
migration tooling or path-independent identification.

---

## Blocked

### DEV-2: HTTP Transport Support for MCP

**Context:** The `mcp_port` (default 9143) configuration exists but is currently
unused. The MCP server communicates via stdio, which is the standard transport
for local tools.

**Status:** Blocked - waiting for upstream `@makeplane/plane-mcp-server` to add
HTTP transport support.

---

## Non-Goals

### DEV-3: Multi-Workspace Routing

**Context:** The current implementation connects to a single Plane workspace at
a time via `PLANE_WORKSPACE_SLUG`. Users with multiple workspaces must use
profiles to switch.

**Status:** Non-goal - MCP protocol doesn't transmit client working directory;
would require upstream changes to Plane MCP server or complex proxy layer.
See Epic 7 Story 7.2 for details.

---

## Recently Completed

### DEV-32: Consolidate config files

**Context:** Eliminated `.plane-launcher.toml` entirely. Credentials are now
read from `.mcp.json` (`mcpServers.plane-local.env`), which is already required
for Claude/Cursor integration. Single source of truth for per-directory config.

### DEV-29: Remove credential duplication from global config

**Context:** Global config now only stores launcher settings (ports, timeouts,
Docker options). Credentials are stored solely in per-directory `.mcp.json`
files.

### DEV-30: default_project_id is collected but unused

**Context:** Removed unused `default_project_id` field from config and
onboarding. Created DEV-34 for future MCP wrapper layer enhancement.

### DEV-21: Support platform-specific config paths

**Context:** Implemented in Epic 7 Story 7.4. Config paths now follow OS
conventions:

- Linux: `$XDG_CONFIG_HOME/plane-launcher/` or `~/.config/plane-launcher/`
- macOS: `~/Library/Application Support/plane-launcher/`
- Windows: `%APPDATA%/plane-launcher/`
