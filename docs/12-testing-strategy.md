# 12 — Testing Strategy

**Status:** Proposed Strategy (To Be Finalized During Technical Planning)

## 1. Test Scope by Layer

- **Unit & Domain Logic Tests:**
  - Phone number normalization, global uniqueness, and phone-change preservation of UUID/history.
  - Duplicate enrollment rules (block same-course/same-college active duplicates; require Admin approval for different-course/same-college).
  - Attendance session rules (Morning/Afternoon independence, Present/Absent/Late counts, percentage calculation, random single-day records).
  - Final Exam Test vs. Retest attempt separation, in-place editing, and latest-mark resolution.
- **Integration & Contract Tests:**
  - Batch-wise import idempotency, transactional rollback on fatal errors, and exception report accuracy.
  - RBAC enforcement (Trainer cannot edit MasterStudent or saved attendance; Admin corrections create audit records).
  - Transactional outbox creation + mocked Central Google Sheet one-way sync (retry, idempotent row updates, no data loss on sync failure).
  - Flowdesk master data consumption contracts (mocked/staging).
- **End-to-End (E2E) Tests:**
  - Core journeys: Batch import → Parent Batch view → Session attendance → Exam entry + Student Not Found issue report → Google Sheets sync status.
