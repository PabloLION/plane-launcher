# Epic 2: Config Management and Offline-First Reliability

## Status

Draft

## Epic

Give users a predictable configuration model (defaults, TOML, env, CLI). It must
work fully offline after the initial Plane image pull. Port and URL overrides
must remain simple and safe.

## Outcomes / Acceptance Criteria

1. Configuration sources:
   - Built-in defaults match the PRD (container name, ports 9143–9145, URLs,
     timeouts, log directory).
   - `~/.mcp-plane-local/config.toml` can override any documented key.
   - Environment variables can override sensitive or workspace-specific values
     (for example `PLANE_API_KEY`, `PLANE_WORKSPACE_SLUG`).
   - CLI flags override all previous layers.
2. The resolved configuration object always includes:
   - `container_name`, `frontend_url`, `backend_url`, `frontend_port`, and
     `backend_port`.
   - `mcp_port`, `image_tag`, `health_timeout`, and `skip_start`.
   - `skip_health_check` and `log_dir`.
   - Derived values needed for readiness checks are also present.
3. Offline behavior:
   - After Plane images are present locally, `npx mcp-plane-local` succeeds
     without network access in the normal case.
   - Any network dependencies (for example image pulls) are clearly documented
     and surfaced as actionable errors when offline.
4. Flags:
   - `skip_start` controls whether the launcher auto-starts Plane when checks
     fail.
   - `skip_health_check` disables HTTP health checks and all auto-start logic.
   - In this mode the launcher assumes the backend is available.
   - Failures are surfaced via MCP/backend errors.

## Related Functional Requirements

- FR 1: Port Plan Enforcement (overrides).
- FR 2: Singleton Docker Lifecycle (`skip_start`, `skip_health_check`).
- FR 3: Readiness Detection.
- Section 6 of the PRD: Configuration & CLI.

## Notes

- This epic focuses on making configuration explicit, predictable, and suitable
  for automation.
- It preserves the simple “one command” experience defined in Epic 1.
