# Onboarding Flow Decisions

Source of truth for all onboarding design decisions. Created 2026-01-13.

## Account Types

| Type | Email Format | Password | Purpose |
|------|--------------|----------|---------|
| Admin | `admin@plane.local` | `ADMIN_PASSWORD` constant | Instance Admin (god-mode), one per Plane instance |
| Agent | `agent-{workspace-slug}@plane.local` | `AGENT_PASSWORD` constant (same for all) | MCP access, one per workspace |
| Human | User's email | User's choice | Actual person using Plane |

## Phase Structure

| Phase | Responsibility | Entry Condition |
|-------|----------------|-----------------|
| Phase 0 | Blockers: Docker running, Playwright browser available | Start of setup |
| Phase 1 | Infrastructure: Start Plane containers, health check | Phase 0 passed |
| Phase 2 | Fresh detection + Admin creation if fresh | Phase 1 passed |
| Phase 3 | Agent + Workspace + Token creation | Phase 2 passed, is_fresh=false |

Key: Phase 3 NEVER creates admin. Admin is created in Phase 2 if Plane is fresh.

## Fresh Instance Detection

Endpoint: `GET /api/instances/` (no authentication required)

```json
{
  "instance": {
    "is_setup_done": false  // false = fresh, true = existing
  }
}
```

## Command Structure (Simplified Design)

### `setup` Command

- Always creates NEW agent + workspace + token
- No credentials needed as input (--api-key ignored)
- Generates workspace slug: `{folder-name}-{8-char-md5-hash}`
- Writes .mcp.json with new credentials
- Rejects collision (error + suggest link)

### `link` Command

- Reuses EXISTING credentials
- Mode A: `--api-key K --workspace-slug S` (both mandatory)
- Mode B: `--from /path/` (copy from another .mcp.json) (DEV-63)
- Validates credentials against Plane API
- Writes .mcp.json with provided credentials

This split eliminates the `--reuse` flag complexity.

## Phase 2 Flow

```text
┌─────────────────────────────────────────────────────┐
│ Phase 2: Fresh Detection + Admin                    │
│ Entry: Phase 1 passed (Plane healthy)               │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 2.1 Check fresh status (API)                        │
│     GET /api/instances/                             │
│     → is_setup_done field                           │
└───────────────────────────┬─────────────────────────┘
                            │
        ┌───────────────────┴───────────────────┐
        │                                       │
   is_setup_done=false                    is_setup_done=true
   (fresh)                                (existing)
        │                                       │
        ▼                                       │
┌───────────────────────┐                       │
│ 2.2 Create admin      │                       │
│     (browser)         │                       │
└───────────┬───────────┘                       │
            │                                   │
            └───────────────┬───────────────────┘
                            │
                            ▼
                    [Phase 3 Entry]
```

## Phase 3 Flow (setup command)

```text
┌─────────────────────────────────────────────────────┐
│ setup [--workspace-slug S] [-y]                     │
│                                                     │
│ Flags:                                              │
│   --workspace-slug S : Custom slug (optional)       │
│   -y, --yes          : Non-interactive              │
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
│ │   → User can accept or customize                │ │
│ │ Else (-y non-interactive):                      │ │
│ │   → Use default {folder}-{8-char-hash}          │ │
│ └─────────────────────────────────────────────────┘ │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.2 Check workspace exists (API)                    │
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
│ 3.3 Create agent account                            │
│     Email: agent-{slug}@plane.local                 │
│     Password: AGENT_PASSWORD constant               │
│     Method: Browser                                 │
│     Retry on failure                                │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.4 Create workspace                                │
│     Name: {folder-name}                             │
│     Slug: {workspace-slug}                          │
│     Description: Path: {absolute-path}              │
│     Retry on failure                                │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.5 Generate API token                              │
│     Token name: plane-launcher-mcp                  │
│     Retry on failure                                │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 3.6 Validate & Write .mcp.json                      │
│     - Validate credentials                          │
│     - Validate slug non-empty                       │
│     - Backup existing                               │
│     - Merge, preserve other servers                 │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
                         [Done]
```

## Link Command Flow

```text
┌─────────────────────────────────────────────────────┐
│ link                                                │
│ Mode A: --api-key K --workspace-slug S              │
│ Mode B: --from <path>                               │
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
│ L.2 Validate credentials (API)                      │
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
│     - Backup, validate, merge                       │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
                         [Done]
```

## DEV-57 Decision: Closed

**Issue:** Allow `--api-key` alone and discover workspace

**Decision:** Closed. Plane API does not expose endpoint to list workspaces
accessible by API key.

**Error message when only api-key provided:**

```text
Plane API cannot discover workspace from API key alone.
Please provide both --api-key and --workspace-slug together.
```

## Workspace Slug Format

Format: `{folder-name}-{8-char-md5-hash}`

Example: `my-project-a1b2c3d4`

Hash uses MD5 of absolute path, truncated to 8 hex characters.

## Collision Handling

When generated slug already exists:

- Interactive mode: Prompt user to choose different name
- Non-interactive mode (-y): Auto-try suffixes (-1, -2, -3...)

Backlog item: Edge case where collision vs recovery is ambiguous (rare).

## Workspace Path Storage

Store absolute path in workspace description for recovery detection.

Format in description: `Path: /Users/pablo/projects/my-project`

This helps detect if user is recovering (same path) vs colliding (different path).

## Browser Automation Details

All browser automation uses headless mode by default.

### Agent Creation (Step 3.8)

- Navigate to `/sign-up`
- Fill email: `agent-{workspace-slug}@plane.local`
- Fill password: `AGENT_PASSWORD` constant
- Submit

### Workspace Creation (Step 3.9)

- Navigate to `/create-workspace`
- Fill name: `{folder-name}`
- Fill slug: `{workspace-slug}`
- Fill description: `Path: {absolute-path}`
- Submit

### Token Generation (Step 3.10)

- Navigate to `/{workspace}/settings/api-tokens/`
- Create token named: `plane-launcher-mcp`
- Capture token value

## Config File Structure

### .mcp.json (per-project)

```json
{
  "mcpServers": {
    "plane-local": {
      "command": "npx",
      "args": ["-y", "@makeplane/plane-mcp-server"],
      "env": {
        "PLANE_API_KEY": "plane_api_xxx",
        "PLANE_WORKSPACE_SLUG": "project-name-a1b2c3d4"
      }
    }
  }
}
```

Config writing:

- Backup existing .mcp.json before editing (DEV-59)
- Merge plane-local entry, preserve other MCP servers (DEV-35)
- Validate credentials before write (DEV-38, DEV-45)

## Interactive vs Non-Interactive Mode

Default: Interactive (prompts enabled)
Flag: `-y` or `--yes` for non-interactive

Non-interactive uses default values for all prompts.
Same logic in both modes - `-y` just auto-accepts defaults.

## Issue Mapping

### Epic 9: Robust Onboarding Detection

| Issue | Description | Status |
|-------|-------------|--------|
| DEV-50 | Fresh detection via /api/instances/ | Ready |
| DEV-36 | Handle existing Plane (not fresh) | Blocked by DEV-50 |
| DEV-37 | Login flow for existing accounts | Blocked by DEV-50 |
| DEV-51 | Partial onboarding recovery | Blocked by DEV-50 |
| DEV-43 | workspaceExists=null edge case | Blocked by DEV-50 |

### Epic 10: Browser Automation Hardening

| Issue | Description | Status |
|-------|-------------|--------|
| DEV-40 | Configurable agent credentials | Ready |
| DEV-41 | Robust UI selectors | Ready |
| DEV-42 | Retry mechanism for failures | Ready |
| DEV-44 | Workspace slug customization | Ready |
| DEV-52 | Playwright browser installation check | Ready |

### Epic 11: Credential & Config Quality

| Issue | Description | Status |
|-------|-------------|--------|
| DEV-56 | API key format validation | Ready |
| DEV-60 | Raw vs verified credentials types | Ready |
| DEV-63 | --from flag for link command | Ready |
| DEV-59 | Backup .mcp.json before editing | Ready |
| DEV-61 | Optional encryption (stretch) | Backlog |

### Epic 12: CLI Experience

| Issue | Description | Status |
|-------|-------------|--------|
| DEV-58 | Interactive mode by default | Ready |
| DEV-47 | --headed flag clarity | Ready |
| DEV-53 | 8-char hash (was 4-char) | Ready |
| DEV-46 | Workspace existence check retry | Ready |

### Completed/Closed Issues

| Issue | Description | Status |
|-------|-------------|--------|
| DEV-38 | Validate workspace slug before write | Done |
| DEV-45 | Validate API key before write | Done |
| DEV-35 | Merge config, preserve other servers | Done |
| DEV-57 | API key alone discovery | Closed (not possible) |
| DEV-39 | Workspace selection in browser flow | Closed (use link command) |

## API Endpoints Used

| Endpoint | Auth Required | Purpose |
|----------|---------------|---------|
| `GET /api/instances/` | No | Fresh detection |
| `GET /api/v1/users/me/` | API key | Get current user info |
| `GET /api/v1/workspaces/{slug}/projects/` | API key | Validate credentials |
| `GET /api/v1/workspaces/{slug}/members/` | API key | List workspace members |

## Backlog Items

1. Workspace collision edge case not fully solved - rare case where same slug
   exists but different project
2. Workspace path in description - implementation detail TBD (workspace vs
   project description)

## Vocabulary

- **credentials**: API key + workspace slug pair
- **fresh Plane**: `is_setup_done=false`, no admin account exists
- **existing Plane**: `is_setup_done=true`, admin already created
- **god-mode**: Instance Admin capability to manage all workspaces
- **recovery**: User re-running setup in same directory (lost .mcp.json)
- **collision**: Different project generates same workspace slug

## Related Documents

- **Epic Index**: `docs/prd/epic-index.md` (requirements and epic summaries)
- **Epic 9**: `docs/prd/epic-9.robust-onboarding-detection.md`
- **Epic 10**: `docs/prd/epic-10.browser-automation-hardening.md`
- **Epic 11**: `docs/prd/epic-11.credential-config-quality.md`
- **Epic 12**: `docs/prd/epic-12.cli-experience.md`
