# Epic 8: Config Writer Robustness

## Epic Goal

Enable reliable, non-destructive config file management that validates credentials
before writing and preserves existing configuration.

## Epic Description

### Existing System Context

- **Current functionality:** `writeMcpJson()` overwrites entire `.mcp.json` file,
  losing other MCP server configurations
- **Technology stack:** TypeScript, Node.js, fs module for file operations
- **Integration points:** `.mcp.json` config file, Plane API for validation

### Enhancement Details

- **What's being added:** Merge-based config writing with validation gates
- **Validation logic:**
  - API key validated against Plane API before write
  - Workspace slug must be non-empty
  - Existing config entries preserved
- **Config handling:** Read existing → merge plane-local → write back
- **Success criteria:**
  - User runs `setup` → existing MCP servers preserved
  - Invalid credentials → write blocked with clear error
  - Dead code paths removed for maintainability

## Stories

| Story | Title                              | Priority | Issue  | Status  |
| ----- | ---------------------------------- | -------- | ------ | ------- |
| 8.1   | Safe Config Writer with Validation | High     | DEV-35, DEV-38, DEV-45 | Done |
| 8.2   | Setup Flow Cleanup                 | Low      | DEV-48 | Done |
| 8.3   | Credential Storage Documentation   | Medium   | DEV-22 | Done |

### Story Summaries

**8.1 Safe Config Writer with Validation (DEV-35, DEV-38, DEV-45):** Implement
merge-based config writing that preserves existing MCP servers, validates
workspace_slug is non-empty, and validates API key before writing.

**8.2 Setup Flow Cleanup (DEV-48):** Remove dead code Path C
(tokenExists && needsConfigGeneration) from setup flow. After DEV-32, this path
is unreachable since tokens only come from .mcp.json.

**8.3 Credential Storage Documentation (DEV-22):** Document credential storage
best practices including direct storage vs ${VAR} expansion for secure config
that can be committed to git.

## Compatibility Requirements

- [x] Existing `--api-key` and `--workspace-slug` CLI flags remain functional
- [x] `.mcp.json` format unchanged (mcpServers.plane-local.env structure)
- [x] No breaking changes to current user workflows
- [x] Other MCP server configurations preserved

## Risk Mitigation

- **Primary Risk:** Data loss from overwriting existing config
- **Mitigation:** Read-merge-write pattern, backup before write
- **Rollback Plan:** Feature is defensive; worst case is blocked write with error

## Definition of Done

- [x] All stories completed with acceptance criteria met
- [x] Config merge preserves all existing MCP servers
- [x] Validation blocks write on invalid credentials
- [x] Dead code removed from setup flow
- [x] Credential storage documented in user guide
- [x] No regression in existing features

## Related PRD Sections

- Functional Requirements: config management, credential handling
- Non-Functional Requirements: data integrity, fail-safe operation

## Related Issues

- DEV-35: .mcp.json overwrites instead of merges → Story 8.1
- DEV-38: Empty workspace_slug can be written to config → Story 8.1
- DEV-45: API key validation doesn't block config write → Story 8.1
- DEV-48: Dead code: Path C in setup flow → Story 8.2
- DEV-22: Research and document credential storage best practices → Story 8.3
