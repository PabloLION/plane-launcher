# Story 12.2: --headed Flag Clarity

Status: ready-for-dev

## Story

As a user, I want accurate --headed flag description, So that I understand when
browser window will be shown.

## Acceptance Criteria

1. **AC1: Help text updated**
   - Given --help output
   - When --headed flag displayed
   - Then description: "Show browser window (default: headless)"

2. **AC2: Default headless behavior**
   - Given --headed flag not provided
   - When browser automation runs
   - Then browser runs headless (no visible window)

## Tasks / Subtasks

- [ ] Task 1: Update CLI help text (AC: #1)
  - [ ] 1.1 Change --headed description in CLI definition
  - [ ] 1.2 Verify help output shows new text
  - [ ] 1.3 Write test for help output

- [ ] Task 2: Verify default behavior (AC: #2)
  - [ ] 2.1 Confirm current default is headless
  - [ ] 2.2 Add explicit test for headless default
  - [ ] 2.3 Document behavior

## Dev Notes

### Current vs Proposed

From epic:

```text
Current:
  --headed    Show browser window during onboarding

Proposed:
  --headed    Show browser window (default: headless)
```

[Source: docs/prd/epic-12.cli-experience.md#CLI Flag Updates]

### Implementation

Simple text change in CLI definition:

```typescript
// In src/cli.ts
.option('--headed', 'Show browser window (default: headless)')
```

### Current Behavior Verification

From `src/setup.ts:147-154`:

```typescript
const {
  // ...
  headless = false, // Default: NOT headless, which means headed
} = options;

// ...
browser = await chromium.launch({
  headless,
  // ...
});
```

**Wait - this is backwards!** The default is `headless = false`, meaning browser
is VISIBLE by default.

Need to fix the default:

```typescript
const {
  headless = true, // Default: headless (no visible window)
} = options;
```

Or better, invert the logic to match the flag name:

```typescript
const {
  headed = false, // Default: NOT headed, i.e., headless
} = options;

browser = await chromium.launch({
  headless: !headed,
  // ...
});
```

### Current Type Definition

From `src/setup.ts:17-20`:

```typescript
export interface OnboardingOptions {
  frontendUrl: string;
  agentEmail?: string;
  agentPassword?: string;
  headless?: boolean;
}
```

Rename to match CLI flag:

```typescript
export interface OnboardingOptions {
  frontendUrl: string;
  agentEmail?: string;
  agentPassword?: string;
  headed?: boolean; // Renamed for clarity
}
```

### Architecture Compliance

1. **CLI:** Update help text in `src/cli.ts`
2. **Logic:** Ensure headless is actually the default
3. **Types:** Rename option for consistency

### Testing Standards

1. **Help output:** Verify description text
2. **Default behavior:** Test browser launches headless
3. **Flag provided:** Test browser launches visible

### References

- [Source: docs/prd/epic-12.cli-experience.md#CLI Flag Updates] - Flag
  descriptions
- [Source: src/cli.ts] - Current CLI definition
- [Source: src/setup.ts:147-154] - Current browser launch

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/cli.ts` - Update --headed description
- `src/setup.ts` - Fix default headless behavior if needed
- `src/types.ts` - Rename headless → headed if applicable
- `src/cli.test.ts` - Test help output
- `src/setup.test.ts` - Test default behavior
