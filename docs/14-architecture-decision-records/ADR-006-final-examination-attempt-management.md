# ADR-006: Final Examination Attempt Management

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

Trainers and Admins need to enter and update Final Examination Marks for students across Parent Batches and Sub-batches, while preserving attempt history (`Test` vs. `Retest`) and preventing accidental student profile corruption or duplicate student creation when a lookup fails.

## Decision

1. **Lookup & Read-Only Student Context:** Entering a student's phone number looks up the `MasterStudent` within the selected Parent Batch/enrollment and auto-populates name and enrollment details as read-only fields. Every mark record preserves Student UUID, Enrollment ID, Parent Batch, and Sub-batch references.
2. **Defaults & Fields:** Exam Date defaults to current date (editable); Proctor defaults to `KVJ Analytics`; Test/Retest defaults to `Test` (dropdown); Voucher ID is supported.
3. **Test vs. Retest & Editing:**
   - `Test` and `Retest` are separate examination attempts—both are preserved; creating a Retest never overwrites the original Test.
   - Editing an existing record updates that attempt in place without creating a new attempt.
   - The latest mark is presented as the student's current/latest mark while full attempt history remains available.
4. **Student Not Found Workflow:** If a phone number is not found in the selected Parent Batch, saving is blocked, a clear message is shown, and the Trainer can submit an **Issue Report** notifying an Admin for later review/correction. Duplicate students are never auto-created.

## Consequences

- Requires an Admin Issue Report queue (`StudentNotFoundIssue`) and strict separation between attempt creation (`Test`/`Retest`) and in-place record updates.
- Exact subject/module columns, maximum marks, and exam naming/setup workflow remain pending technical/business design.
