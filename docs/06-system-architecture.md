# 06 — System Architecture (FINALIZED — Phase 1.1)

**Status:** Finalized for Implementation (Phase 1.1)  
**Supersedes:** [06a — Phase 1.1 System Architecture Blueprint (Proposal)](06a-system-architecture-proposal.md)

## 1. Finalized Technology Stack & Hosting Architecture

| Layer | Selected Technology | Hosting / Platform | Justification |
|---|---|---|---|
| **Source Control & CI/CD** | Git + GitHub + GitHub Actions | GitHub | PR checks, lint, typecheck, unit/integration tests, build verification |
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind CSS | **Vercel** | Native Next.js hosting, preview deployments per PR, edge TLS |
| **Backend API** | Node.js (v24 LTS), TypeScript, **Express / Modular Service Architecture** (or NestJS) | **Dedicated Container Host** (Render / Railway / Fly.io / AWS ECS) | Avoids Vercel serverless timeout/cold-start limits for imports & RBAC API |
| **Background Worker** | Node.js TypeScript Worker (Transactional Outbox + Import + Flowdesk Sync) | **Dedicated Worker Service** (Docker container on Render / Railway / ECS) | Long-running, reliable polling with `FOR UPDATE SKIP LOCKED`; not constrained by serverless timeouts |
| **Database** | **Managed PostgreSQL 16+** (Recommended: **Supabase PostgreSQL** or **Neon**; evaluated below) | Managed Cloud (Separate MOS Tracker DB) | ACID transactions, native `UUID`, partial unique indexes, `SKIP LOCKED`, PITR |
| **File Storage** | S3-Compatible Object Storage (Cloudflare R2 / AWS S3 / Supabase Storage) | Cloud Object Store | Stores uploaded CSV/XLSX import files and generated exception reports |
| **Monitoring & Logs** | Structured JSON logs (`pino`) + Sentry + Uptime/Queue metrics | Sentry + Host/Log Drain | Error tracking, outbox lag alerts, audit visibility |

### Managed PostgreSQL Provider Evaluation

| Criteria | Supabase PostgreSQL *(Recommended)* | Neon Serverless Postgres | AWS RDS PostgreSQL |
|---|---|---|---|
| **Reliability & Regional Availability** | High (AWS-backed, multi-region) | High (AWS-backed) | Highest (Multi-AZ) |
| **Backups & PITR** | Daily automated + PITR on Pro | Branching + PITR (history window) | Automated + 35-day PITR |
| **Connection Pooling** | Built-in Supavisor (transaction/session) | Built-in PgBouncer | Separate RDS Proxy required |
| **Operational Complexity & Cost** | Low complexity, predictable Pro tier | Low complexity, scales to zero (cold starts on free/low) | Higher ops overhead & cost |
| **Decision** | **Selected Primary Recommendation** (with RDS for strict enterprise VPC needs) | Viable alternative | Enterprise fallback |

## 2. Authentication Decision: Standalone MOS Tracker Auth vs. Flowdesk SSO

- **Investigation:** Flowdesk is an external system not present in this workspace; its internal OIDC/SSO endpoints are unverified. Sharing a frontend cookie/session across applications does **not** provide secure backend authorization.
- **Decision (Recorded in ADR-008):** Implement **Standalone MOS Tracker Authentication** (email + Argon2id/bcrypt hashed password + HTTP-only secure JWT/session cookies + server-side RBAC middleware) as the authoritative Phase 1 mechanism, behind an `AuthProvider` interface that can optionally link Flowdesk OIDC later once Flowdesk SSO capabilities are verified.

## 3. Approved System Boundaries (Preserved from Phase 0)

- **Flowdesk:** Source of truth for Colleges, Courses, and Batches (consumed read-only into local `flowdesk_*` reference cache tables).
- **Existing Mock Test DB:** Separate and untouched (Future Scope).
- **Central Google Sheet:** Strictly one-way sync (`MOS Tracker → Central Google Sheet`) via transactional outbox + worker using Service Account credentials.
