# Story 11.1: API Key Format Validation

Status: ready-for-dev

## Story

As a user, I want API key format validated before use, So that I get immediate
feedback on typos or invalid keys.

## Acceptance Criteria

1. **AC1: Invalid format detection**
   - Given API key is provided
   - When key doesn't match expected format (prefix, length)
   - Then error: "Invalid API key format"
   - And shows expected format hint

2. **AC2: Valid format passes**
   - Given API key format is valid
   - When key is used for API call
   - Then validation passes, call proceeds

3. **AC3: Server rejection distinguished**
   - Given API key format check passes but API rejects
   - When key is invalid but formatted correctly
   - Then error: "API key rejected by server"
   - And distinguishes from format error

## Tasks / Subtasks

- [ ] Task 1: Research API key format (AC: #1, #2)
  - [ ] 1.1 Examine Plane API key format (prefix, length, charset)
  - [ ] 1.2 Document format requirements
  - [ ] 1.3 Create regex pattern for validation

- [ ] Task 2: Implement format validator (AC: #1, #2)
  - [ ] 2.1 Create `validateApiKeyFormat(key: string)` function
  - [ ] 2.2 Check prefix (e.g., `plane_api_`)
  - [ ] 2.3 Check length and charset
  - [ ] 2.4 Return descriptive error on failure
  - [ ] 2.5 Write tests

- [ ] Task 3: Integrate validation (AC: #2, #3)
  - [ ] 3.1 Call format validation before API calls
  - [ ] 3.2 Distinguish format error vs API rejection
  - [ ] 3.3 Use different error codes/messages
  - [ ] 3.4 Write integration tests

## Dev Notes

### Plane API Key Format

Based on typical Plane API keys:

- Prefix: `plane_api_` (9 chars)
- Body: 32-64 alphanumeric characters
- Total length: ~41-73 characters
- Charset: alphanumeric + underscores

**Need to verify:** Examine actual Plane-generated API keys to confirm format.

### Validation Implementation

```typescript
interface ApiKeyValidationResult {
  valid: boolean;
  error?: string;
}

const API_KEY_REGEX = /^plane_api_[a-zA-Z0-9_]{32,64}$/;

export function validateApiKeyFormat(apiKey: string): ApiKeyValidationResult {
  if (!apiKey) {
    return { valid: false, error: "API key is required" };
  }

  if (!apiKey.startsWith("plane_api_")) {
    return {
      valid: false,
      error:
        'API key must start with "plane_api_". Got: ' +
        apiKey.slice(0, 15) +
        "...",
    };
  }

  if (!API_KEY_REGEX.test(apiKey)) {
    return {
      valid: false,
      error:
        "Invalid API key format. Expected: plane_api_<32-64 alphanumeric chars>",
    };
  }

  return { valid: true };
}
```

### Error Distinction

```typescript
enum ApiKeyError {
  FORMAT_INVALID = "FORMAT_INVALID", // Doesn't match pattern
  SERVER_REJECTED = "SERVER_REJECTED", // Valid format but API returned 401/403
  NETWORK_ERROR = "NETWORK_ERROR", // Couldn't reach server
}

async function validateApiKey(apiKey: string): Promise<{
  valid: boolean;
  errorType?: ApiKeyError;
  message?: string;
}> {
  // Step 1: Format validation
  const formatResult = validateApiKeyFormat(apiKey);
  if (!formatResult.valid) {
    return {
      valid: false,
      errorType: ApiKeyError.FORMAT_INVALID,
      message: formatResult.error,
    };
  }

  // Step 2: Server validation
  try {
    const response = await fetch("/api/v1/users/me/", {
      headers: { "X-API-Key": apiKey },
    });

    if (response.status === 401 || response.status === 403) {
      return {
        valid: false,
        errorType: ApiKeyError.SERVER_REJECTED,
        message: "API key rejected by server",
      };
    }

    return { valid: true };
  } catch {
    return {
      valid: false,
      errorType: ApiKeyError.NETWORK_ERROR,
      message: "Could not reach Plane API",
    };
  }
}
```

### Error Messages

| Error Type      | User Message                                                   |
| --------------- | -------------------------------------------------------------- |
| FORMAT_INVALID  | "Invalid API key format. Expected: plane*api*`<alphanumeric>`" |
| SERVER_REJECTED | "API key rejected by server. Check key is active."             |
| NETWORK_ERROR   | "Could not reach Plane API. Check server is running."          |

### Architecture Compliance

1. **File Location:** Create `src/validation.ts`
2. **Fail Fast:** Validate format before network calls
3. **Type Safety:** Use result types, not exceptions

### Testing Standards

1. **Format tests:** Valid/invalid patterns
2. **Edge cases:** Empty, too short, wrong prefix
3. **Mock API:** Test server rejection scenario

### References

- [Source: docs/prd/epic-11.credential-config-quality.md#Story 11.1] -
  Requirements
- [Source: src/plane-api.ts:106-111] - Existing validateCredentials()

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/validation.ts` (new) - Format validation functions
- `src/validation.test.ts` (new) - Tests
- `src/plane-api.ts` - Integrate format check before API calls
