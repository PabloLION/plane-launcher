# Story 11.4: Config Backup

Status: ready-for-dev

## Story

As a user, I want .mcp.json backed up before modification, So that I can recover
if something goes wrong.

## Acceptance Criteria

1. **AC1: Create backup**
   - Given .mcp.json exists
   - When about to be modified
   - Then backup created as .mcp.json.backup

2. **AC2: Overwrite existing backup**
   - Given .mcp.json.backup already exists
   - When new backup needed
   - Then existing backup is overwritten (only keep latest)

3. **AC3: Same directory**
   - Given backup location
   - When backup is created
   - Then same directory as original (not cluttering other dirs)

## Tasks / Subtasks

- [ ] Task 1: Implement backup function (AC: #1, #2, #3)
  - [ ] 1.1 Create `backupConfig(configPath: string)` function
  - [ ] 1.2 Copy to `.mcp.json.backup` in same directory
  - [ ] 1.3 Overwrite if backup exists
  - [ ] 1.4 Handle missing original gracefully
  - [ ] 1.5 Write tests

- [ ] Task 2: Integrate with config writer (AC: #1)
  - [ ] 2.1 Call backup before any write operation
  - [ ] 2.2 Log backup creation
  - [ ] 2.3 Continue even if backup fails (warn only)
  - [ ] 2.4 Write integration tests

- [ ] Task 3: Document recovery (AC: #1)
  - [ ] 3.1 Add recovery instructions to error messages
  - [ ] 3.2 Document in --help output

## Dev Notes

### Implementation

```typescript
import { copyFileSync, existsSync } from "fs";
import { dirname, join } from "path";
import { info, warn } from "./logger.js";

export function backupConfig(configPath: string): boolean {
  if (!existsSync(configPath)) {
    // No file to backup
    return false;
  }

  const backupPath = join(dirname(configPath), ".mcp.json.backup");

  try {
    copyFileSync(configPath, backupPath);
    info(`Config backed up to: ${backupPath}`);
    return true;
  } catch (err) {
    warn(`Failed to backup config: ${err}`);
    return false;
  }
}
```

### Integration Point

In `src/config-writer.ts`:

```typescript
export function writeConfig(
  credentials: VerifiedCredentials,
  configPath: string = ".mcp.json",
): void {
  // Step 1: Backup existing
  backupConfig(configPath);

  // Step 2: Read existing (for merge)
  const existing = readExistingConfig(configPath);

  // Step 3: Merge and write
  const merged = mergeConfig(existing, credentials);
  writeFileSync(configPath, JSON.stringify(merged, null, 2));
}
```

### Backup Policy

| Scenario                         | Behavior          |
| -------------------------------- | ----------------- |
| No existing config               | No backup needed  |
| Existing config, no backup       | Create backup     |
| Existing config, existing backup | Overwrite backup  |
| Backup fails                     | Warn but continue |

### Why Single Backup?

Multiple backup options considered:

1. **Single backup (.backup)** - Simple, no clutter ✓
2. **Timestamped (.backup-2026-01-14)** - History but clutters
3. **Numbered (.backup.1, .backup.2)** - Complex management

Chose option 1 for simplicity. Users can use git for history.

### File Locations

```text
project/
├── .mcp.json           # Current config
└── .mcp.json.backup    # Previous version (if existed)
```

### Architecture Compliance

1. **File Location:** Add to `src/config-writer.ts`
2. **Logging:** Use `info()` for success, `warn()` for failure
3. **Error handling:** Non-fatal - continue if backup fails

### Testing Standards

1. **Backup creation:** Verify file copied correctly
2. **Overwrite:** Verify existing backup replaced
3. **Missing original:** Verify no error
4. **Permissions:** Test with read-only filesystem

### References

- [Source: docs/prd/epic-11.credential-config-quality.md#Story 11.4] -
  Requirements
- [Source: src/config-writer.ts] - Current config writer

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/config-writer.ts` - Add backupConfig() and integrate
- `src/config-writer.test.ts` - Tests for backup behavior
