# 05 — Feature Specifications

**Status:** Phase 0 Complete (Pending Phase 1 Technical Design)

## 1. Master Student & Multiple Enrollment Management
- **Confirmed:**
  - Create/import `MasterStudent` profiles with immutable internal UUID, full name, globally unique normalized phone number, and approved personal details (**Admin-only**).
  - Controlled phone number and profile corrections on existing `MasterStudent` records (**Admin-only**) with audit history (never creating a new `MasterStudent` or breaking linked enrollments/attendance/marks).
  - Multiple `StudentEnrollment` records per `MasterStudent`, each storing Flowdesk `college_id`, `course_id`, `batch_id`, optional `college_registration_number` (unique per `College ID + Registration Number`), enrollment date, status, and history.
  - Duplicate enrollment enforcement: block simultaneous active enrollments in different batches of the same course within the same college; require **Admin approval** for enrollment in a different course within the same college; audit all duplicate detections and approvals.
  - College-specific re-enrollment handling (policy configuration in Phase 1).

## 2. Batch-Wise Student Import (**Admin-Only**)
- **Confirmed:**
  - Restricted to **Admin**; targets a specific Flowdesk sub-batch.
  - Validate rows, normalize/validate phone numbers, match or create `MasterStudent` by globally unique phone number, create `StudentEnrollment` (with optional college registration number), enforce duplicate enrollment & name-mismatch protection (no silent overwrites), and generate a summary + exception report.
  - Transactional and idempotent on re-import.
- **Phase 1 Technical Design:** Exact import file format (CSV/XLSX columns) and validation rules.

## 3. Parent Training Batch Management (**Admin-Managed; Shared Operational View**)
- **Confirmed:**
  - **Admins** create and manage Parent Training Batches (e.g., `SIMS 1 MBA 2627`) and associate one or more existing Flowdesk Batches while preserving each original Flowdesk Batch ID.
  - Both **Admins** and **Trainers** can view/filter students under the Parent Batch and perform attendance and examination workflows while preserving each student's actual `StudentEnrollment` and sub-batch reference.

## 4. Session-Based Student Attendance
- **Confirmed:**
  - Both **Admins** and **Trainers** have access to all batches and can record **Morning** or **Afternoon** sessions independently (`Present`, `Absent`, `Late`; random single-day records allowed; no approval workflow).
  - Saved attendance is **immutable for Trainers**; **only Admins** can correct saved attendance, with a full audit trail.
  - Reporting by student, sub-batch, Parent Batch, and college: total recorded sessions, present count, absent count, late count, and attendance percentage.
- **Phase 1 Technical Design:** Exact attendance percentage formula (e.g., `Late` weighting) and session scheduling metadata.

## 5. Final Examination Marks Management
- **Confirmed:**
  - Both **Admins** and **Trainers** can enter and update marks from sub-batch sheets or Parent Batch view, select `Test` / `Retest`, and change Exam Date.
  - Phone lookup auto-populates `MasterStudent` name and enrollment info (read-only student fields).
  - Defaults: Exam Date = current date, Proctor = `KVJ Analytics`, Test/Retest = `Test`, Voucher ID supported.
  - `Test` and `Retest` stored as separate attempts; editing updates in place without creating a new attempt; latest mark displayed as current/latest while preserving full history.
  - **Student Not Found Flow:** Clear error message, save blocked, **Issue Report** button notifies **Admin** for review/correction; never auto-creates a duplicate student.
- **Phase 1 Technical Design:** Exact examination subject/module structure, maximum marks, grading rules, exam naming/setup workflow, and duplicate examination record identification.

## 6. Central Google Sheets Synchronization
- **Confirmed:**
  - Automatic one-way sync (`MOS Tracker → Central Google Sheet`) runs independently after every successful DB save/update of exam records (regardless of user role).
  - Separate rows for `Test` and `Retest`; stable record identifier prevents duplicate rows.
  - Failed sync never loses saved marks; **manual sync retry is restricted to Admins**.
- **Phase 1 Technical Design:** Column mapping, Google API auth, and exact retry/conflict rules.

## 7. Mock Test Integration *(Future Scope)*
- Deferred. Existing Mock Test DB remains separate and unmodified.
