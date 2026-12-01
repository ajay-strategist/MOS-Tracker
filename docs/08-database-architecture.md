# 08 — Database Architecture & ERD (FINALIZED — Phase 1.2)

**Status:** Finalized Schema Design (Implemented via Prisma Migrations in `apps/api/prisma`)

## 1. Entity Relationship Diagram (ERD)

```text
users (id, email, password_hash, full_name, role[ADMIN|TRAINER], is_active)

flowdesk_colleges (id [ext], name, code, synced_at)
flowdesk_courses  (id [ext], college_id, name, code, synced_at)
flowdesk_batches  (id [ext], college_id, course_id, name, academic_term, synced_at)
flowdesk_sync_logs (id, status, started_at, completed_at, records_synced, error_message)

master_students (id [UUID PK], phone_normalized [UQ], full_name, email, status)
  └──< master_student_phone_history (id, student_id, old_phone, new_phone, changed_by, reason, changed_at)

student_enrollments (id [UUID PK], student_id, flowdesk_college_id, flowdesk_course_id, flowdesk_batch_id,
                     college_registration_number [UQ per college_id], enrollment_date, status)
  ├──< enrollment_status_history (id, enrollment_id, previous_status, new_status, changed_by, reason, changed_at)
  └──< enrollment_approval_requests (id, student_id, flowdesk_college_id, flowdesk_course_id, flowdesk_batch_id,
                                     status[PENDING|APPROVED|REJECTED], requested_by, reviewed_by, reviewed_at)

parent_training_batches (id [UUID PK], name, description, created_by)
  └──< parent_batch_mappings (id, parent_batch_id, flowdesk_batch_id [UQ])

attendance_sessions (id [UUID PK], student_id, enrollment_id, parent_batch_id, flowdesk_batch_id,
                     attendance_date, session_type[MORNING|AFTERNOON], status[PRESENT|ABSENT|LATE],
                     recorded_by, updated_by)
  └──< attendance_audit_logs (id, attendance_id, old_status, new_status, corrected_by, reason, corrected_at)

final_exam_attempts (id [UUID PK], student_id, enrollment_id, parent_batch_id, flowdesk_batch_id,
                     exam_name, subject_name, exam_date, proctor, attempt_type[TEST|RETEST],
                     voucher_id, marks_obtained, max_marks, remarks, created_by, updated_by)
  └──< google_sheets_sync_outbox (id [UUID PK], exam_attempt_id [UQ], stable_record_id [UQ],
                                  status[PENDING|PROCESSING|SYNCED|FAILED], retry_count,
                                  next_retry_at, last_error, synced_at)

student_not_found_issues (id [UUID PK], parent_batch_id, reported_phone, reported_by, notes,
                          status[OPEN|RESOLVED|DISMISSED], resolved_by, resolution_notes, resolved_at)

batch_import_jobs (id [UUID PK], flowdesk_batch_id, file_name, file_checksum [UQ], status,
                   total_rows, created_students, reused_students, created_enrollments,
                   failed_rows, uploaded_by)
  └──< batch_import_items (id, import_job_id, row_number, raw_phone, normalized_phone, raw_name,
                           resolution_status, matched_student_id, enrollment_id, message)
```

## 2. Critical Constraints Enforced in PostgreSQL

1. `master_students.id` is an immutable `UUID` PK; `phone_normalized` has a global `UNIQUE` constraint.
2. `student_enrollments` has a **partial unique index**: `UNIQUE (flowdesk_college_id, college_registration_number) WHERE college_registration_number IS NOT NULL`.
3. `student_enrollments` prevents simultaneous active enrollments in different batches of the same course within the same college via a **partial unique index**: `UNIQUE (student_id, flowdesk_college_id, flowdesk_course_id) WHERE status = 'ACTIVE'`.
4. `attendance_sessions` has `UNIQUE (enrollment_id, attendance_date, session_type)` so a student cannot have duplicate Morning or Afternoon records on the same day.
5. `google_sheets_sync_outbox.stable_record_id` is `UNIQUE` to guarantee idempotent one-way upserts.

## 3. Unresolved Business Rules Explicitly Preserved (Not Invented)

- **Attendance `Late` Weighting Formula:** `attendance_percentage` is returned as `null` with `lateWeightingStatus: "PENDING_BUSINESS_RULE"` until the business approves how `Late` counts toward attendance percentage. Counts (`total_recorded_sessions`, `present_count`, `absent_count`, `late_count`) are computed accurately.
- **Final Exam Subject/Max Marks Structure:** `exam_name`, `subject_name`, and `max_marks` are nullable/flexible until business finalizes exact exam templates.
