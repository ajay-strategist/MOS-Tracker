# 10 — Security and Permissions

**Status:** Initial Role & Permission Matrix Complete (Phase 0); Auth & Infra Security Pending Phase 1

## 1. Confirmed Roles & Permissions Matrix (Initial Scope)

Initial confirmed roles: **Admin** and **Trainer**.

| Capability | Admin | Trainer | Notes |
|---|---|---|---|
| Access all colleges, courses, parent batches & sub-batches | Yes | Yes | Trainers have access to all batches for attendance & exams |
| Create & manage Parent Training Batches | Yes | No | Restricted to Admin |
| Associate Flowdesk Batches with Parent Batches | Yes | No | Restricted to Admin |
| Import student data (Batch-Wise Import) | Yes | No | Restricted to Admin |
| View student details | Yes | Yes | Read-only for Trainers |
| Edit / correct MasterStudent or Enrollment details | Yes | No | Trainers must never overwrite student/enrollment data |
| Approve cross-course enrollment (same college) | Yes | No | Requires Admin approval + audit log |
| Record Morning & Afternoon attendance | Yes | Yes | No separate submission/approval workflow |
| Correct saved attendance records | Yes | No | Saved attendance is immutable for Trainers; Admin edits audited |
| Enter Final Examination Marks | Yes | Yes | Via Parent Batch or Sub-batch view |
| Update existing Final Examination Marks | Yes | Yes | Updates existing attempt in place; auto-syncs to Google Sheets |
| Select Test / Retest | Yes | Yes | Default: `Test` |
| Change Examination Date | Yes | Yes | Default: Current date |
| Report "Student Not Found" issue | Yes | Yes | Notifies Admin for review |
| Review & resolve "Student Not Found" issues | Yes | No | Admin reviews phone, MasterStudent, and enrollment |
| Trigger manual Google Sheets sync retry | Yes | No | Automatic sync runs independently on all saves/updates |

*(Additional roles such as Student or College Stakeholder are not part of the initial scope and are deferred to Future Scope.)*

## 2. Confirmed Security & Audit Rules

- **Audit Trails Required For:** Phone number changes, duplicate enrollment detections & Admin approvals, Admin attendance corrections, and Student Not Found issue resolutions.
- **Data Protection:** No silent overwrites of `MasterStudent` profiles during imports or marks entry.

## 3. Pending Phase 1 Technical Security Decisions

- Admin/Trainer authentication mechanism (Flowdesk SSO vs. standalone auth + MFA).
- Session/token lifecycle, RBAC enforcement middleware, and Google Sheets service account secret management.
- Encryption at rest/in transit and PII access/export logging.
