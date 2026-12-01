# 13 — Deployment and Operations Runbook

**Status:** Production-Readiness Documentation Complete (Not Deployed)

> [!NOTE]
> For **\$0 Free-Tier Staging Deployment** (GitHub Free + Vercel Hobby + Render Free + Neon Free), see **[19 — Free-Tier Infrastructure Strategy](19-free-tier-infrastructure-strategy.md)** and **[ADR-010](14-architecture-decision-records/ADR-010-free-tier-staging-infrastructure.md)**. The sections below cover both staging and paid production operations.

## 1. Hosting & Infrastructure Architecture

- **Frontend:** Next.js (`apps/web`) on **Vercel** (`apps/web/vercel.json`), with `NEXT_PUBLIC_API_BASE_URL` pointing to the API domain.
- **Backend API:** Node.js/TypeScript (`apps/api/Dockerfile`, `CMD ["node", "apps/api/dist/server.js"]`) on a dedicated container host (Render / Railway / AWS ECS).
- **Background Worker:** Same container image (`apps/api/Dockerfile`) overriding the start command to `node apps/api/dist/worker.js`, running as an independent always-on worker service.
- **Database:** Separate Managed PostgreSQL 16+ (Recommended: **Supabase PostgreSQL** Pro with Supavisor connection pooling and PITR enabled). Never share or modify Flowdesk's production database.

## 2. Database Migration Instructions

1. Verify `DATABASE_URL` points to the target environment (staging or production).
2. Take an on-demand snapshot/backup before applying migrations.
3. Run:
   ```bash
   npm --workspace=apps/api run prisma:migrate:deploy
   ```
4. Never run `prisma migrate dev` or `prisma:seed` against production.

## 3. Rollback Strategy

- **Application Rollback:** Revert to the previous Vercel deployment (frontend) and previous container image tag (API + Worker).
- **Database Rollback:** Forward-fix migrations are preferred; if a breaking schema change requires rollback, restore from the pre-migration snapshot or PITR timestamp in Supabase/Managed Postgres.

## 4. Backup, Restoration & Point-in-Time Recovery (PITR)

- Enable daily automated backups + **Point-in-Time Recovery (PITR)** on Managed PostgreSQL.
- Test restoration quarterly into an isolated staging database and verify `master_students`, `student_enrollments`, `attendance_sessions`, and `final_exam_attempts` row counts and constraints.

## 5. Monitoring & Alerting

- **API Health:** Poll `GET /api/v1/health` (verifies Express process + `SELECT 1` DB connectivity).
- **Google Sheets Outbox Alerts:** Alert if `google_sheets_sync_outbox` has rows in `FAILED` status or `PENDING` age > 10 minutes.
- **Flowdesk Sync Alerts:** Alert if the latest `flowdesk_sync_logs` entry is `FAILED` or older than 1 hour.
- **Error Tracking:** Ship structured `pino` JSON logs (redacting auth headers/cookies/passwords) to Sentry/log drain.
