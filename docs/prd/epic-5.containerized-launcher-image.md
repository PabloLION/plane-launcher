# Epic 5: Containerized Launcher Image

## Status

Draft

## Epic

Ship a Docker image for MCP Plane Local so developers can run the launcher and
its dependencies entirely from containers. They do not need Node or the npm
package on the host.

## Outcomes / Acceptance Criteria

1. A Docker image is available that packages the built launcher and runtime
   dependencies.
2. The default entrypoint of the image runs the same lifecycle as
   `npx mcp-plane-local`.
3. Users can:
   - Mount their config directory into the container.
   - Allow the containerized launcher to talk to the host Docker engine.
4. CI builds and optionally publishes the image.
   - Image tags correspond to npm releases.

## Related PRD Sections

- Post-MVP Enhancements: containerized launcher image for Docker-only workflows.
