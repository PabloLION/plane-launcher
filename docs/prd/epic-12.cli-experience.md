# Epic 12: CLI Experience

Improve command-line user experience with interactive mode, better flag
descriptions, and sensible defaults.

## Story 12.1: Interactive Mode Default (DEV-58)

As a user,
I want interactive prompts by default,
So that I can make informed choices during setup.

**Acceptance Criteria:**

**Given** setup command without -y flag
**When** workspace slug needed
**Then** prompt: "Workspace slug [default]: " with option to customize

**Given** setup command with -y/--yes flag
**When** workspace slug needed
**Then** default is used without prompting

**Given** link command
**When** -y flag provided
**Then** all prompts auto-accepted

**Given** collision detected in setup
**When** interactive mode
**Then** error with suggestion: "Use 'link' command to connect to existing
workspace"

## Story 12.2: --headed Flag Clarity (DEV-47)

As a user,
I want accurate --headed flag description,
So that I understand when browser window will be shown.

**Acceptance Criteria:**

**Given** --help output
**When** --headed flag displayed
**Then** description: "Show browser window (default: headless)"

**Given** --headed flag not provided
**When** browser automation runs
**Then** browser runs headless (no visible window)

## Story 12.3: 8-Character Hash (DEV-53)

As a user,
I want longer hash in workspace slug,
So that collision probability is lower.

**Acceptance Criteria:**

**Given** workspace slug generation
**When** hash is computed
**Then** 8 characters used (was 4)
**And** format: {folder-name}-{8-char-md5-hash}

**Given** folder name "my-project"
**When** path hash is "a1b2c3d4e5f6"
**Then** slug is "my-project-a1b2c3d4"

## Story 12.4: Workspace Check Retry (DEV-46)

As a user,
I want workspace existence check to retry on failure,
So that transient network issues don't cause false negatives.

**Acceptance Criteria:**

**Given** workspace existence API call
**When** request fails (network error)
**Then** retry up to 3 times with backoff

**Given** workspace existence API call
**When** returns 404 (not found)
**Then** no retry, workspace confirmed not to exist

**Given** all retries exhausted
**When** still failing
**Then** error: "Could not verify workspace existence"
**And** suggestion to check network and retry

## Interactive vs Non-Interactive

| Scenario | Interactive | Non-Interactive (-y) |
|----------|-------------|----------------------|
| Workspace slug | Prompt with default | Use default |
| Collision detected | Error, suggest alternatives | Error, exit |
| Confirm write | Ask confirmation | Auto-confirm |
| Progress display | Spinners, status | Quiet, errors only |

## CLI Flag Updates

```text
Current:
  --headed    Show browser window during onboarding

Proposed:
  --headed    Show browser window (default: headless)
  -y, --yes   Non-interactive mode, accept all defaults
```

## Compatibility Requirements

- [ ] Existing scripts without -y continue to work (may now prompt)
- [ ] -y flag works with all commands (setup, link)
- [ ] No breaking changes to existing flag behavior

## Risk Mitigation

- **Primary Risk:** Breaking existing automation scripts
- **Mitigation:** -y flag provides explicit non-interactive mode
- **Rollback Plan:** Make non-interactive the default, -i for interactive

## Definition of Done

- [ ] Interactive mode prompts for workspace slug
- [ ] -y flag skips all prompts
- [ ] --headed description updated
- [ ] 8-character hash implemented
- [ ] Workspace check has retry logic

## Related Issues

- DEV-58: Interactive CLI mode by default with -y → Story 12.1
- DEV-47: --headed flag description is misleading → Story 12.2
- DEV-53: Workspace slug uses only 4 hash characters → Story 12.3
- DEV-46: No retry for workspace existence check → Story 12.4
