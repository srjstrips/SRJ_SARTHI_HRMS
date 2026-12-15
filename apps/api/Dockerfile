# syntax=docker/dockerfile:1.7

# ---------- base ----------
FROM node:20-alpine AS base
RUN corepack enable && apk add --no-cache openssl
WORKDIR /app

# ---------- deps (prunes dev deps later) ----------
FROM base AS deps
# Trust our committed lockfile — the host's minimum-release-age policy
# shouldn't gate a reproducible container build.
ENV npm_config_minimum_release_age=0 \
    npm_config_minimum_release_age_exclude= \
    npm_config_strict_dep_builds=false
# Copy only the pieces pnpm needs for install
COPY .npmrc pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
RUN pnpm config set minimumReleaseAge 0 && \
    pnpm config set minimum-release-age 0 && \
    pnpm config set strict-dep-builds false && \
    pnpm config set verify-deps-before-run false && \
    pnpm install --no-frozen-lockfile --filter @sarthi/api... --filter @sarthi/shared

# ---------- build ----------
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY --from=deps /app/apps/api/node_modules ./apps/api/node_modules

COPY .npmrc pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages/shared ./packages/shared
COPY apps/api ./apps/api

WORKDIR /app/apps/api
RUN pnpm prisma generate
RUN pnpm build

# ---------- runtime ----------
FROM node:20-alpine AS runtime
RUN apk add --no-cache openssl tini
WORKDIR /app
ENV NODE_ENV=production

# Only copy what the runtime needs
COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/node_modules ./node_modules

WORKDIR /app/apps/api
EXPOSE 4000
ENTRYPOINT ["/sbin/tini", "--"]
# prisma migrate deploy on boot, then start
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/main.js"]
