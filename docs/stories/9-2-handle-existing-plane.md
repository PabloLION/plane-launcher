# Story 9.2: Handle Existing Plane

Status: ready-for-dev

## Story

As a user with an existing Plane instance, I want setup to skip admin creation,
So that I don't get errors trying to create duplicate accounts.

## Acceptance Criteria

1. **AC1: Skip admin for existing Plane**
   - Given is_setup_done=true (existing Plane)
   - When Phase 2 executes
   - Then admin creation is skipped entirely
   - And flow proceeds directly to Phase 3

2. **AC2: Create admin for fresh Plane**
   - Given is_setup_done=false (fresh Plane)
   - When Phase 2 executes
   - Then admin account is created via browser
   - And admin credentials use configured values (admin@plane.local)

## Tasks / Subtasks

- [ ] Task 1: Implement Phase 2 branching logic (AC: #1, #2)
  - [ ] 1.1 Create Phase 2 entry point function
  - [ ] 1.2 Call `checkInstanceStatus()` from Story 9-1
  - [ ] 1.3 Branch on `is_setup_done` value
  - [ ] 1.4 Write tests for both branches

- [ ] Task 2: Implement admin creation for fresh Plane (AC: #2)
  - [ ] 2.1 Add `createAdminAccount()` browser function
  - [ ] 2.2 Use admin credentials: `admin@plane.local` / `ADMIN_PASSWORD`
  - [ ] 2.3 Navigate to initial setup flow (not /sign-up)
  - [ ] 2.4 Write browser automation tests

- [ ] Task 3: Integrate with Phase 3 entry (AC: #1)
  - [ ] 3.1 Pass `is_fresh=false` to Phase 3
  - [ ] 3.2 Ensure Phase 3 never creates admin
  - [ ] 3.3 Write integration tests

## Dev Notes

### Dependencies

**Depends on Story 9-1:** Uses `checkInstanceStatus()` function from Story 9-1.

### Account Types Reference

| Type  | Email Format                         | Password                  | Purpose                                           |
| ----- | ------------------------------------ | ------------------------- | ------------------------------------------------- |
| Admin | `admin@plane.local`                  | `ADMIN_PASSWORD` constant | Instance Admin (god-mode), one per Plane instance |
| Agent | `agent-{workspace-slug}@plane.local` | `AGENT_PASSWORD` constant | MCP access, one per workspace                     |

[Source: docs/decisions/onboarding-flow-decisions.md#Account Types]

### Phase 2 Flow

```text
Phase 2 Entry (Plane healthy)
         │
         ▼
    Check fresh status
    (GET /api/instances/)
         │
    ┌────┴────┐
    │         │
is_setup_done is_setup_done
  =false       =true
    │           │
    ▼           │
Create admin    │
(browser)       │
    │           │
    └─────┬─────┘
          │
          ▼
    [Phase 3 Entry]
    is_fresh=false
```

[Source: docs/prd/epic-9.robust-onboarding-detection.md#Phase 2 Flow]

### Admin Creation Flow (Fresh Plane)

For fresh Plane, the admin creation happens via initial setup wizard, NOT
/sign-up:

1. Navigate to frontend URL (redirects to setup wizard)
2. Fill admin email: `admin@plane.local`
3. Fill admin password: `ADMIN_PASSWORD`
4. Complete setup wizard steps

**Note:** This is different from agent account creation which uses /sign-up.

### Existing Browser Pattern

From `src/setup.ts`:

```typescript
async function createUserAccount(
  page: Page,
  email: string,
  password: string,
  frontendUrl: string,
): Promise<void> {
  await page.goto(`${frontendUrl}/sign-up`);
  // ... fill form and submit
}
```

Create similar `createAdminAccount()` but for initial setup wizard.

### Architecture Compliance

1. **File Location:** Admin creation in `src/setup.ts` or new `src/admin.ts`
2. **Constants:** Add `ADMIN_EMAIL`, `ADMIN_PASSWORD` to constants file
3. **Phase Structure:** Phase 2 logic in `src/launcher.ts` or new
   `src/phases/phase2.ts`

### Testing Standards

1. **Unit tests:** Mock `checkInstanceStatus()` return values
2. **Browser tests:** Mock Playwright page interactions
3. **Test scenarios:**
   - Fresh Plane → admin created
   - Existing Plane → admin skipped
   - Phase 3 receives correct `is_fresh` flag

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Account Types] - Admin
  credentials
- [Source: docs/decisions/onboarding-flow-decisions.md#Phase Structure] - Phase
  2/3 separation
- [Source: docs/prd/epic-9.robust-onboarding-detection.md#Story 9.2] -
  Acceptance criteria
- [Source: src/setup.ts:80-105] - Existing browser account creation pattern
- **Depends on:** Story 9-1 (checkInstanceStatus function)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/setup.ts` or `src/admin.ts` - Add createAdminAccount() function
- `src/constants.ts` (new) - ADMIN_EMAIL, ADMIN_PASSWORD
- `src/launcher.ts` - Phase 2 branching logic
- `src/setup.test.ts` - Tests for admin creation
