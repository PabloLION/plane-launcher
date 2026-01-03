# Project Brief: MCP Plane Local

## Executive Summary

MCP Plane Local is a CLI tool that guarantees a single-command startup of a
self-hosted Plane backend together with its official MCP server. It removes the
manual, error-prone setup steps solo AI developers currently perform and
delivers a reliable, offline-first workspace for MCP-enabled tooling.

## Problem Statement

Independent developers who want to use Plane as a local MCP backend must
manually manage multiple Docker containers, synchronize configuration values,
and restart services whenever they switch between remote and local workflows.
This repetitive work delays experimentation, introduces configuration drift, and
discourages hobby projects from adopting Plane locally. There is no open-source
tool that automates the full lifecycle, so local MCP usage remains fragile and
time-consuming.

## Proposed Solution

The project will ship an NPX-compatible CLI (`mcp-plane-local`) that inspects
Docker for an existing Plane instance, starts the official backend and frontend
images when needed, waits for API readiness, and then launches the MIT-licensed
Plane MCP server attached to the local instance. Configuration flows from code
defaults → TOML file → CLI flags, guaranteeing deterministic behavior. The tool
keeps the MCP process attached, emits structured JSON on failure, and exits
quietly on success, enabling offline workflows without extra UI layers.

## Target Users

### Primary User Segment: Solo AI Agent Developers

- **Profile:** Individual developers, hobbyists, and freelancers experimenting
  with MCP-based automations on a personal workstation.
- **Workflows:** Build and iterate on AI agents that log tasks or manage issues
  in Plane; frequently cycle Plane containers as part of local development.
- **Needs & Pain Points:** Desire a stable, repeatable environment without
  hand-configuring Plane, Docker, and MCP between sessions; want offline
  availability after the initial Docker pull; prefer command-line ergonomics
  over heavy GUIs.
- **Goals:** Launch Plane + MCP instantly, avoid re-entering API tokens or URLs,
  and trust that a single instance remains consistent across AI tooling.

## Goals & Success Metrics

### Business Objectives

- Deliver a dependable offline launcher that reduces MCP onboarding friction for
  individual developers.
- Keep maintenance overhead low by relying on upstream Plane images and minimal
  custom code.
- Encourage adoption through open-source licensing (MIT) and easy NPX
  distribution.

### User Success Metrics

- Zero manual configuration changes required between successive runs once TOML
  or CLI flags are set.
- Plane containers automatically reuse existing volumes and start successfully
  on the first attempt.
- The launcher runs entirely offline after the initial Docker image pull.

### Key Performance Indicators (KPIs)

- **Startup Reliability:** ≥ 95% of launches reach Plane health readiness on the
  first attempt across supported platforms.
- **Error Transparency:** 100% of fatal errors produce a JSON report under
  `~/.mcp-plane-local/errors/`.
- **Adoption Indicator:** ≥ 50 NPX installs in the first quarter post-release
  (proxy for community interest).

## MVP Scope

### Core Features (Must Have)

- **Automatic Plane lifecycle:** Detect running containers, start the official
  backend/front-end images in detached mode, and enforce singleton naming
  (`plane-singleton`).
- **Readiness & MCP launch:** Poll `/api/health` (≤ 60s) before starting
  `plane-mcp-server` with local environment variables.
- **Configuration hierarchy:** CLI flags override
  `~/.mcp-plane-local/config.toml`, with sensible built-in defaults.
- **Structured error output:** Fatal failures write a single JSON file in
  `~/.mcp-plane-local/errors/`.

### Out of Scope for MVP

- Custom graphical desktop UI or tray indicator.
- Managing multiple concurrent Plane instances or profiles.
- Aggregating or tailing Docker logs within the launcher.

### MVP Success Criteria

The CLI must provide a stable single-instance Plane + MCP environment for
personal developers, running entirely offline after initial setup and requiring
no manual container orchestration across restarts.

## Post-MVP Vision

### Phase 2 Features

- Optional lightweight GUI or system tray integration that mirrors CLI status
  and provides stop/restart controls.
- Configurable profiles that target different Plane backends or workspaces.

### Long-term Vision

- Ship a containerized version of the launcher that manages other containers
  directly, simplifying onboarding for users who prefer Docker-only tooling.

### Expansion Opportunities

- Integrate richer diagnostics (e.g., log summaries, health dashboards) or offer
  pre-flight checks for Docker permissions across operating systems.

## Technical Considerations

### Platform Requirements

- **Target Platforms:** Linux, macOS, and Windows (via Docker Desktop).
- **Browser/OS Support:** Plane’s existing web UI accessed at
  `http://localhost:3000`.
- **Performance Requirements:** Plane API health check must succeed within ~60
  seconds under normal conditions.

### Technology Preferences

- **Frontend:** Plane’s official Next.js UI (no custom frontend work).
- **Backend:** Plane backend Docker image (Django API); launcher written in
  TypeScript targeting Node.js LTS 22.x with Bun 1.3+ compatibility.
- **Database:** Managed indirectly through Plane’s bundled Postgres/Redis/MinIO
  containers.
- **Hosting/Infrastructure:** Local Docker engine (Docker Desktop ≥ 4.30, API
  v1.45).

### Architecture Considerations

- **Repository Structure:** TypeScript source in `src/`, built artifacts in
  `dist/`, CLI entry in `bin/` matching NPX expectations.
- **Service Architecture:** Single Plane stack managed via Docker SDK/CLI plus
  attached MCP subprocess.
- **Integration Requirements:** Access to Docker socket, ability to invoke
  `plane-mcp-server` package, and shared local volumes for Plane data.
- **Security/Compliance:** Store Plane API tokens locally, never transmit
  telemetry, and respect MIT licensing obligations.

## Constraints & Assumptions

### Constraints

- **Budget:** Minimal, community-maintained effort leveraging open-source
  tooling.
- **Timeline:** Prioritize a lean MVP focused on reliability over feature
  breadth.
- **Resources:** Solo or very small contributor base; no dedicated support team.
- **Technical:** Dependence on Docker socket access; cross-platform
  compatibility requirements.

### Key Assumptions

- Users have Docker installed, authenticated, and running before invoking the
  CLI.
- Plane API tokens and workspace slugs are obtained manually and supplied via
  config or CLI.
- Only one local Plane instance is ever needed at a time.

## Risks & Open Questions

### Key Risks

- **Docker permissions:** Variations in socket access across Windows/macOS/Linux
  may prevent container management.
- **Environment parity:** Differences in filesystem paths, shell environments,
  or Docker Desktop behavior could cause inconsistent startup.
- **Process resilience:** Ensuring the MCP subprocess restarts or exits cleanly
  when Plane restarts unexpectedly.
- **Upstream drift:** Plane or MCP server image changes may break compatibility
  without timely updates.

### Open Questions

- Should the launcher expose helper commands for generating Plane API tokens or
  verifying workspace slugs?
- How aggressively should the tool attempt to restart MCP if Plane restarts
  mid-session?

### Areas Needing Further Research

- Investigate Docker socket access patterns on Windows (named pipe) and macOS to
  provide actionable guidance.
- Validate Bun 1.3+ compatibility for the launcher runtime and dependency
  ecosystem.

## Appendices

### C. References

- https://github.com/makeplane/plane
- https://github.com/makeplane/plane-mcp-server
- https://developers.plane.so/self-hosting/methods/docker-compose
- MCP Plane Local specification (`plane_mcp_launcher_spec.md`)

## Next Steps

### Immediate Actions

1. Finalize onboarding instructions for generating Plane API tokens and
   workspace slug configuration.
2. Define the CLI flag schema and corresponding TOML configuration structure.
3. Prototype Docker interaction (container detection, start, health polling) on
   a reference platform.
4. Validate MCP server launching logic with local Plane containers and confirm
   environment variable handoff.

### PM Handoff

This Project Brief provides the full context for MCP Plane Local. Please proceed
to PRD generation mode, review the brief alongside the updated specification,
and collaborate on detailed functional requirements, epics, and user stories
section by section.
