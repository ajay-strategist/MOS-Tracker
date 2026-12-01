# 01 — Project Overview

**Status:** Initial Discovery Complete

## 1. Summary

**MOS Tracker** (*Student Performance & Assessment Platform*) is a dedicated application designed to track, manage, and analyze student training progress, session-based attendance, and final examination performance across colleges, courses, and training batches.

## 2. Core Objectives

- Maintain a **single permanent Master Student profile** per individual person (immutable UUID + globally unique phone number) across multiple college, course, and batch enrollments.
- Organize Flowdesk batches operationally using **Parent Training Batches** without duplicating or modifying Flowdesk master data.
- Track **session-based student attendance** (Morning / Afternoon) with strict role boundaries and audit trails.
- Manage **final examination marks** (Test and Retest attempts, defaults, voucher tracking, and Student Not Found issue reporting).
- Synchronize saved final examination records **one-way** to a **Central Google Sheet** reliably without risking data loss.
- Preserve longitudinal **student-level performance history** and prepare for future integration with the existing separate Mock Test database.

## 3. Confirmed Ecosystem & Data Ownership Boundaries

| Domain / Entity | System of Record | Notes |
|-----------------|------------------|-------|
| **Colleges, Courses, Batches** | **Flowdesk** | Master data only; MOS Tracker consumes via integration without duplicating or modifying master records. |
| **Employee Attendance** | **Flowdesk** | Out of scope for MOS Tracker. |
| **Master Student & Enrollments** | **MOS Tracker** | Owned by MOS Tracker; supports multiple enrollments per student and Parent Training Batch grouping. |
| **Student Attendance** | **MOS Tracker** | Session-based (Morning/Afternoon); owned exclusively by MOS Tracker. |
| **Final Examination Marks** | **MOS Tracker** | Owned by MOS Tracker; Test/Retest attempts preserved. |
| **Central Google Sheet** | **Downstream Target (Read/Report)** | One-way sync (`MOS Tracker → Google Sheets`); never writes back to MOS Tracker. |
| **Existing Mock Test Data** | **Existing Mock Test DB (Separate)** | Remains separate and unchanged; integration deferred to **Future Scope**. |

## 4. Phase Status

- **Completed:** Initial Product Discovery & Requirements Consolidation.
- **Next Phase:** Detailed Technical Architecture and Implementation Planning.
- **Strict Gate:** No production SQL, database migrations, or application code is generated in this phase.
