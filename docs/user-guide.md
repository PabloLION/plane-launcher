# User Guide

This guide covers typical user workflows for MCP Plane Local.

## User Flows

### Flow 1: First-Time Setup (Recommended)

For new users who want the guided experience:

```text
┌─────────────────────────────────────────────────────────────────┐
│  1. Run setup command                                           │
│     $ npx mcp-plane-local setup                                 │
│                                                                 │
│  2. Setup automatically:                                        │
│     • Starts local Plane stack (Docker)                         │
│     • Opens browser for account creation                        │
│     • Creates workspace and API token                           │
│     • Writes .mcp.json to current directory                     │
│                                                                 │
│  3. Add MCP to your client (copy from .mcp.json)                │
│     • Claude Desktop: ~/Library/.../claude_desktop_config.json  │
│     • Cursor: .cursor/mcp.json                                  │
│     • Claude Code: claude mcp add plane-local                   │
│                                                                 │
│  4. Use Plane MCP in your AI assistant                          │
└─────────────────────────────────────────────────────────────────┘
```

**Commands:**

```bash
# Headless browser (default, runs in background)
npx mcp-plane-local setup

# Headed browser (watch the automation)
npx mcp-plane-local setup --headed
```

### Flow 2: Manual Credentials (CI/CD or Existing Users)

For users who already have Plane credentials or need automation:

```text
┌─────────────────────────────────────────────────────────────────┐
│  1. Obtain credentials from existing Plane instance             │
│     • API Key: Settings → API Tokens → Create Token             │
│     • Workspace Slug: URL path after /workspaces/               │
│                                                                 │
│  2. Run setup with credentials                                  │
│     $ npx mcp-plane-local setup \                               │
│         --api-key <your-key> \                                  │
│         --workspace-slug <your-slug>                            │
│                                                                 │
│  3. Setup writes .mcp.json (no browser opens)                   │
│                                                                 │
│  4. Configure your MCP client                                   │
└─────────────────────────────────────────────────────────────────┘
```

**Commands:**

```bash
# Skip browser entirely with manual credentials
npx mcp-plane-local setup --api-key abc123 --workspace-slug my-workspace
```

### Flow 3: Direct MCP Client Configuration

For users who want to configure everything manually:

```text
┌─────────────────────────────────────────────────────────────────┐
│  1. Ensure Plane is running (Docker or external)                │
│                                                                 │
│  2. Add MCP config directly to your client:                     │
│                                                                 │
│     {                                                           │
│       "mcpServers": {                                           │
│         "plane": {                                              │
│           "command": "npx",                                     │
│           "args": ["mcp-plane-local"],                          │
│           "env": {                                              │
│             "PLANE_API_KEY": "your-key",                        │
│             "PLANE_WORKSPACE_SLUG": "your-slug"                 │
│           }                                                     │
│         }                                                       │
│       }                                                         │
│     }                                                           │
│                                                                 │
│  3. Restart your MCP client                                     │
└─────────────────────────────────────────────────────────────────┘
```

### Flow 4: Adding via Claude Code CLI

For Claude Code users:

```text
┌─────────────────────────────────────────────────────────────────┐
│  1. Add MCP server to project                                   │
│     $ claude mcp add plane-local npx mcp-plane-local            │
│                                                                 │
│  2. First time? Agent will show error:                          │
│     "Plane MCP not configured."                                 │
│                                                                 │
│  3. Run setup when prompted                                     │
│     $ npx mcp-plane-local setup                                 │
│                                                                 │
│  4. Restart Claude Code session                                 │
└─────────────────────────────────────────────────────────────────┘
```

## Configuration Locations

| Client | Config File |
|--------|-------------|
| Claude Desktop (macOS) | `~/Library/Application Support/Claude/claude_desktop_config.json` |
| Claude Desktop (Windows) | `%APPDATA%\Claude\claude_desktop_config.json` |
| Cursor | `.cursor/mcp.json` (project) or `~/.cursor/mcp.json` (global) |
| Claude Code | `.mcp.json` (project) or `~/.claude.json` (user) |

## Generated Files

After running `setup`, these files are created:

| File | Location | Purpose |
|------|----------|---------|
| `.mcp.json` | Current directory | MCP client configuration |
| `config.toml` | `~/.mcp-plane-local/` | Launcher settings (optional) |
| `compose.yaml` | `~/.mcp-plane-local/docker/` | Docker Compose for Plane |

## Credential Sources (Precedence)

The launcher reads credentials in this order (later overrides earlier):

1. **TOML config file** (`~/.mcp-plane-local/config.toml`)
2. **Environment variables** (`PLANE_API_KEY`, `PLANE_WORKSPACE_SLUG`)
3. **CLI arguments** (`--api-key`, `--workspace-slug`)

## Credential Storage

The `.mcp.json` file contains your Plane API key. There are two approaches
to storing credentials, each with different security trade-offs.

### Option 1: Direct Storage (Simple, not git-safe)

Credentials stored directly in the file. The setup command uses this by default.

```json
{
  "mcpServers": {
    "plane-local": {
      "command": "npx",
      "args": ["mcp-plane-local"],
      "env": {
        "PLANE_API_KEY": "pl_your_actual_api_key_here",
        "PLANE_WORKSPACE_SLUG": "my-workspace-a1b2"
      }
    }
  }
}
```

**Pros:**

- Simple, no extra setup
- Works immediately after `setup`

**Cons:**

- API key visible in file
- Must be in `.gitignore` (cannot commit)

### Option 2: Environment Variable Expansion (Git-safe)

Claude Code supports `${VAR}` expansion in `.mcp.json`. Store secrets in
environment, reference them in config.

```json
{
  "mcpServers": {
    "plane-local": {
      "command": "npx",
      "args": ["mcp-plane-local"],
      "env": {
        "PLANE_API_KEY": "${PLANE_API_KEY}",
        "PLANE_WORKSPACE_SLUG": "my-workspace-a1b2"
      }
    }
  }
}
```

**Pros:**

- Config file can be committed to git
- Secrets stay in environment (shell profile, `.env`, secret manager)
- Team members can share config with different credentials

**Cons:**

- Requires environment setup before running Claude Code
- More setup steps

**Environment setup options:**

```bash
# Option A: Shell profile (~/.zshrc or ~/.bashrc)
export PLANE_API_KEY="pl_your_actual_api_key_here"

# Option B: .env file (source before running Claude Code)
# Create .env in project root (add to .gitignore!)
echo 'PLANE_API_KEY=pl_your_actual_api_key_here' >> .env
source .env && claude  # or your editor command

# Option C: direnv (auto-loads .envrc per directory)
echo 'export PLANE_API_KEY="pl_your_actual_api_key_here"' >> .envrc
direnv allow
```

### Git Configuration

**If using direct storage (Option 1):**

```bash
# Add to .gitignore
echo '.mcp.json' >> .gitignore
```

**If using env var expansion (Option 2):**

```bash
# Safe to commit .mcp.json
# But if using .env file, add that to .gitignore
echo '.env' >> .gitignore
```

### Recommendations

| Scenario | Recommended Approach |
|----------|---------------------|
| Personal project | Direct storage + `.gitignore` |
| Team project | Env var expansion |
| CI/CD | Env var expansion with secrets manager |
| Quick testing | Direct storage |

## Typical Session

Once configured, a typical AI assistant session:

```text
User: "Create an issue for the login bug"

Agent: [Calls Plane MCP]
       → MCP Plane Local starts
       → Connects to local Plane instance
       → Creates issue via Plane API
       → Returns issue details

Agent: "I've created issue PROJ-123: Login bug..."
```

The MCP server runs as a subprocess of your AI client, starting automatically
when the client needs it and stopping when the session ends.
