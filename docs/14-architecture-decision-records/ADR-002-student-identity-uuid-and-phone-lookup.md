# ADR-002: Student Identity — Permanent Internal UUID, Global Phone Uniqueness & Change Audit

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

MOS Tracker uses a student's phone number as the primary business identifier across normal workflows and imports. However, phone numbers can change over time, which makes them unsafe as a database primary key.

## Decision

1. **Permanent Internal UUID:** Every `MasterStudent` record is assigned an immutable internal UUID as its database primary key. All enrollments, attendance, marks, and historical records reference this UUID.
2. **Globally Unique Personal Phone Number:** Each `MasterStudent` has one globally unique normalized personal phone number (never the database primary key). Duplicate phone numbers across different `MasterStudent` profiles are prohibited.
3. **Phone Number Change Handling:** Updating a student's phone number updates the existing `MasterStudent` profile without changing its UUID, preserves all linked enrollments/attendance/marks, and records an entry in a phone-change audit history. A new `MasterStudent` must never be created merely because a phone number changes.

## Consequences

- Batch-wise imports and exam marks lookups deterministically resolve a person via their normalized phone number.
- Technical design must finalize the canonical phone normalization format (e.g., E.164) and verification workflow.
