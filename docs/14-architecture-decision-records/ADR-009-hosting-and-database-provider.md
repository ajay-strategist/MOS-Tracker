# ADR-009: Managed PostgreSQL, Vercel Frontend & Dedicated Container Worker

- **Status:** Accepted (Phase 1.1)
- **Date:** 2026-11-30
- **Deciders:** Senior Engineering Team

## Context

MOS Tracker requires Next.js frontend hosting on Vercel, a TypeScript modular backend, managed PostgreSQL (separate from Flowdesk), and reliable background processing for imports, Flowdesk sync, and Google Sheets outbox retries.

## Decision

1. **Frontend:** Next.js (App Router, TypeScript) hosted on **Vercel**.
2. **Backend API & Worker:** Node.js/TypeScript modular backend + dedicated background worker container hosted on a container platform (Render/Railway/AWS ECS), avoiding serverless execution timeouts.
3. **Database:** Separate **Managed PostgreSQL 16+** (Supabase PostgreSQL recommended primary; Neon/RDS viable alternatives) using Prisma ORM + SQL migrations for partial unique indexes and `FOR UPDATE SKIP LOCKED`.

## Consequences

- Clean separation of frontend (Vercel), stateful API/worker (container), and authoritative database (Managed PostgreSQL).
