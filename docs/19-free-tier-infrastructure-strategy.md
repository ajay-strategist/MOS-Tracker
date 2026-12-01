# 19 — Free-Tier Infrastructure Strategy (Zero-Cost Staging)

**Status:** APPROVED Staging Direction (Prepared Locally — External Provisioning Awaiting Approval)  
**Cost Target:** \$0/month, zero mandatory credit card / zero surprise overage billing.

---

## 1. Recommended All-Free Staging Architecture

| Layer | Provider (Free Plan) | Role in MOS Tracker |
|---|---|---|
| **Source Control & CI/CD** | **GitHub Free** | Private/public repo, GitHub Actions CI (`2,000` free mins/mo on private repos) |
| **Frontend Hosting** | **Vercel Hobby** *(Staging / Non-Commercial Only)* | Next.js 15 App Router UI (`100 GB` Fast Data Transfer, `1M` CDN requests) |
| **Backend API Hosting** | **Render Free Web Service** | Express TypeScript API (`750` free instance hrs/mo; sleeps after 15 min idle) |
| **PostgreSQL Database** | **Neon Free** *(Recommended over Supabase Free)* | Separate MOS Tracker PostgreSQL (`1 GB` storage, `100 CU-hrs/mo`, auto-wake) |
| **Background Worker** | **In-API Immediate Dispatch + GitHub Actions Free Cron** | Immediate async outbox execution on exam save + 15-min scheduled retry/sync trigger |
| **External Sync** | **Google Sheets API v4** | Free within quotas (`300` req/min/project, `60` req/min/user) |

---

## 2. Provider Comparison & Verified Limits

### A. PostgreSQL: Neon Free vs. Supabase Free

| Criteria | Neon Free *(Recommended for Staging)* | Supabase Free |
|---|---|---|
| **Storage Limit** | **1 GB** per project | **500 MB** per project |
| **Compute & RAM** | **100 CU-hours/month** (scales up to 2 CU / 8 GB RAM) | Shared CPU, ~500 MB RAM |
| **Sleep / Pause Behavior** | **Autosuspend after 5 min idle**; wakes **automatically** in ~1–2s on next query | **Hard pause after 7 days inactivity**; requires **manual dashboard unpause** |
| **Backups & PITR** | **6-hour instant-restore / branching history window** (up to 1 GB changes) | **0 automatic backups**, **0 PITR** (manual `pg_dump` only; PITR is \$100/mo on Pro) |
| **Connection Pooling** | Built-in PgBouncer pooler | Built-in Supavisor pooler |
| **PostgreSQL Version** | PostgreSQL 16 / 17 compatible | PostgreSQL 15 / 17 compatible |
| **Paid Upgrade** | Launch/Scale usage-based (~$\$19+$/mo) | Pro **\$25/mo** (+ \$100/mo for PITR) |

### B. Frontend: Vercel Hobby
- **Limits:** `100 GB` Fast Data Transfer, `10 GB` Fast Origin Transfer, `1,000,000` CDN requests, `1,000,000` function invocations, `4` CPU-hours, `360` GB-hours, `300s` max function duration. No overage billing (pauses on limit).
- **Commercial-Use Restriction:** **Strictly personal, non-commercial use only.** Acceptable for internal/staging evaluation; **must upgrade to Vercel Pro (\$20/seat/mo)** before commercial/production operations.

### C. Backend API & Worker: Render Free
- **Web Service Limits:** `750` free instance hours/month; sleeps after **15 minutes** of inactivity (~1 min cold start on next request). Suspends if 750 hrs/mo exceeded (no surprise billing).
- **Worker Restriction:** **Render does NOT offer a free Background Worker instance type** (Background Workers start at **\$7/month**).

### D. Google Sheets API v4
- **Quotas:** **300 read / 300 write requests per minute per project**; **60 read / 60 write requests per minute per user**; no hard daily cap; HTTP `429` requires exponential backoff.

---

## 3. Free-Tier Limitations & Operational Impact

1. **Cold Starts:** Render Free sleeps after 15 min idle (~60s wake-up) and Neon Free autosuspends after 5 min idle (~1–2s wake-up).
2. **No Always-On Worker Container on \$0:** Solved without compromising integrity (see Section 7).
3. **No Long-Term Automated DB Backups on Free:** Neon Free only retains 6 hours of restore history.
4. **Vercel Hobby Non-Commercial Clause:** Blocks production commercial use on Hobby.

---

## 4. Free-Tier Deployment Instructions (Staging Only — Do Not Execute Without Approval)

1. **GitHub:** Push `main` to a GitHub Free repository.
2. **Neon:** Create a Neon Free project (`mos-tracker-staging`), copy the **pooled** `DATABASE_URL` for runtime and **direct** `DIRECT_URL` for Prisma migrations.
3. **Render (API):** Create a Render Free Web Service pointing to `apps/api/Dockerfile`, set environment variables (Section 5), and run `npm --workspace=apps/api run prisma:migrate:deploy` during release/setup.
4. **Vercel (Frontend):** Import `apps/web` (`Root Directory: apps/web`) on Vercel Hobby and set `NEXT_PUBLIC_API_BASE_URL` to the Render API HTTPS URL.

---

## 5. Required Staging Environment Variables

- **Render API:** `NODE_ENV=production`, `PORT=4000`, `CORS_ORIGIN=https://<vercel-staging-url>`, `DATABASE_URL=<neon-url>`, `JWT_SECRET=<32+-char-secret>`, `COOKIE_SECURE=true`, `FLOWDESK_MODE=http` (or `mock`), `FLOWDESK_API_BASE_URL`, `FLOWDESK_API_KEY`, `GOOGLE_SHEETS_MODE=live` (or `mock`), `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SHEETS_TAB_NAME`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`, `OUTBOX_MAX_RETRIES=5`.
- **Vercel Frontend:** `NEXT_PUBLIC_API_BASE_URL=https://<render-api-url>/api/v1`.

---

## 6. Database Migration Strategy

- Never run `prisma migrate dev` or `prisma:seed` against staging or production.
- Always run `npm --workspace=apps/api run prisma:migrate:deploy` from CI or a controlled release step using Neon's direct connection string.

---

## 7. Worker Scheduling & Reliability Strategy (On \$0 Free Tier)

Because Render Free does not include an always-on Background Worker:
1. **Immediate Best-Effort Sync:** On every `POST /exams/attempts` or `PATCH /exams/attempts/:id`, the API commits both `FinalExamAttempt` and `GoogleSheetsSyncOutbox` atomically, then immediately invokes `processOutboxBatch()` asynchronously.
2. **Scheduled Retry & Flowdesk Sync (GitHub Actions Free Cron):** A scheduled GitHub Actions workflow (`cron: '*/15 * * * *'`) calls a secret-protected API endpoint (`X-Worker-Secret`) or wakes the service to drain any `PENDING` retries and run `syncFlowdeskReferenceData()`.
3. **Zero Data Loss:** Marks are always committed to PostgreSQL first; `FOR UPDATE SKIP LOCKED` prevents duplicate processing. When upgrading to paid production, switch seamlessly to `apps/api/Dockerfile.worker` as an always-on container.

---

## 8. Backup & Recovery Limitations

- Neon Free provides a **6-hour** instant-restore window only.
- **Mitigation for Staging:** Run a weekly/daily GitHub Actions `pg_dump` job (encrypted artifact or private storage) for off-site staging snapshots.

---

## 9. Security Considerations (Uncompromised)

- All security controls remain active on Free Tier: `COOKIE_SECURE=true`, double-submit CSRF (`mos_csrf` + `X-CSRF-Token`), `token_version` session invalidation, Admin TOTP MFA, `helmet`, login rate limiting, `multer` 2.x magic-byte validation, and backend RBAC on every route.

---

## 10. Conditions Requiring a Paid Upgrade

Upgrade to paid production tiers (**Vercel Pro \$20/seat/mo + Render Starter Web \$7/mo + Render Worker \$7/mo + Neon Launch/Supabase Pro \$19–25/mo**) when **any** of the following apply:
1. **Commercial / Production Launch** (Vercel Hobby prohibits commercial use).
2. **Zero Cold-Start SLA Required** (Render Free 60s sleep is unacceptable for live classroom trainers).
3. **7-Day+ Automated Backups / PITR Required** (Neon Free only keeps 6-hour history).
4. **Storage > 1 GB or Compute > 100 CU-hours/month**.
5. **High-Frequency Always-On Background Worker Needed** (sub-minute outbox polling).
