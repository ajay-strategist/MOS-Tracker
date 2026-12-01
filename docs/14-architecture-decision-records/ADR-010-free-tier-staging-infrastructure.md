# ADR-010: Free-Tier Staging Infrastructure Strategy

- **Status:** Accepted & Approved by User (Prepared Locally — External Provisioning Awaiting Approval)
- **Date:** 2026-11-30
- **Deciders:** Senior Engineering Team

## Context

All currently available hosting and development services are on Free plans. We need a \$0/month staging deployment architecture with zero surprise billing while preserving all data integrity, security, and transactional outbox guarantees.

## Decision

1. **GitHub Free** for source control & CI/CD.
2. **Vercel Hobby** for Next.js frontend staging (non-commercial evaluation only; Pro required for commercial production).
3. **Neon Free** for separate MOS Tracker PostgreSQL (chosen over Supabase Free because Neon auto-wakes from 5-min autosuspend, offers 1 GB vs. 500 MB storage, and includes a 6-hour restore history window vs. 0 on Supabase Free).
4. **Render Free Web Service** for the Express TypeScript API (750 hrs/mo, 15-min sleep, no surprise billing).
5. **Worker Reliability on \$0:** Because Render Free has no free Background Worker, combine immediate in-API async `processOutboxBatch()` dispatch with a scheduled **GitHub Actions Free** cron trigger (`*/15 * * * *`), while retaining `apps/api/Dockerfile.worker` for paid production.

## Consequences

- Staging runs at \$0/month with zero overage risk and full security/RBAC/outbox integrity.
- Cold starts (~60s on Render Free after 15m idle) and 6-hour DB restore history are accepted for staging only and trigger a paid upgrade before production launch.
