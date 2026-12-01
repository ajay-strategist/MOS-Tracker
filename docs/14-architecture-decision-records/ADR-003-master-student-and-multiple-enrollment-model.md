# ADR-003: Master Student, Multiple Enrollment, College Reg Number & Duplicate Rules

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

An individual student may attend multiple programs across colleges, courses, or batches over time or concurrently. Clear rules were needed for enrollment multiplicity, College Registration Number scoping, duplicate enrollment prevention, and re-enrollment policies.

## Decision

1. **Multiple Enrollments per Master Student:** One `MasterStudent` UUID may link to multiple independent `StudentEnrollment` records, each referencing Flowdesk `college_id`, `course_id`, and `batch_id`.
2. **College Registration Number Scope & Uniqueness:**
   - Stored on `StudentEnrollment` (optional unless required for college-wise batch marks submission); never replaces phone number or UUID for normal identification and never overwrites across enrollments.
   - Unique within a college: **`(flowdesk_college_id, college_registration_number)`**. Same number may exist in different colleges; no course-wise or batch-wise uniqueness is imposed.
3. **Duplicate Enrollment Rules:**
   - A student **cannot** have multiple simultaneous active enrollments in different batches of the **same course within the same college**.
   - Enrollment in a **different course within the same college** requires **Admin approval**.
   - Duplicate detection and approval outcomes must be auditable; historical enrollments must remain available.
4. **College-Specific Re-Enrollment Policy:** Whether a withdrawn student rejoining a batch reactivates an existing enrollment or creates a new enrollment depends on the respective college's policy (no universal rule hardcoded).

## Consequences

- Database schema must support nullable `(flowdesk_college_id, college_registration_number)` uniqueness and an auditable Admin approval workflow for same-college cross-course enrollments.
- Re-enrollment rules must be configurable per college once policy details are gathered in technical planning.
