# Epic 10: Browser Automation Hardening

Make browser automation reliable and maintainable for creating agent accounts,
workspaces, and API tokens.

## Story 10.1: Configurable Agent Credentials (DEV-40)

As an administrator,
I want to configure agent account credentials,
So that I can use secure passwords instead of hardcoded defaults.

**Acceptance Criteria:**

**Given** AGENT_PASSWORD environment variable is set
**When** agent account is created
**Then** the configured password is used

**Given** no environment variable is set
**When** agent account is created
**Then** default password from constants is used

**Given** agent email follows pattern
**When** workspace slug is "my-project-a1b2c3d4"
**Then** agent email is "agent-my-project-a1b2c3d4@plane.local"

## Story 10.2: Robust UI Selectors (DEV-41)

As a maintainer,
I want browser automation to use stable selectors,
So that Plane UI updates don't break the automation.

**Acceptance Criteria:**

**Given** signup form is displayed
**When** filling email field
**Then** selector uses data-testid or aria-label (not CSS class)

**Given** workspace creation form is displayed
**When** filling workspace name
**Then** selector uses role-based query or data-testid

**Given** API token page is displayed
**When** generating token
**Then** selector uses stable pattern with fallback options

**Given** primary selector fails
**When** element not found
**Then** fallback selector is attempted (NFR2)
**And** warning is logged about potential UI change

## Story 10.3: Retry Mechanism (DEV-42)

As a user on unreliable network,
I want browser operations to retry on failure,
So that transient issues don't cause setup to fail.

**Acceptance Criteria:**

**Given** browser operation fails
**When** error is transient (timeout, network)
**Then** operation is retried with exponential backoff
**And** max 3 retries with 1s, 2s, 4s delays

**Given** browser operation fails
**When** error is permanent (element not found after wait)
**Then** no retry, immediate failure with clear message

**Given** all retries exhausted
**When** operation still fails
**Then** helpful error message shown
**And** suggestion to retry with --headed for debugging

## Story 10.4: Workspace Slug Customization (DEV-44)

As a user,
I want to customize my workspace slug,
So that I can use meaningful names instead of auto-generated ones.

**Acceptance Criteria:**

**Given** --workspace-slug flag is provided
**When** setup runs
**Then** provided slug is used directly

**Given** interactive mode (no -y flag)
**When** no --workspace-slug provided
**Then** prompt shows default slug with option to customize

**Given** non-interactive mode (-y flag)
**When** no --workspace-slug provided
**Then** default slug is used automatically

## Story 10.5: Playwright Browser Check (DEV-52)

As a user,
I want clear error if Playwright browser is not installed,
So that I know how to fix the issue before automation starts.

**Acceptance Criteria:**

**Given** Playwright chromium is not installed
**When** setup starts Phase 0 (blockers)
**Then** error: "Playwright browser not installed"
**And** shows command: "npx playwright install chromium"

**Given** Playwright chromium is installed
**When** setup starts Phase 0
**Then** check passes silently
**And** flow continues to Phase 1

## Phase 3 Flowchart

```text
┌─────────────────────────────────────────────────────┐
│ setup [--workspace-slug S] [-y]                     │
│                                                     │
│ Flags:                                              │
│   --workspace-slug S : Custom slug (optional)       │
│   -y, --yes          : Non-interactive    [DEV-58]  │
│   --api-key          : IGNORED (use link instead)   │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.1 Resolve workspace slug                          │
│ ┌─────────────────────────────────────────────────┐ │
│ │ If --workspace-slug provided:                   │ │
│ │   → Use provided value                          │ │
│ │ Else if interactive (no -y):                    │ │
│ │   → Prompt with default {folder}-{8-char-hash}  │ │
│ │   → User can accept or customize     [DEV-44]   │ │
│ │ Else (-y non-interactive):                      │ │
│ │   → Use default {folder}-{8-char-hash}          │ │
│ └─────────────────────────────────────────────────┘ │
│                                         [DEV-53]    │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.2 Check workspace exists (API)        [DEV-46]    │
└───────────────┬─────────────────────────────────────┘
                │
        ┌───────┴───────┐
        │               │
     exists         not exists
        │               │
        ▼               │
┌───────────────────┐   │
│ ERROR & EXIT      │   │
│ "Workspace exists │   │
│  Use 'link'"      │   │
└───────────────────┘   │
                        ▼
┌─────────────────────────────────────────────────────┐
│ 3.3 Create agent account                [DEV-40]    │
│     Email: agent-{slug}@plane.local                 │
│     Password: AGENT_PASSWORD constant               │
│     Method: Browser                     [DEV-41]    │
│     Retry on failure                    [DEV-42]    │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.4 Create workspace                    [DEV-41]    │
│     Name: {folder-name}                             │
│     Slug: {workspace-slug}                          │
│     Description: Path: {absolute-path}              │
│     Retry on failure                    [DEV-42]    │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.5 Generate API token                  [DEV-41]    │
│     Token name: plane-launcher-mcp                  │
│     Retry on failure                    [DEV-42]    │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.6 Validate & Write .mcp.json                      │
│     - Validate credentials              [DEV-45]    │
│     - Validate slug non-empty           [DEV-38]    │
│     - Backup existing                   [DEV-59]    │
│     - Merge, preserve other servers     [DEV-35]    │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
                         [Done]
```

## Link Command Flow

For connecting to existing workspaces (no browser needed):

```text
┌─────────────────────────────────────────────────────┐
│ link                                                │
│ Mode A: --api-key K --workspace-slug S              │
│ Mode B: --from <path>                   [DEV-63]    │
│ (mutually exclusive, one required)                  │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ L.1 Resolve credentials                             │
│     If --from: Read from .mcp.json at path          │
│     If explicit: Use provided values                │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ L.2 Validate credentials (API)          [DEV-45]    │
└───────────────┬─────────────────────────────────────┘
                │
        ┌───────┴───────┐
        │               │
      invalid         valid
        │               │
        ▼               │
┌───────────────┐       │
│ ERROR & EXIT  │       │
└───────────────┘       │
                        ▼
┌─────────────────────────────────────────────────────┐
│ L.3 Write .mcp.json                                 │
│     - Backup, validate, merge           [DEV-35]    │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
                         [Done]
```

## Compatibility Requirements

- [ ] Existing browser flow continues to work
- [ ] No breaking changes to CLI flags
- [ ] Graceful degradation if selectors fail

## Risk Mitigation

- **Primary Risk:** Plane UI changes break selectors
- **Mitigation:** Use stable selector patterns, fallback strategies
- **Rollback Plan:** Selector config file for quick updates without code changes

## Definition of Done

- [ ] Agent credentials configurable
- [ ] UI selectors use stable patterns
- [ ] Retry mechanism tested with transient failures
- [ ] Workspace slug customization works in interactive/non-interactive modes
- [ ] Playwright browser check shows helpful error

## Related Issues

- DEV-40: Hardcoded agent credentials → Story 10.1
- DEV-41: Fragile UI selectors → Story 10.2
- DEV-42: No retry for browser automation failures → Story 10.3
- DEV-44: Workspace name not customizable → Story 10.4
- DEV-52: No check for Playwright browser installation → Story 10.5

## Closed Issues

- DEV-39: Workspace selection in browser flow → Closed (use `link` command)
- DEV-57: API key alone discovery → Closed (use `--from` flag, DEV-63)
