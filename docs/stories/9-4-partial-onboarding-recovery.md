# Story 9.4: Partial Onboarding Recovery

Status: ready-for-dev

## Story

As a user whose previous setup was interrupted, I want setup to resume from
where it left off, So that I don't have to manually clean up partial state.

## Acceptance Criteria

1. **AC1: Resume after agent creation**
   - Given agent account exists but workspace does not
   - When setup runs
   - Then account creation is skipped (login instead)
   - And workspace creation proceeds normally

2. **AC2: Detect existing workspace**
   - Given workspace exists (detected by description containing current path)
   - When setup runs
   - Then error is shown: "Workspace already exists for this directory"
   - And suggestion to use link command instead

3. **AC3: Resume token generation**
   - Given workspace exists but API token missing
   - When setup runs
   - Then token generation proceeds
   - And existing workspace is used

## Tasks / Subtasks

- [ ] Task 1: Implement state detection (AC: #1, #2, #3)
  - [ ] 1.1 Check if agent account exists (try login)
  - [ ] 1.2 Check if workspace exists via API
  - [ ] 1.3 Check workspace description for path match
  - [ ] 1.4 Check if API token exists in .mcp.json
  - [ ] 1.5 Write tests for state detection

- [ ] Task 2: Implement skip logic (AC: #1)
  - [ ] 2.1 Skip signup, use login when agent exists
  - [ ] 2.2 Continue to workspace creation
  - [ ] 2.3 Write tests for skip behavior

- [ ] Task 3: Implement collision detection (AC: #2)
  - [ ] 3.1 Parse workspace description for "Path: ..."
  - [ ] 3.2 Compare with current working directory
  - [ ] 3.3 Show error if same path (recovery) vs different path (collision)
  - [ ] 3.4 Suggest `link` command for recovery
  - [ ] 3.5 Write tests for collision scenarios

- [ ] Task 4: Implement token-only flow (AC: #3)
  - [ ] 4.1 Detect workspace exists but no token
  - [ ] 4.2 Skip to token generation step
  - [ ] 4.3 Write tests for token-only scenario

## Dev Notes

### State Machine

```text
┌─────────────────┬──────────────┬─────────────┬──────────────────┐
│ Agent Account   │ Workspace    │ API Token   │ Action           │
├─────────────────┼──────────────┼─────────────┼──────────────────┤
│ Does not exist  │ -            │ -           │ Full flow        │
│ Exists          │ Does not     │ -           │ Login → create   │
│ Exists          │ Exists       │ Missing     │ Login → token    │
│ Exists          │ Exists       │ Exists      │ Error: use link  │
└─────────────────┴──────────────┴─────────────┴──────────────────┘
```

### Workspace Path Detection

Workspace description format: `Path: /Users/pablo/projects/my-project`

```typescript
function extractPathFromDescription(description: string): string | null {
  const match = description.match(/^Path: (.+)$/m);
  return match ? match[1] : null;
}

function isRecovery(workspace: Workspace, currentPath: string): boolean {
  const storedPath = extractPathFromDescription(workspace.description);
  return storedPath === currentPath;
}
```

### Recovery vs Collision

- **Recovery:** Same workspace slug, same path → User lost .mcp.json, wants to
  reconnect
- **Collision:** Same workspace slug, different path → Two projects with same
  folder name

For both cases in `setup` command: Error + suggest `link`

### API Endpoints for Detection

1. **Workspace exists:** `GET /api/v1/workspaces/{slug}/` (requires auth)
2. **Token exists:** Check .mcp.json file locally

### Existing Patterns

From `src/plane-api.ts:57-69`:

```typescript
export async function getWorkspaceBySlug(
  config: ApiClientConfig,
  slug: string,
): Promise<PlaneWorkspace | null> {
  const result = await apiRequest<PlaneWorkspace>(
    config,
    `/api/v1/workspaces/${slug}/`,
  );
  return result;
}
```

Need to extend to fetch workspace with description field.

### Architecture Compliance

1. **State detection:** Add to `src/plane-api.ts` or new
   `src/state-detection.ts`
2. **Flow control:** Modify `src/launcher.ts` Phase 3 entry
3. **Error messages:** Clear, actionable suggestions

### Testing Standards

1. **State combinations:** Test all 4 state combinations
2. **Path matching:** Test exact path comparison
3. **Edge cases:** Empty description, malformed path

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Workspace Path Storage] -
  Path format
- [Source: docs/decisions/onboarding-flow-decisions.md#Collision Handling] -
  Recovery vs collision
- [Source: docs/prd/epic-9.robust-onboarding-detection.md#Story 9.4] -
  Acceptance criteria
- [Source: src/plane-api.ts:57-69] - Existing workspace lookup
- **Depends on:** Story 9-3 (login flow)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/plane-api.ts` - Extend workspace lookup with description
- `src/launcher.ts` - State detection and flow control
- `src/plane-api.test.ts` - Tests for workspace detection
- `src/launcher.test.ts` - Tests for recovery scenarios
