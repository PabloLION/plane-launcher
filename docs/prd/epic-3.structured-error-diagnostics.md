# Epic 3: Structured Error JSON Diagnostics

## Status

Draft

## Epic

Produce machine-readable JSON error files for every fatal launcher failure. This
lets agents and developers reliably detect, categorize, and respond to problems.
They no longer need to scrape console output.

## Outcomes / Acceptance Criteria

1. On any fatal error during configuration resolution or Docker lifecycle, the
   launcher:
   - Applies this rule when health checks or MCP server launch fail as well.
   - Writes a JSON file to the configured `log_dir` (default
     `~/.mcp-plane-local/errors`).
   - Uses a filename pattern such as `error-<epoch>.json`.
2. The JSON error payload always includes:
   - `timestamp` (ISO 8601 string).
   - `message` (human-readable summary).
   - When available, also includes one or more of:
     - `type` (for example `"startup"`, `"docker"`, `"health"`).
     - `component` (for example `"backend"`, `"mcp"`, `"config"`).
     - `code` (for example `"E_PORT_CONFLICT"`, `"E_HEALTH_TIMEOUT"`).
     - `retryable` (boolean).
3. The launcher prints a concise console summary for fatal errors that:
   - States that an error file was written.
   - Includes the full path to the JSON file.
4. Tests:
   - Unit tests cover the error writer behavior.
   - They validate structure, required fields, and filename pattern.
   - At least one integration-level test ensures a fatal path produces a JSON
     file.

## Related Functional Requirements

- FR 5: Structured Error Reporting.
- Structured error JSON example section in the PRD.

## Notes

- This epic does not change core lifecycle behavior.
- It focuses purely on how failures are represented and surfaced to humans and
  tools.
