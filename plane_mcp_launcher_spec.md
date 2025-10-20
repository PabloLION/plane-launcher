# Project Title: Local Plane MCP Launcher

## Background

Currently, there is no existing open-source solution that allows seamless,
one-command startup of **Plane (self-hosted)** together with its **MCP server**
in a unified, local, singleton-style environment. Plane provides Docker images
for backend and frontend, and an MCP connector that requires a backend, but
these components must be run manually. Our goal is to package everything into a
stable, easily reusable local environment.

## Objective

Develop a **Node.js-based TypeScript launcher**, published as an
**NPX-compatible CLI** (`plane-launcher`), that can:

- Check if a Plane Docker container or stack is already running.
- Start Plane (backend + frontend) if not running.
- Wait until Plane API is ready.
- Launch the Plane MCP server connected to the local Plane instance.
- Ensure a **singleton Docker setup** — one instance shared by all MCP/Codex threads.

## Scope

- Use **Plane official Docker images** for backend/frontend.
- Integrate **Plane MCP server** (from `makeplane/plane-mcp-server`).
- Provide configuration through environment variables or a config file.
- Prioritize **TypeScript** for safety and maintainability.
- Distribute the compiled **JavaScript** version for NPX usage.
- Use **TSX** for local development, and **tsc build** for publishing.
- Target offline/local-first operation (no internet dependency after image pull).

## Functional Requirements

1. **Container Lifecycle Management**

   - Detect if Plane container(s) are running.
   - Start container(s) if absent or stopped.
   - Use defined container name (e.g., `plane-singleton`) to prevent duplicates.

2. **Readiness Detection**

   - Wait for Plane backend (`localhost:8000/api/health`) to respond before
     starting MCP.

3. **MCP Integration**

   - Launch `plane-mcp-server` as a subprocess.
   - Pass `PLANE_API_URL` and `PLANE_API_TOKEN` dynamically.
   - Monitor MCP process and restart if it crashes.

4. **Configuration Management**

   - `.env` or YAML config file for ports, image tags, and API tokens.
   - CLI flags to override defaults (e.g., `--port`, `--image`, `--no-start`).

5. **Logging and Status**

   - Provide readable CLI output: container state, MCP startup status.
   - Optional verbose/debug mode.

6. **Offline Mode**

   - Work fully offline after first setup.
   - No telemetry, analytics, or cloud calls.

## Non-Functional Requirements

- **Language:** TypeScript (compiled to JS for NPX distribution).
- **Runtime:** Node.js LTS.
- **Development Tooling:** TSX for local run; `tsc` for build.
- **Performance:** Fast startup (under 10s if container already running).
- **Stability:** Prevent concurrent duplicate launches.
- **Security:** Store API tokens locally only.
- **Portability:** Run on Linux, macOS, and Windows with Docker Desktop.
- **Maintainability:** Modular, well-typed, clean architecture.
- **Compatibility:** Fully compatible with official Plane and MCP releases.

## Acceptance Criteria

- ✅ `npx plane-launcher` starts everything with one command.
- ✅ Detects existing running instance and reuses it.
- ✅ Plane MCP successfully connects to local Plane backend.
- ✅ No external API calls required after initial Docker pull.
- ✅ Logs confirm system readiness (Plane + MCP active).
- ✅ All configuration managed from `.env` or CLI arguments.

## Deliverables

- TypeScript source repository with launcher code.
- Built JavaScript files for NPX publication.
- Sample `.env` and `docker-compose.yml`.
- README with setup and usage instructions.
- Optional tests for container lifecycle logic.

## Project Folder Structure

```text
plane-launcher/
├── src/
│   ├── launcher.ts          # Main entry point
│   ├── docker.ts            # Docker lifecycle utilities
│   ├── mcp.ts               # MCP integration logic
│   ├── config.ts            # Config & env variable parser
│   ├── logger.ts            # CLI and logging utilities
│   └── types.ts             # Shared TypeScript types
│
├── bin/
│   └── plane-launcher.js    # Compiled entry for NPX CLI
│
├── dist/                    # Compiled JS output
├── .env.example             # Sample environment variables
├── docker-compose.yml       # Reference for full Plane stack
├── package.json             # Project metadata and CLI config
├── tsconfig.json            # TypeScript compiler settings
└── README.md                # Documentation and usage guide
```

## Technical Workflow Diagram

```text
        ┌───────────────────────────────────────────┐
        │                User / CLI                 │
        │    npx plane-launcher (Node.js runtime)   │
        └──────────────────────────┬────────────────┘
                                   │
                        (1) Checks Docker status
                                   │
                                   ▼
        ┌───────────────────────────────────────────┐
        │         Plane Docker Container(s)         │
        │  • plane-backend (Django API)             │
        │  • plane-frontend (Next.js UI)            │
        │  • Postgres / Redis / MinIO (services)    │
        └──────────────────────────┬────────────────┘
                                   │
                        (2) Wait until backend ready
                                   │
                                   ▼
        ┌───────────────────────────────────────────┐
        │           Plane MCP Server                │
        │  • Connects to Plane API (local)          │
        │  • Exposes MCP endpoint (e.g. :3030)      │
        └──────────────────────────┬────────────────┘
                                   │
                        (3) Used by AI clients
                                   │
                                   ▼
        ┌───────────────────────────────────────────┐
        │     Codex / AI Thread / External Agent    │
        │  • Sends MCP commands (list/create issue) │
        │  • Plane MCP handles logic locally        │
        └───────────────────────────────────────────┘
```

## Deployment and Distribution Plan

### 1. Build Process

- Source written in TypeScript (`src/` directory).
- Compiled to JavaScript via `tsc` into the `dist/` folder.
- CLI entry point defined in `package.json` under `bin`.
- Example:

  ```json
  "bin": {
    "plane-launcher": "dist/launcher.js"
  }
  ```

### 2. NPX and NPM Distribution

- Publish compiled package to **npm registry** under scoped name (e.g., `@local/plane-launcher`).
- Support direct execution:

  ```bash
  npx plane-launcher
  ```

- Provide version tagging (`latest`, `beta`, `nightly`).

### 3. Versioning Strategy

- Follow **Semantic Versioning (SemVer)**: MAJOR.MINOR.PATCH.
- Automated version bump through CI on merge or release branches.

### 4. CI/CD Pipeline

- GitHub Actions workflow:
  - Run `npm test` and `npm run build` on every PR.
  - Automatically publish to npm on tag push.
  - Lint and type-check enforced pre-publish.

### 5. Docker Image Option (future)

- Provide optional prebuilt Docker image:

  ```bash
  docker run -it --rm -v /var/run/docker.sock:/var/run/docker.sock local/plane-launcher
  ```

  This containerized launcher could manage other containers directly.

### 6. Documentation and Release Notes

- Auto-generate changelog via **Conventional Commits**.
- Release notes synced with npm and GitHub Releases.

## Summary

This project will produce a **local-first, one-command Plane + MCP launcher**
(`plane-launcher`) that simplifies local task management automation. It unifies
setup, reduces duplication, and creates a reusable base for multi-threaded
AI/Codex workflows with a robust TypeScript-to-JavaScript publishing pipeline,
clear modular architecture, and an automated release process.
