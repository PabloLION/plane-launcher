## Project Title: MCP Plane Local

### Background

There is currently no open-source tool that automatically starts a local **Plane (self-hosted)** backend and its **MCP server** together. Existing MCP servers connect only to the remote Plane cloud and do not ensure that local services are running. This project creates a single command-line tool that runs fully offline, checks whether Plane containers are active, starts them if necessary, and launches the MCP server to connect to the local Plane instance.

### Objective

Develop a **Node.js-based TypeScript tool**, published as an **NPX-compatible CLI** (`mcp-plane-local`), that:

- Checks whether the Plane Docker container or stack is already running.
- Starts the Plane backend + frontend (detached) if not running.
- Waits until the Plane API is ready.
- Launches the Plane MCP server connected to the local backend.
- Keeps the process attached (does not exit when MCP exits).
- Ensures a single Docker instance — reused across all local agents.

### Scope

- Use official **Plane Docker images** (backend + frontend).
- Integrate **Plane MCP server** (`makeplane/plane-mcp-server`).
- Use **TOML** configuration file located at `~/.mcp-plane-local/config.toml`.
- Accept CLI arguments with precedence over TOML values.
- Remain **fully automatic** (no manual input once launched).
- Target offline/local-only environments (after initial image pull).
- Licensed under **MIT**.

### Functional Requirements

1. **Container Lifecycle Management**

   - Detect if Plane container(s) are running.
   - Start container(s) in detached mode if absent.
   - Use defined container name (default `plane-singleton`).

2. **Readiness Detection**

   - Poll Plane backend (`localhost:8000/api/health`) until ready (up to 60s timeout).

3. **MCP Integration**

   - Run MCP server in foreground (attached mode).
   - Pass local Plane connection info via environment variables.
   - Remain active until user terminates or fatal error occurs.

4. **Configuration Management**

   - Primary: CLI flags.
   - Secondary: `~/.mcp-plane-local/config.toml`.
   - Fallback defaults baked into code.

5. **Logging and Errors**

   - Use Docker’s built-in per-service logs only (no aggregation).
   - On failure, write a single JSON error file under `~/.mcp-plane-local/errors/`.
   - Exit non-zero on fatal error, silent on normal termination.

### Non-Functional Requirements

- **Language:** TypeScript → compiled JavaScript for NPX distribution.
- **Runtime:** Node.js LTS; Bun 1.3+ compatible.
- **Performance:** Target startup under 60s.
- **Stability:** Single-instance safety; restart resilience.
- **Security:** Local API tokens only; no telemetry.
- **Portability:** Works on Linux, macOS, Windows (Docker Desktop).
- **Maintainability:** Minimal, well-typed, modular architecture.
- **Compatibility:** Official Plane and Plane MCP versions.

### Acceptance Criteria

- ✅ `npx mcp-plane-local` starts or reuses Plane container automatically.
- ✅ MCP connects successfully to local Plane backend.
- ✅ No network required after image pull.
- ✅ Only one running instance (singleton enforcement).
- ✅ On abnormal exit, an error file is written.
- ✅ MIT license notice present in all distributed code.

### Deliverables

- TypeScript source repository.
- Built JavaScript for NPX publication.
- `config.toml` sample file.
- README with setup and usage instructions.
- Example Docker Compose reference.

### Summary

**MCP Plane Local** provides a single-command local environment for Plane and its MCP server. It ensures automatic container startup, persistent MCP connection, and clean error reporting, enabling developers and agents to work entirely offline with minimal setup.
