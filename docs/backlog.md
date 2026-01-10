# Backlog

> **Note**: All issues are tracked in
> [Plane DEV project](http://localhost:9144/plane-launcher/projects/433cf9df-1e48-4108-80c0-c3352dc83deb/issues/).
> This file provides context for blocked items, non-goals, and current
> priorities.

## Current Priorities (High)

(No high-priority items - see Identified Issues below for candidates)

---

## Identified Issues

Issues discovered during onboarding flow analysis. Not yet prioritized.

### Browser Onboarding Issues

#### DEV-35: Browser onboarding assumes fresh Plane instance

**Context:** `setup.ts` always navigates to `/sign-up` to create an account. If
an account already exists (e.g., human used Plane before), the automation fails.

**Impact:** High - Blocks setup for any non-fresh Plane instance.

**Solution:** Add login flow fallback when sign-up fails or account exists.

#### DEV-36: No login flow for existing accounts

**Context:** Browser onboarding can only create new accounts, not login to
existing ones. If the agent account already exists, setup fails.

**Impact:** High - Cannot recover from partial previous setup attempts.

**Solution:** Detect existing account and use login instead of sign-up.

#### DEV-37: No existing workspace selection

**Context:** Browser onboarding always creates a new workspace. Cannot select or
reuse an existing workspace the account has access to.

**Impact:** Medium - Forces new workspace even if suitable one exists.

**Solution:** After login, check for existing workspaces and offer selection.

#### DEV-38: Workspace name not customizable in browser flow

**Context:** Workspace slug is auto-generated as `{folder-name}-{4-char-hash}`.
Human cannot choose a different name during browser onboarding.

**Impact:** Low - Workaround exists via `--workspace-slug` flag.

**Solution:** Add interactive workspace naming in headed mode.

#### DEV-39: Hardcoded agent credentials

**Context:** Browser onboarding uses fixed credentials:

- Email: `agent@plane.local`
- Password: `PlaneAgent123!`

These are visible in source code and not customizable.

**Impact:** Medium - Security concern if Plane instance is exposed.

**Solution:** Allow env vars or prompts for credentials.

#### DEV-40: Fragile UI selectors in browser automation

**Context:** Uses selectors like `button:has-text("Create API Token")` and
`[data-testid="api-token-value"]`. Will break if Plane UI changes.

**Impact:** Medium - Maintenance burden, breaks on Plane updates.

**Solution:** Use more resilient selectors or add retry with fallbacks.

#### DEV-41: No retry for browser automation failures

**Context:** Browser onboarding has single attempt. Network issues, slow loads,
or timing problems cause permanent failure.

**Impact:** Medium - Flaky in real-world conditions.

**Solution:** Add retry logic with exponential backoff.

### Config Writing Issues

#### DEV-42: .mcp.json overwrites instead of merges

**Context:** `writeMcpJson()` completely overwrites existing `.mcp.json`. If
file contains other MCP servers (e.g., `github`, `context7`), they are lost.

**Impact:** High - Data loss for humans with multiple MCP servers.

**Solution:** Parse existing file, merge `plane-local` entry, preserve others.

#### DEV-43: Empty workspace_slug can be written

**Context:** In `launcher.ts:98-110`, Path C writes config when `tokenExists &&
needsConfigGeneration`. If `workspaceSlug` is undefined, writes empty string:

```typescript
workspaceSlug: config.workspaceSlug || "", // BUG: can be ""
```

**Impact:** High - Creates invalid config that fails at runtime.

**Solution:** Validate workspace_slug is non-empty before writing.

#### DEV-44: API key validation doesn't block config write

**Context:** `writeConfigs()` validates API key but only warns on failure,
still writes potentially invalid config.

**Impact:** Low - Config written but will fail at runtime anyway.

**Solution:** Option to abort on validation failure.

### Prerequisites Logic Issues

#### DEV-45: workspaceExists=null triggers browser onboarding

**Context:** If API check times out (5s) or fails, `workspaceExists` is `null`.
This triggers `needsBrowserOnboarding` even when token exists:

```typescript
const needsBrowserOnboarding =
  !hasManualCredentials &&
  (!tokenExists || workspaceExists === false || workspaceExists === null);
```

**Impact:** Medium - Valid credentials but slow API → creates duplicate account.

**Solution:** Separate "unknown" state from "doesn't exist" state.

#### DEV-46: No retry for workspace existence check

**Context:** `checkWorkspaceExists()` has single 5-second timeout. Network
issues or slow Plane causes false negative.

**Impact:** Low - Usually works, edge case failure.

**Solution:** Add retry with backoff for API checks.

### UX Issues

#### DEV-47: `--headed` flag description is misleading

**Context:** CLI description says "Show browser window during onboarding" but
the browser runs automated scripts, not interactive session.

**Impact:** Low - Confusion only, no functional issue.

**Solution:** Update description to clarify it's for debugging automation.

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
