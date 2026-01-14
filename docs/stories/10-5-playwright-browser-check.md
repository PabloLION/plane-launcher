# Story 10.5: Playwright Browser Check

Status: ready-for-dev

## Story

As a user, I want clear error if Playwright browser is not installed, So that I
know how to fix the issue before automation starts.

## Acceptance Criteria

1. **AC1: Browser not installed error**
   - Given Playwright chromium is not installed
   - When setup starts Phase 0 (blockers)
   - Then error: "Playwright browser not installed"
   - And shows command: "npx playwright install chromium"

2. **AC2: Browser installed success**
   - Given Playwright chromium is installed
   - When setup starts Phase 0
   - Then check passes silently
   - And flow continues to Phase 1

## Tasks / Subtasks

- [ ] Task 1: Implement browser check (AC: #1, #2)
  - [ ] 1.1 Create `checkPlaywrightBrowser()` function
  - [ ] 1.2 Try launching headless chromium briefly
  - [ ] 1.3 Catch and parse Playwright "browser not installed" error
  - [ ] 1.4 Write tests

- [ ] Task 2: Integrate into Phase 0 (AC: #1, #2)
  - [ ] 2.1 Add to prerequisites check sequence
  - [ ] 2.2 Run after Docker check, before Plane start
  - [ ] 2.3 Exit early with clear message if failed
  - [ ] 2.4 Write integration tests

- [ ] Task 3: Format error message (AC: #1)
  - [ ] 3.1 Detect specific "executable doesn't exist" error
  - [ ] 3.2 Show user-friendly message
  - [ ] 3.3 Include install command
  - [ ] 3.4 Write tests for message format

## Dev Notes

### Browser Check Implementation

```typescript
import { chromium } from "@playwright/test";

export async function checkPlaywrightBrowser(): Promise<{
  installed: boolean;
  error?: string;
}> {
  try {
    const browser = await chromium.launch({ headless: true });
    await browser.close();
    return { installed: true };
  } catch (error) {
    const message = (error as Error).message;

    // Playwright's specific error when browser not installed
    if (
      message.includes("Executable doesn't exist") ||
      message.includes("browserType.launch")
    ) {
      return {
        installed: false,
        error: "Playwright Chromium browser is not installed.",
      };
    }

    // Other errors (permissions, etc.)
    return {
      installed: false,
      error: `Browser check failed: ${message}`,
    };
  }
}
```

### Error Message Format

```typescript
function formatBrowserNotInstalledError(): string {
  return `
Playwright browser not installed.

To install, run:
  npx playwright install chromium

This installs the browser binary needed for automated setup.
`.trim();
}
```

### Phase 0 Structure

```text
Phase 0: Blockers
├── Check Docker running
├── Check Playwright browser installed  ← NEW
└── If any fail → exit with clear message
```

### Existing Prerequisites

From `src/prerequisites.ts`:

- Docker check: `checkDocker()`
- Container check: various container utilities

Add browser check to this sequence.

### Performance Consideration

Browser launch takes ~1-2 seconds. Options:

1. **Quick check:** Just verify executable exists (faster)
2. **Full check:** Actually launch browser (more reliable)

Recommend option 1 for speed:

```typescript
import { execSync } from "child_process";
import { existsSync } from "fs";
import { homedir } from "os";
import { join } from "path";

function getChromiumPath(): string {
  // Playwright stores browsers in ~/.cache/ms-playwright/
  const cacheDir = join(homedir(), ".cache", "ms-playwright");
  // Platform-specific path
  return join(cacheDir, "chromium-*", "chrome-*", "chrome");
}

function checkChromiumInstalled(): boolean {
  try {
    // Use playwright CLI to check
    execSync("npx playwright --version", { stdio: "ignore" });
    // Then check browser specifically
    const result = execSync("npx playwright install --dry-run chromium 2>&1", {
      encoding: "utf-8",
    });
    return result.includes("already installed");
  } catch {
    return false;
  }
}
```

### Architecture Compliance

1. **File Location:** Add to `src/prerequisites.ts`
2. **Error Format:** Use `error()` from logger
3. **Exit Code:** Non-zero for blocker failure

### Testing Standards

1. **Mock Playwright:** Don't actually launch browser in tests
2. **Mock filesystem:** Simulate installed/not installed states
3. **Error parsing:** Test different Playwright error messages

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Phase Structure] - Phase
  0 definition
- [Source: docs/prd/epic-10.browser-automation-hardening.md#Story 10.5] -
  Requirements
- [Source: src/prerequisites.ts] - Existing prerequisite checks

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/prerequisites.ts` - Add checkPlaywrightBrowser()
- `src/prerequisites.test.ts` - Tests for browser check
- `src/launcher.ts` - Integrate into Phase 0 sequence
