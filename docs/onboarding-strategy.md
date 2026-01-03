# Onboarding Strategy

## Overview

This document describes the hybrid approach for `plane-launcher init`
onboarding, combining browser automation (Playwright) with REST API calls.

## API Limitations

Plane's public REST API does **not** support:

- Workspace creation
- User account creation
- API token generation

These operations are only available through the web UI.

**Sources:**

- [Plane Official MCP Server](https://github.com/makeplane/plane-mcp-server) -
  No workspace creation tool
- [Plane API Docs](https://developers.plane.so/api-reference/introduction) -
  Token creation is manual only
- [PR #6964](https://github.com/makeplane/plane/pull/6964) - Workspace creation
  uses internal API

## Onboarding Flow

| Step | Action              | Method              | Reason           |
| ---- | ------------------- | ------------------- | ---------------- |
| 1    | Create workspace    | Web UI (Playwright) | No API available |
| 2    | Create user account | Web UI (Playwright) | No API available |
| 3    | Create API token    | Web UI (Playwright) | No API available |
| 4    | Create project      | REST API            | Faster, reliable |
| 5    | Add user to project | REST API            | Faster, reliable |
| 6    | Generate .mcp.json  | Local file write    | -                |

## Command

```bash
npx plane-launcher init
```

Default behavior opens browser for onboarding. No `--web` flag needed since
browser is mandatory.

## Technical Implementation

### Browser Automation (Steps 1-3)

Use Playwright to:

1. Navigate to Plane instance
2. Complete workspace creation form
3. Create agent user account (default: `agent@plane.local`)
4. Generate workspace slug from folder name + 4-char hash (e.g., `myapp-f8a2`)
5. Navigate to Personal Access Tokens page
6. Create and capture API token

### REST API (Steps 4-5)

Use captured API token to:

1. `POST /api/v1/workspaces/{slug}/projects/` - Create project
2. `POST /api/v1/workspaces/{slug}/projects/{id}/members/` - Add agent to
   project

### Config Generation (Step 6)

Write `.mcp.json`:

```json
{
  "mcpServers": {
    "plane-local": {
      "command": "npx",
      "args": ["tsx", "src/launcher.ts"],
      "env": {
        "PLANE_API_KEY": "<generated-token>",
        "PLANE_WORKSPACE_SLUG": "<workspace-slug>"
      }
    }
  }
}
```

## Related Issues

- **DEV-11** (High): Primary onboarding → Story 6.2 (Playwright Browser Onboarding)
- **DEV-9** (Medium): Manual flags → Story 6.4 (Manual Credential CLI Flags)
- **DEV-8** (Low): CLI-only fallback → Blocked (no API for workspace creation)

See [Epic 6: User Onboarding](prd/epic-6.user-onboarding.md) for full details.

## Future Considerations

If Plane adds public APIs for workspace/token creation, update this strategy to
prefer API calls over browser automation for reliability and speed.
