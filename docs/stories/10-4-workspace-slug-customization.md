# Story 10.4: Workspace Slug Customization

Status: ready-for-dev

## Story

As a user, I want to customize my workspace slug, So that I can use meaningful
names instead of auto-generated ones.

## Acceptance Criteria

1. **AC1: Explicit slug flag**
   - Given --workspace-slug flag is provided
   - When setup runs
   - Then provided slug is used directly

2. **AC2: Interactive prompt**
   - Given interactive mode (no -y flag)
   - When no --workspace-slug provided
   - Then prompt shows default slug with option to customize

3. **AC3: Non-interactive default**
   - Given non-interactive mode (-y flag)
   - When no --workspace-slug provided
   - Then default slug is used automatically

## Tasks / Subtasks

- [ ] Task 1: Add CLI flag (AC: #1)
  - [ ] 1.1 Add `--workspace-slug <slug>` option to CLI
  - [ ] 1.2 Validate slug format (lowercase, hyphens, alphanumeric)
  - [ ] 1.3 Pass to setup flow
  - [ ] 1.4 Write CLI tests

- [ ] Task 2: Implement interactive prompt (AC: #2)
  - [ ] 2.1 Use existing prompt utilities
  - [ ] 2.2 Show: "Workspace slug [default-a1b2c3d4]: "
  - [ ] 2.3 Accept Enter for default, or custom input
  - [ ] 2.4 Validate input format
  - [ ] 2.5 Write tests

- [ ] Task 3: Implement non-interactive mode (AC: #3)
  - [ ] 3.1 Check for `-y` or `--yes` flag
  - [ ] 3.2 Skip prompt, use default directly
  - [ ] 3.3 Log the slug being used
  - [ ] 3.4 Write tests

## Dev Notes

### Slug Resolution Logic

```typescript
async function resolveWorkspaceSlug(options: {
  explicitSlug?: string;
  interactive: boolean;
  cwd: string;
}): Promise<string> {
  // Priority 1: Explicit flag
  if (options.explicitSlug) {
    validateSlugFormat(options.explicitSlug);
    return options.explicitSlug;
  }

  const defaultSlug = generateWorkspaceSlug(options.cwd);

  // Priority 2: Interactive prompt
  if (options.interactive) {
    const answer = await prompt(`Workspace slug [${defaultSlug}]: `);
    if (answer.trim()) {
      validateSlugFormat(answer.trim());
      return answer.trim();
    }
    return defaultSlug;
  }

  // Priority 3: Non-interactive default
  info(`Using default workspace slug: ${defaultSlug}`);
  return defaultSlug;
}
```

### Slug Validation

```typescript
function validateSlugFormat(slug: string): void {
  // Rules:
  // - Lowercase only
  // - Alphanumeric and hyphens
  // - No leading/trailing hyphens
  // - 3-50 characters

  const slugRegex = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/;

  if (!slugRegex.test(slug)) {
    throw new Error(
      `Invalid workspace slug: "${slug}". ` +
        `Must be 3-50 lowercase alphanumeric characters or hyphens.`,
    );
  }
}
```

### CLI Integration

Current CLI in `src/cli.ts`:

```typescript
// Add to CLI options
.option('--workspace-slug <slug>', 'Custom workspace slug')
.option('-y, --yes', 'Non-interactive mode (use defaults)')
```

### Existing Slug Generation

From `src/setup.ts:38-48`:

```typescript
export function generateWorkspaceSlug(cwd: string = process.cwd()): string {
  const folderName = basename(cwd)
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const hash = createHash("md5").update(cwd).digest("hex").slice(0, 4);
  return `${folderName}-${hash}`;
}
```

**Note:** Hash length changes to 8 chars in Story 12-3.

### Interactive vs Non-Interactive

| Mode            | Condition    | Behavior             |
| --------------- | ------------ | -------------------- |
| Interactive     | No `-y` flag | Prompt with default  |
| Non-interactive | `-y` flag    | Use default silently |

[Source: docs/decisions/onboarding-flow-decisions.md#Interactive vs
Non-Interactive Mode]

### Architecture Compliance

1. **CLI:** Modify `src/cli.ts`
2. **Prompts:** Use `src/prompts.ts`
3. **Validation:** Add to `src/setup.ts` or new validator

### Testing Standards

1. **CLI parsing:** Test flag extraction
2. **Prompt behavior:** Mock stdin for interactive tests
3. **Validation:** Test valid and invalid slugs
4. **Mode detection:** Test -y flag handling

### References

- [Source: docs/decisions/onboarding-flow-decisions.md#Workspace Slug Format] -
  Format rules
- [Source: docs/prd/epic-10.browser-automation-hardening.md#Story 10.4] -
  Requirements
- [Source: src/setup.ts:38-48] - Current slug generation
- [Source: src/cli.ts] - Current CLI structure
- [Source: src/prompts.ts] - Existing prompt utilities

## Dev Agent Record

### Agent Model Used

(To be filled during implementation)

### Debug Log References

(To be filled during implementation)

### Completion Notes List

(To be filled during implementation)

### File List

Expected files to modify:

- `src/cli.ts` - Add --workspace-slug and -y flags
- `src/setup.ts` - Add resolveWorkspaceSlug(), validateSlugFormat()
- `src/cli.test.ts` - CLI flag tests
- `src/setup.test.ts` - Slug resolution tests
