# Story 9.1: Fresh Instance Detection

Status: ready-for-dev

## Story

As a user running setup, I want the system to detect whether my Plane instance
is fresh or existing, So that the correct onboarding flow is executed
automatically.

## Acceptance Criteria

1. **AC1: Fresh detection API call**
   - Given Plane is running and healthy
   - When setup command starts Phase 2
   - Then GET /api/instances/ is called (no auth required)
   - And is_setup_done field is extracted from response

2. **AC2: Routing based on detection**
   - Given is_setup_done=false (fresh Plane)
   - When Phase 2 executes
   - Then flow routes to admin creation

3. **AC3: Skip admin for existing**
   - Given is_setup_done=true (existing Plane)
   - When Phase 2 executes
   - Then admin creation is skipped entirely
   - And flow proceeds directly to Phase 3

4. **AC4: Transient error handling**
   - Given the API call fails with transient error (network, timeout)
   - When error is detected
   - Then retry with exponential backoff (NFR6)
   - And after max retries, show clear error message

## Tasks / Subtasks

- [ ] Task 1: Add instance status API function (AC: #1)
  - [ ] 1.1 Create `InstanceStatus` interface in `types.ts`
  - [ ] 1.2 Add `checkInstanceStatus()` in `plane-api.ts`
  - [ ] 1.3 Handle no-auth request (different from authenticated API calls)
  - [ ] 1.4 Write unit tests for the new function

- [ ] Task 2: Implement retry with exponential backoff (AC: #4)
  - [ ] 2.1 Create `retryWithBackoff<T>()` utility function
  - [ ] 2.2 Configure max retries (3) and initial delay (1s)
  - [ ] 2.3 Integrate with `checkInstanceStatus()`
  - [ ] 2.4 Write tests for retry behavior

- [ ] Task 3: Integrate into setup flow (AC: #2, #3)
  - [ ] 3.1 Add Phase 2 logic to `launcher.ts` or new `phase2.ts`
  - [ ] 3.2 Route to admin creation when `is_setup_done=false`
  - [ ] 3.3 Skip to Phase 3 when `is_setup_done=true`
  - [ ] 3.4 Write integration tests

## Dev Notes

### Existing Code Patterns

**API Client Pattern** (from `src/plane-api.ts:29-51`):

```typescript
async function apiRequest<T>(
  config: ApiClientConfig,
  path: string,
): Promise<T | null> {
  const url = `${config.backendUrl}${path}`;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), API_TIMEOUT_MS);
  // ... fetch with X-API-Key header
}
```

**Key difference for this story:** The `/api/instances/` endpoint requires NO
authentication. Create a separate function or modify `apiRequest` to handle
unauthenticated requests.

**Logger Usage** (from `src/logger.ts`):

```typescript
import { info, warn } from "./logger.js";
info(`Found existing workspace: ${result.name}`);
warn(`Browser onboarding failed: ${err}`);
```

### API Endpoint Details

**Endpoint:** `GET /api/instances/`

- **Auth Required:** No
- **Response Structure:**

```json
{
  "instance": {
    "is_setup_done": false
  }
}
```

- **Fresh Plane:** `is_setup_done = false`
- **Existing Plane:** `is_setup_done = true`

[Source: docs/decisions/onboarding-flow-decisions.md#Fresh Instance Detection]

### Architecture Compliance

1. **File Location:** New code in `src/plane-api.ts` for API function
2. **Naming Convention:** Use `checkInstanceStatus()` following existing pattern
   (`checkWorkspaceAccess()`)
3. **Error Handling:** Return `null` on failure (matches existing pattern), let
   caller handle retry
4. **Type Safety:** Add interface to `src/types.ts` or inline in `plane-api.ts`

### Retry Implementation

Exponential backoff formula:

```text
delay = min(initialDelay * 2^attempt, maxDelay)
```

Recommended config:

- Initial delay: 1000ms
- Max delay: 10000ms
- Max retries: 3
- Total max wait: ~15 seconds

### Testing Standards

1. **Unit tests:** Mock fetch for API response scenarios
2. **Test file:** `src/plane-api.test.ts` (already exists, add tests)
3. **Test scenarios:**
   - Fresh instance (is_setup_done=false)
   - Existing instance (is_setup_done=true)
   - Network failure with retry
   - Timeout handling
   - Max retries exceeded

### Project Structure Notes

- All source files in `src/` (flat structure, no subdirectories)
- Tests colocated: `*.test.ts` next to source files
- Imports use `.js` extension (ESM)
- TypeScript with strict mode

### Implementation Sequence

1. Start with `InstanceStatus` type definition
2. Implement `checkInstanceStatus()` function
3. Add retry wrapper (reusable for other operations)
4. Integrate into launcher flow
5. Write tests throughout

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Fresh Instance
  Detection] - API endpoint details
- [Source: docs/decisions/onboarding-flow-decisions.md#Phase Structure] - Phase
  2 responsibility
- [Source: docs/prd/epic-9.robust-onboarding-detection.md#Story 9.1] -
  Acceptance criteria
- [Source: src/plane-api.ts] - Existing API client pattern
- [Source: src/types.ts] - Type definitions location

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/types.ts` - Add InstanceStatus interface
- `src/plane-api.ts` - Add checkInstanceStatus() function
- `src/plane-api.test.ts` - Add tests for new function
- `src/retry.ts` (optional) - Reusable retry utility
- `src/launcher.ts` or `src/phase2.ts` - Integration point
