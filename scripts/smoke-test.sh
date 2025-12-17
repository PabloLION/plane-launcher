#!/bin/bash
# Smoke test script - builds, starts Plane, and optionally runs E2E tests
#
# Environment variables:
#   SKIP_E2E=true   - Skip E2E tests, just open browser (quick mode)
#   FRESH_DB=true   - Wipe database volumes for fresh instance setup
#   FRONTEND_PORT   - Port for Plane frontend (default: 9144)
#   TIMEOUT         - Health check timeout in seconds (default: 120)
#
# Usage:
#   npm run smoke        # Full E2E test with fresh DB
#   npm run smoke:quick  # Quick mode: just start and open browser
#   npm run smoke:fresh  # Full E2E with guaranteed fresh DB

set -e

FRONTEND_PORT=${FRONTEND_PORT:-9144}
FRONTEND_URL="http://localhost:$FRONTEND_PORT"
TIMEOUT=${TIMEOUT:-120}
SKIP_E2E=${SKIP_E2E:-false}
FRESH_DB=${FRESH_DB:-false}
COMPOSE_FILE="$HOME/.mcp-plane-local/docker/compose.yaml"

echo "=== MCP Plane Local Smoke Test ==="
echo ""
echo "Mode: $([ "$SKIP_E2E" = "true" ] && echo "Quick (skip E2E)" || echo "Full E2E")"
echo "Fresh DB: $FRESH_DB"
echo ""

# Function to cleanup on exit
cleanup() {
    echo ""
    echo "Cleaning up..."
    if [ -n "$LAUNCHER_PID" ]; then
        kill $LAUNCHER_PID 2>/dev/null || true
    fi
}
trap cleanup EXIT

# 0. Fresh DB - wipe volumes if requested
if [ "$FRESH_DB" = "true" ] && [ -f "$COMPOSE_FILE" ]; then
    echo "[0/6] Wiping database volumes for fresh start..."
    docker compose -f "$COMPOSE_FILE" down -v 2>/dev/null || true
    echo "      Volumes cleared."
    echo ""
fi

# 1. Build
echo "[1/6] Building project..."
npm run build

# 2. Run unit tests
echo "[2/6] Running unit tests..."
npm test

# 3. Build Docker image (optional, skip if no docker)
if command -v docker &> /dev/null && docker info &> /dev/null; then
    echo "[3/6] Building Docker image..."
    npm run docker:build
else
    echo "[3/6] Skipping Docker image build (Docker not available)"
fi

# 4. Start launcher and wait for Plane
echo "[4/6] Starting Plane stack..."
echo "      This may take a while on first run (pulling images)..."
echo "      Timeout: ${TIMEOUT}s"
echo ""

# Run launcher in background, capture PID
node dist/launcher.js --health-timeout "$TIMEOUT" &
LAUNCHER_PID=$!

# Wait for frontend to be ready
echo "      Waiting for frontend at $FRONTEND_URL ..."
SECONDS=0
while ! curl -s -o /dev/null -w "%{http_code}" "$FRONTEND_URL" 2>/dev/null | grep -q "200\|301\|302"; do
    if [ $SECONDS -ge $TIMEOUT ]; then
        echo "      Timeout waiting for frontend"
        exit 1
    fi
    sleep 2
    printf "."
done
echo ""
echo "      Frontend ready!"

# 5. Run E2E tests OR open browser
if [ "$SKIP_E2E" = "true" ]; then
    echo "[5/6] Skipping E2E tests (quick mode)"
    echo "[6/6] Opening browser..."
    if command -v open &> /dev/null; then
        open "$FRONTEND_URL"
    elif command -v xdg-open &> /dev/null; then
        xdg-open "$FRONTEND_URL"
    else
        echo "      Please open: $FRONTEND_URL"
    fi

    echo ""
    echo "=== Smoke Test Complete (Quick Mode) ==="
    echo ""
    echo "Plane UI: $FRONTEND_URL"
    echo "MCP port: 9143"
    echo ""
    echo "Press Ctrl+C to stop the launcher and cleanup."

    # Wait for launcher (blocks until Ctrl+C)
    wait $LAUNCHER_PID
else
    echo "[5/6] Running E2E tests..."

    # Install Playwright browsers if needed (first run)
    if ! npx playwright install --dry-run chromium &>/dev/null; then
        echo "      Installing Playwright browsers..."
        npx playwright install chromium
    fi

    # Run E2E tests
    E2E_RESULT=0
    npm run test:e2e || E2E_RESULT=$?

    echo "[6/6] E2E tests completed."

    # Stop the launcher
    kill $LAUNCHER_PID 2>/dev/null || true
    LAUNCHER_PID=""

    echo ""
    if [ $E2E_RESULT -eq 0 ]; then
        echo "=== Smoke Test PASSED ==="
    else
        echo "=== Smoke Test FAILED ==="
        echo "E2E tests failed with exit code: $E2E_RESULT"
        exit $E2E_RESULT
    fi
fi
