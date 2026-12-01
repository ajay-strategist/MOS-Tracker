# 04 — Product Requirements

**Status:** Phase 0 Complete (Confirmed Business Requirements)

## 1. Confirmed Business Requirements

### A. Master Student Management
1. MOS Tracker owns all Student Master Data; students are created/imported directly into MOS Tracker (Admin-only import).
2. Every student has an **immutable internal UUID** (database primary key).
3. **Phone number** is the **primary business identifier** used in normal workflows and imports (never the database primary key) and must be **globally unique** across `MasterStudent` records.
4. Changing a student's phone number updates the existing `MasterStudent` profile without changing the UUID, preserves all existing enrollments, attendance, marks, and historical records, and maintains an **audit history** of phone number changes.
5. Never create a new `MasterStudent` merely because a phone number changes or because the student attends another college/course/batch.

### B. Multiple Enrollment Model & Registration Numbers
1. A single `MasterStudent` can have multiple independent `StudentEnrollment` records, each linked to Flowdesk College, Course, and Batch.
2. College registration numbers belong to the **`StudentEnrollment`**, not the `MasterStudent` profile, and must never overwrite each other across enrollments.
3. Registration numbers are optional for workflows not requiring college-wise marks submission; when present, uniqueness is **`College ID + Registration Number`** (same number may exist in different colleges; no course-wise or batch-wise uniqueness imposed).
4. Re-enrollment behavior for withdrawn students rejoining a batch is **college-specific** and must not be hardcoded as one universal rule.

### C. Duplicate Enrollment Rules
1. A student **cannot** have multiple simultaneous active enrollments in different batches of the **same course within the same college**.
2. Enrollment in a **different course within the same college** requires **Admin approval**.
3. Duplicate phone numbers across different `MasterStudent` profiles are prohibited.
4. Duplicate detection and approval outcomes must be auditable; historical enrollments must remain available.

### D. Parent Training Batch Management
1. MOS Tracker supports a **Parent Training Batch** grouping layer (e.g., `SIMS 1 MBA 2627` containing `Flowdesk Batch 1` and `Flowdesk Batch 2`).
2. **Admins** can create and manage Parent Training Batches, associate one or more existing Flowdesk Batches (preserving each original Flowdesk Batch ID), and import students separately into each sub-batch.
3. Both Admins and Trainers can view/filter all students under the Parent Batch and run Parent Batch-level attendance and examination operations while preserving each student's actual `StudentEnrollment` and sub-batch association. Flowdesk master records are never modified or duplicated.

### E. Attendance Management
1. Session-based with **Morning** and **Afternoon** sessions; a single session may be recorded independently.
2. Supports **Present**, **Absent**, and **Late** statuses, as well as occasional/random single-day attendance records (do not assume every calendar day has attendance).
3. **Trainers** have access to all batches and can record attendance for all batches, but **cannot edit saved attendance**.
4. **Only Admins** can correct saved attendance, with a mandatory **audit trail**.
5. No separate attendance submission/approval workflow is required.
6. Supports student-wise, batch-wise, parent-batch-wise, and college-wise reports showing total recorded sessions, present count, absent count, late count, and attendance percentage.

### F. Final Examination Management
1. Managed within MOS Tracker via sub-batch marks-entry sheets or from the Parent Batch view.
2. Lookup by phone number populates student name and enrollment info for students belonging to the selected Parent Batch/enrollment; student details cannot be manually overwritten during marks entry; every mark record preserves Student UUID, Enrollment ID, Parent Batch, and Sub-batch references.
3. **Defaults:** Exam Date = current date (editable); Proctor = `KVJ Analytics` (default); Test/Retest = `Test` (selectable dropdown); Voucher ID supported.
4. **Test & Retest:** Separate examination attempts—both preserved; creating a Retest never overwrites Test; editing an existing record updates it without creating a new attempt; latest mark is shown as current/latest while full attempt history remains available.
5. **Student Not Found:** If a phone number is not found in the selected Parent Batch, display a clear message, block saving, and provide an **Issue Report** option that notifies Admin for later review/correction without auto-creating a duplicate student.
6. **Permissions:** Both **Admins** and **Trainers** can enter and update marks, select Test/Retest, and change exam dates. Trainers cannot edit `MasterStudent` or `StudentEnrollment` details; Admins review and correct student information.

### G. Google Sheets One-Way Synchronization
1. **One Central Google Sheet** for all colleges, courses, parent batches, and sub-batches.
2. **MOS Tracker database is the primary source of truth**; sync is strictly **one-way (`MOS Tracker → Google Sheets`)**.
3. Successful DB saves or updates automatically trigger synchronization (independent of manual retry permissions); Trainer updates update the corresponding sheet row; Retest rows are stored separately from Test rows; duplicate rows are prevented via a stable record identifier.
4. Failed sync must never lose saved marks; **manual synchronization retries are restricted to Admins**.

## 2. Confirmed Initial User Roles

- **Admin** — Full operational, configuration, import, Parent Batch, attendance correction, student master correction, and manual sync retry control across all colleges, courses, parent batches, and sub-batches.
- **Trainer** — Access to all batches for viewing student details, recording Morning/Afternoon attendance, entering/updating Final Examination Marks (including Test/Retest and Exam Date), and reporting Student Not Found issues.

*(See [10 — Security and Permissions](10-security-and-permissions.md) for the complete permission matrix.)*

## 3. Future Scope (Explicitly Deferred)

- **Mock Test Integration:** Existing Mock Test database remains separate and unchanged; integration is deferred to a future phase.
- **Additional Portals / Roles:** Any student-facing or external college-facing portal beyond Admin and Trainer.
