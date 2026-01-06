# Testing Architecture

This document describes how tests are organized in this project.

## Folder Structure

```text
scripts/
└── setup-test-env.ts         # Shared setup script (uses Playwright)

tests/
├── integration/              # API-only tests (no browser)
│   └── mcp.spec.ts           # MCP integration tests
├── e2e/                      # Browser-based tests
│   └── verify.spec.ts        # Visual verification
├── smoke-test.ts             # Smoke test orchestrator (entry point)
└── utils.ts                  # Shared utilities
```

## Test Categories vs Test Qualifiers

**Test Categories** describe HOW tests run:

| Category    | Browser | Speed      | Isolation                           |
| ----------- | ------- | ---------- | ----------------------------------- |
| Unit        | No      | Fast (ms)  | Full isolation, mocked dependencies |
| Integration | No      | Medium (s) | Real API, no browser                |
| E2E         | Yes     | Slow (min) | Full system, real browser           |

**Test Qualifiers** describe the PURPOSE:

- **Smoke test**: Quick sanity check ("does it catch fire?")
- **Regression test**: Catch regressions from changes
- **Acceptance test**: Verify requirements are met

A "smoke test" can be integration or E2E - it describes purpose, not method.

## Architecture

```text
┌─────────────────────────────────────────────────────────────────────────────┐
│   SETUP SCRIPT (standalone, shared)                                         │
│   scripts/setup-test-env.ts                                                 │
│   ┌───────────────────────────────────────────────────────────────────┐    │
│   │  • Uses Playwright to set up instance via browser                  │    │
│   │  • Creates workspace, API token                                    │    │
│   │  • Saves to .env.test.local                                        │    │
│   │  • Idempotent (skips if already done)                              │    │
│   └───────────────────────────────────────────────────────────────────┘    │
│                          │                                                  │
│            ┌─────────────┴─────────────┐                                   │
│            ▼                           ▼                                    │
│   ┌─────────────────────┐    ┌─────────────────────┐                       │
│   │  INTEGRATION TESTS  │    │      E2E TESTS      │                       │
│   │  tests/integration/ │    │     tests/e2e/      │                       │
│   ├─────────────────────┤    ├─────────────────────┤                       │
│   │  • MCP API tests    │    │  • Visual verify    │                       │
│   │  • No browser       │    │  • Full user flows  │                       │
│   │  • Fast             │    │  • Slow             │                       │
│   │  • Reads .env       │    │  • Uses browser     │                       │
│   └─────────────────────┘    └─────────────────────┘                       │
│                                                                             │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Why This Structure?

1. **Setup is NOT a test category** - it's a prerequisite script
2. **Integration tests** are API-only, no browser in the tests themselves
3. **E2E tests** use Playwright browser for visual verification
4. **Smoke test** is an orchestrator that runs setup + integration + e2e

### Setup Script Rationale

Plane's initial setup requires browser interaction (no API available for):

- First admin account creation (god-mode)
- First workspace creation
- API token generation

This avoids the anti-pattern of "integration tests depending on E2E tests". Both
integration and E2E tests depend on the shared setup script instead.

## npm Scripts

```bash
# Run setup (creates fresh timestamped workspace and .env.test.local)
npm run setup:test-env

# Run setup with browser visible (for debugging)
npm run setup:test-env:headed

# Reuse existing workspace (faster for iteration)
npm run setup:test-env:reuse

# Run integration tests (API tests, no browser in tests)
npm run test:integration

# Run E2E tests (browser tests)
npm run test:e2e

# Run full smoke test (fresh DB + setup + integration + e2e)
npm run smoke
```

## Environment Configuration

Integration tests depend on environment configuration (standard practice):

- `.env.test.local` - Local test credentials (created by setup script)
- CI secrets - Injected as environment variables in CI/CD

## References

- [Microsoft - Integration Tests](https://learn.microsoft.com/en-us/aspnet/core/test/integration-tests)
- [Spring Framework - Integration Testing](https://docs.spring.io/spring-framework/docs/4.2.x/spring-framework-reference/html/integration-testing.html)
- [HyperTest - Integration Testing Best Practices 2024](https://www.hypertest.co/integration-testing/integration-testing-best-practices)
- [Pytest Best Practices - Organizing Tests](https://pytest-with-eric.com/pytest-best-practices/pytest-organize-tests/)

## See Also

- [MCP Testing Details](../../mcp-testing.md) - Detailed MCP testing
  documentation
