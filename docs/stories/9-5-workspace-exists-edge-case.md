# Story 9.5: workspaceExists Edge Case

Status: ready-for-dev

## Story

As a user, I want workspaceExists=null to be handled correctly, So that browser
onboarding is not incorrectly triggered.

## Acceptance Criteria

1. **AC1: Handle null response**
   - Given workspace check API returns null
   - When evaluating workspace existence
   - Then null is treated as "unknown", not "does not exist"
   - And additional check is performed before proceeding

2. **AC2: Handle empty response**
   - Given workspace check returns empty response
   - When evaluating workspace existence
   - Then same handling as null case

## Tasks / Subtasks

- [ ] Task 1: Define workspace existence states (AC: #1, #2)
  - [ ] 1.1 Create enum: `exists | does_not_exist | unknown`
  - [ ] 1.2 Map API responses to states
  - [ ] 1.3 Update function return types

- [ ] Task 2: Handle unknown state (AC: #1, #2)
  - [ ] 2.1 On `unknown`, attempt alternative detection
  - [ ] 2.2 Try listing workspaces if available
  - [ ] 2.3 Fall back to browser-based check if API fails
  - [ ] 2.4 Write tests for unknown state handling

- [ ] Task 3: Update flow logic (AC: #1, #2)
  - [ ] 3.1 Change boolean checks to enum checks
  - [ ] 3.2 Add logging for unknown state
  - [ ] 3.3 Write integration tests

## Dev Notes

### Current Problem

From `src/plane-api.ts:117-126`:

```typescript
export async function checkWorkspaceAccess(
  config: ApiClientConfig,
  slug: string,
): Promise<{ exists: boolean; workspace: PlaneWorkspace | null }> {
  const workspace = await getWorkspaceBySlug(config, slug);
  return {
    exists: workspace !== null, // ← Problem: null could mean error OR not exists
    workspace,
  };
}
```

`null` is returned for BOTH:

- Workspace genuinely doesn't exist (404)
- API error (network, timeout, 500)

### Solution: Tri-state Response

```typescript
type WorkspaceExistence = "exists" | "does_not_exist" | "unknown";

interface WorkspaceCheckResult {
  existence: WorkspaceExistence;
  workspace: PlaneWorkspace | null;
  error?: string;
}
```

### API Response Mapping

| HTTP Status   | Existence State  |
| ------------- | ---------------- |
| 200 + data    | `exists`         |
| 404           | `does_not_exist` |
| Network error | `unknown`        |
| Timeout       | `unknown`        |
| 500           | `unknown`        |
| Empty body    | `unknown`        |

### Fallback Strategy for Unknown

1. **Retry once** with fresh connection
2. If still unknown, **warn user** but continue
3. Browser flow will handle if workspace doesn't exist
4. If workspace exists, browser will detect during creation

### Implementation

```typescript
export async function checkWorkspaceAccess(
  config: ApiClientConfig,
  slug: string,
): Promise<WorkspaceCheckResult> {
  try {
    const res = await fetch(url, { headers, signal });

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

    const data = await res.json();
    if (!data || !data.id) {
      return { existence: "unknown", workspace: null, error: "Empty response" };
    }

    return { existence: "exists", workspace: data };
  } catch (err) {
    return { existence: "unknown", workspace: null, error: err.message };
  }
}
```

### Architecture Compliance

1. **File Location:** Modify `src/plane-api.ts`
2. **Type Safety:** Add new types to `src/types.ts`
3. **Backward Compatibility:** Update callers to handle new return type

### Testing Standards

1. **Mock HTTP responses:** 200, 404, 500, timeout
2. **Mock empty/malformed responses**
3. **Test fallback behavior**

### References

- [Source: docs/prd/epic-9.robust-onboarding-detection.md#Story 9.5] -
  Acceptance criteria
- [Source: src/plane-api.ts:117-126] - Current implementation to fix
- **Depends on:** Story 9-1 (API patterns)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/types.ts` - Add WorkspaceExistence type
- `src/plane-api.ts` - Update checkWorkspaceAccess()
- `src/plane-api.test.ts` - Add tests for edge cases
- `src/launcher.ts` - Update callers to handle tri-state
