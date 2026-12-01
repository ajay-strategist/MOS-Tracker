# 07 — Backend Architecture (FINALIZED — Phase 1.1–1.3)

**Status:** Finalized for Implementation

## 1. Modular Backend Structure (`apps/api`)

```text
apps/api/src/
  ├── config/          # Env validation (Zod), DB, secrets
  ├── common/          # Auth guards, RBAC middleware, error handler, logger
  ├── modules/
  │   ├── auth/        # Login, logout, /me, password hashing, session/JWT
  │   ├── flowdesk/    # Read-only reference cache & sync service + Admin status
  │   ├── students/    # MasterStudent, phone change + audit, StudentEnrollment, approvals
  │   ├── parent-batches/ # ParentTrainingBatch & Flowdesk batch mappings
  │   ├── imports/     # Batch-wise CSV/XLSX import, validation, idempotency, exceptions
  │   ├── attendance/  # Morning/Afternoon sessions, Admin corrections + audit, reports
  │   ├── exams/       # FinalExamAttempt (Test/Retest), lookup, StudentNotFoundIssue
  │   └── sheets-sync/ # Outbox status, Admin manual retry, Google Sheets client
  └── worker/          # Background worker process (outbox poller + retry processor)
```

## 2. Transactional Outbox & Worker Design

1. When a Trainer or Admin creates or updates a `FinalExamAttempt`, the API commits both the `FinalExamAttempt` row and a `GoogleSheetsSyncOutbox` row (`status = 'PENDING'`) inside **one PostgreSQL transaction**.
2. The background worker (`apps/worker` / worker entrypoint) polls `GoogleSheetsSyncOutbox` using `SELECT ... FOR UPDATE SKIP LOCKED` so concurrent worker instances never double-process a row.
3. On success: marks `status = 'SYNCED'`, records `synced_at`.
4. On failure: increments `retry_count`, computes exponential backoff (`next_retry_at`), records `last_error`, and sets `status = 'FAILED'` after max retries—never losing the saved exam record.
5. **Admin-only manual retry** resets `status = 'PENDING'` and `next_retry_at = NOW()`.
