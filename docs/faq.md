# Frequently Asked Questions

Common issues and solutions for MCP Plane Local.

## Setup Errors

### Q: I see "Plane MCP not configured" when using the MCP

**Error message:**

```text
Plane MCP not configured.

To set up credentials, run:
  npx mcp-plane-local setup

Or provide credentials directly:
  npx mcp-plane-local --api-key <key> --workspace-slug <slug>
```

**Cause:** You added the MCP to your client but haven't run setup yet.

**Solution:** Run the setup command first:

```bash
npx mcp-plane-local setup
```

Then restart your MCP client.

---

### Q: I see "Both --api-key and --workspace-slug are required together"

**Error message:**

```text
Both --api-key and --workspace-slug are required together.

Missing: --workspace-slug <slug>
```

Or:

```text
Both --api-key and --workspace-slug are required together.

Missing: --api-key <key>
```

**Cause:** You provided only one credential flag. Both are required together.

**Solution:** Provide both flags:

```bash
# Wrong - missing workspace-slug
npx mcp-plane-local setup --api-key abc123

# Wrong - missing api-key
npx mcp-plane-local setup --workspace-slug my-workspace

# Correct - both provided
npx mcp-plane-local setup --api-key abc123 --workspace-slug my-workspace
```

---

### Q: Can I use `--headed` with manual credentials?

**Answer:** Yes, but it has no effect. When you provide `--api-key` and
`--workspace-slug`, the browser is skipped entirely regardless of `--headed`.

```bash
# These are equivalent - no browser opens
npx mcp-plane-local setup --api-key abc123 --workspace-slug my-ws
npx mcp-plane-local setup --api-key abc123 --workspace-slug my-ws --headed
```

Use `--headed` only for browser-based setup (without manual credentials).

---

## Docker Errors

### Q: I see "Failed to check docker status; is Docker running?"

**Cause:** Docker daemon is not running.

**Solution:**

1. Start Docker Desktop (macOS/Windows) or the Docker daemon (Linux)
2. Wait for Docker to fully start
3. Run the command again

---

### Q: I see "Port 9144 already in use"

**Cause:** Another process is using the default Plane port.

**Solution:** Use a different port:

```bash
npx mcp-plane-local --frontend-port 8080 --backend-port 8080
```

Or find and stop the process using the port:

```bash
# macOS/Linux
lsof -i :9144
kill <PID>
```

---

### Q: I see "Plane backend not healthy after 60s"

**Cause:** Plane containers are slow to start or have issues.

**Solutions:**

1. **Increase timeout:**

   ```bash
   npx mcp-plane-local --health-timeout 120
   ```

2. **Check container logs:**

   ```bash
   docker logs plane-singleton
   ```

3. **Restart containers:**

   ```bash
   docker stop plane-singleton
   npx mcp-plane-local setup
   ```

---

### Q: I see "Failed to start Plane stack" (offline)

**Cause:** Docker images not cached and no network.

**Solution:** Pre-pull images while online:

```bash
docker pull makeplane/plane-aio-community:stable
```

---

## Configuration Questions

### Q: Where are my credentials stored?

Credentials can be stored in multiple places (in order of precedence):

1. **CLI arguments** (highest priority):

   ```bash
   npx mcp-plane-local --api-key xxx --workspace-slug yyy
   ```

2. **Environment variables:**

   ```bash
   export PLANE_API_KEY=xxx
   export PLANE_WORKSPACE_SLUG=yyy
   ```

3. **TOML config file** (`~/.mcp-plane-local/config.toml`):

   ```toml
   api_key = "xxx"
   workspace_slug = "yyy"
   ```

4. **MCP client config** (passed as env to subprocess):

   ```json
   {
     "env": {
       "PLANE_API_KEY": "xxx",
       "PLANE_WORKSPACE_SLUG": "yyy"
     }
   }
   ```

---

### Q: What's the difference between `setup` and just running the MCP?

| Command | Purpose | When to use |
|---------|---------|-------------|
| `npx mcp-plane-local setup` | One-time configuration | First time, or reconfiguring |
| `npx mcp-plane-local` | Run MCP server | Normal usage (usually via MCP client) |

The `setup` command:

- Starts Plane if needed
- Creates user account (browser flow)
- Generates API token
- Writes `.mcp.json` config file

The `run` command (default):

- Expects credentials already configured
- Starts Plane if needed
- Launches MCP server for AI client

---

### Q: Should I add this MCP globally or per-project?

**Recommendation:** Per-project (workspace scope).

This MCP connects to a **local** Plane instance with **local** data. Adding it
globally means it would try to run for all projects, which usually isn't
desired.

```bash
# Recommended: project scope
claude mcp add plane-local npx mcp-plane-local --scope project

# Creates .mcp.json in current directory
```

---

### Q: How do I use different Plane instances for different projects?

Use **profiles** in your config file:

```toml
# ~/.mcp-plane-local/config.toml

[profile.project-a]
backend_url = "http://localhost:9144"
api_key = "key-for-project-a"
workspace_slug = "project-a"

[profile.project-b]
backend_url = "http://staging.example.com:8000"
api_key = "key-for-project-b"
workspace_slug = "project-b"
```

Then specify the profile:

```bash
npx mcp-plane-local --profile project-a
npx mcp-plane-local --profile project-b
```

---

## Browser Onboarding Questions

### Q: The browser opened but nothing happened

**Causes:**

- Plane is still starting up
- Browser automation timed out
- Page structure changed

**Solutions:**

1. **Watch what's happening:**

   ```bash
   npx mcp-plane-local setup --headed
   ```

2. **Check if Plane is healthy:**

   ```bash
   curl http://localhost:9144/api/v1/health/
   ```

3. **Manually complete setup in browser:**

   Open `http://localhost:9144` and create account/workspace manually, then use
   manual credentials:

   ```bash
   npx mcp-plane-local setup --api-key <your-key> --workspace-slug <your-slug>
   ```

---

### Q: Can I skip the browser entirely?

**Yes!** Provide credentials directly:

```bash
npx mcp-plane-local setup --api-key abc123 --workspace-slug my-workspace
```

This skips all browser automation and just writes the config files.

---

## Troubleshooting

### Q: How do I see what's happening?

**Check logs:**

```bash
# Docker container logs
docker logs plane-singleton

# Error logs (if any)
ls ~/.mcp-plane-local/errors/
cat ~/.mcp-plane-local/errors/error-*.json
```

**Run with visible browser:**

```bash
npx mcp-plane-local setup --headed
```

---

### Q: How do I start fresh?

**Reset everything:**

```bash
# Stop and remove container
docker stop plane-singleton
docker rm plane-singleton

# Remove config (optional)
rm -rf ~/.mcp-plane-local

# Remove project config
rm .mcp.json

# Start fresh
npx mcp-plane-local setup
```

---

### Q: The MCP works but I see "skipping health checks"

If you used `--skip-health-check`, the launcher won't verify Plane is running:

```bash
npx mcp-plane-local --skip-health-check
```

This is useful when:

- You manage Plane separately
- You're connecting to a remote Plane instance

**Warning:** MCP calls will fail if Plane isn't actually running.
