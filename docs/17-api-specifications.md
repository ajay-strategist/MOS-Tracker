# 17 — API Specifications (Phase 1.3)

**Base Path:** `/api/v1`  
**Auth:** HTTP-only JWT cookie (`mos_session`) or `Authorization: Bearer <token>`  
**RBAC:** Server-side enforced (`ADMIN`, `TRAINER`)

## Endpoints Summary

| Module | Endpoint | Roles | Description |
|---|---|---|---|
| **Health** | `GET /health` | Public | Liveness & DB connectivity check |
| **Auth** | `POST /auth/login` | Public | Email/password login, sets HTTP-only cookie |
| | `POST /auth/logout` | Any | Clears session cookie |
| | `GET /auth/me` | Any | Current authenticated user profile & role |
| **Flowdesk** | `GET /flowdesk/colleges` | Admin, Trainer | List cached Flowdesk colleges |
| | `GET /flowdesk/courses` | Admin, Trainer | List cached Flowdesk courses |
| | `GET /flowdesk/batches` | Admin, Trainer | List cached Flowdesk batches |
| | `GET /flowdesk/sync-status` | Admin | View Flowdesk sync history & errors |
| | `POST /flowdesk/sync` | Admin | Trigger read-only Flowdesk reference sync |
| **Parent Batches** | `GET /parent-batches` | Admin, Trainer | List Parent Training Batches + sub-batches |
| | `POST /parent-batches` | **Admin** | Create Parent Training Batch & link Flowdesk batches |
| | `PATCH /parent-batches/:id` | **Admin** | Update Parent Batch or sub-batch mappings |
| | `GET /parent-batches/:id/students` | Admin, Trainer | View/filter students across sub-batches |
| **Students** | `GET /students` | Admin, Trainer | Search students by phone, name, batch, college |
| | `GET /students/lookup?phone=...&parentBatchId=...` | Admin, Trainer | Phone lookup scoped to Parent Batch for exams |
| | `GET /students/:id` | Admin, Trainer | Full MasterStudent profile, enrollments, history |
| | `PATCH /students/:id` | **Admin** | Update MasterStudent profile / phone (audited) |
| | `GET /enrollments/approvals` | **Admin** | List pending same-college cross-course approvals |
| | `POST /enrollments/approvals/:id/resolve` | **Admin** | Approve/reject cross-course enrollment |
| **Imports** | `POST /imports/batches/:flowdeskBatchId` | **Admin** | Upload CSV/XLSX batch student import |
| | `GET /imports/jobs` | **Admin** | List import jobs & summaries |
| | `GET /imports/jobs/:id` | **Admin** | Detailed import summary & exception report |
| **Attendance** | `POST /attendance/sessions` | Admin, Trainer | Record Morning/Afternoon attendance (immutable for Trainer) |
| | `PATCH /attendance/sessions/:id` | **Admin** | Correct saved attendance (mandatory reason + audit log) |
| | `GET /attendance/reports` | Admin, Trainer | Student, batch, parent-batch, college reports |
| **Final Exams** | `GET /exams/attempts` | Admin, Trainer | List exam attempts (latest & historical) |
| | `POST /exams/attempts` | Admin, Trainer | Create Test/Retest mark + enqueue Sheets outbox |
| | `PATCH /exams/attempts/:id` | Admin, Trainer | Update existing mark in place + enqueue Sheets outbox |
| | `POST /exams/not-found-issues` | Admin, Trainer | Submit Student Not Found issue report |
| | `GET /exams/not-found-issues` | **Admin** | List Student Not Found issue reports |
| | `PATCH /exams/not-found-issues/:id` | **Admin** | Resolve/dismiss Student Not Found issue |
| **Google Sheets** | `GET /sheets-sync/outbox` | **Admin** | View outbox sync status (`PENDING`/`SYNCED`/`FAILED`) |
| | `POST /sheets-sync/outbox/:id/retry` | **Admin** | Manual retry for failed/pending sync job |
