# Story 9.3: Login Flow for Existing Accounts

Status: ready-for-dev

## Story

As a user re-running setup after partial completion, I want the system to login
instead of signup when agent account exists, So that setup can continue without
failing on duplicate account error.

## Acceptance Criteria

1. **AC1: Detect duplicate account error**
   - Given agent account already exists in Plane
   - When Phase 3 attempts account creation via /sign-up
   - Then signup failure is detected (duplicate email error)

2. **AC2: Switch to login flow**
   - Given signup fails with duplicate email error
   - When error is detected
   - Then flow switches to login with same credentials
   - And login succeeds and flow continues

3. **AC3: Handle login failure**
   - Given login also fails
   - When credentials are incorrect
   - Then clear error message is shown
   - And suggestion to check agent password configuration

## Tasks / Subtasks

- [ ] Task 1: Detect signup failure (AC: #1)
  - [ ] 1.1 Identify duplicate email error pattern in Plane UI
  - [ ] 1.2 Add error detection after signup form submission
  - [ ] 1.3 Capture error message for logging
  - [ ] 1.4 Write tests for error detection

- [ ] Task 2: Implement login fallback (AC: #2)
  - [ ] 2.1 Create `loginAgentAccount()` function
  - [ ] 2.2 Navigate to /sign-in instead of /sign-up
  - [ ] 2.3 Fill same credentials (email, password)
  - [ ] 2.4 Verify login success
  - [ ] 2.5 Write tests for login flow

- [ ] Task 3: Handle login failure (AC: #3)
  - [ ] 3.1 Detect login failure (wrong password)
  - [ ] 3.2 Show clear error: "Agent account exists but login failed"
  - [ ] 3.3 Suggest checking AGENT_PASSWORD configuration
  - [ ] 3.4 Write tests for failure scenario

## Dev Notes

### Flow Logic

```text
createAgentAccount()
        │
        ▼
   Fill /sign-up form
        │
        ▼
   Submit and check result
        │
    ┌───┴───┐
    │       │
 success  failure
    │       │
    │       ▼
    │   Is duplicate email error?
    │       │
    │   ┌───┴───┐
    │   │       │
    │  yes      no
    │   │       │
    │   ▼       ▼
    │  loginAgentAccount()  throw error
    │   │
    │   ▼
    │  success?
    │   │
    │  ┌┴┐
    │  │ │
    │ yes no
    │  │  │
    └──┴──┼───→ continue
          │
          ▼
     show error + suggestion
```

### Error Detection Patterns

**Signup duplicate email error:**

- Look for error message containing "email already exists" or similar
- Check for redirect back to signup form with error state
- May need to inspect Plane source for exact error messages

**Login failure patterns:**

- "Invalid credentials" message
- Redirect back to login form
- Error toast notification

### Existing Browser Patterns

From `src/setup.ts:80-105`:

```typescript
async function createUserAccount(
  page: Page,
  email: string,
  password: string,
  frontendUrl: string,
): Promise<void> {
  await page.goto(`${frontendUrl}/sign-up`);
  await waitForNavigation(page);
  // ... fill form
  await submitButton.click();
  await waitForNavigation(page);
}
```

Modify to return success/failure status and handle errors.

### Implementation Approach

1. Wrap existing `createUserAccount()` with try-catch
2. On failure, check page for duplicate email error
3. If duplicate, call new `loginAgentAccount()` function
4. If login fails, throw descriptive error

### Architecture Compliance

1. **File Location:** Modify `src/setup.ts`
2. **Error Messages:** Use `error()` from logger for failures
3. **Return Type:** Change to
   `Promise<{ success: boolean; method: 'signup' | 'login' }>`

### Testing Standards

1. **Mock scenarios:**
   - Successful signup (existing behavior)
   - Signup fails, login succeeds
   - Signup fails, login fails
2. **Browser mocking:** Mock page responses for each scenario

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Account Types] - Agent
  credentials
- [Source: docs/prd/epic-9.robust-onboarding-detection.md#Story 9.3] -
  Acceptance criteria
- [Source: src/setup.ts:80-105] - Existing createUserAccount function
- **Depends on:** Story 9-2 (Phase structure)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/setup.ts` - Modify createUserAccount(), add loginAgentAccount()
- `src/setup.test.ts` - Add tests for login fallback scenarios
