# Architecture: MCP Plane Local

## 1. Goals

- Ship an NPX-friendly CLI that stands up a single Plane stack plus the official
  MCP server with one command.
- Keep the launcher deterministic and offline-first: defaults → TOML → CLI
  flags.
- Provide structured, machine-readable failures while keeping console noise low.
- Stay lightweight and dependency-minimal so contributors can reason about the
  code quickly.

## 2. High-Level Flow

1. Parse CLI flags (`commander`) and resolve the config file path.
2. Load defaults, merge TOML (via `toml` parser), and overlay CLI overrides.
   Validate with `zod`.
3. Ensure filesystem prerequisites (config directory, error directory).
4. Inspect Docker for an existing Plane stack (`docker ps` filtered by
   `container_name`).
5. If needed, render a compose template and call `docker compose up -d` with
   port overrides.
6. Poll `backend_url`/`/` (root URL) until ready or timeout (Node 22 `fetch`).
7. Launch `@makeplane/plane-mcp-server` as a foreground child process with
   derived env.
8. Relay signals/exit codes, writing a structured JSON error file under
   `log_dir` on fatal exits.

The launcher process remains attached until the MCP process exits or the user
sends a termination signal.

## 3. Module Responsibilities

| Module            | Responsibility                                                                                            |
| ----------------- | --------------------------------------------------------------------------------------------------------- |
| `src/cli.ts`      | Define CLI flags, help text, and parse results using `commander`.                                         |
| `src/config.ts`   | Provide defaults, expand `~`, read TOML, validate/merge precedence, expose a normalized `ResolvedConfig`. |
| `src/types.ts`    | Centralize shared TypeScript types (config, Docker command results, error payloads).                      |
| `src/docker.ts`   | Inspect running containers, build compose arguments, and start/reuse the Plane stack.                     |
| `src/health.ts`   | Poll backend readiness endpoint with configurable timeout/backoff.                                        |
| `src/mcp.ts`      | Spawn MCP server subprocess, wire stdout/stderr, bubble exit events.                                      |
| `src/errors.ts`   | Generate structured error payloads and persist JSON files to `log_dir`.                                   |
| `src/logger.ts`   | Lightweight console wrapper (already present).                                                            |
| `src/launcher.ts` | Orchestrate the sequence: parse → resolve config → ensure Plane → wait → launch MCP → handle shutdown.    |

Supporting assets:

- `templates/plane-compose.yaml`: minimal compose file (backend, frontend,
  dependencies) rendered with port/container overrides.
- `config/schema.ts`: optional home for `zod` schema if keeping validation
  separate from config I/O.

## 4. Configuration Model

`LauncherConfig` (public shape) mirrors the PRD table:

- `container_name`: default `"plane-singleton"`.
- `frontend_url`: default `"http://localhost:9144"` (log-friendly).
- `backend_url`: default `"http://localhost:9144"` (same port as frontend with
  AIO image).
- `frontend_port`: default `9144`.
- `backend_port`: default `9144` (AIO serves both frontend and API on same
  port).
- `mcp_port`: default `9143` (see "MCP Port 9143" note below).
- `image_tag`: default `"stable"`.
- `health_timeout`: seconds (default `60`).
- `skip_start`: boolean (default `false`).
- `log_dir`: default `~/.mcp-plane-local/errors`.
- `config_path`: resolved path to TOML file (default
  `~/.mcp-plane-local/config.toml`).
- `workspace_slug`, `api_key`: optional secrets pulled from env or config file
  (needed for MCP env).
- `profile`: optional profile name to load from `[profile.*]` sections in config
  file.

### MCP Port 9143 Note

The `mcp_port` configuration exists but is **currently unused**. The
`@makeplane/plane-mcp-server` communicates via **stdio** (standard
input/output), which is the standard MCP transport for local tools. The port is
passed as `MCP_PORT` environment variable but has no effect in the current
implementation.

This configuration is preserved as a placeholder for potential future support of
**Streamable HTTP transport**, an alternative MCP transport method for remote
scenarios. If/when the MCP server adds HTTP transport support, this port would
specify where the server listens for HTTP connections.

Internally we expose:

- `ResolvedConfig` with numeric ports normalized, `log_dir` expanded,
  `health_timeout_ms` computed, and CLI-specified config file path captured.
- `McpEnvironment` object mapping to environment variable names the MCP server
  expects (`PLANE_API_HOST_URL`, `PLANE_WORKSPACE_SLUG`, `PLANE_API_KEY`,
  `MCP_PORT`).

CLI precedence order:

1. Built-in defaults.
2. Config file (if present).
3. Environment variables (optional convenience for secrets).
4. CLI flags (highest priority).

Validation rejects mismatched types, reserved ports (<1024), or file paths
outside the user home when running in strict mode. Errors surface with
actionable messages and `code="E_CONFIG_INVALID"`.

## 5. Docker Lifecycle Strategy

### Container Architecture

The launcher uses **plane-aio-community** (All-In-One) image which bundles all
Plane services (web, API, worker, beat) into a single container. However, Plane
still requires external infrastructure services. The full stack consists of 5
containers:

| Container               | Image                                  | Purpose                                                |
| ----------------------- | -------------------------------------- | ------------------------------------------------------ |
| `plane-singleton`       | `makeplane/plane-aio-community:stable` | Plane application (serves frontend and API on port 80) |
| `plane-singleton-db`    | `postgres:15.7-alpine`                 | PostgreSQL database                                    |
| `plane-singleton-redis` | `valkey/valkey:7.2.11-alpine`          | Redis-compatible cache (Valkey)                        |
| `plane-singleton-mq`    | `rabbitmq:3.13.6-management-alpine`    | Message queue for async tasks                          |
| `plane-singleton-minio` | `minio/minio:latest`                   | S3-compatible object storage                           |

### Lifecycle Operations

- **Inspection:** Use `docker ps --filter name=<container_name>` to detect the
  main Plane container.
- **Start:** When containers are missing or `skip_start` is false, run
  `docker compose -f <compose-path> up -d`. The compose file defines all 5
  services with health checks and proper dependency ordering (infrastructure
  must be healthy before Plane starts).
- **Reuse:** If containers already exist and are running, skip start and log
  "Reusing Plane containers".
- **Health:** After a start, poll the frontend URL (`/`) until it responds with
  HTTP 200. On timeout, emit a structured error (`code="E_HEALTH_TIMEOUT"`,
  `retryable=true`).
- **Cleanup:** The launcher never tears down containers automatically; users
  stop them via `docker compose down` manually if desired.

The launcher writes the rendered compose file to
`~/.mcp-plane-local/docker/compose-{container-name}.yaml` before invoking
Docker. For example, `compose-plane-singleton.yaml` for the default container
name. This naming convention enables test isolation: tests can use a different
container name (e.g., `plane-test`) to get a completely separate compose file
and data volumes, preventing test runs from affecting production data.

## 6. MCP Integration

- Executable: default `npx -y @makeplane/plane-mcp-server`.
- Environment variables (populated from config):
  - `PLANE_API_HOST_URL`
  - `PLANE_API_KEY`
  - `PLANE_WORKSPACE_SLUG`
  - `MCP_PORT`
- When `skip_start` is true, the MCP launch still occurs after a lightweight
  health check to verify the backend is alive.
- The launcher listens for `SIGINT`/`SIGTERM` and forwards them to the MCP child
  process, ensuring graceful shutdown.
- Non-zero exits from the MCP process bubble up as fatal errors and trigger
  error-file creation.

### MCP Server Tool Architecture

The `@makeplane/plane-mcp-server` exposes 36 tools for managing Plane resources.
Key architectural decisions affecting how agents interact with it:

**Stateless project context:** The MCP server maintains no "current project"
state. Every tool call that operates on project-scoped resources requires an
explicit `project_id` parameter (UUID format).

| Scope     | Configuration                  | Persistence         |
| --------- | ------------------------------ | ------------------- |
| Workspace | `PLANE_WORKSPACE_SLUG` env var | Set once at startup |
| Project   | `project_id` parameter         | Per-call, no state  |

**Tool categories:**

- User & Projects (3 tools): `get_user`, `get_projects`, `create_project`
- Issues (6 tools): CRUD + comments, require `project_id`
- States, Labels, Issue Types (5 each): Project metadata, require `project_id`
- Modules & Cycles (5 each): Planning containers, require `project_id`
- Module/Cycle Issues (3 each): Link issues to modules/cycles
- Work Logs (5 tools): Time tracking

**Implications for agents:**

1. Agents must discover project UUIDs via `get_projects` or be told upfront
2. Every operation requires passing the project UUID explicitly
3. Exception: `get_issue_using_readable_identifier` accepts human-readable IDs
   like "PROJ-123"

**Future enhancement:** Path-to-project mapping could allow automatic project
discovery based on the current working directory (see backlog).

## 7. Error Handling & Observability

- All fatal errors call `writeStructuredError(options)` yielding payload:

  ```json
  {
    "timestamp": "2025-10-20T10:22:33.900Z",
    "message": "Port 9145 already in use",
    "type": "startup",
    "component": "backend",
    "code": "E_PORT_CONFLICT",
    "retryable": false
  }
  ```

- Only `timestamp` and `message` are mandatory; additional fields are optional
  but recommended.
- Error files live under `log_dir` (default `~/.mcp-plane-local/errors/`) with
  filenames `error-<epoch>.json`.
- Console output remains terse: info-level progress, warn for recoverable
  issues, error for fatal events. No Docker log aggregation.

## 8. External Dependencies

- `commander` — CLI parsing.
- `toml` — parse config file.
- `zod` — runtime validation and type inference.
- `execa` — friendly promise-based subprocess wrapper (for Docker commands).
  Falls back to Node’s `spawn` when streaming output (e.g., MCP server).
  **Note:** `execa` supports Windows named pipes transparently.
- `node-fetch` is unnecessary; Node 22 provides global `fetch`.

We keep runtime dependencies minimal (target ≤ 4). Dev dependencies remain
Biome, Vitest, Husky, etc.

## 9. Testing Strategy

- **Unit tests (`vitest`):**
  - Config precedence and validation (mock file system using `memfs` or
    temporary dirs).
  - Docker command builders (pure functions).
  - Error writer outputs expected schema.
- **Integration smoke (optional post-MVP):**
  - Mock `docker` binary using test double to simulate success/fail flows.
- **Coverage goal:** 80%+ for config/error modules; Docker + MCP modules rely on
  targeted unit tests plus manual QA due to external dependencies.

## 10. Setup Command Flow

The `plane-launcher setup` command handles first-time configuration. This flow
creates the necessary account, workspace, and credentials.

### Flow Diagram

```text
┌─────────────────────────────────────────────────────────────────┐
│ plane-launcher setup [--api-key K] [--workspace-slug S]         │
└───────────────────────────────────┬─────────────────────────────┘
                                    │
┌───────────────────────────────────▼─────────────────────────────┐
│ CLI Credential Validation                                       │
│ - If only --api-key OR only --workspace-slug → ERROR            │
│ - Both or neither must be provided                              │
└───────────────────────────────────┬─────────────────────────────┘
                                    │
┌───────────────────────────────────▼─────────────────────────────┐
│ Prerequisites Detection                                         │
│ ┌─────────────────┬────────────────────────────────────────────┐│
│ │ Check           │ Meaning                                    ││
│ ├─────────────────┼────────────────────────────────────────────┤│
│ │ dockerRunning   │ Docker daemon is responsive                ││
│ │ planeHealthy    │ Plane containers are running and healthy   ││
│ │ tokenExists     │ API key found (CLI, env, or .mcp.json)     ││
│ │ workspaceExists │ API validates credentials against Plane    ││
│ │ mcpConfigExists │ .mcp.json file exists in current directory ││
│ └─────────────────┴────────────────────────────────────────────┘│
└───────────────────────────────────┬─────────────────────────────┘
                                    │
         ┌──────────────────────────┼──────────────────────────┐
         │                          │                          │
    allReady=true         !dockerRunning              needs work
    (exit early)          (exit with error)                │
                                                           │
┌──────────────────────────────────────────────────────────┤
│ Ensure Plane Running                                     │
│ - If !planeHealthy → start containers via docker compose │
└──────────────────────────────────────────────────────────┤
                                                           │
┌──────────────────────────────────────────────────────────┤
│ Credential Resolution (PICK ONE PATH):                   │
│                                                          │
│ ┌─────────────────────────────────────────────────────┐  │
│ │ Path A: Manual Credentials                          │  │
│ │ Condition: hasManualCredentials && !mcpConfigExists │  │
│ │ Action: Write .mcp.json with provided creds         │  │
│ └─────────────────────────────────────────────────────┘  │
│                                                          │
│ ┌─────────────────────────────────────────────────────┐  │
│ │ Path B: Browser Onboarding (sequential steps)       │  │
│ │ Condition: needsBrowserOnboarding                   │  │
│ │ Steps:                                              │  │
│ │   1. Create agent account (agent@plane.local)       │  │
│ │   2. Create workspace ({folder}-{hash})             │  │
│ │   3. Generate API token                             │  │
│ │   4. Write .mcp.json with generated creds           │  │
│ └─────────────────────────────────────────────────────┘  │
│                                                          │
│ ┌─────────────────────────────────────────────────────┐  │
│ │ Path C: Config Generation Only                      │  │
│ │ Condition: !mcpConfigExists && tokenExists          │  │
│ │ Action: Write .mcp.json with existing creds         │  │
│ └─────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────┘
```

### Key Terms

| Term | Definition |
|------|------------|
| `hasManualCredentials` | Both `--api-key` and `--workspace-slug` provided via CLI |
| `needsBrowserOnboarding` | No valid credentials and browser automation required |
| `needsConfigGeneration` | `.mcp.json` file doesn't exist (`!mcpConfigExists`) |
| `tokenExists` | API key found from any source (CLI, env, config) |
| `allReady` | All prerequisites satisfied, no setup needed |

### Known Issues (see backlog)

The current setup flow has several limitations:

1. Browser onboarding assumes fresh Plane (always tries sign-up)
2. No login flow for existing accounts
3. `.mcp.json` is overwritten, not merged (loses other MCP servers)
4. Path C can write empty workspace_slug if token exists but slug doesn't
5. Hardcoded agent credentials not customizable

## 11. Future Hooks

- Compose template loader designed to swap to remote bundles or per-profile
  overrides post-MVP.
- Config module exposes typed events so optional GUI/tray additions can
  subscribe without reworking the core orchestrator.
- Docker layer abstracted via interface to allow future switch to direct Docker
  Engine API or third-party SDK.
