#!/bin/bash
# Smoke test script - builds, starts Plane, and opens the UI
set -e

FRONTEND_PORT=${FRONTEND_PORT:-9144}
FRONTEND_URL="http://localhost:$FRONTEND_PORT"
TIMEOUT=${TIMEOUT:-120}

echo "=== MCP Plane Local Smoke Test ==="
echo ""

# 1. Build
echo "[1/5] Building project..."
npm run build

# 2. Run unit tests
echo "[2/5] Running unit tests..."
npm test

# 3. Build Docker image (optional, skip if no docker)
if command -v docker &> /dev/null && docker info &> /dev/null; then
    echo "[3/5] Building Docker image..."
    npm run docker:build
else
    echo "[3/5] Skipping Docker image build (Docker not available)"
fi

# 4. Start launcher and wait for Plane
echo "[4/5] Starting Plane stack..."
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
        kill $LAUNCHER_PID 2>/dev/null || true
        exit 1
    fi
    sleep 2
    printf "."
done
echo ""
echo "      Frontend ready!"

# 5. Open browser
echo "[5/5] Opening browser..."
if command -v open &> /dev/null; then
    open "$FRONTEND_URL"
elif command -v xdg-open &> /dev/null; then
    xdg-open "$FRONTEND_URL"
else
    echo "      Please open: $FRONTEND_URL"
fi

echo ""
echo "=== Smoke Test Complete ==="
echo ""
echo "Plane UI: $FRONTEND_URL"
echo "MCP port: 9143"
echo "API port: 9145"
echo ""
echo "Press Ctrl+C to stop the launcher and cleanup."

# Wait for launcher (blocks until Ctrl+C)
wait $LAUNCHER_PID
