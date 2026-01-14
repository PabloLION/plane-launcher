# Story 10.1: Configurable Agent Credentials

Status: ready-for-dev

## Story

As an administrator, I want to configure agent account credentials, So that I
can use secure passwords instead of hardcoded defaults.

## Acceptance Criteria

1. **AC1: Environment variable password**
   - Given AGENT_PASSWORD environment variable is set
   - When agent account is created
   - Then the configured password is used

2. **AC2: Default password fallback**
   - Given no environment variable is set
   - When agent account is created
   - Then default password from constants is used

3. **AC3: Dynamic agent email**
   - Given agent email follows pattern
   - When workspace slug is "my-project-a1b2c3d4"
   - Then agent email is "agent-my-project-a1b2c3d4@plane.local"

## Tasks / Subtasks

- [ ] Task 1: Create constants module (AC: #2)
  - [ ] 1.1 Create `src/constants.ts` file
  - [ ] 1.2 Define `DEFAULT_AGENT_PASSWORD`
  - [ ] 1.3 Define `DEFAULT_ADMIN_PASSWORD`
  - [ ] 1.4 Define `AGENT_EMAIL_DOMAIN = "plane.local"`
  - [ ] 1.5 Move constants from `src/setup.ts`

- [ ] Task 2: Implement environment variable reading (AC: #1)
  - [ ] 2.1 Create `getAgentPassword()` function
  - [ ] 2.2 Check `process.env.AGENT_PASSWORD`
  - [ ] 2.3 Fall back to `DEFAULT_AGENT_PASSWORD`
  - [ ] 2.4 Write tests

- [ ] Task 3: Implement dynamic email generation (AC: #3)
  - [ ] 3.1 Create `generateAgentEmail(slug: string)` function
  - [ ] 3.2 Format: `agent-{slug}@plane.local`
  - [ ] 3.3 Update `createUserAccount()` to use dynamic email
  - [ ] 3.4 Write tests

## Dev Notes

### Current Hardcoded Values

From `src/setup.ts:22-24`:

```typescript
const DEFAULT_AGENT_EMAIL = "agent@plane.local";
const DEFAULT_AGENT_PASSWORD = "PlaneAgent123!";
```

These need to be:

1. Moved to constants file
2. Made configurable via environment
3. Email becomes dynamic based on workspace slug

### Credential Resolution Order

```typescript
function getAgentPassword(): string {
  return process.env.AGENT_PASSWORD || DEFAULT_AGENT_PASSWORD;
}

function generateAgentEmail(workspaceSlug: string): string {
  return `agent-${workspaceSlug}@${AGENT_EMAIL_DOMAIN}`;
}
```

### Account Types Reference

| Type  | Email Format               | Password Source                 |
| ----- | -------------------------- | ------------------------------- |
| Admin | `admin@plane.local`        | `ADMIN_PASSWORD` env or default |
| Agent | `agent-{slug}@plane.local` | `AGENT_PASSWORD` env or default |

[Source: docs/decisions/onboarding-flow-decisions.md#Account Types]

### Security Considerations

- Passwords in env vars are not persisted
- Default passwords are for local development only
- Production deployments should always set env vars

### Architecture Compliance

1. **Constants file:** Create `src/constants.ts`
2. **No secrets in code:** Env vars for passwords
3. **Backward compatible:** Default values match current behavior

### Testing Standards

1. **Mock env vars:** Test with and without env vars
2. **Email format:** Validate slug → email transformation
3. **Edge cases:** Empty slug, special characters

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Account Types] -
  Credential patterns
- [Source: src/setup.ts:22-24] - Current hardcoded values

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/constants.ts` (new) - All credential constants
- `src/setup.ts` - Update to use constants and env vars
- `src/constants.test.ts` (new) - Tests for credential resolution
