# Story 11.5: Optional Encryption

Status: ready-for-dev

## Story

As a security-conscious user, I want to encrypt credentials at rest, So that
.mcp.json doesn't contain plaintext API keys.

## Acceptance Criteria

1. **AC1: Encrypt on write**
   - Given --encrypt flag provided
   - When writing config
   - Then API key is encrypted before storage
   - And encryption key derived from machine-specific value

2. **AC2: Decrypt on read**
   - Given encrypted config exists
   - When reading config
   - Then decryption is automatic and transparent

## Tasks / Subtasks

- [ ] Task 1: Design encryption scheme (AC: #1, #2)
  - [ ] 1.1 Choose encryption algorithm (AES-256-GCM)
  - [ ] 1.2 Design key derivation (machine ID + user salt)
  - [ ] 1.3 Design encrypted format in JSON
  - [ ] 1.4 Document security considerations

- [ ] Task 2: Implement encryption (AC: #1)
  - [ ] 2.1 Create `encryptApiKey(plaintext: string)` function
  - [ ] 2.2 Derive key from machine identifier
  - [ ] 2.3 Use crypto module for encryption
  - [ ] 2.4 Write tests

- [ ] Task 3: Implement decryption (AC: #2)
  - [ ] 3.1 Detect encrypted format in config
  - [ ] 3.2 Create `decryptApiKey(encrypted: string)` function
  - [ ] 3.3 Handle decryption failures gracefully
  - [ ] 3.4 Write tests

- [ ] Task 4: Integrate with config flow (AC: #1, #2)
  - [ ] 4.1 Add --encrypt flag to setup/link commands
  - [ ] 4.2 Encrypt when flag provided
  - [ ] 4.3 Auto-detect and decrypt on read
  - [ ] 4.4 Write integration tests

## Dev Notes

**Note:** This is a low priority stretch goal. Implement only if time permits.

### Encryption Scheme

```typescript
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  scryptSync,
} from "crypto";
import { machineIdSync } from "node-machine-id";

const ALGORITHM = "aes-256-gcm";
const KEY_LENGTH = 32;
const IV_LENGTH = 16;
const SALT_LENGTH = 16;

function deriveKey(salt: Buffer): Buffer {
  const machineId = machineIdSync();
  return scryptSync(machineId, salt, KEY_LENGTH);
}

export function encryptApiKey(plaintext: string): string {
  const salt = randomBytes(SALT_LENGTH);
  const iv = randomBytes(IV_LENGTH);
  const key = deriveKey(salt);

  const cipher = createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  // Format: enc:v1:<salt>:<iv>:<authTag>:<ciphertext> (all base64)
  return `enc:v1:${salt.toString("base64")}:${iv.toString("base64")}:${authTag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptApiKey(encrypted: string): string {
  const parts = encrypted.split(":");
  if (parts[0] !== "enc" || parts[1] !== "v1" || parts.length !== 6) {
    throw new Error("Invalid encrypted format");
  }

  const [, , saltB64, ivB64, authTagB64, ciphertextB64] = parts;
  const salt = Buffer.from(saltB64, "base64");
  const iv = Buffer.from(ivB64, "base64");
  const authTag = Buffer.from(authTagB64, "base64");
  const ciphertext = Buffer.from(ciphertextB64, "base64");

  const key = deriveKey(salt);
  const decipher = createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  return decipher.update(ciphertext) + decipher.final("utf8");
}

export function isEncrypted(value: string): boolean {
  return value.startsWith("enc:v1:");
}
```

### Encrypted Config Format

```json
{
  "mcpServers": {
    "plane-local": {
      "env": {
        "PLANE_API_KEY": "enc:v1:abc123...:def456...:ghi789...:jkl012...",
        "PLANE_WORKSPACE_SLUG": "my-project-a1b2c3d4"
      }
    }
  }
}
```

### Security Considerations

1. **Machine binding:** Encrypted config only decryptable on same machine
2. **Key derivation:** Uses scrypt for slow key derivation
3. **No key storage:** Key derived from machine ID, not stored
4. **Authenticated encryption:** AES-GCM prevents tampering

### Limitations

- Config not portable between machines
- If machine ID changes, credentials lost
- Requires node-machine-id dependency

### Dependency

Add to package.json:

```json
{
  "dependencies": {
    "node-machine-id": "^1.1.12"
  }
}
```

### Architecture Compliance

1. **File Location:** Create `src/encryption.ts`
2. **Optional feature:** Only activate with --encrypt flag
3. **Transparent decryption:** Auto-detect on read

### Testing Standards

1. **Round-trip:** Encrypt then decrypt returns original
2. **Tamper detection:** Modified ciphertext fails
3. **Format detection:** isEncrypted() works correctly
4. **Cross-platform:** Test on multiple OS

### References

- [Source: docs/prd/epic-11.credential-config-quality.md#Story 11.5] -
  Requirements
- Node.js crypto module documentation

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/encryption.ts` (new) - Encryption/decryption functions
- `src/encryption.test.ts` (new) - Tests
- `src/config-writer.ts` - Integrate encryption on write
- `src/config-reader.ts` - Integrate decryption on read
- `package.json` - Add node-machine-id dependency
