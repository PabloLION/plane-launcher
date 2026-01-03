# Epic 1: Deterministic Single-Command Plane + MCP Startup

## Status

Draft

## Epic

Provide a single `mcp-plane-local` command that takes a solo developer from a
cold workstation to a healthy Plane backend and attached MCP server. It must use
the agreed port plan (9143–9145), without any manual Docker orchestration.

## Outcomes / Acceptance Criteria

1. Running `npx mcp-plane-local` with a valid config and Docker available:
   - Starts Plane containers when they are not running and health checks are
     enabled.
   - This behavior applies only when `skip_start` is `false`.
   - Reuses a compatible existing Plane stack instead of creating duplicates.
   - Waits for the Plane backend health endpoint to report ready.
   - This readiness check runs only when health checks are enabled.
2. Once Plane is healthy, the launcher:
   - Starts the official `@makeplane/plane-mcp-server` process in the
     foreground.
   - Exposes the MCP server on port `9143` (unless overridden) and keeps the
     process attached until exit.
   - Passes the correct environment (`PLANE_API_HOST_URL`, `MCP_PORT`, and
     optional `PLANE_API_KEY` / `PLANE_WORKSPACE_SLUG`) to the MCP server.
3. The default host ports are consistent:
   - Frontend on `9144`, backend on `9145`, MCP on `9143`.
   - Overrides via config or CLI work as described in the PRD without breaking
     the single-command flow.
4. The Plane web UI is reachable on `frontend_port` (default `9144`).
   - It is documented as the primary human interface.
5. The launcher avoids leaving partially started containers when it fails early.

## Related Functional Requirements

- FR 1: Port Plan Enforcement.
- FR 2: Singleton Docker Lifecycle (start/reuse Plane stack).
- FR 3: Readiness Detection (health polling).
- FR 4: MCP Server Launch.

## Notes

- This epic covers the core lifecycle behavior from “nothing running” to
  “Plane + MCP ready for agents”.
- Config parsing, error JSON, and distribution can evolve independently of this
  epic.
