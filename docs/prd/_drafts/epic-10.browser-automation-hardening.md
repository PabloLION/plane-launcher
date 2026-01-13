# Epic 10: Browser Automation Hardening

## Epic Goal

Make browser automation reliable and maintainable for creating agent accounts,
workspaces, and API tokens.

## Epic Description

### Existing System Context

- **Current functionality:** Browser automation with hardcoded selectors and no
  retry mechanism
- **Technology stack:** Playwright, TypeScript
- **Integration points:** Plane UI pages (signup, workspace creation, API tokens)

### Enhancement Details

- **What's being added:** Robust selectors, retry mechanism, configurable
  credentials
- **Browser operations:** All in Phase 3 (agent account, workspace, API token)
- **Selector strategy:** Use data-testid, aria-labels, or stable class patterns
- **Retry logic:** Exponential backoff with configurable max attempts
- **Success criteria:**
  - UI changes don't break automation
  - Transient failures recovered automatically
  - Agent credentials configurable for security

## Stories

| Story | Title                        | Priority | Issue  | Status  |
| ----- | ---------------------------- | -------- | ------ | ------- |
| 10.1  | Configurable Agent Creds     | Medium   | DEV-40 | Pending |
| 10.2  | Robust UI Selectors          | Medium   | DEV-41 | Pending |
| 10.3  | Retry Mechanism              | Medium   | DEV-42 | Pending |
| 10.4  | Workspace Slug Customization | Low      | DEV-44 | Pending |
| 10.5  | Playwright Browser Check     | Low      | DEV-52 | Pending |

### Story Summaries

**10.1 Configurable Agent Credentials (DEV-40):** Allow customization of agent
email pattern and password via environment variables or config.

**10.2 Robust UI Selectors (DEV-41):** Replace fragile CSS selectors with stable
patterns (data-testid, aria-labels, role-based queries).

**10.3 Retry Mechanism (DEV-42):** Add retry logic for browser automation
failures with exponential backoff.

**10.4 Workspace Slug Customization (DEV-44):** Allow users to customize
workspace slug. Interactive mode prompts with default, non-interactive uses
default.

**10.5 Playwright Browser Check (DEV-52):** Check if Playwright browser is
installed before attempting automation. Show clear error with install command.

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
