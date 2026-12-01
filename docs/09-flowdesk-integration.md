# 09 — Flowdesk Integration

**Status:** Boundaries Confirmed; Technical Sync Strategy Pending

## 1. Confirmed Ownership Boundaries

| Domain / Entity | System of Record | MOS Tracker Role |
|-----------------|------------------|------------------|
| **Colleges, Courses, Batches** | **Flowdesk** | Read-only consumer (reference by Flowdesk ID; never duplicate or modify) |
| **Employee Attendance** | **Flowdesk** | Out of scope |
| **Parent Training Batches** | **MOS Tracker** | Grouping layer referencing one or more Flowdesk Batch IDs |
| **Master Students & Enrollments** | **MOS Tracker** | System of Record |
| **Student Attendance & Final Exams** | **MOS Tracker** | System of Record |
| **Existing Mock Test Data** | **Existing Mock Test DB (Separate)** | Separate and untouched (Future Scope) |

## 2. Integration Requirements

- Consume Colleges, Courses, and Batches from Flowdesk reliably so Parent Training Batches, batch-wise imports, and enrollment validations always reference valid Flowdesk IDs.
- Preserve original Flowdesk Batch IDs inside Parent Training Batch mappings and student enrollments.
- Remain resilient to brief Flowdesk unavailability (e.g., via bounded read-only cache or scheduled/webhook projection).

## 3. Pending Technical Decisions

- Flowdesk API/webhook capabilities and authentication mechanism (OAuth2 client credentials, service JWT, mTLS).
- Cache invalidation / reconciliation cadence when Flowdesk batches or courses are updated.
- Whether Admin/Trainer login integrates with Flowdesk SSO or uses standalone MOS Tracker credentials.
