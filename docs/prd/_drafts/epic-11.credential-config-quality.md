# Epic 11: Credential & Config Quality

## Epic Goal

Improve credential handling with validation, type safety, and ergonomic features
for the `link` command.

## Epic Description

### Existing System Context

- **Current functionality:** Basic credential handling with minimal validation
- **Technology stack:** TypeScript, Node.js fs module
- **Integration points:** `.mcp.json` config file, Plane API

### Enhancement Details

- **What's being added:** Format validation, type distinction, ergonomic --from
  flag
- **Validation logic:**
  - API key format check before API call
  - Distinguish raw (unvalidated) vs verified credentials in types
- **Ergonomic features:**
  - `--from` flag to copy credentials from existing .mcp.json
  - Config backup before modification
- **Success criteria:**
  - Invalid format rejected early with clear error
  - Type system prevents using unverified credentials
  - Easy credential sharing between directories

## Stories

| Story | Title                    | Priority | Issue  | Status  |
| ----- | ------------------------ | -------- | ------ | ------- |
| 11.1  | API Key Format Validation| Medium   | DEV-56 | Pending |
| 11.2  | Raw vs Verified Types    | Medium   | DEV-60 | Pending |
| 11.3  | --from Flag for Link     | Medium   | DEV-63 | Pending |
| 11.4  | Config Backup            | Low      | DEV-59 | Pending |
| 11.5  | Optional Encryption      | Low      | DEV-61 | Pending |

### Story Summaries

**11.1 API Key Format Validation (DEV-56):** Validate API key format (prefix,
length, character set) before making API calls. Fail fast with clear error.

**11.2 Raw vs Verified Types (DEV-60):** Distinguish between `RawCredentials`
(user input) and `VerifiedCredentials` (validated against API) in the type
system to prevent bugs.

**11.3 --from Flag for Link (DEV-63):** Allow `link --from /path/to/.mcp.json`
to copy credentials from another project. Useful for git worktrees, recovery,
team sharing.

**11.4 Config Backup (DEV-59):** Create timestamped backup of `.mcp.json` before
modifying. Allows recovery if something goes wrong.

**11.5 Optional Encryption (DEV-61):** Allow encrypting credentials at rest in
`.mcp.json` for security-conscious users. Low priority stretch goal.

## --from Flag Design

```bash
# Copy credentials from another directory
plane-launcher link --from /path/to/other-project/

# Copy from specific file
plane-launcher link --from /path/to/.mcp.json

# Mutually exclusive with explicit credentials
plane-launcher link --api-key K --workspace-slug S  # OR
plane-launcher link --from /path/                    # NOT both
```

## Type System Design

```typescript
// Raw credentials - user input, not validated
interface RawCredentials {
  apiKey: string;
  workspaceSlug: string;
}

// Verified credentials - validated against Plane API
interface VerifiedCredentials {
  apiKey: string;           // Known to work
  workspaceSlug: string;    // Known to exist
  validatedAt: Date;        // When validation occurred
}

// Functions that require verification
function writeConfig(creds: VerifiedCredentials): void;

// Validation function
async function verify(raw: RawCredentials): Promise<VerifiedCredentials>;
```

## Compatibility Requirements

- [ ] Existing credential handling continues to work
- [ ] No breaking changes to `.mcp.json` format
- [ ] Backup files don't clutter directory (use hidden or dated names)

## Risk Mitigation

- **Primary Risk:** Breaking existing credential flows
- **Mitigation:** Additive changes, type narrowing at boundaries
- **Rollback Plan:** Remove validation, treat all credentials as verified

## Definition of Done

- [ ] API key format validated before API calls
- [ ] Type system distinguishes raw vs verified credentials
- [ ] --from flag implemented and tested
- [ ] Config backup works without cluttering
- [ ] Encryption documented (if implemented)

## Related Issues

- DEV-56: Validate API key format before accepting → Story 11.1
- DEV-60: Distinguish raw vs verified credentials in type system → Story 11.2
- DEV-63: Add --from flag to link command → Story 11.3
- DEV-59: Backup .mcp.json before editing → Story 11.4
- DEV-61: Optional encryption for local credentials → Story 11.5
