#!/usr/bin/env bash
# Sarthi HRMS — one-shot deploy / update on the VPS.
# Idempotent: safe to re-run any time after `git pull`.
#
# Usage:   bash deploy/up.sh
#          bash deploy/up.sh --seed     (also runs the admin seed on first deploy)
#          bash deploy/up.sh --logs     (follows api+web logs after start)

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

cd "$REPO_DIR"

# Pick docker compose command (modern "docker compose" vs legacy "docker-compose")
if docker compose version >/dev/null 2>&1; then
  DC=(docker compose)
elif command -v docker-compose >/dev/null 2>&1; then
  DC=(docker-compose)
else
  echo "ERROR: neither 'docker compose' nor 'docker-compose' is installed" >&2
  exit 1
fi

COMPOSE_FILE="$SCRIPT_DIR/docker-compose.prod.yml"
ENV_FILE="$SCRIPT_DIR/.env.prod"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: $ENV_FILE not found."
  echo "       Copy deploy/.env.prod.example to deploy/.env.prod and fill in values."
  exit 1
fi

echo "==> Pulling latest from git"
git pull --ff-only

BUILD_FLAGS=()
for arg in "$@"; do
  if [[ "$arg" == "--no-cache" ]]; then
    BUILD_FLAGS+=(--no-cache)
    echo "==> --no-cache requested, Docker will rebuild every layer from scratch"
  fi
done

echo "==> Building images (this can take a few minutes on first run)"
"${DC[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" build "${BUILD_FLAGS[@]}"

echo "==> Starting stack"
"${DC[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" up -d

echo "==> Waiting for API to be ready"
for i in {1..30}; do
  if docker exec sarthi-api wget -q --spider http://localhost:4000/api 2>/dev/null; then
    break
  fi
  sleep 2
done

if [[ "${1:-}" == "--seed" ]]; then
  echo "==> Running seed (creates admin/admin123)"
  docker exec sarthi-api node -e "require('child_process').execSync('npx tsx prisma/seed.ts', { stdio: 'inherit' })" || \
    docker exec sarthi-api npx prisma db seed || \
    echo "   Seed skipped (no seed configured or already seeded)."
fi

if docker ps --format '{{.Names}}' | grep -q '^sarthi-minio$'; then
  echo "==> Ensuring MinIO bucket exists"
  docker exec sarthi-api node -e "
const { S3Client, CreateBucketCommand, HeadBucketCommand } = require('@aws-sdk/client-s3');
(async () => {
  const c = new S3Client({
    endpoint: 'http://minio:9000', region: process.env.S3_REGION, forcePathStyle: true,
    credentials: { accessKeyId: process.env.S3_ACCESS_KEY, secretAccessKey: process.env.S3_SECRET_KEY },
  });
  const B = process.env.S3_BUCKET;
  try { await c.send(new HeadBucketCommand({ Bucket: B })); console.log('bucket exists:', B); }
  catch { await c.send(new CreateBucketCommand({ Bucket: B })); console.log('bucket created:', B); }
})().catch(e => { console.error(e.message); process.exit(1); });
" 2>&1 || echo "   (bucket init skipped — will self-init on first upload)"
else
  echo "==> MinIO not in compose; skipping bucket init. Uploads disabled."
fi

echo ""
echo "==> Running containers"
"${DC[@]}" --env-file "$ENV_FILE" -f "$COMPOSE_FILE" ps

echo ""
echo "Done."
echo "  Web : http://$(curl -s ifconfig.me 2>/dev/null || echo '<VPS-IP>'):8080"
echo "  API : http://$(curl -s ifconfig.me 2>/dev/null || echo '<VPS-IP>'):8000/api"

if [[ "${1:-}" == "--logs" || "${2:-}" == "--logs" ]]; then
  echo ""
  echo "==> Tailing logs (Ctrl+C to stop; stack keeps running)"
  "${DC[@]}" -f "$COMPOSE_FILE" logs -f --tail=100 api web
fi
