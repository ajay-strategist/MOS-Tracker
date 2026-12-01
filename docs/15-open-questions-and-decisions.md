# 15 — Open Questions and Decisions

**Status:** Phase 0 Closed — All Initial Business Requirements & Roles Confirmed

## 1. Confirmed Business Requirements (Phase 0 Complete)

- **Master Student & Identity:** MOS Tracker owns Student Master Data; immutable UUID PK; globally unique phone number as primary business identifier; phone updates preserve UUID/history and maintain an audit log.
- **Multiple Enrollments & Registration Numbers:** Multiple enrollments per Master Student; registration numbers belong to `StudentEnrollment` with `College ID + Registration Number` uniqueness; college-specific re-enrollment policy.
- **Duplicate Enrollment Rules:** Block simultaneous active enrollments in different batches of the same course in the same college; require Admin approval for different courses in the same college; audit all outcomes.
- **Parent Training Batch:** Operational grouping of Flowdesk Batches (Admin-managed) preserving original Flowdesk Batch IDs and student sub-batch enrollments.
- **Attendance:** Morning/Afternoon sessions; Present/Absent/Late; random single-day records allowed; Trainers access and record all batches (read-only once saved); only Admins correct (audited); no approval workflow; student/batch/parent-batch/college reports.
- **Final Examination Marks:** Sub-batch & Parent Batch entry; phone lookup (read-only student details); defaults (today, `KVJ Analytics`, `Test`, Voucher ID); Test & Retest kept as separate attempts; editing updates in place; Student Not Found triggers Admin issue report (no auto-create).
- **Google Sheets Sync:** One Central Google Sheet; strictly one-way (`MOS Tracker → Google Sheets`); automatic sync after DB save via outbox/job mechanism (independent of manual retry permissions); stable record ID prevents duplicates; retries without data loss; manual retry is Admin-only.
- **Mock Test:** Separate DB, unchanged, deferred to **Future Scope**.
- **Roles & Permissions:** Initial roles are **Admin** and **Trainer**, with the complete Phase 0 permission matrix confirmed in [10 — Security and Permissions](10-security-and-permissions.md).

---

## 2. Pending Phase 1 Technical Design Decisions

1. **Student Import File Format & Validation Rules:** Exact CSV/XLSX columns, required vs. optional fields, and error thresholds.
2. **Attendance Session Scheduling & Reporting Calculation Details:** How `Late` is weighted in attendance percentage and optional session metadata.
3. **College-Specific Re-Enrollment Policy Configuration:** How per-college rules (reactivate vs. new enrollment) are modeled and configured.
4. **Final Examination Subject/Exam Structure & Maximum Marks:** Exact subjects/modules, max marks, pass/grading rules.
5. **Examination Naming & Setup Workflow:** How exams are created/named before marks entry.
6. **Duplicate Examination Record Identification:** Exact uniqueness rule to prevent accidental duplicate exam entries while allowing legitimate Retests.
7. **Google Sheets Column Mapping, Auth & Central Sheet Structure:** Exact column order, tab/sheet layout, and Service Account / OAuth setup.
8. **Exact Synchronization Retry & Conflict Handling:** Backoff schedule, max retries, and handling manual edits if someone touches the sheet.
9. **Phone Number Normalization & Verification:** Canonical format (e.g., E.164) and verification workflow for phone changes.
10. **Flowdesk Data Synchronization Strategy:** Live API + cache vs. webhook/scheduled projection.
11. **Detailed Admin/Trainer Authentication & Security:** Flowdesk SSO vs. standalone auth, MFA, session lifecycle, and PII logging.
12. **Deployment, Backup & Monitoring Strategy:** Cloud provider, database engine, CI/CD, and alerting.

---

## 3. Future Scope (Deferred)

- Integration with the existing separate **Mock Test database**.
- Additional user roles/portals (e.g., Students, College Stakeholders) if requested later.
