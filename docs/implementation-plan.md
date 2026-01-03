# Implementation Plan: MCP Plane Local

## 1. Docker Lifecycle

- Build Docker client wrapper that detects running Plane containers via name
  filter (`plane-singleton` by default).
- Implement start logic using Docker CLI or API to launch the Plane compose
  stack (backend, frontend, Postgres, Redis, MinIO).
- Add health polling (`/api/health`) with configurable timeout and backoff.
- Preserve singleton guarantee by reusing existing containers or reporting
  conflict.

## 2. MCP Server Integration

- Resolve Plane workspace slug and API key from config precedence (CLI → TOML →
  defaults).
- Launch `@makeplane/plane-mcp-server` as a child process with inherited stdio.
- Monitor process lifecycle; surface exit codes in launcher output and error
  JSON.
- Provide hooks for optional MCP restarts when Plane restarts (post-MVP
  consideration).

## 3. Configuration & Error Handling

- Implement TOML parsing (`~/.mcp-plane-local/config.toml`) with schema
  validation.
- Establish CLI flag parser (e.g., `commander`) respecting precedence over
  config file.
- Persist structured errors to `~/.mcp-plane-local/errors/` with helpful
  diagnostics.
- Add basic logging abstraction (info/warn/error) with quiet success exit.

## 4. Testing & Tooling

- Add unit tests for config parsing and Docker command builders.
- Wire linting (ESLint) and formatting (Prettier) scripts into npm pipeline.
- Configure GitHub Actions workflow: install deps, run lint/tests, build,
  publish on tag.

## 5. Documentation & Samples

- Provide sample `config.toml` and an updated README with quickstart steps.
- Document manual API token generation and troubleshooting for Docker
  permissions.
- Include reference `docker-compose.yml` for full Plane stack.
