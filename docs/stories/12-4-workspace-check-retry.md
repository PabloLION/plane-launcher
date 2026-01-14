# Story 12.4: Workspace Check Retry

Status: ready-for-dev

## Story

As a user, I want workspace existence check to retry on failure, So that
transient network issues don't cause false negatives.

## Acceptance Criteria

1. **AC1: Retry on network error**
   - Given workspace existence API call
   - When request fails (network error)
   - Then retry up to 3 times with backoff

2. **AC2: No retry on 404**
   - Given workspace existence API call
   - When returns 404 (not found)
   - Then no retry, workspace confirmed not to exist

3. **AC3: Final error message**
   - Given all retries exhausted
   - When still failing
   - Then error: "Could not verify workspace existence"
   - And suggestion to check network and retry

## Tasks / Subtasks

- [ ] Task 1: Integrate retry utility (AC: #1)
  - [ ] 1.1 Import retryWithBackoff from Story 10.3
  - [ ] 1.2 Wrap checkWorkspaceAccess() with retry
  - [ ] 1.3 Configure 3 retries with 1s, 2s, 4s delays
  - [ ] 1.4 Write tests

- [ ] Task 2: Implement 404 bypass (AC: #2)
  - [ ] 2.1 Detect 404 response specifically
  - [ ] 2.2 Return immediately without retry
  - [ ] 2.3 Return "does_not_exist" state
  - [ ] 2.4 Write tests

- [ ] Task 3: Improve error messages (AC: #3)
  - [ ] 3.1 Format final error with retry count
  - [ ] 3.2 Add network check suggestion
  - [ ] 3.3 Add manual retry suggestion
  - [ ] 3.4 Write tests

## Dev Notes

### Current Implementation

From `src/plane-api.ts:117-126`:

```typescript
export async function checkWorkspaceAccess(
  config: ApiClientConfig,
  slug: string,
): Promise<{ exists: boolean; workspace: PlaneWorkspace | null }> {
  const workspace = await getWorkspaceBySlug(config, slug);
  return {
    exists: workspace !== null,
    workspace,
  };
}
```

No retry logic - fails immediately on any error.

### Updated Implementation

```typescript
import { retryWithBackoff, isTransientError } from "./retry.js";

export async function checkWorkspaceAccess(
  config: ApiClientConfig,
  slug: string,
): Promise<WorkspaceCheckResult> {
  return retryWithBackoff(
    async () => {
      const result = await checkWorkspaceAccessOnce(config, slug);

      // 404 = definitively does not exist, don't retry
      if (result.existence === "does_not_exist") {
        return result;
      }

      // Error = throw to trigger retry
      if (result.existence === "unknown") {
        throw new Error(result.error || "Unknown error");
      }

      return result;
    },
    {
      maxRetries: 3,
      initialDelayMs: 1000,
      maxDelayMs: 4000,
      shouldRetry: (error) => isTransientError(error),
      onRetry: (attempt, error) => {
        warn(`Workspace check failed (attempt ${attempt}): ${error.message}`);
      },
    },
  );
}

async function checkWorkspaceAccessOnce(
  config: ApiClientConfig,
  slug: string,
): Promise<WorkspaceCheckResult> {
  try {
    const res = await fetch(`${config.backendUrl}/api/v1/workspaces/${slug}/`, {
      headers: { "X-API-Key": config.apiKey },
    });

    if (res.status === 404) {
      return { existence: "does_not_exist", workspace: null };
    }

    if (!res.ok) {
      return {
        existence: "unknown",
        workspace: null,
        error: `HTTP ${res.status}`,
      };
    }

    const workspace = await res.json();
    return { existence: "exists", workspace };
  } catch (error) {
    return {
      existence: "unknown",
      workspace: null,
      error: (error as Error).message,
    };
  }
}
```

### Error Message Format

```typescript
function formatWorkspaceCheckError(slug: string, attempts: number): string {
  return `
Could not verify workspace "${slug}" existence after ${attempts} attempts.

Possible causes:
1. Network connectivity issues
2. Plane server not responding
3. API key permissions

Suggestions:
1. Check network: ping localhost:3000
2. Check Plane status: docker ps
3. Retry: plane-launcher setup
`.trim();
}
```

### Retry vs No-Retry Responses

| HTTP Status   | Meaning             | Retry?          |
| ------------- | ------------------- | --------------- |
| 200           | Workspace exists    | No (success)    |
| 404           | Workspace not found | No (definitive) |
| 401/403       | Auth error          | No (permanent)  |
| 500           | Server error        | Yes (transient) |
| Network error | Connection failed   | Yes (transient) |
| Timeout       | Request timed out   | Yes (transient) |

### Dependencies

- **Story 10.3:** Retry mechanism (retryWithBackoff function)
- **Story 9.5:** Tri-state workspace existence (WorkspaceCheckResult type)

### Architecture Compliance

1. **Reuse:** Use retry utility from Story 10.3
2. **Types:** Use WorkspaceCheckResult from Story 9.5
3. **Logging:** Use warn() for retry attempts

### Testing Standards

1. **Mock responses:** 200, 404, 500, timeout
2. **Retry count:** Verify correct number of retries
3. **404 bypass:** Verify no retry on 404
4. **Final error:** Verify message format

### References

- [Source: docs/prd/epic-12.cli-experience.md#Story 12.4] - Requirements
- [Source: src/plane-api.ts:117-126] - Current implementation
- **Depends on:** Story 10.3 (retry mechanism)
- **Depends on:** Story 9.5 (tri-state result type)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/plane-api.ts` - Add retry to checkWorkspaceAccess()
- `src/plane-api.test.ts` - Tests for retry behavior
