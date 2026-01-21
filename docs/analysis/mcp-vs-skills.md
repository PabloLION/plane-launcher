# MCP vs Skills Analysis

Date: 2026-01-18

## Summary

Skills and MCP are **complementary technologies**, not alternatives:

- **MCP**: Connectivity - connects agents to databases, APIs, external services
- **Skills**: Methodology - teaches agents how to use those connections effectively

However, skills with scripts can often replace MCP servers when persistent state
or concurrent multi-agent access isn't required.

## Key Findings

### Skills Are an Open Standard

Anthropic published Agent Skills as an open standard at [agentskills.io](https://agentskills.io).

Adopters include:

- Microsoft (VS Code, GitHub)
- Cursor
- Goose
- Amp
- OpenCode
- OpenAI (ChatGPT, Codex CLI)

Source: [VentureBeat](https://venturebeat.com/ai/anthropic-launches-enterprise-agent-skills-and-opens-the-standard)

### OpenAI Quietly Adopted Skills

OpenAI implemented skills using the same SKILL.md format in both Codex CLI and ChatGPT.

> "Anthropic can now claim to have introduced yet another primitive in the AI industry:
> Agent Skills. They were only released in October, and already OpenAI has both
> officially announced official support for Skills in Codex and subtly started
> leveraging Skills internally in ChatGPT."

Source: [Simon Willison](https://simonwillison.net/2025/Dec/12/openai-skills/)

### Skills Can Run External Commands

Skills are not limited to file-based state. A skill folder can include:

- Scripts (any executable)
- Resources
- Assets

This means skills can connect to external APIs, databases, or any CLI tool.

### Token Efficiency

Skills are more token-efficient than MCP:

> "A skill's short description is passed up front, and the larger skill.md is only
> read when the model decides it needs more detail... MCP tool names and descriptions
> are typically sent on every call."

Source: [Armin Ronacher](https://lucumr.pocoo.org/2025/12/13/skills-vs-mcp/)

### The Fundamental Distinction

> "The fundamental distinction between Claude Skills and MCP can be summarized as
> methodology versus connectivity. MCP provides access to tools and data; Skills
> provide instructions on how to use them."

Source: [MCP in Context](https://www.mcpincontext.com/p/claude-skills-vs-mcp-a-practical)

## Comparison Table

| Aspect | MCP | Skills |
|--------|-----|--------|
| **Purpose** | Connectivity (tools/data access) | Methodology (how to use tools) |
| **Format** | JSON-RPC server | Markdown + scripts |
| **Cross-platform** | Yes (MCP clients) | Yes (open standard) |
| **Token usage** | Always-on (tool descriptions sent every call) | Lazy-loaded (details fetched when needed) |
| **Persistent state** | Yes (server maintains connections) | Via external tools/files |
| **Concurrent access** | Native support | Depends on external tool |
| **Setup complexity** | Server process, config | Just files |

## When to Use Each

### Use Skills When

- Single-agent workflows
- Domain-specific procedures
- Token efficiency matters
- Quick iteration on behavior
- Cross-platform compatibility (Claude, Codex, ChatGPT)

### Use MCP When

- Persistent database connections
- Connection pooling
- Concurrent multi-agent access to same server
- Complex stateful operations
- Pre-built ecosystem servers needed

### Use Both When

- MCP provides the connection layer
- Skill provides procedural knowledge for using that connection

## Implications for plane-launcher

### Option 1: Convert to Skill

```text
plane-skill/
├── SKILL.md              # Instructions for using Plane
├── scripts/
│   ├── setup.sh          # Browser automation for onboarding
│   ├── create-issue.sh
│   ├── list-issues.sh
│   └── update-issue.sh
└── resources/
    └── api-examples.md
```

Benefits:

- Works in Claude, Codex, ChatGPT
- Simpler distribution
- More token-efficient
- Reuses browser automation work

### Option 2: Keep MCP

Benefits:

- Persistent connections
- Multi-agent access
- Existing ecosystem

### Option 3: Both

- Skill for methodology (how to use Plane effectively)
- MCP for connectivity (optional, for advanced cases)
- Shared codebase for browser automation

## Sources

- [Anthropic Launches Skills Open Standard](https://venturebeat.com/ai/anthropic-launches-enterprise-agent-skills-and-opens-the-standard)
- [OpenAI Adopts Skills in ChatGPT and Codex](https://simonwillison.net/2025/Dec/12/openai-skills/)
- [Skills Explained: How Skills Compares to MCP](https://claude.com/blog/skills-explained)
- [Skills vs MCP: A Practical Comparison](https://www.mcpincontext.com/p/claude-skills-vs-mcp-a-practical)
- [Skills vs Dynamic MCP Loadouts](https://lucumr.pocoo.org/2025/12/13/skills-vs-mcp/)
- [SkillsMP Marketplace](https://skillsmp.com/) - 63,000+ skills
