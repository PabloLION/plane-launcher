# Plane Launcher - Project Guidelines

## Communication Rules

- **Answer quick questions first**: Always answer user's quick questions and
  vocabulary questions at the start of a response before moving to other topics
  or actions.

## Terminology

### Account Types

Avoid the ambiguous term "user" which could mean admin, agent, or human.

| Term | Meaning |
|------|---------|
| **human** | The actual person using the system |
| **account** | A Plane account entity (login credentials) |
| **agent account** | The automated account for MCP, one per workspace (`agent-{workspace-slug}@plane.local`) |
| **admin account** | A Plane administrator account |

### Configuration

| Term | Meaning |
|------|---------|
| **credentials** | API key + workspace slug pair |
| **config file** | `.mcp.json` in project directory |
| **workspace slug** | Format: `{folder-name}-{4-char-hash}` |

### Hash Generation

Workspace slug uses MD5 hash of full path, truncated to 4 hex characters:

```typescript
const hash = createHash("md5").update(cwd).digest("hex").slice(0, 4);
```

MD5 is used because:

- Built into Node.js (no dependencies)
- Faster than SHA-256
- Security doesn't matter (just disambiguation, not cryptographic)
- Only 4 chars used anyway

## Documentation

- Flowcharts: `docs/architecture.md` contains setup flow diagram
- Backlog: `docs/backlog.md` for issue tracking context
- Epics/Stories: `docs/prd/` directory

## Code Conventions

- Use `info()`, `warn()`, `error()` from `logger.js` for output
- All output goes to stderr (MCP protocol uses stdout)
- Test files: `*.test.ts` colocated with source

## Development Workflow

### Branching Strategy

- **One branch per story** (not per epic)
- Each story = one feature branch → merge to main
- Use atomic commits within each branch

### Quality Gates Before Merge

1. Run **code-simplifier** agent on the branch
2. Run **PR review** on the branch (treat as if it were a PR)
3. At **end of epic**: run a thorough/hard PR review

### Mandatory Pause Between Branches

- **Always stop after merging a branch** (for compaction)
- Before pausing:
  - Pre-read next story to understand upcoming work
  - Tell user what context to preserve for compact instruction
- This applies regardless of how recently a pause occurred
