# Epic 12: CLI Experience

## Epic Goal

Improve command-line user experience with interactive mode, better flag
descriptions, and sensible defaults.

## Epic Description

### Existing System Context

- **Current functionality:** CLI with basic flags, no interactive prompts
- **Technology stack:** Commander.js, Node.js readline
- **Integration points:** CLI parsing, terminal I/O

### Enhancement Details

- **What's being added:** Interactive mode by default, -y for non-interactive
- **Interactive behavior:**
  - Prompt for workspace slug customization
  - Confirm before destructive operations
  - Show progress and status
- **Non-interactive (-y):**
  - Use defaults for all prompts
  - Same logic, auto-accept
- **Success criteria:**
  - Users get helpful prompts in interactive mode
  - Scripts can use -y for automation
  - Flag descriptions are accurate and helpful

## Stories

| Story | Title                    | Priority | Issue  | Status  |
| ----- | ------------------------ | -------- | ------ | ------- |
| 12.1  | Interactive Mode Default | Medium   | DEV-58 | Pending |
| 12.2  | --headed Flag Clarity    | Low      | DEV-47 | Pending |
| 12.3  | 8-Character Hash         | Low      | DEV-53 | Pending |
| 12.4  | Workspace Check Retry    | Low      | DEV-46 | Pending |

### Story Summaries

**12.1 Interactive Mode Default (DEV-58):** Make interactive mode the default.
Add `-y`/`--yes` flag for non-interactive mode that auto-accepts all prompts.

**12.2 --headed Flag Clarity (DEV-47):** Improve `--headed` flag description.
Current description is misleading about when browser window is shown.

**12.3 8-Character Hash (DEV-53):** Change workspace slug hash from 4 to 8
characters for better collision resistance.

**12.4 Workspace Check Retry (DEV-46):** Add retry logic for workspace existence
check API call. Handle transient network failures gracefully.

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
