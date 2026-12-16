# syntax=docker/dockerfile:1.7

FROM node:20-alpine AS base
RUN corepack enable && apk add --no-cache openssl
WORKDIR /app

# ---------- build ----------
FROM base AS build
ENV npm_config_minimum_release_age=0 \
    npm_config_strict_dep_builds=false \
    npm_config_verify_deps_before_run=false

# Copy full workspace so pnpm can resolve every workspace package.
COPY .npmrc pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages ./packages
COPY apps/api ./apps/api
COPY apps/web/package.json ./apps/web/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json

# Install everything + generate prisma client + build. One RUN keeps the
# node_modules layout internally consistent between steps.
ARG DEPS_CACHE_BUST=7
ENV npm_config_node_linker=hoisted
RUN echo "cache bust: ${DEPS_CACHE_BUST}" && \
    pnpm install --no-frozen-lockfile && \
    (test -f node_modules/zod/package.json || (echo 'MISSING zod' && exit 1)) && \
    pnpm --filter @sarthi/shared build && \
    cd apps/api && \
    pnpm prisma generate && \
    pnpm build

# ---------- runtime ----------
FROM node:20-alpine AS runtime
RUN apk add --no-cache openssl tini
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/apps/api/dist ./apps/api/dist
COPY --from=build /app/apps/api/package.json ./apps/api/package.json
COPY --from=build /app/apps/api/prisma ./apps/api/prisma
COPY --from=build /app/apps/api/scripts ./apps/api/scripts
COPY --from=build /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /app/packages/shared ./packages/shared
COPY --from=build /app/node_modules ./node_modules

WORKDIR /app/apps/api
EXPOSE 4000
ENTRYPOINT ["/sbin/tini", "--"]
# Nest CLI preserved the src/ tree in dist/ because prisma/seed.ts is in
# tsconfig's include; the real entrypoint is dist/src/main.js.
CMD ["sh", "-c", "npx prisma migrate deploy && node dist/src/main.js"]
