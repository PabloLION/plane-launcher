# Epic 7: Path-to-Workspace Mapping - Brownfield Enhancement

## Epic Goal

Enable automatic workspace and project detection based on the user's working
directory, eliminating the need to manually specify `--workspace` and
`--project` flags on every command.

## Epic Description

### Existing System Context

- **Current functionality:** MCP server requires `workspace_slug` and
  `project_id` on every API call, configured via environment variables
  (`PLANE_WORKSPACE_SLUG`, `PLANE_API_KEY`)
- **Technology stack:** TypeScript, Node.js, Commander.js CLI, Docker, MCP
  protocol
- **Integration points:** `.mcp.json` config file, Plane REST API, MCP server
  startup

### Enhancement Details

- **What's being added:** Directory-to-workspace mapping with default project
  configuration
- **Mapping logic:**
  - Path → Workspace: Deterministic (one directory = one workspace)
  - Workspace → Project: Configured default, overridable via `--project` flag
- **Config storage:** Local mapping file following platform conventions
- **Success criteria:**
  - User runs command in mapped directory → workspace and project auto-detected
  - Unmapped directory → clear error with setup instructions
  - Existing `--workspace` and `--project` flags still work as overrides

## Stories

| Story | Title                          | Priority | Issue  | Status   |
| ----- | ------------------------------ | -------- | ------ | -------- |
| 7.1   | Core Path-to-Workspace Mapping | High     | DEV-1  | Done     |
| 7.2   | Multi-Workspace Routing        | N/A      | DEV-3  | Non-goal |
| 7.3   | Per-Directory Setup Workflow   | Medium   | DEV-20 | Done     |
| 7.4   | Platform-Specific Config Paths | Low      | DEV-21 | Done     |
| 7.5   | Config File Consolidation      | Medium   | DEV-32 | Done     |

### Story Summaries

**7.1 Core Path-to-Workspace Mapping (DEV-1):** Implement the mapping file
format and resolution logic. Store workspace + default project per directory.

**7.2 Multi-Workspace Routing (DEV-3):** ~~Support switching between different
workspaces within a single MCP session based on working directory changes.~~
**Non-goal:** MCP protocol doesn't transmit client working directory; would
require upstream changes to Plane MCP server or complex proxy layer.

**7.3 Per-Directory Setup Workflow (DEV-20):** Streamline `setup` command to
create mapping config automatically, with optional browser automation for
workspace/project creation.

**7.4 Platform-Specific Config Paths (DEV-21):** Use platform-appropriate config
locations (XDG on Linux, `~/Library/Application Support/` on macOS, `%APPDATA%`
on Windows).

**7.5 Config File Consolidation (DEV-32):** Eliminate `.plane-launcher.toml` in
favor of reading credentials directly from `.mcp.json`
(`mcpServers.plane-local.env`). Users only need one config file.

## Compatibility Requirements

- [x] Existing `--workspace` and `--project` CLI flags remain functional
- [x] `.mcp.json` config format extended (now also used for workspace resolution)
- [x] MCP server API calls unchanged (still uses workspace_slug + project_id)
- [x] No breaking changes to current user workflows

## Risk Mitigation

- **Primary Risk:** Config file conflicts between global and per-directory
  settings
- **Mitigation:** Clear precedence rules (CLI flags > per-directory > global)
- **Rollback Plan:** Feature is additive; users can ignore mapping and continue
  using explicit flags

## Definition of Done

- [ ] All stories completed with acceptance criteria met
- [ ] Path-to-workspace resolution works from any subdirectory
- [ ] Platform-specific config paths tested on macOS, Linux, Windows
- [ ] Existing CLI flag behavior preserved
- [ ] Documentation updated with new config format
- [ ] No regression in existing features

## Related PRD Sections

- Functional Requirements: automatic container startup, config detection
- Non-Functional Requirements: cross-platform support, minimal user input

## Related Issues

- DEV-1: Path-to-Project Mapping → Story 7.1
- DEV-3: Multi-Workspace Routing → Story 7.2
- DEV-20: Streamline per-directory setup workflow → Story 7.3
- DEV-21: Support platform-specific config paths → Story 7.4
- DEV-32: Consolidate config to .mcp.json only → Story 7.5
