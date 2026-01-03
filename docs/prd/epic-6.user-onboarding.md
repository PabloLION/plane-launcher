# Epic 6: User Onboarding

## Status

Draft

## Epic

Provide a streamlined onboarding experience for first-time users so they can
start using MCP Plane Local without manual configuration. The launcher should
handle workspace creation, API token generation, and config file setup
automatically.

## Outcomes / Acceptance Criteria

1. First-time users can run `plane-launcher init` to complete all setup in one
   command.
2. The onboarding flow handles:
   - Workspace creation (via browser automation since no API exists)
   - User account creation (via browser automation)
   - API token generation (via browser automation)
   - Project creation (via REST API)
   - Config file generation (`.mcp.json`)
3. Users with existing credentials can skip browser automation and provide
   `--api-key` and `--workspace` flags directly.
4. The flow works offline after initial setup.

## Technical Constraints

Plane's public REST API does **not** support:

- Workspace creation
- User account creation
- API token generation

These operations require browser automation (Playwright). See
`docs/onboarding-strategy.md` for details.

## Stories

| Story | Title                         | Priority |
| ----- | ----------------------------- | -------- |
| 6.1   | Smart Prerequisites Detection | High     |
| 6.2   | Playwright Browser Onboarding | High     |
| 6.3   | Config File Generation        | High     |
| 6.4   | Manual Credential CLI Flags   | Medium   |

**Blocked:** CLI-only fallback moved to backlog - requires API for workspace
creation which doesn't exist.

## Related PRD Sections

- Functional Requirements: automatic container startup
- Non-Functional Requirements: fully automatic, no manual input once launched

## Related Issues

- DEV-11: Primary onboarding implementation → Story 6.1
- DEV-9: Manual `--api-key` and `--workspace` flags → Story 6.2
- DEV-8: CLI-only fallback → Blocked (backlog)
