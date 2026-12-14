# Sarthi HRMS — Monorepo

Website + webapp + mobile app for SRJ HRMS. Greenfield rebuild of the PHP system per `SPEC.md`.

## Stack

- **API**: NestJS + Prisma + PostgreSQL + Redis + BullMQ
- **Web**: Next.js 14 (App Router) + Tailwind
- **Mobile**: React Native (Expo) + React Native Paper
- **Shared**: Zod schemas + role enums (`packages/shared`)
- **Auth**: JWT access (15m) + rotating refresh (7d), argon2 password hash
- **Storage**: S3-compatible (MinIO locally)

## Layout

```
apps/
  api/        NestJS API
  web/        Next.js (website + webapp)
  mobile/     Expo React Native
packages/
  shared/     Zod schemas, Role enum, shared types
```

## Setup

```bash
# 1. Prereqs: Node 20+, pnpm 9+, Docker Desktop
pnpm install

# 2. Start Postgres + Redis + MinIO
pnpm docker:up

# 3. Copy env
cp .env.example .env
cp .env.example apps/api/.env

# 4. Migrate + seed DB
pnpm --filter @sarthi/api prisma:generate
pnpm --filter @sarthi/api prisma:migrate
pnpm --filter @sarthi/api seed

# 5. Run everything
pnpm dev
```

Default admin: `admin / admin123`

- API:    http://localhost:4000/api
- Web:    http://localhost:3000
- Mobile: `pnpm --filter @sarthi/mobile dev` (scan QR with Expo Go)

## Build phases

1. **Auth + Users + Masters** ← scaffolded here
2. Signup + OTP + HR approval
3. SOP (create → HOD → Director → PDF)
4. Kaizen + KRA
5. Tasks + Notices + Complaints + Checklist + Leave
6. Chat + Calls (Socket.IO + WebRTC)
7. Audit + Insights + Deploy
