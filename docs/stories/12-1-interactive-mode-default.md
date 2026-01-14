# Story 12.1: Interactive Mode Default

Status: ready-for-dev

## Story

As a user, I want interactive prompts by default, So that I can make informed
choices during setup.

## Acceptance Criteria

1. **AC1: Interactive workspace slug**
   - Given setup command without -y flag
   - When workspace slug needed
   - Then prompt: "Workspace slug [default]: " with option to customize

2. **AC2: Non-interactive with -y**
   - Given setup command with -y/--yes flag
   - When workspace slug needed
   - Then default is used without prompting

3. **AC3: Link command -y support**
   - Given link command
   - When -y flag provided
   - Then all prompts auto-accepted

4. **AC4: Collision with suggestion**
   - Given collision detected in setup
   - When interactive mode
   - Then error with suggestion: "Use 'link' command to connect to existing
     workspace"

## Tasks / Subtasks

- [ ] Task 1: Add -y/--yes flag to CLI (AC: #2, #3)
  - [ ] 1.1 Add flag to setup command
  - [ ] 1.2 Add flag to link command
  - [ ] 1.3 Pass flag through to functions
  - [ ] 1.4 Write CLI tests

- [ ] Task 2: Implement interactive prompts (AC: #1)
  - [ ] 2.1 Create isInteractive() helper
  - [ ] 2.2 Add workspace slug prompt in setup
  - [ ] 2.3 Show default value in prompt
  - [ ] 2.4 Accept Enter for default
  - [ ] 2.5 Write tests

- [ ] Task 3: Update collision handling (AC: #4)
  - [ ] 3.1 Detect collision in setup flow
  - [ ] 3.2 Show error with suggestion
  - [ ] 3.3 Include link command example
  - [ ] 3.4 Write tests

## Dev Notes

### Interactive Mode Detection

```typescript
function isInteractive(options: { yes?: boolean }): boolean {
  // -y flag forces non-interactive
  if (options.yes) return false;

  // CI environments are non-interactive
  if (process.env.CI) return false;

  // No TTY means non-interactive (piped input)
  if (!process.stdin.isTTY) return false;

  return true;
}
```

### Prompt Pattern

```typescript
import { question } from "./prompts.js";

async function promptWorkspaceSlug(
  defaultSlug: string,
  interactive: boolean,
): Promise<string> {
  if (!interactive) {
    info(`Using workspace slug: ${defaultSlug}`);
    return defaultSlug;
  }

  const answer = await question(`Workspace slug [${defaultSlug}]: `);
  return answer.trim() || defaultSlug;
}
```

### Interactive vs Non-Interactive Table

From epic: | Scenario | Interactive | Non-Interactive (-y) |
|----------|-------------|----------------------| | Workspace slug | Prompt with
default | Use default | | Collision detected | Error, suggest alternatives |
Error, exit | | Confirm write | Ask confirmation | Auto-confirm | | Progress
display | Spinners, status | Quiet, errors only |

[Source: docs/prd/epic-12.cli-experience.md#Interactive vs Non-Interactive]

### Collision Error Message

```typescript
function formatCollisionError(slug: string, interactive: boolean): string {
  const base = `Workspace "${slug}" already exists.`;

  if (interactive) {
    return `${base}

Options:
1. Use a different slug: plane-launcher setup --workspace-slug <other-name>
2. Connect to existing: plane-launcher link --api-key <key> --workspace-slug ${slug}
`;
  }

  return `${base} Use 'link' command to connect to existing workspace.`;
}
```

### CLI Structure Update

```typescript
// setup command
.command('setup')
.option('-y, --yes', 'Non-interactive mode, accept all defaults')
.option('--workspace-slug <slug>', 'Custom workspace slug')
.option('--headed', 'Show browser window (default: headless)')

// link command
.command('link')
.option('-y, --yes', 'Non-interactive mode, accept all defaults')
.option('--api-key <key>', 'Plane API key')
.option('--workspace-slug <slug>', 'Workspace slug')
.option('--from <path>', 'Copy credentials from path')
```

### Existing Prompt Utilities

From `src/prompts.ts`:

```typescript
export async function question(prompt: string): Promise<string>;
export async function confirm(prompt: string): Promise<boolean>;
```

### Architecture Compliance

1. **CLI:** Modify `src/cli.ts`
2. **Prompts:** Use existing `src/prompts.ts`
3. **Detection:** Add `isInteractive()` utility

### Testing Standards

1. **Mock stdin:** Test interactive prompts
2. **CI environment:** Test CI detection
3. **-y flag:** Test non-interactive behavior

### References

- [Source: docs/prd/epic-12.cli-experience.md#Interactive vs Non-Interactive] -
  Behavior table
- [Source: src/cli.ts] - Current CLI structure
- [Source: src/prompts.ts] - Existing prompt utilities
- **Related:** Story 10.4 (workspace slug customization)

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/cli.ts` - Add -y flag to commands
- `src/setup.ts` - Add interactive prompts
- `src/prompts.ts` - Add isInteractive() helper
- `src/cli.test.ts` - CLI flag tests
- `src/setup.test.ts` - Interactive behavior tests
