# Story 10.3: Retry Mechanism

Status: ready-for-dev

## Story

As a user on unreliable network, I want browser operations to retry on failure,
So that transient issues don't cause setup to fail.

## Acceptance Criteria

1. **AC1: Retry transient failures**
   - Given browser operation fails
   - When error is transient (timeout, network)
   - Then operation is retried with exponential backoff
   - And max 3 retries with 1s, 2s, 4s delays

2. **AC2: No retry for permanent failures**
   - Given browser operation fails
   - When error is permanent (element not found after wait)
   - Then no retry, immediate failure with clear message

3. **AC3: Exhausted retries**
   - Given all retries exhausted
   - When operation still fails
   - Then helpful error message shown
   - And suggestion to retry with --headed for debugging

## Tasks / Subtasks

- [ ] Task 1: Create retry utility (AC: #1)
  - [ ] 1.1 Create `src/retry.ts` module
  - [ ] 1.2 Implement `retryWithBackoff<T>()` generic function
  - [ ] 1.3 Configure: maxRetries=3, initialDelay=1000ms
  - [ ] 1.4 Implement exponential backoff: 1s, 2s, 4s
  - [ ] 1.5 Write tests

- [ ] Task 2: Classify error types (AC: #1, #2)
  - [ ] 2.1 Create `isTransientError(error)` function
  - [ ] 2.2 Transient: timeout, network, navigation
  - [ ] 2.3 Permanent: element not found, assertion
  - [ ] 2.4 Write tests for classification

- [ ] Task 3: Apply to browser operations (AC: #1)
  - [ ] 3.1 Wrap `createUserAccount()` with retry
  - [ ] 3.2 Wrap `createWorkspace()` with retry
  - [ ] 3.3 Wrap `generateApiToken()` with retry
  - [ ] 3.4 Write integration tests

- [ ] Task 4: Improve error messages (AC: #3)
  - [ ] 4.1 Include retry count in messages
  - [ ] 4.2 Add --headed suggestion on final failure
  - [ ] 4.3 Log each retry attempt
  - [ ] 4.4 Write tests for messages

## Dev Notes

### Retry Utility Implementation

```typescript
interface RetryOptions {
  maxRetries: number;
  initialDelayMs: number;
  maxDelayMs: number;
  shouldRetry: (error: Error) => boolean;
  onRetry?: (attempt: number, error: Error) => void;
}

async function retryWithBackoff<T>(
  operation: () => Promise<T>,
  options: RetryOptions,
): Promise<T> {
  let lastError: Error;

  for (let attempt = 0; attempt <= options.maxRetries; attempt++) {
    try {
      return await operation();
    } catch (error) {
      lastError = error as Error;

      if (attempt === options.maxRetries || !options.shouldRetry(lastError)) {
        throw lastError;
      }

      const delay = Math.min(
        options.initialDelayMs * Math.pow(2, attempt),
        options.maxDelayMs,
      );

      options.onRetry?.(attempt + 1, lastError);
      await sleep(delay);
    }
  }

  throw lastError!;
}
```

### Error Classification

```typescript
function isTransientError(error: Error): boolean {
  const message = error.message.toLowerCase();

  // Transient patterns
  if (message.includes("timeout")) return true;
  if (message.includes("network")) return true;
  if (message.includes("econnrefused")) return true;
  if (message.includes("econnreset")) return true;
  if (message.includes("navigation")) return true;

  // Permanent patterns - do NOT retry
  if (message.includes("element not found")) return false;
  if (message.includes("assertion")) return false;
  if (message.includes("strict mode violation")) return false;

  // Default: assume transient
  return true;
}
```

### Retry Configuration

| Setting        | Value | Rationale                                  |
| -------------- | ----- | ------------------------------------------ |
| maxRetries     | 3     | Balance between patience and failure speed |
| initialDelayMs | 1000  | Give server time to recover                |
| maxDelayMs     | 10000 | Don't wait too long                        |
| Total max wait | ~7s   | 1 + 2 + 4 = 7 seconds                      |

### Error Message Template

```typescript
function formatFinalError(
  operation: string,
  attempts: number,
  error: Error,
): string {
  return `
${operation} failed after ${attempts} attempts.
Last error: ${error.message}

Troubleshooting:
1. Check if Plane is running: docker ps
2. Try with visible browser: plane-launcher setup --headed
3. Check network connectivity to ${frontendUrl}
`.trim();
}
```

### Existing Patterns

Current `src/setup.ts` has no retry logic - operations fail immediately.

### Architecture Compliance

1. **Reusable utility:** `src/retry.ts` usable by API and browser
2. **Logging:** Use `info()` and `warn()` for retry status
3. **Configuration:** Constants for retry params

### Testing Standards

1. **Mock failures:** Simulate timeout, network errors
2. **Verify retry count:** Assert correct number of attempts
3. **Verify delays:** Assert exponential backoff timing
4. **Test success after retry:** Operation succeeds on 2nd/3rd try

### References

- [Source: docs/prd/epic-10.browser-automation-hardening.md#Story 10.3] -
  Requirements
- [Source: src/setup.ts] - Current functions to wrap
- **Reused by:** Story 9-1 (API retry)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/retry.ts` (new) - Retry utility
- `src/retry.test.ts` (new) - Tests for retry logic
- `src/setup.ts` - Wrap operations with retry
- `src/setup.test.ts` - Integration tests
