# =============================================================================
# Stage 1: Pruner
# Isolate only @mindspace/api and its workspace dependencies using Turborepo
# =============================================================================
FROM node:22-bookworm-slim AS pruner

WORKDIR /app
RUN npm install -g turbo@2.11.5
COPY . .
RUN turbo prune @mindspace/api --docker

# =============================================================================
# Stage 2: Builder
# Install dependencies, generate Prisma client, and build with tsup
# =============================================================================
FROM node:22-bookworm-slim AS builder

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*
WORKDIR /app

ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.27.0 --activate

# 1. Install dependencies from pruned lockfile to maximize Docker layer cache
COPY --from=pruner /app/out/json/ .
RUN pnpm install --frozen-lockfile

# 2. Copy source code from pruner
COPY --from=pruner /app/out/full/ .

# 3. Generate Prisma client (run db:generate in @mindspace/db)
RUN pnpm --filter @mindspace/db run db:generate

# 4. Build @mindspace/api using tsup
RUN pnpm --filter @mindspace/api build

# =============================================================================
# Stage 3: Runner
# Minimal production runtime container
# =============================================================================
FROM node:22-bookworm-slim AS runner

RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4000
ENV HOST=0.0.0.0

# Run as non-root user for security
RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 apiuser

# Copy root node_modules (.pnpm store and symlinks)
COPY --from=builder --chown=apiuser:nodejs /app/node_modules ./node_modules

# Copy workspace packages needed at runtime
COPY --from=builder --chown=apiuser:nodejs /app/packages/db ./packages/db
COPY --from=builder --chown=apiuser:nodejs /app/apps/api ./apps/api

USER apiuser

EXPOSE 4000

# Healthcheck to verify the server is responding
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD curl -f http://127.0.0.1:${PORT:-4000}/health || exit 1

CMD ["node", "apps/api/dist/server.js"]
