# Story 10.2: Robust UI Selectors

Status: ready-for-dev

## Story

As a maintainer, I want browser automation to use stable selectors, So that
Plane UI updates don't break the automation.

## Acceptance Criteria

1. **AC1: Signup form selectors**
   - Given signup form is displayed
   - When filling email field
   - Then selector uses data-testid or aria-label (not CSS class)

2. **AC2: Workspace form selectors**
   - Given workspace creation form is displayed
   - When filling workspace name
   - Then selector uses role-based query or data-testid

3. **AC3: Token page selectors**
   - Given API token page is displayed
   - When generating token
   - Then selector uses stable pattern with fallback options

4. **AC4: Fallback mechanism**
   - Given primary selector fails
   - When element not found
   - Then fallback selector is attempted (NFR2)
   - And warning is logged about potential UI change

## Tasks / Subtasks

- [ ] Task 1: Audit current selectors (AC: #1, #2, #3)
  - [ ] 1.1 List all selectors in `src/setup.ts`
  - [ ] 1.2 Categorize by stability (data-testid > role > name > css)
  - [ ] 1.3 Identify fragile selectors to fix

- [ ] Task 2: Create selector utilities (AC: #4)
  - [ ] 2.1 Create `src/selectors.ts` with selector definitions
  - [ ] 2.2 Implement `findWithFallback(page, selectors[])`
  - [ ] 2.3 Add logging for fallback usage
  - [ ] 2.4 Write tests

- [ ] Task 3: Update signup selectors (AC: #1)
  - [ ] 3.1 Email field: prefer `[data-testid="email-input"]`
  - [ ] 3.2 Password field: prefer `[data-testid="password-input"]`
  - [ ] 3.3 Submit button: prefer `button[type="submit"]`
  - [ ] 3.4 Add fallbacks for each

- [ ] Task 4: Update workspace selectors (AC: #2)
  - [ ] 4.1 Name field: prefer role-based
  - [ ] 4.2 Slug field: prefer role-based
  - [ ] 4.3 Submit: prefer data-testid

- [ ] Task 5: Update token selectors (AC: #3)
  - [ ] 5.1 Create button: prefer data-testid
  - [ ] 5.2 Token name input: prefer role + placeholder
  - [ ] 5.3 Token value: prefer data-testid

## Dev Notes

### Current Fragile Selectors

From `src/setup.ts`:

```typescript
// Line 65-66: CSS name attribute (moderately stable)
const nameInput = page.locator('input[name="name"]');
const slugInput = page.locator('input[name="slug"]');

// Line 73: Type attribute (stable)
const submitButton = page.locator('button[type="submit"]');

// Line 121: Text content (fragile - localization will break)
const createButton = page.locator('button:has-text("Create API Token")');

// Line 125: Placeholder text (fragile)
const tokenNameInput = page.locator('input[placeholder*="token"]');

// Line 133: data-testid (stable - good!)
const tokenElement = page.locator('[data-testid="api-token-value"]');
```

### Selector Priority (Best to Worst)

1. `data-testid` - Explicit for testing, stable
2. `role` + accessible name - Semantic, stable
3. `aria-label` - Accessibility, stable
4. `name` attribute - Form-specific, moderately stable
5. `type` attribute - Generic but stable
6. Text content - Fragile (localization breaks)
7. CSS class - Very fragile (styling changes)

### Fallback Pattern

```typescript
async function findElement(
  page: Page,
  selectors: string[],
  description: string,
): Promise<Locator> {
  for (const selector of selectors) {
    const locator = page.locator(selector);
    if ((await locator.count()) > 0) {
      if (selector !== selectors[0]) {
        warn(`Using fallback selector for ${description}: ${selector}`);
      }
      return locator;
    }
  }
  throw new Error(`Element not found: ${description}`);
}

// Usage
const emailInput = await findElement(
  page,
  ['[data-testid="email-input"]', 'input[name="email"]', 'input[type="email"]'],
  "email input",
);
```

### Selector Definitions

Create `src/selectors.ts`:

```typescript
export const SELECTORS = {
  signup: {
    email: [
      '[data-testid="email-input"]',
      'input[name="email"]',
      'input[type="email"]',
    ],
    password: [
      '[data-testid="password-input"]',
      'input[name="password"]',
      'input[type="password"]',
    ],
    submit: ['button[type="submit"]', '[data-testid="submit-btn"]'],
  },
  workspace: {
    name: ['[data-testid="workspace-name"]', 'input[name="name"]'],
    slug: ['[data-testid="workspace-slug"]', 'input[name="slug"]'],
    submit: ['button[type="submit"]'],
  },
  token: {
    createButton: [
      '[data-testid="create-token-btn"]',
      'button:has-text("Create")',
    ],
    nameInput: ['[data-testid="token-name"]', 'input[placeholder*="token"]'],
    tokenValue: ['[data-testid="api-token-value"]'],
  },
};
```

### Architecture Compliance

1. **Centralized selectors:** All in `src/selectors.ts`
2. **Fallback logging:** Warn when primary selector fails
3. **No breaking changes:** Fallbacks include current selectors

### Testing Standards

1. **Mock page with different HTML structures**
2. **Test fallback activation and logging**
3. **Test error when all selectors fail**

### References

- [Source: src/setup.ts:65-66,73,121,125,133] - Current selectors
- [Source: docs/prd/epic-10.browser-automation-hardening.md#Story 10.2] -
  Requirements

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/selectors.ts` (new) - Centralized selector definitions
- `src/setup.ts` - Update to use selector utilities
- `src/selectors.test.ts` (new) - Tests for fallback behavior
