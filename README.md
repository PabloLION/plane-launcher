# MCP Plane Local

> **Archived Project**: This project is no longer actively developed. After
> analysis, we concluded that [Beads](https://github.com/steveyegge/beads) (a
> git-backed issue tracker designed for AI agents) better serves the use case of
> AI-agent task tracking. Plane's resource requirements (10+ Docker containers)
> are overkill for single-agent workflows. See
> [docs/analysis/project-future-assessment.md](docs/analysis/project-future-assessment.md)
> for the full analysis.

MCP Plane Local is an unofficial launcher for the Plane MCP server and a local
Plane stack. It is maintained independently and is **not** an official Plane
project. There is no affiliation, endorsement, or support guarantee from the
Plane team.

This tool wraps and orchestrates the upstream open source projects:

- `makeplane/plane` (Plane core application)
- `makeplane/plane-mcp-server` (Plane MCP server)

## Quickstart

### First-Time Setup

New users should run the `setup` command to set up credentials:

```bash
# Interactive browser-based onboarding (recommended)
npx mcp-plane-local setup

# Watch the browser automation
npx mcp-plane-local setup --headed

# Or provide credentials directly (for CI/CD or existing users)
npx mcp-plane-local setup --api-key <token> --workspace-slug <slug>
```

The `setup` command will:

1. Start a local Plane stack (if not running)
2. Open Plane in a browser and create workspace/user/API token
3. Generate `.mcp.json` in the current directory
4. Save credentials to `~/.mcp-plane-local/config.toml`

### Running the MCP Server

After setup, start the MCP server:

```bash
# Run with defaults (requires Docker Desktop running)
npx mcp-plane-local

# Skip Docker management (user-managed Plane)
npx mcp-plane-local --skip-health-check

# Custom ports
npx mcp-plane-local --mcp-port 9200 --backend-port 9201 --frontend-port 9202
```

## Talking to Your Agent

Once configured, your AI agent (Claude, Cursor, etc.) automatically has access to
Plane tools. Here's how to use them effectively:

### Example Prompts

**Creating issues:**

- "Create an issue in Plane for fixing the login bug"
- "Add a task to track the API refactoring work"
- "Log this as a high-priority bug in the DEV project"

**Querying issues:**

- "What issues are assigned to me?"
- "Show me all high-priority bugs"
- "List open issues in the DEV project"

**Updating issues:**

- "Mark DEV-42 as complete"
- "Change the priority of DEV-15 to urgent"
- "Add a comment to DEV-7 explaining the root cause"

**Project management:**

- "What projects do I have access to?"
- "Show me the current sprint issues"
- "Create a new module called 'Authentication'"

### Tips for Better Results

1. **Be specific about the project** - "in the DEV project" helps the agent find
   the right context
2. **Use issue IDs** - "DEV-42" is unambiguous; "the login issue" may need
   clarification
3. **State the action clearly** - "create", "update", "list", "mark as done"
4. **Mention priority/labels** - "high-priority bug" gives the agent more context

### Available Capabilities

The Plane MCP provides tools for:

- Projects: list, create
- Issues: list, create, update, get by ID
- States: list, create, update (workflow states like "Todo", "In Progress")
- Labels: list, create, update
- Modules: list, create, update, manage issues
- Cycles: list, create, update, manage issues
- Comments: list, add to issues
- Worklogs: create, update, track time

Your agent will automatically choose the right tool based on your request.

## Requirements

- **Node.js 22+** (or use Docker image below)
- **Docker Desktop** (v4.30+ recommended) or Docker Engine
- Ports 9143-9144 available (or use `--*-port` flags to override)

## Docker Image

Run the launcher without installing Node.js:

```bash
# Build the image
docker build -t mcp-plane-local .

# Run with Docker socket and config mounted
docker run --rm \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v ~/.mcp-plane-local:/root/.mcp-plane-local \
  -p 9143:9143 \
  -p 9144:9144 \
  mcp-plane-local

# Pass CLI arguments
docker run --rm \
  -v /var/run/docker.sock:/var/run/docker.sock \
  -v ~/.mcp-plane-local:/root/.mcp-plane-local \
  -p 9143:9143 -p 9144:9144 \
  mcp-plane-local --profile staging

# Use npm scripts
npm run docker:build
npm run docker:run
```

Volume mounts:

- `/var/run/docker.sock` - Docker socket (required to manage Plane containers)
- `~/.mcp-plane-local` - Config and error logs (optional)

Image tags follow npm versions when published.

## Offline Usage

After the initial image pull, the launcher works fully offline.

### Pre-pull Images for Offline Use

```bash
docker pull makeplane/plane-aio-community:stable
```

The launcher uses the all-in-one community image which bundles all Plane
services.

### Offline Launch

With images cached locally, the launcher succeeds without network:

```bash
npx mcp-plane-local
```

If images are missing, the launcher produces a clear error:

```text
Failed to start Plane stack: ...
```

### Skip Docker Management

If you run Plane separately (e.g., via your own compose file), skip all Docker
management:

```bash
npx mcp-plane-local --skip-health-check
```

This launches only the MCP server, assuming Plane is already running.

> **Warning:** With `--skip-health-check`, the launcher does not verify Plane is
> running or healthy. MCP server errors will surface if Plane is unavailable.
> Use `--skip-start` instead if you want health checks but no auto-start on
> failure.

## Configuration

Configuration follows precedence: **defaults < TOML file < profile < env vars <
CLI**.

### Commands

| Command | Description                                    |
| ------- | ---------------------------------------------- |
| `run`   | Start the MCP server (default if no command)   |
| `setup` | Set up credentials via browser or CLI flags    |

### CLI Flags

#### Global Flags

| Flag                  | Description                      | Default           |
| --------------------- | -------------------------------- | ----------------- |
| `-c, --config`        | Path to TOML config file         | (see below)       |
| `-p, --profile`       | Select a named profile           | -                 |
| `--container-name`    | Docker container name prefix (also affects volume names for data isolation) | `plane-singleton` |
| `--frontend-port`     | Host port for Plane UI           | `9144`            |
| `--backend-port`      | Host port for Plane API          | `9144`            |
| `--mcp-port`          | Host port for MCP server         | `9143`            |
| `--image-tag`         | Plane Docker image tag           | `stable`          |
| `--health-timeout`    | Seconds to wait for Plane health | `60`              |
| `--skip-start`        | Don't auto-start if health fails | `false`           |
| `--skip-health-check` | Skip health checks and Docker    | `false`           |
| `--log-dir`           | Directory for error logs         | (see below)       |
| `--workspace-slug`    | Plane workspace slug             | -                 |
| `--api-key`           | Plane API key                    | -                 |

#### Setup Command Flags

| Flag               | Description                          | Default |
| ------------------ | ------------------------------------ | ------- |
| `--headed`         | Show browser during onboarding       | `false` |
| `--api-key`        | Skip browser, use provided API key   | -       |
| `--workspace-slug` | Skip browser, use provided workspace | -       |

When both `--api-key` and `--workspace-slug` are provided, browser automation is
skipped entirely. Providing only one of them will result in an error.
Environment variables `PLANE_API_KEY` and `PLANE_WORKSPACE_SLUG` also work.

Default paths:

- Config: `~/.mcp-plane-local/config.toml`
- Log dir: `~/.mcp-plane-local/errors`

### TOML Configuration

Create `~/.mcp-plane-local/config.toml`:

```toml
container_name = "plane-singleton"
frontend_port = 9144
backend_port = 9144
mcp_port = 9143
image_tag = "stable"
health_timeout = 60
skip_start = false
skip_health_check = false
log_dir = "~/.mcp-plane-local/errors"

# Optional credentials
workspace_slug = "my-workspace"
api_key = "your-api-key"

# Named profiles for multiple backends
[profile.staging]
backend_url = "http://staging.example.com:8000"
api_key = "staging-key"

[profile.production]
backend_url = "http://prod.example.com:8000"
api_key = "prod-key"
```

### Using Profiles

Switch between backends without editing config:

```bash
# Use staging profile
npx mcp-plane-local --profile staging

# Use production profile
npx mcp-plane-local -p production
```

Profile overrides apply after TOML top-level values but before env/CLI.

**Compatibility:** Profiles are optional. Without `--profile`, the launcher uses
top-level config values unchanged. Existing configs work without modification.

**Migration:** To adopt profiles without changing behavior, move your current
values into `[profile.default]` and use `--profile default`:

```toml
# Before (top-level only)
backend_url = "http://localhost:9144"

# After (with profiles)
[profile.default]
backend_url = "http://localhost:9144"

[profile.staging]
backend_url = "http://staging.example.com:8000"
```

### Environment Variables

| Variable                      | Config Key             |
| ----------------------------- | ---------------------- |
| `PLANE_API_KEY`               | `apiKey`               |
| `PLANE_WORKSPACE_SLUG`        | `workspaceSlug`        |
| `MCP_PLANE_CONTAINER_NAME`    | `containerName`        |
| `MCP_PLANE_FRONTEND_PORT`     | `frontendPort`         |
| `MCP_PLANE_BACKEND_PORT`      | `backendPort`          |
| `MCP_PLANE_MCP_PORT`          | `mcpPort`              |
| `MCP_PLANE_IMAGE_TAG`         | `imageTag`             |
| `MCP_PLANE_HEALTH_TIMEOUT`    | `healthTimeoutSeconds` |
| `MCP_PLANE_SKIP_START`        | `skipStart`            |
| `MCP_PLANE_SKIP_HEALTH_CHECK` | `skipHealthCheck`      |
| `MCP_PLANE_LOG_DIR`           | `logDir`               |
| `MCP_PLANE_PROFILE`           | `profile`              |
| `AGENT_PASSWORD`              | (setup only)           |

The `AGENT_PASSWORD` variable is used only during `setup` to set the password for
the auto-created agent account. Use this if an agent account already exists with
a different password, or to set a custom password for security.

## Error Handling

Configuration is validated before any Docker or network calls. Invalid ports,
paths, or config files produce immediate errors without attempting to start
containers.

On fatal errors, structured JSON is written to `~/.mcp-plane-local/errors/`:

```json
{
  "timestamp": "2025-10-20T10:22:33.900Z",
  "message": "Port 9144 already in use",
  "type": "startup",
  "component": "launcher",
  "code": "E_PORT_CONFLICT",
  "retryable": false
}
```

## Data Directory

The launcher stores generated files in your home directory:

| OS          | Path                                    |
| ----------- | --------------------------------------- |
| macOS/Linux | `~/.mcp-plane-local/`                   |
| Windows     | `C:\Users\<username>\.mcp-plane-local\` |

Directory structure:

```text
.mcp-plane-local/
├── config.toml          # User configuration (optional, create manually)
├── docker/
│   └── compose.yaml     # Generated Docker Compose file
└── errors/
    └── error-<epoch>.json  # Structured error logs
```

All files except `config.toml` are auto-generated. The directory is created
automatically on first run.

## Troubleshooting

### Docker not running

```text
Failed to check docker status; is Docker running?
```

Start Docker Desktop or the Docker daemon.

### Port conflict

```text
Port 9144 already in use
```

Use `--backend-port`, `--frontend-port`, or `--mcp-port` to override.

### Missing images (offline)

```text
Failed to start Plane stack: ...
```

Pre-pull images while online:

```bash
docker pull makeplane/plane-aio-community:stable
```

### Health timeout

```text
Plane backend not healthy after 60s
```

Increase timeout with `--health-timeout 120` or check Docker logs:

```bash
docker logs plane-singleton
```

## MCP Client Configuration

Configure your MCP client to connect to the launcher.

> **Tip:** The `setup` command generates a `.mcp.json` file in your current
> directory with pre-configured credentials. You can copy this to your MCP
> client's config location or merge it with existing configuration.

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS)
or `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "plane": {
      "command": "npx",
      "args": ["mcp-plane-local"],
      "env": {
        "PLANE_API_KEY": "your-api-key",
        "PLANE_WORKSPACE_SLUG": "your-workspace"
      }
    }
  }
}
```

### Cursor

Add to your Cursor MCP settings (Settings → MCP):

```json
{
  "plane": {
    "command": "npx",
    "args": ["mcp-plane-local"],
    "env": {
      "PLANE_API_KEY": "your-api-key",
      "PLANE_WORKSPACE_SLUG": "your-workspace"
    }
  }
}
```

### OpenAI Codex CLI

For the OpenAI Codex CLI, configure MCP servers in your shell:

```bash
# Start the MCP server
npx mcp-plane-local &

# Configure Codex to use it (check Codex docs for exact syntax)
export MCP_SERVER_PLANE="http://localhost:9143"
```

### Generic MCP Client

For any MCP-compatible client, the launcher exposes:

- **MCP endpoint**: `http://localhost:9143` (or custom `--mcp-port`)
- **Protocol**: MCP over stdio (when run as subprocess) or HTTP

## Documentation

- [User Guide](docs/user-guide.md) - Setup flows and typical usage
- [FAQ](docs/faq.md) - Common issues and solutions
- [Product Requirements](docs/prd.md)
- [Architecture](docs/architecture.md)

## License

MIT
