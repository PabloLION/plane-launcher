# Project Future Assessment

Date: 2026-01-18
Purpose: Document analysis for deciding whether to continue plane-launcher development

## Executive Summary

After analyzing MCP vs Skills, existing PM solutions, and resource requirements,
we conclude that **plane-launcher may not be the optimal approach** for AI-agent
tracking. Lightweight alternatives like Beads are better suited for agent workflows.

---

## Part 1: MCP vs Skills Analysis

### Key Finding

Skills and MCP are **complementary**, not competing:

- **MCP**: Connectivity layer (databases, APIs, external services)
- **Skills**: Methodology layer (how to use those connections)

However, **skills with scripts can replace MCP** when:

- No persistent server state needed
- No concurrent multi-agent access required
- External tool handles state (files, git, databases)

### Skills Advantages

| Aspect | Skills | MCP |
|--------|--------|-----|
| Token usage | Lazy-loaded | Always-on (every call) |
| Setup | Just files | Server process |
| Cross-platform | Open standard (Claude, Codex, ChatGPT) | MCP clients |
| Hooks | PreToolUse, PostToolUse, Stop | N/A |
| Scripts | Any executable | Built into server |

### Correction: Skills Are More Capable Than Initially Thought

Initial analysis underestimated skills:

- ❌ Wrong: "Skills can't use hooks" → Skills support PreToolUse, PostToolUse, Stop
- ❌ Wrong: "Skills are Claude-only" → Open standard adopted by OpenAI, Microsoft
- ❌ Wrong: "Skills are file-based only" → Can run any script/CLI

Sources:

- [Anthropic Skills Open Standard](https://venturebeat.com/ai/anthropic-launches-enterprise-agent-skills-and-opens-the-standard)
- [OpenAI Adopts Skills](https://simonwillison.net/2025/Dec/12/openai-skills/)
- [Skills vs MCP Comparison](https://lucumr.pocoo.org/2025/12/13/skills-vs-mcp/)

---

## Part 2: Why Plane/Jira Need So Many Resources

### Plane Architecture

Plane uses a **microservices architecture** with multiple containers:

| Service | Purpose |
|---------|---------|
| web | Next.js frontend |
| api | Django backend |
| worker | Background job processing |
| beat-worker | Scheduled tasks |
| proxy | Nginx reverse proxy |
| plane-db | PostgreSQL database |
| plane-redis | Redis/Valkey cache |
| minio | S3-compatible object storage |
| space | Public pages service |
| migrator | Database migrations |

Source: [Plane Docker Compose](https://developers.plane.so/self-hosting/methods/docker-compose)

### Why So Many Services?

1. **PostgreSQL** - Relational data storage (issues, users, projects)
2. **Redis** - Background task queue, caching, real-time updates
3. **MinIO** - File attachments, uploads
4. **Multiple workers** - Async processing (notifications, webhooks, search indexing)

This is standard for **team collaboration tools** that need:

- Real-time updates across users
- File storage and serving
- Background processing (email, webhooks)
- Search indexing
- Session management

### Jira is Worse

Jira Data Center requires:

- Minimum 8GB RAM per node
- XLarge profile: 7 nodes × c5.9xlarge (36 CPUs, 72GB RAM each)
- Shared filesystem for attachments
- Load balancer
- Clustered database

Source: [Jira Data Center Sizing](https://confluence.atlassian.com/enterprise/jira-data-center-size-profiles-955171062.html)

### The Core Problem

These tools are designed for **human teams**, not AI agents:

- Web UIs with real-time collaboration
- User authentication and permissions
- File attachments and rich media
- Notifications and email
- Search and filtering
- Reporting and analytics

**For a single AI agent, this is massive overkill.**

---

## Part 3: Linear Assessment

### Verified Claims

| Claim | Status |
|-------|--------|
| Linear is not open source | ✅ Confirmed |
| Linear is not self-hosted | ✅ Confirmed - cloud-only |
| Linear requires similar resources | ✅ Confirmed - SaaS, no self-host option |

### linear-claude-skill

The [linear-claude-skill](https://github.com/wrsmith108/linear-claude-skill) connects
to Linear's cloud service. Key finding:

> "The Linear MCP server has known reliability issues (34% timeout rate due to SSE
> idle timeouts)"

This skill has workarounds for MCP reliability issues, confirming that MCP adds
complexity without guaranteed reliability.

### Linear vs Plane vs Beads

| Aspect | Linear | Plane | Beads |
|--------|--------|-------|-------|
| Open source | ❌ No | ✅ Yes | ✅ Yes |
| Self-hosted | ❌ No | ✅ Yes | ✅ Yes (git-native) |
| Resource usage | Cloud SaaS | Heavy (10+ containers) | Ultra-light (SQLite) |
| Data ownership | ❌ Their servers | ✅ Your servers | ✅ Your git repo |
| AI-agent optimized | ❌ No | ❌ No | ✅ Yes |

---

## Part 4: Beads - The Better Alternative

### What Is Beads?

[Beads](https://github.com/steveyegge/beads) by Steve Yegge is a **git-backed issue
tracker designed specifically for AI coding agents**.

### Architecture

```text
.beads/
├── beads.db        # SQLite database (local cache)
└── issues.jsonl    # Git-friendly text format (synced)
```

- **SQLite** for fast local queries
- **JSONL** for git-friendly versioning
- **Background daemon** for auto-sync
- **Hash-based IDs** (`bd-a1b2`) prevent merge conflicts

### Key Features

1. **Dependency tracking** - `bd ready` finds tasks with no blockers
2. **Compaction** - Semantic memory decay to summarize old issues
3. **Multi-agent safe** - Hash IDs prevent collisions
4. **Zero infrastructure** - No servers, no containers, no cloud

### Beads vs Plane/Jira

From Steve Yegge:

> "Beads is not meant to be Jira. Beads is meant to be the **working memory for
> your active agents**. Nothing more nor less."
>
> "Beads solves the '50 First Dates' problem with coding agents: they wake up
> with no memory of what you did yesterday."

### Why Beads Wins for AI Agents

| Need | Plane/Jira | Beads |
|------|------------|-------|
| Persistent memory | Overkill (full DB) | ✅ SQLite + JSONL |
| Dependency tracking | ✅ Yes | ✅ Yes (`bd ready`) |
| Git-native | ❌ No | ✅ Yes |
| Multi-branch safe | ❌ No | ✅ Hash IDs |
| Context efficiency | ❌ API calls | ✅ Local queries |
| Setup complexity | High (Docker) | None (`go install`) |

Sources:

- [Beads GitHub](https://github.com/steveyegge/beads)
- [Beads Guide](https://betterstack.com/community/guides/ai/beads-issue-tracker-ai-agents/)
- [Steve Yegge's Article](https://steve-yegge.medium.com/introducing-beads-a-coding-agent-memory-system-637d7d92514a)

---

## Part 5: Existing PM Skills Assessment

### Reviewed Solutions

| Solution | Assessment |
|----------|------------|
| Beads | ✅ Excellent - purpose-built for AI agents |
| pm-skills@claude-code-skills | ❌ Third-party, not production-ready |
| linear-claude-skill | ⚠️ Cloud-only, 34% MCP timeout rate |
| Jira integrations | ❌ Cloud/enterprise, defeats data ownership goal |

### Gap Identified

No production-ready **open-source, self-hosted, lightweight** PM skill exists that:

- Works offline
- Owns your data
- Integrates with git
- Is optimized for AI agents

**Beads fills this gap.**

---

## Part 6: Conclusion

### Why plane-launcher May Be Obsolete

1. **Resource overhead** - Plane requires 10+ Docker containers for what could
   be a SQLite file

2. **Wrong abstraction** - Plane is for human teams; AI agents need working
   memory, not project management

3. **Skills replace MCP** - For our use case, a skill with scripts is simpler
   and more token-efficient than an MCP server

4. **Beads already exists** - Purpose-built for AI agents, git-native, zero
   infrastructure

5. **Data ownership achieved differently** - Git-backed storage (Beads) gives better
   data ownership than self-hosted web apps

### What We Learned

The work on this project was not wasted:

- Browser automation patterns (Playwright)
- MCP server implementation
- Configuration management (TOML, env vars, CLI)
- Docker orchestration

These skills transfer to other projects.

### Recommendations

1. **Stop plane-launcher development** - Beads solves the problem better

2. **Create a Beads skill** (optional) - If Beads needs skill integration

3. **Keep plane-launcher for reference** - The browser automation work is reusable

4. **Consider contributing to Beads** - If gaps are found

---

## Appendix: Resource Comparison

| Solution | Containers | RAM | Disk | Network |
|----------|------------|-----|------|---------|
| Plane (local) | 10+ | 4GB+ | 2GB+ | Required for pull |
| Jira (Data Center) | Many | 8GB+/node | Large | Always |
| Linear | N/A | N/A | N/A | Cloud SaaS |
| Beads | 0 | ~10MB | ~1MB | None |

---

## References

- [Plane Docker Compose](https://developers.plane.so/self-hosting/methods/docker-compose)
- [Jira Data Center Sizing](https://confluence.atlassian.com/enterprise/jira-data-center-size-profiles-955171062.html)
- [Beads GitHub](https://github.com/steveyegge/beads)
- [Skills Open Standard](https://venturebeat.com/ai/anthropic-launches-enterprise-agent-skills-and-opens-the-standard)
- [linear-claude-skill](https://github.com/wrsmith108/linear-claude-skill)
