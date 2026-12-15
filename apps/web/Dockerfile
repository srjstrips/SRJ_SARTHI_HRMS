# syntax=docker/dockerfile:1.7

FROM node:20-alpine AS base
RUN corepack enable
WORKDIR /app

# ---------- build ----------
FROM base AS build
ENV npm_config_minimum_release_age=0 \
    npm_config_strict_dep_builds=false \
    npm_config_verify_deps_before_run=false \
    NEXT_TELEMETRY_DISABLED=1

ARG NEXT_PUBLIC_API_URL=http://localhost:4000
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}
ENV API_URL=${NEXT_PUBLIC_API_URL}

COPY .npmrc pnpm-workspace.yaml package.json pnpm-lock.yaml ./
COPY packages ./packages
COPY apps/web ./apps/web
COPY apps/api/package.json ./apps/api/package.json
COPY apps/mobile/package.json ./apps/mobile/package.json

ARG DEPS_CACHE_BUST=4
RUN echo "cache bust: ${DEPS_CACHE_BUST}" && \
    pnpm config set node-linker hoisted && \
    pnpm config set minimumReleaseAge 0 && \
    pnpm config set strict-dep-builds false && \
    pnpm config set verify-deps-before-run false && \
    pnpm install --no-frozen-lockfile && \
    cd apps/web && \
    pnpm build

# ---------- runtime (Next.js standalone) ----------
FROM node:20-alpine AS runtime
RUN apk add --no-cache tini
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

COPY --from=build /app/apps/web/.next/standalone ./
COPY --from=build /app/apps/web/.next/static ./apps/web/.next/static
COPY --from=build /app/apps/web/public ./apps/web/public

EXPOSE 3000
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "apps/web/server.js"]
