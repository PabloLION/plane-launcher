# Story 12.3: 8-Character Hash

Status: ready-for-dev

## Story

As a user, I want longer hash in workspace slug, So that collision probability
is lower.

## Acceptance Criteria

1. **AC1: Hash length increased**
   - Given workspace slug generation
   - When hash is computed
   - Then 8 characters used (was 4)
   - And format: {folder-name}-{8-char-md5-hash}

2. **AC2: Example format**
   - Given folder name "my-project"
   - When path hash is "a1b2c3d4e5f6..."
   - Then slug is "my-project-a1b2c3d4"

## Tasks / Subtasks

- [ ] Task 1: Update hash length (AC: #1, #2)
  - [ ] 1.1 Change `.slice(0, 4)` to `.slice(0, 8)` in generateWorkspaceSlug()
  - [ ] 1.2 Update constant if exists
  - [ ] 1.3 Update tests

- [ ] Task 2: Update documentation (AC: #1)
  - [ ] 2.1 Update CLAUDE.md hash description
  - [ ] 2.2 Update any inline comments
  - [ ] 2.3 Update tests with new expected values

## Dev Notes

### Current Implementation

From `src/setup.ts:38-48`:

```typescript
export function generateWorkspaceSlug(cwd: string = process.cwd()): string {
  const folderName = basename(cwd)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const hash = createHash("md5").update(cwd).digest("hex").slice(0, 4); // ← Change to 8

  return `${folderName}-${hash}`;
}
```

### Updated Implementation

```typescript
const HASH_LENGTH = 8; // Increased from 4 for lower collision probability

export function generateWorkspaceSlug(cwd: string = process.cwd()): string {
  const folderName = basename(cwd)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const hash = createHash("md5")
    .update(cwd)
    .digest("hex")
    .slice(0, HASH_LENGTH);

  return `${folderName}-${hash}`;
}
```

### Collision Probability

| Hash Length | Hex Chars | Possible Values | ~50% Collision at  |
| ----------- | --------- | --------------- | ------------------ |
| 4 chars     | 16^4      | 65,536          | ~300 workspaces    |
| 8 chars     | 16^8      | 4.3 billion     | ~77,000 workspaces |

8 characters provides significantly better collision resistance.

### CLAUDE.md Update

From CLAUDE.md:

```markdown
### Hash Generation

Workspace slug uses MD5 hash of full path, truncated to 4 hex characters:
```

Change to:

```markdown
### Hash Generation

Workspace slug uses MD5 hash of full path, truncated to 8 hex characters:
```

### Test Updates

Existing tests will need updated expected values:

- "my-project-abcd" → "my-project-abcd1234"
- Need to recalculate expected hashes for test paths

### Simple Change

This is a one-line code change plus documentation updates. Low risk.

### Architecture Compliance

1. **Single file change:** `src/setup.ts`
2. **Constant extraction:** Add `HASH_LENGTH` constant for clarity
3. **Documentation:** Update CLAUDE.md

### Testing Standards

1. **Hash length:** Verify output has 8-char hash
2. **Format:** Verify overall slug format
3. **Deterministic:** Same path always produces same slug

### References

- [Source: docs/prd/epic-12.cli-experience.md#Story 12.3] - Requirements
- [Source: src/setup.ts:38-48] - Current implementation
- [Source: CLAUDE.md] - Hash documentation

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/setup.ts` - Change hash length from 4 to 8
- `src/setup.test.ts` - Update expected values
- `CLAUDE.md` - Update hash documentation
