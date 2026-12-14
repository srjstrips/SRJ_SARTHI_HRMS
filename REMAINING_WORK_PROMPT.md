# Prompt — continue the Sarthi HRMS rebuild

Paste this into a fresh Claude Code session in the repo root to pick up where the build stopped.

---

## Context

This is a greenfield TypeScript rebuild of SRJ's PHP HRMS "SARTHI", shipped as a monorepo (website + webapp + mobile app). The original business spec is in `SPEC.md` (or the user's first message of the previous session) — treat it as the source of truth for business rules.

### Stack (locked — don't propose swaps unless I ask)

- **Monorepo**: pnpm workspaces + Turborepo
- **API**: NestJS 10 + Prisma 5 + PostgreSQL 16
- **Web**: Next.js 14 (App Router) + Tailwind
- **Mobile**: Expo (React Native) + React Native Paper
- **Shared**: `packages/shared` with Zod schemas + role enums (imported by API, web, mobile)
- **Auth**: JWT only — access 15m + rotating refresh 7d, argon2 hash. `expo-secure-store` on mobile.
- **Realtime**: Socket.IO gateway — same connection carries chat messages, typing, presence, AND WebRTC signaling (pure relay).
- **Storage**: S3-compatible (MinIO locally). Presigned PUT/GET. API never proxies file bytes.
- **Queue**: BullMQ + Redis (currently wired, not yet used)
- **Dev infra**: `docker-compose.yml` runs Postgres + Redis + MinIO.

### What's already built

End-to-end (API + web): Auth, Users+Signup/Approval, Masters, Signup+WhatsApp OTP, Storage presign, SOP (with PDF + HOD/Director chain), Kaizen (attachments + visibility), KRA (3 rating flows + insights), Tasks, Notices, Complaints (with anonymous + cross-dept access), Checklist (daily/weekly/monthly periods), Leave (dual HOD→HR approval + atomic balance deduction), Chat REST + Socket.IO gateway + WebRTC signaling events.

Mobile only has Login / Signup / Home screens so far.

### Running

```bash
pnpm install
pnpm docker:up
pnpm --filter @sarthi/api prisma:generate
pnpm --filter @sarthi/api prisma:migrate
pnpm --filter @sarthi/api seed    # admin/admin123
pnpm dev
```

---

## Pending work — tackle in this order

### 1. Finish web Chat UI (next step)

The Socket.IO gateway + REST endpoints are done (`apps/api/src/chat/`). The web page `apps/web/src/app/chat/page.tsx` has room list, open-room, send, typing — **but no calls UI**. Add:

- Incoming-call ringer modal (listens for `SocketEvents.CALL_INVITE`)
- Call window with WebRTC `RTCPeerConnection`, mic/cam toggles, hang-up
- Call button in chat header (audio + video variants)
- SDP exchange and ICE candidate relay via the existing `call:sdp` / `call:ice` socket events

Use a public STUN server for now (`stun:stun.l.google.com:19302`); TURN can wait.

### 2. Audit log middleware

The `AuditLog` Prisma model exists but is not written to. Add a NestJS interceptor (or decorator-based approach) that:

- Captures `{ action, entityType, entityId, oldData, newData, ip }` on these endpoints:
  - Signup approve/reject
  - SOP HOD/Director decisions
  - Leave HOD/HR decisions
  - Complaint status changes
  - User role change (when that endpoint lands)
- Writes async (don't block the request)
- Adds a simple `/api/audit?entityType=&entityId=` endpoint, Admin-only, for the Admin Insights page the spec describes

### 3. Mobile parity

Mobile currently has only Login/Signup/Home. Build React Native (Paper) screens for the modules users will use on phones most: **Tasks, Notices, Chat, Kaizen, KRA (self), Leave**. Reuse the Zod schemas from `@sarthi/shared` and the `/api` client already in `apps/mobile/src/api/client.ts`. Use `@react-navigation/native-stack` and add a drawer or bottom tabs once more than 3-4 screens exist.

Don't port SOP creation to mobile — it's a desk workflow per the spec. SOP *list + approve* is fine on mobile.

Add push notifications via Expo Push: hook into `PushToken` model (schema already has it), register on login, send notifications on: task assigned, SOP state changes, notice posted targeting the user, chat message when offline.

### 4. SOP DOCX parsing (Option C)

Spec §6.3 allows users to import a DOCX and have fields pre-filled. Add `mammoth` to extract paragraphs + tables, write a parser in `apps/api/src/sop/sop.docx-parser.ts` that recognises headings "Purpose", "Scope", "Procedure", "RACI", "Definitions", etc., and returns a partial `SopCreateInput`. Hook it into a new endpoint `POST /api/sops/parse-docx` — returns parsed fields for the client to review before submit.

### 5. Chat retention cron

Add a BullMQ repeating job that deletes chat messages older than a per-role configurable age (table `chat_retention_settings` — build it if missing). Default: never delete. Soft-delete behaviour: set `deleted=true`, null out `message` and `attachmentPath`, and also delete the S3 object for the attachment.

### 6. Deployment

- Dockerfiles for `apps/api` (multi-stage, Node 20-alpine, prisma generate at build), `apps/web` (Next standalone output)
- GitHub Actions: on push to `main`, build + typecheck + test all packages
- Decide target (Fly.io / Railway / self-hosted VPS) with the user

### 7. Nice-to-haves (do these only when user asks)

- Replace plain Tailwind buttons with shadcn/ui
- Add Playwright E2E tests for the login → signup → approve flow
- Rate-limit by user id, not just IP, behind a load balancer
- Replace the manual "assignee user ID" field in Tasks with a user picker

---

## Working style the user expects

- **Build one module per turn.** Don't batch two modules in one go.
- **Short confirmations** ("yes", "next", "ok") mean "proceed with the next step you proposed."
- End each turn with a short summary + "Next step: X. Proceed?"
- Don't write long planning docs — ship code.
- When introducing a tech pick, give ONE recommendation; don't ask them to compare 5 options.

---

## First action when you load this prompt

1. Run `git status` to confirm you're on a clean checkout.
2. Run `pnpm install` and `pnpm --filter @sarthi/api prisma:generate`.
3. Read `apps/api/src/app.module.ts` to see which modules are wired.
4. Read `apps/api/prisma/schema.prisma` to see models (recent additions: `ComplaintAccess`, `ChecklistTemplate/Item/Run/ItemCompletion`, `LeaveBalance`, `LeaveApplication`).
5. Then confirm with the user: "I see we stopped mid-Chat UI with calls pending. Continue there?"
