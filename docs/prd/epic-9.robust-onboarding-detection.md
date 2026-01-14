# Epic 9: Robust Onboarding Detection

Make onboarding work for ALL scenarios - both fresh Plane instances and
existing ones with accounts already created.

## Story 9.1: Fresh Instance Detection (DEV-50)

As a user running setup,
I want the system to detect whether my Plane instance is fresh or existing,
So that the correct onboarding flow is executed automatically.

**Acceptance Criteria:**

**Given** Plane is running and healthy
**When** setup command starts Phase 2
**Then** GET /api/instances/ is called (no auth required)
**And** is_setup_done field is extracted from response
**And** is_setup_done=false routes to admin creation
**And** is_setup_done=true skips admin creation

**Given** the API call fails
**When** error is transient (network, timeout)
**Then** retry with exponential backoff (NFR6)
**And** after max retries, show clear error message

## Story 9.2: Handle Existing Plane (DEV-36)

As a user with an existing Plane instance,
I want setup to skip admin creation,
So that I don't get errors trying to create duplicate accounts.

**Acceptance Criteria:**

**Given** is_setup_done=true (existing Plane)
**When** Phase 2 executes
**Then** admin creation is skipped entirely
**And** flow proceeds directly to Phase 3

**Given** is_setup_done=false (fresh Plane)
**When** Phase 2 executes
**Then** admin account is created via browser
**And** admin credentials use configured values (admin@plane.local)

## Story 9.3: Login Flow for Existing Accounts (DEV-37)

As a user re-running setup after partial completion,
I want the system to login instead of signup when agent account exists,
So that setup can continue without failing on duplicate account error.

**Acceptance Criteria:**

**Given** agent account already exists in Plane
**When** Phase 3 attempts account creation
**Then** signup failure is detected (duplicate email error)
**And** flow switches to login with same credentials
**And** login succeeds and flow continues

**Given** login also fails
**When** credentials are incorrect
**Then** clear error message is shown
**And** suggestion to check agent password configuration

## Story 9.4: Partial Onboarding Recovery (DEV-51)

As a user whose previous setup was interrupted,
I want setup to resume from where it left off,
So that I don't have to manually clean up partial state.

**Acceptance Criteria:**

**Given** agent account exists but workspace does not
**When** setup runs
**Then** account creation is skipped (login instead)
**And** workspace creation proceeds normally

**Given** workspace exists (detected by description containing current path)
**When** setup runs
**Then** error is shown: "Workspace already exists for this directory"
**And** suggestion to use link command instead

**Given** workspace exists but API token missing
**When** setup runs
**Then** token generation proceeds
**And** existing workspace is used

## Story 9.5: workspaceExists Edge Case (DEV-43)

As a user,
I want workspaceExists=null to be handled correctly,
So that browser onboarding is not incorrectly triggered.

**Acceptance Criteria:**

**Given** workspace check API returns null
**When** evaluating workspace existence
**Then** null is treated as "unknown", not "does not exist"
**And** additional check is performed before proceeding

**Given** workspace check returns empty response
**When** evaluating workspace existence
**Then** same handling as null case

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
