# plane-launcher - Epic Index

## Overview

This document provides the requirements inventory and epic summaries for
plane-launcher. Detailed stories are in separate epic files.

## Requirements Inventory

### Functional Requirements

- FR1: Detect fresh vs existing Plane instance via GET /api/instances/ endpoint
- FR2: Create admin account when Plane is fresh (is_setup_done=false)
- FR3: Skip admin creation when Plane is existing (is_setup_done=true)
- FR4: Login flow for existing agent accounts (instead of signup)
- FR5: Recover from partial onboarding state and resume from correct step
- FR6: Handle workspaceExists=null edge case correctly
- FR7: Create agent account via browser automation with configurable credentials
- FR8: Create workspace with customizable slug via browser automation
- FR9: Generate API token via browser automation
- FR10: Implement robust UI selectors (data-testid, aria-labels)
- FR11: Add retry mechanism with exponential backoff for browser operations
- FR12: Check Playwright browser installation before automation
- FR13: Validate API key format before making API calls
- FR14: Distinguish raw vs verified credentials in type system
- FR15: Implement --from flag to copy credentials from existing .mcp.json
- FR16: Backup .mcp.json before modification
- FR17: Implement interactive mode by default with -y for non-interactive
- FR18: Use 8-character hash for workspace slug (was 4-char)
- FR19: Add retry logic for workspace existence check
- FR20: setup command creates NEW workspace (rejects collision)
- FR21: link command connects to EXISTING workspace (validates credentials)

### NonFunctional Requirements

- NFR1: Browser automation must handle transient failures gracefully
- NFR2: UI selector changes should not break automation (use stable patterns)
- NFR3: Invalid credentials must fail fast with clear error messages
- NFR4: Config backup files must not clutter the directory
- NFR5: Scripts using -y flag must work without prompts
- NFR6: API errors should have graceful fallback behavior

### Additional Requirements

- Phase 0: Docker running, Playwright browser available (blockers)
- Phase 1: Start Plane containers, health check (infrastructure)
- Phase 2: Fresh detection + Admin creation if fresh
- Phase 3: Agent + Workspace + Token creation (only after Phase 2)
- Config structure: .mcp.json with mcpServers.plane-local.env
- Merge config, preserve other MCP servers (DEV-35)
- Validate credentials before write (DEV-38, DEV-45)
- Workspace slug format: {folder-name}-{8-char-md5-hash}
- Agent email format: agent-{workspace-slug}@plane.local
- Store absolute path in workspace description for recovery detection

### FR Coverage Map

| FR | Epic | Story | Issue |
|----|------|-------|-------|
| FR1 | Epic 9 | 9.1 Fresh Instance Detection | DEV-50 |
| FR2 | Epic 9 | 9.2 Handle Fresh Plane | DEV-36 |
| FR3 | Epic 9 | 9.2 Handle Existing Plane | DEV-36 |
| FR4 | Epic 9 | 9.3 Login Flow for Existing Accounts | DEV-37 |
| FR5 | Epic 9 | 9.4 Partial Onboarding Recovery | DEV-51 |
| FR6 | Epic 9 | 9.5 workspaceExists Edge Case | DEV-43 |
| FR7 | Epic 10 | 10.1 Configurable Agent Credentials | DEV-40 |
| FR8 | Epic 10 | 10.4 Workspace Slug Customization | DEV-44 |
| FR9 | Epic 10 | 10.2 Robust UI Selectors | DEV-41 |
| FR10 | Epic 10 | 10.2 Robust UI Selectors | DEV-41 |
| FR11 | Epic 10 | 10.3 Retry Mechanism | DEV-42 |
| FR12 | Epic 10 | 10.5 Playwright Browser Check | DEV-52 |
| FR13 | Epic 11 | 11.1 API Key Format Validation | DEV-56 |
| FR14 | Epic 11 | 11.2 Raw vs Verified Types | DEV-60 |
| FR15 | Epic 11 | 11.3 --from Flag for Link | DEV-63 |
| FR16 | Epic 11 | 11.4 Config Backup | DEV-59 |
| FR17 | Epic 12 | 12.1 Interactive Mode Default | DEV-58 |
| FR18 | Epic 12 | 12.3 8-Character Hash | DEV-53 |
| FR19 | Epic 12 | 12.4 Workspace Check Retry | DEV-46 |
| FR20 | Epic 12 | 12.1 Interactive Mode Default | DEV-58 |
| FR21 | Epic 12 | 12.1 Interactive Mode Default | DEV-58 |

## Epic List

### Epic 9: Robust Onboarding Detection

**Goal:** Make onboarding work for ALL scenarios - both fresh Plane instances
and existing ones with accounts already created.

**User Value:** "As a user, I want setup to work regardless of whether my Plane
instance is fresh or has existing data"

| Story | Title | Priority | Issue | FR Coverage |
|-------|-------|----------|-------|-------------|
| 9.1 | Fresh Instance Detection | High | DEV-50 | FR1 |
| 9.2 | Handle Existing Plane | High | DEV-36 | FR2, FR3 |
| 9.3 | Login Flow for Existing Accounts | High | DEV-37 | FR4 |
| 9.4 | Partial Onboarding Recovery | High | DEV-51 | FR5 |
| 9.5 | workspaceExists Edge Case | Medium | DEV-43 | FR6 |

**NFRs:** NFR6 (API errors graceful fallback)

**Details:** [epic-9.robust-onboarding-detection.md](./epic-9.robust-onboarding-detection.md)

### Epic 10: Browser Automation Hardening

**Goal:** Make browser automation reliable and maintainable for creating agent
accounts, workspaces, and API tokens.

**User Value:** "As a user, I want browser automation to be reliable and not
break when Plane UI changes"

| Story | Title | Priority | Issue | FR Coverage |
|-------|-------|----------|-------|-------------|
| 10.1 | Configurable Agent Credentials | Medium | DEV-40 | FR7 |
| 10.2 | Robust UI Selectors | Medium | DEV-41 | FR9, FR10 |
| 10.3 | Retry Mechanism | Medium | DEV-42 | FR11 |
| 10.4 | Workspace Slug Customization | Low | DEV-44 | FR8 |
| 10.5 | Playwright Browser Check | Low | DEV-52 | FR12 |

**NFRs:** NFR1 (handle transient failures), NFR2 (stable selectors)

**Details:** [epic-10.browser-automation-hardening.md](./epic-10.browser-automation-hardening.md)

### Epic 11: Credential & Config Quality

**Goal:** Improve credential handling with validation, type safety, and
ergonomic features for the `link` command.

**User Value:** "As a user, I want credential handling to be safe and
convenient"

| Story | Title | Priority | Issue | FR Coverage |
|-------|-------|----------|-------|-------------|
| 11.1 | API Key Format Validation | Medium | DEV-56 | FR13 |
| 11.2 | Raw vs Verified Types | Medium | DEV-60 | FR14 |
| 11.3 | --from Flag for Link | Medium | DEV-63 | FR15 |
| 11.4 | Config Backup | Low | DEV-59 | FR16 |
| 11.5 | Optional Encryption | Low | DEV-61 | - |

**NFRs:** NFR3 (fail fast), NFR4 (no backup clutter)

**Details:** [epic-11.credential-config-quality.md](./epic-11.credential-config-quality.md)

### Epic 12: CLI Experience

**Goal:** Improve command-line user experience with interactive mode, better
flag descriptions, and sensible defaults.

**User Value:** "As a user, I want a friendly CLI that works well both
interactively and in scripts"

| Story | Title | Priority | Issue | FR Coverage |
|-------|-------|----------|-------|-------------|
| 12.1 | Interactive Mode Default | Medium | DEV-58 | FR17, FR20, FR21 |
| 12.2 | --headed Flag Clarity | Low | DEV-47 | - |
| 12.3 | 8-Character Hash | Low | DEV-53 | FR18 |
| 12.4 | Workspace Check Retry | Low | DEV-46 | FR19 |

**NFRs:** NFR5 (scripts work without prompts)

**Details:** [epic-12.cli-experience.md](./epic-12.cli-experience.md)
