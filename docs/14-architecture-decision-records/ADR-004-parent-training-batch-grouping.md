# ADR-004: Parent Training Batch Grouping Layer

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

Operational training delivery frequently combines multiple Flowdesk Batches under a single training cohort (e.g., `SIMS 1 MBA 2627` grouping `Flowdesk Batch 1` and `Flowdesk Batch 2`), while Flowdesk remains the master system for Colleges, Courses, and Batches.

## Decision

1. **Parent Training Batch:** MOS Tracker introduces a `ParentTrainingBatch` grouping entity that associates one or more existing Flowdesk Batches while preserving each original Flowdesk Batch ID.
2. **Operational Scope:** Users can import students separately into each sub-batch, view and filter all students under the Parent Batch, and manage Parent Batch-level attendance, final examinations, and reporting.
3. **Enrollment Preservation:** Every student's actual `StudentEnrollment` and sub-batch association is always preserved; Flowdesk master records are never modified or duplicated.

## Consequences

- Attendance and Final Examination records preserve both the Parent Training Batch context and the student's underlying Sub-batch / `StudentEnrollment` reference.
- Parent Training Batch is strictly an operational convenience layer inside MOS Tracker.
