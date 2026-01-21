# linear-claude-skill Reference

Date: 2026-01-18
Status: Research note for potential Plane skill design

## Overview

[linear-claude-skill](https://github.com/wrsmith108/linear-claude-skill) is a
Claude Code skill for managing Linear issues, projects, and teams.

## Architecture

Uses three approaches:

1. **MCP Tools** - Simple operations via Linear MCP server
2. **SDK Automation** - Complex operations with TypeScript scripts
3. **GraphQL API** - Direct API access for advanced queries

## Key Features

- Label Taxonomy System - Domain-based labels for categorization
- First-Time Setup Check - Automatic configuration validation
- High-Level Operations - Commands for initiatives, projects, status updates
- Sub-Issue Management - Parent-child issue relationships
- Discovery Before Creation - Checks to prevent duplicates

## Known Issues

> "The Linear MCP server has known reliability issues (34% timeout rate due to SSE
> idle timeouts)"

The skill includes MCP reliability workarounds and fallback patterns.

## Installation

```bash
# Plugin install
claude plugin add github:wrsmith108/linear-claude-skill

# Manual install
git clone https://github.com/wrsmith108/linear-claude-skill ~/.claude/skills/linear
cd ~/.claude/skills/linear && npm install
```

## Configuration

Requires `LINEAR_API_KEY` environment variable.

## Relevance to Plane

Linear is a direct competitor to Plane (both are Jira alternatives). The patterns
in this skill could inform a Plane skill design:

- Multi-layer approach (MCP + SDK + direct API)
- Fallback patterns for reliability
- Discovery-before-creation pattern
- Label taxonomy for agent routing

## Limitations

- Linear is not open source
- Linear is cloud-only (no self-hosted option)
- This skill connects to Linear's cloud service
