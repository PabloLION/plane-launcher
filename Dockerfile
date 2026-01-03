# Dockerfile for mcp-plane-local launcher
# Build: docker build -t mcp-plane-local .
# Run: docker run -v /var/run/docker.sock:/var/run/docker.sock \
#                 -v ~/.mcp-plane-local:/root/.mcp-plane-local \
#                 -p 9143:9143 -p 9144:9144 -p 9145:9145 \
#                 mcp-plane-local

FROM node:22-alpine AS builder

WORKDIR /app

# Copy package files first for layer caching
COPY package.json package-lock.json ./

# Install all dependencies (including dev for build)
RUN npm ci

# Copy source and build
COPY tsconfig.json ./
COPY src ./src
RUN npm run build

# Production stage
FROM node:22-alpine

WORKDIR /app

# Copy package files
COPY package.json package-lock.json ./

# Install only production dependencies (skip prepare script which needs husky)
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# Copy built files
COPY --from=builder /app/dist ./dist

# Create config directory
RUN mkdir -p /root/.mcp-plane-local

# Default ports (can be overridden at runtime)
ENV MCP_PLANE_MCP_PORT=9143
ENV MCP_PLANE_FRONTEND_PORT=9144
ENV MCP_PLANE_BACKEND_PORT=9145

EXPOSE 9143 9144 9145

ENTRYPOINT ["node", "dist/launcher.js"]
