# Backlog

> **Note**: All issues are tracked in
> [Plane DEV project](http://localhost:9144/plane-launcher/projects/433cf9df-1e48-4108-80c0-c3352dc83deb/issues/).
> This file provides context for blocked items, non-goals, and current
> priorities.

## Current Priorities (High)

(No high-priority items - see Identified Issues below for candidates)

---

## Identified Issues

Issues discovered during onboarding flow analysis. See Plane for full details.

| Issue | Title | Priority |
|-------|-------|----------|
| DEV-35 | .mcp.json overwrites instead of merges | **Urgent** |
| DEV-36 | Browser onboarding assumes fresh Plane instance | High |
| DEV-37 | No login flow for existing accounts | High |
| DEV-38 | Empty workspace_slug can be written to config | High |
| DEV-39 | No existing workspace selection in browser flow | Medium |
| DEV-40 | Hardcoded agent credentials in browser onboarding | Medium |
| DEV-41 | Fragile UI selectors in browser automation | Medium |
| DEV-42 | No retry for browser automation failures | Medium |
| DEV-43 | workspaceExists=null incorrectly triggers browser onboarding | Medium |
| DEV-44 | Workspace name not customizable in browser flow | Low |
| DEV-45 | API key validation doesn't block config write | Low |
| DEV-46 | No retry for workspace existence check | Low |
| DEV-47 | --headed flag description is misleading | Low |
| DEV-48 | Dead code: Path C in setup flow | Low |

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

### DEV-31: Workspace migration on folder move

**Context:** Originally thought folder moves would break workspace association.
Analysis shows this is a non-issue:

- `.mcp.json` contains `workspace_slug` + `api_key` and travels with the folder
- `resolveWorkspaceFromPath()` reads credentials from `.mcp.json`, not path
- `setup` validates workspace via API before regenerating (preserves existing)
- `link` command exists to re-link directories if `.mcp.json` is lost

**Status:** Non-issue - current implementation already handles folder moves
correctly.

### DEV-32: Consolidate config to .mcp.json only

**Context:** Eliminated `.plane-launcher.toml` in favor of reading credentials
directly from `.mcp.json` (`mcpServers.plane-local.env`). This simplifies the
config story - users only need one file. Implemented in Epic 7 Story 7.5.

### DEV-29: Remove credential duplication from global config

**Context:** Global config now only stores launcher settings (ports, timeouts,
Docker options). Credentials are read from per-directory `.mcp.json` files.
(Updated by DEV-32)

### DEV-30: default_project_id is collected but unused

**Context:** Removed unused `default_project_id` field from config and
onboarding. Created DEV-34 for future MCP wrapper layer enhancement.

### DEV-21: Support platform-specific config paths

**Context:** Implemented in Epic 7 Story 7.4. Config paths now follow OS
conventions:

- Linux: `$XDG_CONFIG_HOME/plane-launcher/` or `~/.config/plane-launcher/`
- macOS: `~/Library/Application Support/plane-launcher/`
- Windows: `%APPDATA%/plane-launcher/`
