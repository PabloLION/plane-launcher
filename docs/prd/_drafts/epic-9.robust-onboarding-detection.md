# Epic 9: Robust Onboarding Detection

## Epic Goal

Make onboarding work for ALL scenarios - both fresh Plane instances and existing
ones with accounts already created.

## Epic Description

### Existing System Context

- **Current functionality:** Browser onboarding assumes fresh Plane (always tries
  signup)
- **Technology stack:** TypeScript, Playwright for browser automation
- **Integration points:** Plane `/api/instances/` endpoint, browser signup/login
  flows

### Enhancement Details

- **What's being added:** Fresh vs existing Plane detection and appropriate flow
  routing
- **Detection logic:**
  - `GET /api/instances/` returns `is_setup_done` boolean (no auth required)
  - `is_setup_done=false` → fresh Plane, needs admin creation (Phase 2)
  - `is_setup_done=true` → existing Plane, skip admin creation
- **Phase boundary:** This epic covers Phase 2. Phase 3 (agent/workspace/token)
  only runs after Phase 2 passes.
- **Success criteria:**
  - Fresh Plane: Create admin account, then proceed to Phase 3
  - Existing Plane: Skip admin creation, proceed to Phase 3
  - Partial state recovery: Detect and resume from where onboarding failed

## Stories

| Story | Title                            | Priority | Issue  | Status  |
| ----- | -------------------------------- | -------- | ------ | ------- |
| 9.1   | Fresh Instance Detection         | High     | DEV-50 | Pending |
| 9.2   | Handle Existing Plane            | High     | DEV-36 | Pending |
| 9.3   | Login Flow for Existing Accounts | High     | DEV-37 | Pending |
| 9.4   | Partial Onboarding Recovery      | High     | DEV-51 | Pending |
| 9.5   | workspaceExists Edge Case        | Medium   | DEV-43 | Pending |

### Story Summaries

**9.1 Fresh Instance Detection (DEV-50):** Implement API call to
`GET /api/instances/` to check `is_setup_done` flag. No authentication required.

**9.2 Handle Existing Plane (DEV-36):** When `is_setup_done=true`, skip admin
creation and proceed directly to agent/workspace/token flow.

**9.3 Login Flow for Existing Accounts (DEV-37):** When agent account already
exists, use login flow instead of signup. Detect via signup failure or API check.

**9.4 Partial Onboarding Recovery (DEV-51):** Detect partially completed
onboarding (e.g., agent created but no workspace) and resume from correct step.

**9.5 workspaceExists Edge Case (DEV-43):** Handle `workspaceExists=null`
correctly - don't incorrectly trigger browser onboarding.

## Phase 2 Flow

```text
┌─────────────────────────────────────────────────────┐
│ Phase 2: Fresh Detection + Admin                    │
│ Entry: Phase 1 passed (Plane healthy)               │
└───────────────────────────┬─────────────────────────┘
                            │
                            ▼
┌─────────────────────────────────────────────────────┐
│ 2.1 Check fresh status (API)            [DEV-50]    │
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
                    is_fresh=false
```

## Compatibility Requirements

- [ ] Existing setup command continues to work
- [ ] No breaking changes for users with fresh Plane
- [ ] Graceful handling of API errors (fallback behavior)

## Risk Mitigation

- **Primary Risk:** API endpoint changes in future Plane versions
- **Mitigation:** Version detection, graceful fallback to browser-based detection
- **Rollback Plan:** Disable detection, always attempt signup (current behavior)

## Definition of Done

- [ ] Fresh detection implemented and tested
- [ ] Existing Plane handled correctly
- [ ] Login flow works for existing accounts
- [ ] Partial state recovery tested
- [ ] Edge cases documented

## Related Issues

- DEV-50: No detection mechanism for fresh vs existing Plane → Story 9.1
- DEV-36: Browser onboarding assumes fresh Plane instance → Story 9.2
- DEV-37: No login flow for existing accounts → Story 9.3
- DEV-51: No recovery from partial onboarding state → Story 9.4
- DEV-43: workspaceExists=null incorrectly triggers browser onboarding → Story 9.5
