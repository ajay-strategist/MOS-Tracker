# 16 — Project Roadmap

**Status:** Phase 0 Closed — Ready for Phase 1

## Phase 0 — Product Discovery & Design Foundation *(COMPLETE)*

- **Initial Product Discovery:** COMPLETE
- **Business Requirements Consolidation:** COMPLETE
- **Product Design Foundation:** COMPLETE
- **Initial Role and Permission Definition:** COMPLETE

---

## Phase 1 — Detailed Technical Architecture & Implementation Planning *(NEXT PHASE)*

No application code, production SQL, or migrations will be generated until Phase 1 deliverables are reviewed and approved.

### Structured Phase 1 Work Plan

1. **System Architecture:** Finalize tech stack (backend runtime/framework, frontend framework, job runner) and end-to-end component interactions.
2. **Database Architecture & Entity Relationships:** Finalize engine selection (e.g., PostgreSQL), physical schema design, indexing/constraints (global phone uniqueness, `(college_id, registration_number)`, duplicate enrollment rules), and audit tables.
3. **Flowdesk Integration Design:** Define Flowdesk API/webhook contract, read-only caching/sync cadence, and resilience strategy for Colleges, Courses, and Batches.
4. **Student Import & Validation Architecture:** Define CSV/XLSX import template, phone normalization (E.164), idempotency, name-mismatch review queue, and exception report format.
5. **Attendance Architecture:** Define session data model, immutability enforcement for Trainers, Admin correction audit flow, and attendance percentage calculation rules (including `Late` handling).
6. **Final Examination Architecture:** Define exam naming/setup workflow, subject/module and max-marks structure, Test/Retest attempt rules, duplicate-entry prevention, and Student Not Found issue workflow.
7. **Google Sheets Integration & Transactional Outbox Design:** Define Central Google Sheet tab/column mapping, Service Account auth, transactional outbox schema, async worker retry/backoff policy, and Admin manual retry flow.
8. **Authentication & Authorization:** Finalize Admin/Trainer authentication (Flowdesk SSO vs. standalone), MFA, RBAC middleware, and secret management.
9. **API Specifications:** Produce OpenAPI contracts for all Admin, Trainer, import, attendance, examination, issue-reporting, and sync-status endpoints.
10. **Deployment, Backup, Monitoring & Security:** Define environments, CI/CD, migration strategy, automated backups/PITR, and alerting/observability.

---

## Phase 2 — Core Platform & Flowdesk Integration *(Planned)*
- Auth/RBAC, Flowdesk master data integration, Parent Training Batch management, Master Student, Multiple Enrollment, Batch-Wise Import, and Approval workflows.

## Phase 3 — Attendance, Final Exams & Google Sheets Sync *(Planned)*
- Morning/Afternoon session attendance, Admin audited corrections, attendance reports, Final Exam Marks entry (Test/Retest, Issue Reporting), and outbox-driven Central Google Sheet sync.

## Phase 4 — Hardening, Deployment & Future Scope *(Planned)*
- E2E/security/performance testing, production rollout, and deferred **Future Scope** (Mock Test database integration and any additional portals).
