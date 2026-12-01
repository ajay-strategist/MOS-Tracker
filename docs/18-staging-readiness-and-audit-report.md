# 18 — Independent Audit, Security Hardening & Staging Readiness Report

**Date:** 2026-11-30  
**Scope:** Full monorepo (`apps/api`, `apps/web`, Prisma schema/migrations, worker, Docker, CI/CD, and docs)

---

## 1. Security Remediation Summary

1. **`multer` Upgraded (1.x → 2.x):** Replaced deprecated `multer@1.4.5-lts.2` with `multer@^2.0.0` and added extension, MIME, non-empty, and magic-byte validation (`PK\x03\x04` for `.xlsx`, NUL-byte rejection for `.csv`).
2. **Dependency Audit:** Reduced `npm audit` from **19 vulnerabilities (2 critical, 7 high, 10 moderate)** to **11 vulnerabilities (0 critical, 5 high, 6 moderate)** by upgrading `multer`, `zod` (`^4.6.7`), `csv-parse` (`^7.0.3`), and `vitest` (`^5.1.2`).
   - *Remaining documented exceptions:* `next` → `postcss` (build-time CSS processor on local Tailwind CSS only; upgrading to Next 16 is a major framework change); `prisma` → `deepmerge-ts` / `effect` (CLI/dev-only); `exceljs` / `googleapis` → `uuid` (moderate buffer-bounds check not triggered by application code).
3. **Double-Submit CSRF Protection:** Added `mos_csrf` cookie + `X-CSRF-Token` header verification (`requireCsrfForCookies`) for all cookie-authenticated state-changing requests.
4. **Server-Side Session Invalidation:** Added `users.token_version` checked on every authenticated request; incremented on `/auth/logout`, `/auth/change-password`, and Admin `/auth/users/:id/reset-password`.
5. **Admin TOTP MFA:** Added RFC 6238 TOTP MFA (`/auth/mfa/setup`, `/auth/mfa/enable`, `/auth/mfa/verify`) and frontend MFA challenge support.
6. **Concurrency & Error Handling:** Added Prisma `P2002` → `409 Conflict` mapping in `app.ts` and fixed `imports.service.ts` to validate registration-number conflicts before creating `MasterStudent` rows.
7. **Frontend Completeness:** Added Admin `Edit Profile` (with audited phone-change reason), Exam Attempt in-place `Edit`, Admin `Cross-Course Enrollment Approvals`, and Admin `Student Not Found` issue resolution controls.

---

## 2. Staging Deployment Plan (Do Not Execute Without Approval)

1. **GitHub:** Push `main` to private GitHub repository; enable branch protection requiring `MOS Tracker CI` (`api-verify` + `web-verify`) to pass before merge.
2. **Managed PostgreSQL (Staging):** Provision a separate Supabase PostgreSQL (or Neon) staging database; run `npm --workspace=apps/api run prisma:migrate:deploy`.
3. **Backend API & Worker (Staging):** Deploy `apps/api/Dockerfile` (API) and `apps/api/Dockerfile.worker` (Worker) on Render/Railway/ECS with staging environment variables (`COOKIE_SECURE=true`, `CORS_ORIGIN=https://staging.mostracker...`).
4. **Frontend (Staging):** Deploy `apps/web` to Vercel Preview/Staging with `NEXT_PUBLIC_API_BASE_URL` pointing to the staging API.
5. **External Credentials Required for Staging:**
   - Live Flowdesk API base URL & read-only API token (`FLOWDESK_MODE=http`).
   - Google Cloud Service Account email + private key + Central Spreadsheet ID (`GOOGLE_SHEETS_MODE=live`).
