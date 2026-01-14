# Story 11.3: --from Flag for Link

Status: ready-for-dev

## Story

As a user with multiple projects, I want to copy credentials from another
.mcp.json, So that I don't have to manually copy API keys.

## Acceptance Criteria

1. **AC1: Copy from directory**
   - Given link --from /path/to/project/
   - When .mcp.json exists at path
   - Then credentials are extracted from mcpServers.plane-local.env
   - And credentials are validated before use

2. **AC2: Copy from file**
   - Given link --from /path/to/.mcp.json
   - When explicit file path provided
   - Then credentials extracted from that file

3. **AC3: Mutual exclusion**
   - Given both --from and --api-key provided
   - When command is parsed
   - Then error: "Cannot use --from with explicit credentials"

4. **AC4: File not found**
   - Given --from path doesn't exist
   - When command runs
   - Then error: "Config file not found at path"

## Tasks / Subtasks

- [ ] Task 1: Add CLI flag (AC: #1, #2, #3)
  - [ ] 1.1 Add `--from <path>` option to link command
  - [ ] 1.2 Implement mutual exclusion with --api-key/--workspace-slug
  - [ ] 1.3 Write CLI tests

- [ ] Task 2: Implement config reader (AC: #1, #2, #4)
  - [ ] 2.1 Create `readCredentialsFromConfig(path: string)` function
  - [ ] 2.2 Handle directory path (append .mcp.json)
  - [ ] 2.3 Handle file path directly
  - [ ] 2.4 Parse JSON and extract mcpServers.plane-local.env
  - [ ] 2.5 Handle missing file gracefully
  - [ ] 2.6 Write tests

- [ ] Task 3: Integrate with link flow (AC: #1)
  - [ ] 3.1 Call reader when --from provided
  - [ ] 3.2 Validate extracted credentials (Story 11.2)
  - [ ] 3.3 Write to current directory's .mcp.json
  - [ ] 3.4 Write integration tests

## Dev Notes

### CLI Usage

From epic design:

```bash
# Copy credentials from another directory
plane-launcher link --from /path/to/other-project/

# Copy from specific file
plane-launcher link --from /path/to/.mcp.json

# Mutually exclusive with explicit credentials
plane-launcher link --api-key K --workspace-slug S  # OR
plane-launcher link --from /path/                    # NOT both
```

[Source: docs/prd/epic-11.credential-config-quality.md#--from Flag Design]

### Config Reading Implementation

```typescript
import { readFileSync, existsSync, statSync } from "fs";
import { join } from "path";

interface McpConfig {
  mcpServers?: {
    "plane-local"?: {
      env?: {
        PLANE_API_KEY?: string;
        PLANE_WORKSPACE_SLUG?: string;
      };
    };
  };
}

export function readCredentialsFromConfig(inputPath: string): RawCredentials {
  // Resolve to file path
  let filePath = inputPath;
  if (existsSync(inputPath) && statSync(inputPath).isDirectory()) {
    filePath = join(inputPath, ".mcp.json");
  }

  // Check file exists
  if (!existsSync(filePath)) {
    throw new Error(`Config file not found at: ${filePath}`);
  }

  // Read and parse
  const content = readFileSync(filePath, "utf-8");
  const config: McpConfig = JSON.parse(content);

  // Extract credentials
  const env = config.mcpServers?.["plane-local"]?.env;
  if (!env?.PLANE_API_KEY || !env?.PLANE_WORKSPACE_SLUG) {
    throw new Error(`No plane-local credentials found in: ${filePath}`);
  }

  return {
    apiKey: env.PLANE_API_KEY,
    workspaceSlug: env.PLANE_WORKSPACE_SLUG,
  };
}
```

### CLI Mutual Exclusion

```typescript
// In CLI parser
if (options.from && (options.apiKey || options.workspaceSlug)) {
  throw new Error("Cannot use --from with --api-key or --workspace-slug");
}

if (options.from) {
  // Read from config
  const creds = readCredentialsFromConfig(options.from);
  // Validate and use
} else if (options.apiKey && options.workspaceSlug) {
  // Use explicit credentials
} else {
  throw new Error(
    "Either --from or both --api-key and --workspace-slug required",
  );
}
```

### Existing .mcp.json Format

From `docs/decisions/onboarding-flow-decisions.md`:

```json
{
  "mcpServers": {
    "plane-local": {
      "command": "npx",
      "args": ["-y", "@makeplane/plane-mcp-server"],
      "env": {
        "PLANE_API_KEY": "plane_api_xxx",
        "PLANE_WORKSPACE_SLUG": "project-name-a1b2c3d4"
      }
    }
  }
}
```

### Architecture Compliance

1. **CLI:** Modify `src/cli.ts` for link command
2. **Config reader:** `src/config-reader.ts` (new) or `src/config-writer.ts`
3. **Type safety:** Use RawCredentials → verify → VerifiedCredentials

### Testing Standards

1. **CLI tests:** Flag parsing, mutual exclusion
2. **Reader tests:** Directory path, file path, missing file
3. **Integration:** Full link flow with --from

### References

- [Source: docs/prd/epic-11.credential-config-quality.md#--from Flag Design] -
  Usage examples
- [Source: docs/decisions/onboarding-flow-decisions.md#Config File Structure] -
  JSON format
- [Source: src/cli.ts] - Current CLI structure
- **Depends on:** Story 11.2 (credential verification)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to create/modify:

- `src/cli.ts` - Add --from flag to link command
- `src/config-reader.ts` (new) - readCredentialsFromConfig()
- `src/config-reader.test.ts` (new) - Tests
- `src/cli.test.ts` - CLI flag tests
