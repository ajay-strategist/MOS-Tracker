# ADR-007: Central One-Way Google Sheets Synchronization (Outbox Pattern)

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

Operations require a single Central Google Sheet reflecting Final Examination records across all colleges, courses, parent batches, and sub-batches, without compromising MOS Tracker's database integrity or coupling DB saves to external Google API availability.

## Decision

1. **Authoritative Source & Direction:** MOS Tracker's database is the primary source of truth. Synchronization is strictly **one-way (`MOS Tracker → Central Google Sheet`)**; Google Sheets must never write changes back into MOS Tracker.
2. **Non-Atomic Decoupled Sync (Outbox Pattern):** Database saves and Google Sheets API calls are **not** combined into a single atomic transaction. Successful DB saves/updates enqueue an outbox job in the same DB transaction, and an async worker synchronizes to Google Sheets.
3. **Row Identity & Retest Separation:**
   - `Test` and `Retest` attempts are stored as separate rows.
   - A stable record identifier prevents duplicate rows and enables in-place row updates when Trainers/Admins edit existing marks.
4. **Resilience:** Failed synchronization never results in loss of saved marks; the system must track sync status and support automatic/manual retries.

## Consequences

- Requires a transactional outbox table/worker, idempotent upsert logic keyed by stable record ID, and operational monitoring/alerting for failed syncs.
- Column mapping, Google API Service Account auth, and retry/conflict policies will be finalized during technical design.
