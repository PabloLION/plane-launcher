# Epic 11: Credential & Config Quality

Improve credential handling with validation, type safety, and ergonomic
features for the `link` command.

## Story 11.1: API Key Format Validation (DEV-56)

As a user,
I want API key format validated before use,
So that I get immediate feedback on typos or invalid keys.

**Acceptance Criteria:**

**Given** API key is provided
**When** key doesn't match expected format (prefix, length)
**Then** error: "Invalid API key format"
**And** shows expected format hint

**Given** API key format is valid
**When** key is used for API call
**Then** validation passes, call proceeds

**Given** API key format check passes but API rejects
**When** key is invalid but formatted correctly
**Then** error: "API key rejected by server"
**And** distinguishes from format error

## Story 11.2: Raw vs Verified Types (DEV-60)

As a developer,
I want type system to distinguish raw vs verified credentials,
So that unverified credentials cannot accidentally be written to config.

**Acceptance Criteria:**

**Given** credentials from user input
**When** type is assigned
**Then** RawCredentials type is used

**Given** credentials verified against API
**When** verification succeeds
**Then** VerifiedCredentials type is returned
**And** includes validatedAt timestamp

**Given** writeConfig function
**When** called with RawCredentials
**Then** TypeScript compilation error

## Story 11.3: --from Flag for Link (DEV-63)

As a user with multiple projects,
I want to copy credentials from another .mcp.json,
So that I don't have to manually copy API keys.

**Acceptance Criteria:**

**Given** link --from /path/to/project/
**When** .mcp.json exists at path
**Then** credentials are extracted from mcpServers.plane-local.env
**And** credentials are validated before use

**Given** link --from /path/to/.mcp.json
**When** explicit file path provided
**Then** credentials extracted from that file

**Given** both --from and --api-key provided
**When** command is parsed
**Then** error: "Cannot use --from with explicit credentials"

**Given** --from path doesn't exist
**When** command runs
**Then** error: "Config file not found at path"

## Story 11.4: Config Backup (DEV-59)

As a user,
I want .mcp.json backed up before modification,
So that I can recover if something goes wrong.

**Acceptance Criteria:**

**Given** .mcp.json exists
**When** about to be modified
**Then** backup created as .mcp.json.backup

**Given** .mcp.json.backup already exists
**When** new backup needed
**Then** existing backup is overwritten (only keep latest)

**Given** backup location
**When** backup is created
**Then** same directory as original (not cluttering other dirs)

## Story 11.5: Optional Encryption (DEV-61)

As a security-conscious user,
I want to encrypt credentials at rest,
So that .mcp.json doesn't contain plaintext API keys.

**Acceptance Criteria:**

**Given** --encrypt flag provided
**When** writing config
**Then** API key is encrypted before storage
**And** encryption key derived from machine-specific value

**Given** encrypted config exists
**When** reading config
**Then** decryption is automatic and transparent

**Note:** This is a low priority stretch goal.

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
