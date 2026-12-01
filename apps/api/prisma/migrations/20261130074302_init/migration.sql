-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'TRAINER');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'WITHDRAWN', 'PENDING_APPROVAL');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AttendanceSessionType" AS ENUM ('MORNING', 'AFTERNOON');

-- CreateEnum
CREATE TYPE "AttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'LATE');

-- CreateEnum
CREATE TYPE "ExamAttemptType" AS ENUM ('TEST', 'RETEST');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'SYNCED', 'FAILED');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('OPEN', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "ImportJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'COMPLETED_WITH_EXCEPTIONS', 'FAILED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role" "UserRole" NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flowdesk_colleges" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flowdesk_colleges_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flowdesk_courses" (
    "id" TEXT NOT NULL,
    "college_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "code" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flowdesk_courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flowdesk_batches" (
    "id" TEXT NOT NULL,
    "college_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "academic_term" TEXT,
    "synced_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "flowdesk_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "flowdesk_sync_logs" (
    "id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "records_synced" INTEGER NOT NULL DEFAULT 0,
    "error_message" TEXT,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "flowdesk_sync_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_students" (
    "id" UUID NOT NULL,
    "phone_normalized" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "master_students_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "master_student_phone_history" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "old_phone" TEXT NOT NULL,
    "new_phone" TEXT NOT NULL,
    "changed_by" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "master_student_phone_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_enrollments" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "flowdesk_college_id" TEXT NOT NULL,
    "flowdesk_course_id" TEXT NOT NULL,
    "flowdesk_batch_id" TEXT NOT NULL,
    "college_registration_number" TEXT,
    "enrollment_date" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_status_history" (
    "id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "previous_status" "EnrollmentStatus",
    "new_status" "EnrollmentStatus" NOT NULL,
    "changed_by" UUID NOT NULL,
    "reason" TEXT,
    "changed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_approval_requests" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "flowdesk_college_id" TEXT NOT NULL,
    "flowdesk_course_id" TEXT NOT NULL,
    "flowdesk_batch_id" TEXT NOT NULL,
    "college_registration_number" TEXT,
    "reason" TEXT NOT NULL,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "requested_by" UUID NOT NULL,
    "reviewed_by" UUID,
    "review_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),

    CONSTRAINT "enrollment_approval_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_training_batches" (
    "id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "parent_training_batches_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_batch_mappings" (
    "id" UUID NOT NULL,
    "parent_batch_id" UUID NOT NULL,
    "flowdesk_batch_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "parent_batch_mappings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_sessions" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "parent_batch_id" UUID,
    "flowdesk_batch_id" TEXT NOT NULL,
    "attendance_date" DATE NOT NULL,
    "session_type" "AttendanceSessionType" NOT NULL,
    "status" "AttendanceStatus" NOT NULL,
    "recorded_by" UUID NOT NULL,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attendance_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attendance_audit_logs" (
    "id" UUID NOT NULL,
    "attendance_id" UUID NOT NULL,
    "old_status" "AttendanceStatus" NOT NULL,
    "new_status" "AttendanceStatus" NOT NULL,
    "corrected_by" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "corrected_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attendance_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "final_exam_attempts" (
    "id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "enrollment_id" UUID NOT NULL,
    "parent_batch_id" UUID,
    "flowdesk_batch_id" TEXT NOT NULL,
    "exam_name" TEXT,
    "subject_name" TEXT,
    "exam_date" DATE NOT NULL,
    "proctor" TEXT NOT NULL DEFAULT 'KVJ Analytics',
    "attempt_type" "ExamAttemptType" NOT NULL DEFAULT 'TEST',
    "voucher_id" TEXT,
    "marks_obtained" DECIMAL(8,2) NOT NULL,
    "max_marks" DECIMAL(8,2),
    "remarks" TEXT,
    "created_by" UUID NOT NULL,
    "updated_by" UUID,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "final_exam_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "google_sheets_sync_outbox" (
    "id" UUID NOT NULL,
    "exam_attempt_id" UUID NOT NULL,
    "stable_record_id" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "next_retry_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "synced_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "google_sheets_sync_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_not_found_issues" (
    "id" UUID NOT NULL,
    "parent_batch_id" UUID,
    "flowdesk_batch_id" TEXT,
    "reported_phone" TEXT NOT NULL,
    "reported_by" UUID NOT NULL,
    "notes" TEXT,
    "status" "IssueStatus" NOT NULL DEFAULT 'OPEN',
    "resolved_by" UUID,
    "resolution_notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "student_not_found_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batch_import_jobs" (
    "id" UUID NOT NULL,
    "flowdesk_batch_id" TEXT NOT NULL,
    "file_name" TEXT NOT NULL,
    "file_checksum" TEXT NOT NULL,
    "status" "ImportJobStatus" NOT NULL DEFAULT 'PENDING',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "created_students" INTEGER NOT NULL DEFAULT 0,
    "reused_students" INTEGER NOT NULL DEFAULT 0,
    "created_enrollments" INTEGER NOT NULL DEFAULT 0,
    "failed_rows" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),

    CONSTRAINT "batch_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "batch_import_items" (
    "id" UUID NOT NULL,
    "import_job_id" UUID NOT NULL,
    "row_number" INTEGER NOT NULL,
    "raw_phone" TEXT NOT NULL,
    "normalized_phone" TEXT,
    "raw_name" TEXT NOT NULL,
    "resolution_status" TEXT NOT NULL,
    "matched_student_id" UUID,
    "enrollment_id" UUID,
    "message" TEXT,

    CONSTRAINT "batch_import_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "flowdesk_courses_college_id_idx" ON "flowdesk_courses"("college_id");

-- CreateIndex
CREATE INDEX "flowdesk_batches_college_id_idx" ON "flowdesk_batches"("college_id");

-- CreateIndex
CREATE INDEX "flowdesk_batches_course_id_idx" ON "flowdesk_batches"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "master_students_phone_normalized_key" ON "master_students"("phone_normalized");

-- CreateIndex
CREATE INDEX "master_student_phone_history_student_id_idx" ON "master_student_phone_history"("student_id");

-- CreateIndex
CREATE INDEX "student_enrollments_student_id_idx" ON "student_enrollments"("student_id");

-- CreateIndex
CREATE INDEX "student_enrollments_flowdesk_batch_id_idx" ON "student_enrollments"("flowdesk_batch_id");

-- CreateIndex
CREATE INDEX "student_enrollments_flowdesk_college_id_flowdesk_course_id_idx" ON "student_enrollments"("flowdesk_college_id", "flowdesk_course_id");

-- CreateIndex
CREATE INDEX "enrollment_status_history_enrollment_id_idx" ON "enrollment_status_history"("enrollment_id");

-- CreateIndex
CREATE INDEX "enrollment_approval_requests_status_idx" ON "enrollment_approval_requests"("status");

-- CreateIndex
CREATE INDEX "enrollment_approval_requests_student_id_idx" ON "enrollment_approval_requests"("student_id");

-- CreateIndex
CREATE UNIQUE INDEX "parent_training_batches_name_key" ON "parent_training_batches"("name");

-- CreateIndex
CREATE UNIQUE INDEX "parent_batch_mappings_flowdesk_batch_id_key" ON "parent_batch_mappings"("flowdesk_batch_id");

-- CreateIndex
CREATE INDEX "parent_batch_mappings_parent_batch_id_idx" ON "parent_batch_mappings"("parent_batch_id");

-- CreateIndex
CREATE INDEX "attendance_sessions_flowdesk_batch_id_attendance_date_idx" ON "attendance_sessions"("flowdesk_batch_id", "attendance_date");

-- CreateIndex
CREATE INDEX "attendance_sessions_parent_batch_id_attendance_date_idx" ON "attendance_sessions"("parent_batch_id", "attendance_date");

-- CreateIndex
CREATE UNIQUE INDEX "attendance_sessions_enrollment_id_attendance_date_session_t_key" ON "attendance_sessions"("enrollment_id", "attendance_date", "session_type");

-- CreateIndex
CREATE INDEX "attendance_audit_logs_attendance_id_idx" ON "attendance_audit_logs"("attendance_id");

-- CreateIndex
CREATE INDEX "final_exam_attempts_student_id_created_at_idx" ON "final_exam_attempts"("student_id", "created_at");

-- CreateIndex
CREATE INDEX "final_exam_attempts_enrollment_id_idx" ON "final_exam_attempts"("enrollment_id");

-- CreateIndex
CREATE INDEX "final_exam_attempts_parent_batch_id_idx" ON "final_exam_attempts"("parent_batch_id");

-- CreateIndex
CREATE INDEX "final_exam_attempts_flowdesk_batch_id_idx" ON "final_exam_attempts"("flowdesk_batch_id");

-- CreateIndex
CREATE UNIQUE INDEX "google_sheets_sync_outbox_exam_attempt_id_key" ON "google_sheets_sync_outbox"("exam_attempt_id");

-- CreateIndex
CREATE UNIQUE INDEX "google_sheets_sync_outbox_stable_record_id_key" ON "google_sheets_sync_outbox"("stable_record_id");

-- CreateIndex
CREATE INDEX "google_sheets_sync_outbox_status_next_retry_at_idx" ON "google_sheets_sync_outbox"("status", "next_retry_at");

-- CreateIndex
CREATE INDEX "student_not_found_issues_status_idx" ON "student_not_found_issues"("status");

-- CreateIndex
CREATE UNIQUE INDEX "batch_import_jobs_file_checksum_key" ON "batch_import_jobs"("file_checksum");

-- CreateIndex
CREATE INDEX "batch_import_jobs_flowdesk_batch_id_idx" ON "batch_import_jobs"("flowdesk_batch_id");

-- CreateIndex
CREATE INDEX "batch_import_items_import_job_id_idx" ON "batch_import_items"("import_job_id");

-- AddForeignKey
ALTER TABLE "flowdesk_courses" ADD CONSTRAINT "flowdesk_courses_college_id_fkey" FOREIGN KEY ("college_id") REFERENCES "flowdesk_colleges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flowdesk_batches" ADD CONSTRAINT "flowdesk_batches_college_id_fkey" FOREIGN KEY ("college_id") REFERENCES "flowdesk_colleges"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "flowdesk_batches" ADD CONSTRAINT "flowdesk_batches_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "flowdesk_courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "master_student_phone_history" ADD CONSTRAINT "master_student_phone_history_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "master_students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_enrollments" ADD CONSTRAINT "student_enrollments_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "master_students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_status_history" ADD CONSTRAINT "enrollment_status_history_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "student_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_batch_mappings" ADD CONSTRAINT "parent_batch_mappings_parent_batch_id_fkey" FOREIGN KEY ("parent_batch_id") REFERENCES "parent_training_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_batch_mappings" ADD CONSTRAINT "parent_batch_mappings_flowdesk_batch_id_fkey" FOREIGN KEY ("flowdesk_batch_id") REFERENCES "flowdesk_batches"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "master_students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_sessions" ADD CONSTRAINT "attendance_sessions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "student_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attendance_audit_logs" ADD CONSTRAINT "attendance_audit_logs_attendance_id_fkey" FOREIGN KEY ("attendance_id") REFERENCES "attendance_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "final_exam_attempts" ADD CONSTRAINT "final_exam_attempts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "master_students"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "final_exam_attempts" ADD CONSTRAINT "final_exam_attempts_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "student_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "google_sheets_sync_outbox" ADD CONSTRAINT "google_sheets_sync_outbox_exam_attempt_id_fkey" FOREIGN KEY ("exam_attempt_id") REFERENCES "final_exam_attempts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "batch_import_items" ADD CONSTRAINT "batch_import_items_import_job_id_fkey" FOREIGN KEY ("import_job_id") REFERENCES "batch_import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============================================================================
-- Custom PostgreSQL Constraints & Partial Unique Indexes (MOS Tracker Rules)
-- ============================================================================

-- 1. College Registration Number uniqueness scoped to College ID (when present)
CREATE UNIQUE INDEX "uq_enrollment_college_reg_no"
  ON "student_enrollments" ("flowdesk_college_id", "college_registration_number")
  WHERE "college_registration_number" IS NOT NULL;

-- 2. Prevent simultaneous ACTIVE enrollments in different batches of the same course within the same college
CREATE UNIQUE INDEX "uq_enrollment_active_student_college_course"
  ON "student_enrollments" ("student_id", "flowdesk_college_id", "flowdesk_course_id")
  WHERE "status" = 'ACTIVE';

-- 3. Non-negative examination marks check
ALTER TABLE "final_exam_attempts"
  ADD CONSTRAINT "chk_final_exam_marks_non_negative"
  CHECK ("marks_obtained" >= 0 AND ("max_marks" IS NULL OR "marks_obtained" <= "max_marks"));
