# Story 11.2: Raw vs Verified Types

Status: ready-for-dev

## Story

As a developer, I want type system to distinguish raw vs verified credentials,
So that unverified credentials cannot accidentally be written to config.

## Acceptance Criteria

1. **AC1: Raw credentials type**
   - Given credentials from user input
   - When type is assigned
   - Then RawCredentials type is used

2. **AC2: Verified credentials type**
   - Given credentials verified against API
   - When verification succeeds
   - Then VerifiedCredentials type is returned
   - And includes validatedAt timestamp

3. **AC3: Type enforcement**
   - Given writeConfig function
   - When called with RawCredentials
   - Then TypeScript compilation error

## Tasks / Subtasks

- [ ] Task 1: Define credential types (AC: #1, #2)
  - [ ] 1.1 Create RawCredentials interface
  - [ ] 1.2 Create VerifiedCredentials interface with validatedAt
  - [ ] 1.3 Add to `src/types.ts`
  - [ ] 1.4 Document type distinction

- [ ] Task 2: Create verification function (AC: #2)
  - [ ] 2.1 Create
        `verifyCredentials(raw: RawCredentials): Promise<VerifiedCredentials>`
  - [ ] 2.2 Call Plane API to validate
  - [ ] 2.3 Add timestamp on success
  - [ ] 2.4 Write tests

- [ ] Task 3: Update config writer (AC: #3)
  - [ ] 3.1 Change `writeConfig()` to require VerifiedCredentials
  - [ ] 3.2 Update all callers to verify before writing
  - [ ] 3.3 Ensure TypeScript catches violations
  - [ ] 3.4 Write tests

## Dev Notes

### Type Definitions

From epic design:

```typescript
// Raw credentials - user input, not validated
interface RawCredentials {
  apiKey: string;
  workspaceSlug: string;
}

// Verified credentials - validated against Plane API
interface VerifiedCredentials {
  apiKey: string; // Known to work
  workspaceSlug: string; // Known to exist
  validatedAt: Date; // When validation occurred
}
```

[Source: docs/prd/epic-11.credential-config-quality.md#Type System Design]

### Why This Matters

Prevents bugs like:

```typescript
// BAD: Writing unverified credentials
const creds = { apiKey: userInput, workspaceSlug: userSlug };
writeConfig(creds); // Could write invalid data!

// GOOD: Must verify first
const raw: RawCredentials = { apiKey: userInput, workspaceSlug: userSlug };
const verified = await verifyCredentials(raw); // Throws if invalid
writeConfig(verified); // Type-safe!
```

### Verification Implementation

```typescript
import { validateCredentials } from "./plane-api.js";

export async function verifyCredentials(
  raw: RawCredentials,
): Promise<VerifiedCredentials> {
  // Format validation first (Story 11.1)
  const formatResult = validateApiKeyFormat(raw.apiKey);
  if (!formatResult.valid) {
    throw new Error(`Invalid API key format: ${formatResult.error}`);
  }

  // Server validation
  const config = { apiKey: raw.apiKey, backendUrl: getBackendUrl() };
  const isValid = await validateCredentials(config);

  if (!isValid) {
    throw new Error("Credentials rejected by Plane API");
  }

  // Return verified type
  return {
    apiKey: raw.apiKey,
    workspaceSlug: raw.workspaceSlug,
    validatedAt: new Date(),
  };
}
```

### Config Writer Update

Current `src/config-writer.ts` signature (approximately):

```typescript
// Before
function writeConfig(apiKey: string, workspaceSlug: string): void;

// After
function writeConfig(credentials: VerifiedCredentials): void;
```

### Type Guard (Optional)

```typescript
function isVerifiedCredentials(
  creds: RawCredentials | VerifiedCredentials,
): creds is VerifiedCredentials {
  return "validatedAt" in creds && creds.validatedAt instanceof Date;
}
```

### Migration Path

1. Add new types to `types.ts`
2. Create `verifyCredentials()` function
3. Update `writeConfig()` signature
4. Update all callers (setup flow, link command)
5. Verify TypeScript catches type errors

### Architecture Compliance

1. **Type location:** `src/types.ts`
2. **Verification:** `src/credentials.ts` (new) or `src/plane-api.ts`
3. **Config writer:** `src/config-writer.ts`

### Testing Standards

1. **Type tests:** Verify compilation errors for wrong types
2. **Verification tests:** Mock API responses
3. **Integration:** Full flow with real types

### References

- [Source: docs/prd/epic-11.credential-config-quality.md#Type System Design] -
  Type definitions
- [Source: src/types.ts] - Existing types
- [Source: src/config-writer.ts] - Current config writer
- **Depends on:** Story 11.1 (format validation)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/types.ts` - Add RawCredentials, VerifiedCredentials
- `src/credentials.ts` (new) - verifyCredentials() function
- `src/config-writer.ts` - Update to require VerifiedCredentials
- `src/setup.ts` - Update to verify before writing
- `src/credentials.test.ts` (new) - Tests
