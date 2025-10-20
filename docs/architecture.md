# Architecture: MCP Plane Local

## 1. Goals

- Ship an NPX-friendly CLI that stands up a single Plane stack plus the official MCP server with one command.
- Keep the launcher deterministic and offline-first: defaults → TOML → CLI flags.
- Provide structured, machine-readable failures while keeping console noise low.
- Stay lightweight and dependency-minimal so contributors can reason about the code quickly.

## 2. High-Level Flow

1. Parse CLI flags (`commander`) and resolve the config file path.
2. Load defaults, merge TOML (via `toml` parser), and overlay CLI overrides. Validate with `zod`.
3. Ensure filesystem prerequisites (config directory, error directory).
4. Inspect Docker for an existing Plane stack (`docker ps` filtered by `container_name`).
5. If needed, render a compose template and call `docker compose up -d` with port overrides.
6. Poll `backend_url`/`/api/health` until ready or timeout (Node 22 `fetch`).
7. Launch `@makeplane/plane-mcp-server` as a foreground child process with derived env.
8. Relay signals/exit codes, writing a structured JSON error file under `log_dir` on fatal exits.

The launcher process remains attached until the MCP process exits or the user sends a termination signal.

## 3. Module Responsibilities

| Module              | Responsibility                                                                                                              |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `src/cli.ts`        | Define CLI flags, help text, and parse results using `commander`.                                                            |
| `src/config.ts`     | Provide defaults, expand `~`, read TOML, validate/merge precedence, expose a normalized `ResolvedConfig`.                    |
| `src/types.ts`      | Centralize shared TypeScript types (config, Docker command results, error payloads).                                         |
| `src/docker.ts`     | Inspect running containers, build compose arguments, and start/reuse the Plane stack.                                        |
| `src/health.ts`     | Poll backend readiness endpoint with configurable timeout/backoff.                                                           |
| `src/mcp.ts`        | Spawn MCP server subprocess, wire stdout/stderr, bubble exit events.                                                         |
| `src/errors.ts`     | Generate structured error payloads and persist JSON files to `log_dir`.                                                      |
| `src/logger.ts`     | Lightweight console wrapper (already present).                                                                              |
| `src/launcher.ts`   | Orchestrate the sequence: parse → resolve config → ensure Plane → wait → launch MCP → handle shutdown.                       |

Supporting assets:

- `templates/plane-compose.yaml`: minimal compose file (backend, frontend, dependencies) rendered with port/container overrides.
- `config/schema.ts`: optional home for `zod` schema if keeping validation separate from config I/O.

## 4. Configuration Model

`LauncherConfig` (public shape) mirrors the PRD table:

- `container_name`: default `"plane-singleton"`.
- `frontend_url`: default `"http://localhost:9144"` (log-friendly).
- `backend_url`: default `"http://localhost:9145"`.
- `frontend_port`: default `9144`.
- `backend_port`: default `9145`.
- `mcp_port`: default `9143`.
- `image_tag`: default `"latest"`.
- `health_timeout`: seconds (default `60`).
- `skip_start`: boolean (default `false`).
- `log_dir`: default `~/.mcp-plane-local/errors`.
- `config_path`: resolved path to TOML file (default `~/.mcp-plane-local/config.toml`).
- `workspace_slug`, `api_key`: optional secrets pulled from env or config file (needed for MCP env).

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

- **Inspection:** Use `docker ps --filter name=<container_name>` to detect the
  stack. For more detailed status we may call `docker inspect` and parse JSON.
- **Start:** When containers are missing or `skip_start` is false, run
  `docker compose -f <temp-compose> up -d`. The compose file references
  official Plane images and maps `frontend_port`, `backend_port`, and internal
  service ports. The template embeds sensible defaults for Postgres, Redis,
  MinIO, and Celery, mirroring Plane’s upstream docker-compose configuration.
- **Reuse:** If containers already exist and are running, skip start and log
  “Reusing Plane containers”.
- **Health:** After a start, call the readiness module to poll the backend. On
  timeout, emit a structured error (`code="E_HEALTH_TIMEOUT"`,
  `retryable=true`).
- **Cleanup:** The launcher never tears down the containers automatically;
  users stop them via `docker compose down` manually if desired.

To avoid shipping a static compose file per user, the launcher writes the
rendered template to a cache directory (e.g., `~/.mcp-plane-local/compose.yaml`)
before invoking Docker. This allows users to inspect or tweak if needed.

## 6. MCP Integration

- Executable: default `npx -y @makeplane/plane-mcp-server`.
- Environment variables (populated from config):
  - `PLANE_API_HOST_URL`
  - `PLANE_API_KEY`
  - `PLANE_WORKSPACE_SLUG`
  - `MCP_PORT`
- When `skip_start` is true, the MCP launch still occurs after a lightweight
  health check to verify the backend is alive.
- The launcher listens for `SIGINT`/`SIGTERM` and forwards them to the MCP
  child process, ensuring graceful shutdown.
- Non-zero exits from the MCP process bubble up as fatal errors and trigger
  error-file creation.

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

- Only `timestamp` and `message` are mandatory; additional fields are optional but recommended.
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

We keep runtime dependencies minimal (target ≤ 4). Dev dependencies remain Biome, Vitest, Husky, etc.

## 9. Testing Strategy

- **Unit tests (`vitest`):**
  - Config precedence and validation (mock file system using `memfs` or temporary dirs).
  - Docker command builders (pure functions).
  - Error writer outputs expected schema.
- **Integration smoke (optional post-MVP):**
  - Mock `docker` binary using test double to simulate success/fail flows.
- **Coverage goal:** 80%+ for config/error modules; Docker + MCP modules rely on
  targeted unit tests plus manual QA due to external dependencies.

## 10. Future Hooks

- Compose template loader designed to swap to remote bundles or per-profile overrides post-MVP.
- Config module exposes typed events so optional GUI/tray additions can subscribe without reworking the core orchestrator.
- Docker layer abstracted via interface to allow future switch to direct Docker Engine API or third-party SDK.
