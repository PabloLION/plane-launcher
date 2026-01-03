# Product Requirements Document: MCP Plane Local

## 1. Overview

MCP Plane Local is an NPX-compatible CLI that provisions a self-hosted Plane
stack together with the official Plane MCP server on a developer’s workstation.
The launcher guarantees a deterministic single-command startup: it inspects
Docker, reuses or boots the Plane containers, waits for the API to become ready,
and finally exposes the MCP server for local AI agents. All services run offline
after the initial image pull and share a singleton Docker environment to avoid
conflicting instances.

## 2. Objectives & Success Metrics

- **Zero manual orchestration:** Developers should move from a cold workstation
  to a healthy Plane + MCP stack without touching Docker CLI or editing
  configuration files between runs.
- **Offline-first reliability:** After the first image pull, subsequent launches
  succeed without network access ≥ 95% of the time.
- **Actionable failures:** Every fatal error produces a structured JSON record
  that downstream agents and developers can parse and react to.
- **Local developer ergonomics:** Default ports (9143–9145) remain consistent
  across all launches; configuration overrides are available via TOML or CLI.

### Metrics

| Metric                                     | Target                             |
| ------------------------------------------ | ---------------------------------- |
| Plane health ready within 60 seconds       | ≥ 95% of launches                  |
| Successful MCP connection to local backend | ≥ 99% once Plane is healthy        |
| Structured error file written on failure   | 100% of fatal exits                |
| NPX installs (proxy for adoption)          | ≥ 50 in first quarter post-release |

## 3. Target Users & Use Cases

- **Primary user:** Solo AI agent developers, hobbyists, or freelancers who need
  a persistent Plane workspace as an MCP backend on their personal machine.
- **Key use cases:**
  - Boot local Plane for experimentation and have the MCP endpoint ready for
    Codex/Claude within seconds.
  - Resume work after a system reboot without reconfiguring ports or API
    credentials.
  - Detect conflicts (e.g., port already in use) and receive actionable JSON
    output for automation pipelines.

## 4. Scope & Out-of-Scope

### In Scope

- CLI-only interface; no custom GUI beyond Plane’s native web UI.
- Docker lifecycle management for the Plane stack (backend, frontend, supporting
  services).
- MCP server management (launch, environment configuration, attached lifecycle).
- Configuration handling via `~/.mcp-plane-local/config.toml` with CLI
  overrides.
- Structured JSON error reporting saved under `~/.mcp-plane-local/errors/`.

### Out of Scope (MVP)

- Multiple concurrent Plane deployments or profile switching.
- Centralized log aggregation or tailing.
- Automatic API token creation or remote Plane synchronization.
- Graphical tray applications (tracked as post-MVP vision).

## 5. Functional Requirements

1. **Port Plan Enforcement**
   - Map Plane frontend to host port `9144` and backend to `9145`.
   - Expose MCP server on `9143`.
   - Keep supporting service ports internal to Docker (PostgreSQL, Redis, MinIO,
     Celery).
   - Allow port overrides via CLI/TOML; default to values listed in Section 6.

2. **Singleton Docker Lifecycle**
   - Detect existing containers matching `container_name` (default:
     `plane-singleton`).
   - Start containers detached if they are absent or stopped, using the
     configured image tag, when health checks are enabled and
     `skip_start = false`.
   - Respect `skip_start = true` to avoid auto-starting Plane when health checks
     fail.
   - When `skip_health_check = true`, do not start or manage containers at all;
     the user is responsible for running Plane, and failures are surfaced via
     MCP/backend errors.

3. **Readiness Detection**
   - When `skip_health_check = false`, poll `backend_url` (default
     `http://localhost:9145`) for `/api/health` until success or timeout
     (`health_timeout` seconds).
   - Surface timeout errors via structured JSON, including a clear error code.

4. **MCP Server Launch**
   - Start `@makeplane/plane-mcp-server` as a foreground child process.
   - Pass environment variables derived from configuration (e.g.,
     `PLANE_API_HOST_URL`, `PLANE_WORKSPACE_SLUG`, `PLANE_API_KEY`, `MCP_PORT`).
   - Keep the launcher process attached until user terminates it or a fatal
     error occurs.

5. **Structured Error Reporting**
   - On fatal errors, create a unique JSON file under the configured `log_dir`.
   - Required fields: `timestamp`, `message`. Recommended fields: `type`,
     `component`, `code`, `retryable`.
   - Use filenames with a timestamp suffix (`error-<epoch>.json`).

6. **Logging & Output**
   - Emit concise status logs (e.g., “Reusing Plane containers”, “Launching MCP
     server on port 9143”).
   - Avoid aggregating Docker logs; instruct users to use `docker logs` when
     necessary.

## 6. Configuration & CLI

All configuration keys are available both in TOML
(`~/.mcp-plane-local/config.toml`) and as CLI flags (e.g., `--container-name`,
`--backend-port`). CLI takes precedence over TOML, which takes precedence over
built-in defaults.

| Key                 | Type   | Default                       | Notes                                                  |
| ------------------- | ------ | ----------------------------- | ------------------------------------------------------ |
| `container_name`    | string | `"plane-singleton"`           | Docker container identifier.                           |
| `frontend_url`      | string | `"http://localhost:9144"`     | Plane UI base URL (informational, used for logs/docs). |
| `backend_url`       | string | `"http://localhost:9145"`     | Health check + MCP target URL.                         |
| `frontend_port`     | number | `9144`                        | Host port for Plane UI (`-p frontend_port:3000`).      |
| `backend_port`      | number | `9145`                        | Host port for Plane API (`-p backend_port:8000`).      |
| `image_tag`         | string | `"latest"`                    | Optional Plane image tag.                              |
| `health_timeout`    | number | `60`                          | Seconds to wait for Plane readiness.                   |
| `skip_start`        | bool   | `false`                       | Do not auto-start Plane when health checks fail.       |
| `skip_health_check` | bool   | `false`                       | Skip HTTP health checks and all auto-start logic.      |
| `log_dir`           | string | `"~/.mcp-plane-local/errors"` | Directory for JSON error files.                        |
| `mcp_port`          | number | `9143`                        | Host port for MCP server.                              |

### CLI Examples

```bash
# Launch with defaults
npx mcp-plane-local

# Override only the MCP server port (default is 9143)
npx mcp-plane-local --mcp-port 9300

# Launch with custom config file
npx mcp-plane-local --config ~/.config/mcp-plane-local.toml

# Override ports on the fly
npx mcp-plane-local --frontend-port 9200 --backend-port 9201 --mcp-port 9202
```

### Sample `config.toml`

```toml
container_name = "plane-singleton"
frontend_url = "http://localhost:9144"
backend_url = "http://localhost:9145"
frontend_port = 9144
backend_port = 9145
mcp_port = 9143
image_tag = "latest"
health_timeout = 60
skip_start = false
skip_health_check = false
log_dir = "~/.mcp-plane-local/errors"
```

## 7. Non-Functional Requirements

- **Performance:** Plane readiness check completes within 60 seconds under
  normal conditions.
- **Compatibility:** First-class support for macOS (Docker Desktop ≥ 4.30 / API
  v1.45); Linux and Windows are supported on a best-effort basis.
- **Security:** Never transmits telemetry; stores API tokens locally only.
- **Maintainability:** TypeScript codebase using Biome formatting/linting,
  Vitest coverage enabled.
- **Reliability:** Handles Docker socket permission errors and port conflicts
  gracefully, emitting JSON error diagnostics.
- **Licensing:** Distributed under the MIT License.

## 8. Dependencies & Integration

- **Docker Engine / Docker Desktop** for container orchestration.
- **Official Plane Docker images** pulled from upstream registry.
- **@makeplane/plane-mcp-server** NPM package for MCP functionality.
- **Node.js 22.x / Bun 1.3+** runtime compatibility.

### Structured Error JSON Example

On every fatal error the launcher writes a new JSON file into `log_dir`. Only
`timestamp` and `message` must be present; `type`, `component`, `code`, and
`retryable` are optional yet strongly recommended for debugging and automation.

```json
{
  "timestamp": "2025-10-20T10:22:33.900Z",
  "type": "startup",
  "component": "backend",
  "code": "E_PORT_CONFLICT",
  "message": "Port 9145 already in use",
  "retryable": false
}
```

## 9. Release Plan

1. **MVP (v0.1.0)**
   - Implement core lifecycle, configuration parsing, structured errors, and MCP
     launch.
   - Provide sample `config.toml`, README quickstart, and reference Docker
     Compose file.
   - Publish to npm as `mcp-plane-local`.

2. **Post-MVP Enhancements**
   - Optional GUI/tray controls (status, stop/restart).
   - Multiple backend profiles with profile selection at runtime.
   - Containerized launcher image for Docker-only workflows.

## 10. Risks & Mitigations

| Risk                                     | Impact                              | Mitigation                                                                                      |
| ---------------------------------------- | ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| Docker socket permissions differ by OS   | Launcher fails to manage containers | Document prerequisites, provide clear error codes, detect platform to suggest fixes.            |
| Port conflicts with other local services | Plane/MCP fail to start             | Structured error `E_PORT_CONFLICT`, allow quick CLI overrides, validate ports before launching. |
| Upstream Plane/MCP image changes         | Compatibility breakage              | Pin tested image tag by default and surface release notes; add optional `image_tag` override.   |
| Lack of tests                            | Regressions in lifecycle logic      | Add Vitest unit tests for config parsing, Docker command builders, error writer.                |

## 11. Open Questions

- Should we offer helper commands to validate Plane credentials (API key,
  workspace slug) before launch?
- Do we need an optional verbose logging mode that shells out to `docker logs`
  for quick inspection?

---

Prepared by Product (PM) using the MCP Plane Local analyst brief and
architecture updates dated 2025-10-20.
