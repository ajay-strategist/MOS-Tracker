# 06a — Phase 1.1 System Architecture Blueprint (PROPOSAL — Awaiting Approval)

**Status:** PROPOSED — Pending User Review & Approval  
**Phase:** Phase 1.1 — System Architecture Discovery  
**Scope:** Architecture blueprint only. No application code, production SQL, migrations, or deployments.

> [!IMPORTANT]
> This document is a **technical proposal**, not an approved Architecture Decision Record. All technology choices marked as *Proposed* or *Technical Assumption* require explicit user review and approval before proceeding to Phase 1.2 (Detailed Database Architecture).

---

## 1. Confirmed Business Constraints vs. Technical Assumptions

### Confirmed Business Requirements (Locked from Phase 0)
- MOS Tracker is an **independent application**; Flowdesk remains the single source of truth for **Colleges, Courses, and Batches**.
- MOS Tracker owns **Master Students** (UUID PK, globally unique phone number), **Student Enrollments** (multi-enrollment, `(College ID, Registration Number)` uniqueness), **Parent Training Batches**, **Session Attendance** (Morning/Afternoon), and **Final Examination Marks** (`Test`/`Retest`).
- Existing **Mock Test database** remains separate and untouched (Future Scope).
- **Central Google Sheet** receives strictly **one-way synchronization** (`MOS Tracker → Google Sheets`) via a non-atomic, reliable outbox/job mechanism.
- Backend must strictly enforce **Admin** and **Trainer** RBAC permissions across all endpoints.

### Technical Assumptions (To Be Validated With User)
1. **Concurrency & Scale:** Expected active user base is tens of Trainers/Admins and thousands to tens of thousands of students across multiple colleges/batches (not internet-scale millions of concurrent requests).
2. **Import File Sizes:** Batch-wise student imports are CSV/XLSX files (typically 50–2,000 rows per batch).
3. **Google Sheets API Quotas:** Standard Google Sheets API write limits (~60–300 requests/min per project) apply, making batched/throttled async outbox processing essential.
4. **Deployment Preference:** Containerized deployment (Docker) on managed cloud infrastructure (exact provider/region pending user preference).

---

## 2. Viable Architecture Options Evaluated

### Option A: Modular Monolith + Transactional Outbox Worker *(Recommended)*
- **Frontend:** Next.js (React + TypeScript) SPA/SSR web application using Light Theme design tokens.
- **Backend API & Worker:** Single TypeScript/Node.js codebase (NestJS or Fastify modular monolith) running two processes: an **HTTP API Server** and a **Background Worker** (polling/consuming a DB-backed transactional outbox + import jobs).
- **Database:** PostgreSQL (single authoritative relational store).

### Option B: Python Backend (FastAPI) + React SPA + Celery/Redis Worker
- **Frontend:** Vite + React (TypeScript) SPA.
- **Backend API & Worker:** Python FastAPI REST API + Celery workers with Redis broker.
- **Database:** PostgreSQL.

### Option C: Distributed Microservices + Serverless Functions
- **Architecture:** Separate services for Identity, Students/Enrollments, Attendance, Exams, Flowdesk Sync, and Google Sheets Sync, communicating over an event bus (Kafka/SNS+SQS).
- **Database:** Database-per-service.

---

## 3. Technology Comparison Across All 10 Evaluation Areas

| Area | Option A: TypeScript Modular Monolith (Recommended) | Option B: Python FastAPI + Celery | Option C: Microservices |
|---|---|---|---|
| **1. Frontend** | **Next.js (React + TS):** Unified TS types with backend, strong table/dashboard ecosystem, responsive SSR/CSR. | **React SPA (Vite + TS):** Clean UI, but separate language from Python backend (requires OpenAPI codegen for type sharing). | **Next.js / React:** Same UI, higher API gateway complexity. |
| **2. Backend & API** | **NestJS / Fastify (TS):** Strong DI, OpenAPI generation, built-in RBAC guards, shared DTO validation (Zod/class-validator). | **FastAPI (Python):** Fast development, great Pydantic validation & pandas/openpyxl for CSV/XLSX imports; weaker enterprise RBAC structure out of the box. | **Multiple Services:** Over-engineered for current team/scale; distributed transactions & network hops add latency and bugs. |
| **3. Relational DB** | **PostgreSQL:** Partial unique indexes (`WHERE college_registration_number IS NOT NULL`), native `UUID`, `SERIALIZABLE`/row locks, `SKIP LOCKED` for outbox. | **PostgreSQL:** Same strong relational guarantees. | **Multiple DBs:** Breaks cross-module transactional integrity (e.g., Enrollment + Marks + Outbox). |
| **4. Auth & RBAC** | Backend JWT/session middleware + `@Roles('ADMIN')` / `@Roles('TRAINER')` guards; supports Flowdesk OIDC/SSO or standalone auth. | Dependency-injected RBAC guards in FastAPI; supports OIDC/JWT. | Requires centralized API Gateway + token propagation across services. |
| **5. Flowdesk Sync** | Dedicated `FlowdeskModule` with read-only local cache/projection + scheduled reconciliation. | Dedicated service + Celery beat scheduled sync. | Separate sync service + event bus. |
| **6. Student Import** | Streaming CSV/XLSX parser (`exceljs`/`csv-parse`), transactional DB batching, idempotency key, exception report export. | `openpyxl`/`pandas` (very strong for messy Excel), Celery async job. | Complex multi-service saga for student + enrollment creation. |
| **7. Attendance & Exams** | Clean domain modules sharing the same PostgreSQL transaction boundary. | Clean domain routers sharing PostgreSQL. | Cross-service calls needed to validate enrollment during marks entry. |
| **8. Google Sheets Sync** | `GoogleSheetsOutbox` table written in same DB tx as marks; worker upserts via `googleapis` using stable `record_id`. | Outbox table + Celery worker using `gspread`/`google-api-python-client`. | Separate sync service; harder to guarantee transactional outbox without CDC (Debezium). |
| **9. Jobs & Outbox** | PostgreSQL-backed outbox (`FOR UPDATE SKIP LOCKED`) or BullMQ (Redis) backed by DB outbox—zero lost jobs. | PostgreSQL outbox + Celery/Redis. | Kafka/SQS + CDC; high operational overhead. |
| **10. Storage, Logs, Deploy** | S3-compatible object storage (import files/reports), Pino structured JSON logs, OpenTelemetry, Docker containers. | S3-compatible storage, structlog, OpenTelemetry, Docker. | Kubernetes + service mesh + distributed tracing required. |

---

## 4. Recommended Architecture & Justification

**Recommendation:** **Option A — Modular Monolith (TypeScript: Next.js Frontend + NestJS/Fastify Backend + PostgreSQL + DB-Backed Transactional Outbox Worker)** *(with Option B as a strong alternative if your engineering team is primarily Python-skilled).*

### Why Option A Fits MOS Tracker Best
1. **Strict Transactional Integrity:** Student Imports, Duplicate Enrollment checks, Admin Attendance Corrections + Audit Logs, and Final Exam Marks + Outbox creation all require **ACID transactions** in one relational database. A Modular Monolith gives clean module boundaries *without* distributed transaction headaches.
2. **Zero-Loss Google Sheets Sync:** PostgreSQL's `SELECT ... FOR UPDATE SKIP LOCKED` lets the worker reliably process `GoogleSheetsSyncOutbox` rows without even requiring a separate message broker on day one (Redis/BullMQ can be added later if needed).
3. **End-to-End Type Safety:** Sharing TypeScript schemas between the Next.js UI and Node.js API reduces integration bugs for complex forms (Exam entry, Import previews, Audit logs).
4. **Operational Simplicity:** Two deployable units (Web/API + Worker) + Managed PostgreSQL + Object Storage—easy to monitor, back up, and scale vertically or horizontally.

---

## 5. High-Level Architecture & Integration Data-Flow Diagrams

### 5.1 System Component Diagram

```text
┌─────────────────────────────────────────────────────────────────────────┐
│                       Web Client (Next.js / React)                      │
│          Admin Workspace  |  Trainer Attendance & Exam Workspace        │
└───────────────────────────────────┬─────────────────────────────────────┘
                                    │ HTTPS (TLS) + Auth Cookie / Bearer JWT
┌───────────────────────────────────▼─────────────────────────────────────┐
│                   MOS Tracker API (Modular Monolith)                    │
│  ┌──────────────┐  ┌───────────────────┐  ┌──────────────────────────┐  │
│  │ Auth & RBAC  │  │ Master Student &  │  │ Parent Batch &           │  │
│  │ (Admin/Trn)  │  │ Enrollment Module │  │ Flowdesk Read-Only Cache │  │
│  └──────────────┘  └───────────────────┘  └──────────────────────────┘  │
│  ┌──────────────┐  ┌───────────────────┐  ┌──────────────────────────┐  │
│  │ Attendance   │  │ Final Exam Marks  │  │ Batch Import &           │  │
│  │ (+ Audit)    │  │ (+ Issue Reports) │  │ Outbox Producer          │  │
│  └──────────────┘  └───────────────────┘  └──────────────────────────┘  │
└──────┬──────────────────────┬───────────────────────────┬───────────────┘
       │                      │                           │
       ▼                      ▼                           ▼
┌──────────────┐     ┌─────────────────┐         ┌────────────────────────┐
│ Object Store │     │   PostgreSQL    │◄────────┤  Background Worker     │
│ (Import CSV/ │     │  (Authoritative │  Polls  │  - Import Processor    │
│  XLSX Files) │     │   DB + Outbox)  │  Outbox │  - Flowdesk Sync       │
└──────────────┘     └─────────────────┘         │  - Google Sheets Sync  │
                                                 └───────┬────────┬───────┘
                                                         │        │
                                      Read-Only Master   │        │ One-Way Upsert
                                      (Colleges/Courses/ │        │ (Service Account)
                                       Batches)          ▼        ▼
                                                  ┌──────────┐  ┌─────────────────┐
                                                  │ Flowdesk │  │ Central Google  │
                                                  │   API    │  │     Sheet       │
                                                  └──────────┘  └─────────────────┘
```

### 5.2 Data Flow 1 — Flowdesk Master Data Integration
```text
Flowdesk API ──(Scheduled / Webhook Read-Only Sync)──▶ MOS Tracker Flowdesk Cache
  (Colleges, Courses, Batches)                         (Read-only reference tables;
                                                        never edited by MOS Tracker)
```

### 5.3 Data Flow 2 — Batch-Wise Student Import (Admin Only)
```text
Admin uploads CSV/XLSX ──▶ Object Storage + ImportJob (PENDING)
  ──▶ Worker validates rows, normalizes phone, checks MasterStudent by phone:
        ├─ New phone ──▶ Create MasterStudent (UUID) + StudentEnrollment
        ├─ Existing phone + same name ──▶ Reuse UUID + Create StudentEnrollment
        │     ├─ Same college + same course active? ──▶ REJECT (Duplicate rule)
        │     └─ Same college + diff course? ──▶ Queue EnrollmentApprovalRequest (Admin)
        └─ Existing phone + name mismatch ──▶ Flag in Exception Report (No silent overwrite)
  ──▶ Generate Import Summary & Exception Report
```

### 5.4 Data Flow 3 — Session Attendance & Admin Correction
```text
Trainer/Admin selects Parent Batch or Sub-batch + Date + Session (Morning/Afternoon)
  ──▶ Marks Present / Absent / Late ──▶ Saved to AttendanceSession (Locked for Trainers)
  ──▶ If correction needed: Admin edits record ──▶ Updates AttendanceSession + writes AttendanceAuditLog
```

### 5.5 Data Flow 4 — Final Exam Marks + One-Way Google Sheets Sync
```text
Trainer/Admin enters Phone Number in Parent Batch / Sub-batch sheet
  ├─ Found in Parent Batch ──▶ Auto-populate Student & Enrollment (Read-only)
  │     ──▶ Save Test/Retest Marks + ExamDate + Proctor + VoucherID
  │     ──▶ [SINGLE DB TRANSACTION]: Commit FinalExamAttempt + GoogleSheetsSyncOutbox (PENDING)
  │     ──▶ [ASYNC WORKER]: Pick outbox job ──▶ Upsert row in Central Google Sheet by stable_record_id
  │           ├─ Success ──▶ Mark Outbox SYNCED
  │           └─ Failure ──▶ Exponential backoff retry (Marks remain safely saved; Admin can manual retry)
  └─ Not Found in Parent Batch ──▶ Block Save ──▶ Trainer submits StudentNotFoundIssue ──▶ Admin Review Queue
```

---

## 6. Security & Access-Control Overview

1. **Backend-Enforced RBAC:** Every API endpoint enforces role checks (`ADMIN` vs. `TRAINER`) server-side—never trusting client UI hiding alone.
   - *Trainer:* Read-only on MasterStudent/Enrollment; write-once on Attendance; read/write on Final Exam Marks; create-only on StudentNotFoundIssue; **blocked** from Parent Batch management, Student Imports, Attendance corrections, MasterStudent edits, and manual Google Sheets sync retries.
   - *Admin:* Full access across all modules, approvals, corrections, imports, and manual sync retries.
2. **Authentication:** Supports either **Flowdesk SSO (OIDC/OAuth2)** or **standalone email/password + MFA** (to be finalized in Phase 1).
3. **External Secrets & Transport:** TLS 1.2+ everywhere; Flowdesk API credentials and Google Sheets Service Account JSON key stored in cloud secrets manager (never in code/repo).
4. **Immutable Audit Logs:** Append-only audit records for phone number changes, duplicate enrollment approvals, Admin attendance corrections, and Student Not Found resolutions.

---

## 7. Scalability & Operational Considerations

- **Database:** Connection pooling (e.g., PgBouncer), read-optimized indexes for Parent Batch / College reporting, and automated daily backups + Point-in-Time Recovery (PITR).
- **Google Sheets Quota Management:** Worker batches/rate-limits API calls (e.g., `spreadsheets.values.batchUpdate` or throttled queue) to stay well within Google Sheets API limits.
- **Observability:** Structured JSON logging with request correlation IDs, health checks (`/health/live`, `/health/ready`), and alerts on outbox queue lag, failed Google Sheets syncs, and Flowdesk sync staleness.

---

## 8. Risks, Trade-Offs & Unresolved Decisions Requiring Approval

| Risk / Trade-Off | Mitigation |
|---|---|
| **Google Sheets manual edits by staff** | Sheet is strictly one-way; document operational policy that manual sheet edits will be overwritten on next sync (or lock sheet ranges for edit). |
| **Google Sheets API rate limits during bulk exam entry** | Async outbox worker throttles/batches writes and retries with exponential backoff; DB save is never blocked. |
| **Flowdesk temporary downtime** | Read-only local cache of Colleges/Courses/Batches allows attendance and exam entry to continue uninterrupted. |

### Decisions Needed From You to Approve Phase 1.1:
1. **Tech Stack Approval:** Do you approve **Option A (TypeScript: Next.js + NestJS/Fastify + PostgreSQL)**, or does your team prefer **Option B (Python FastAPI + React + PostgreSQL)**?
2. **Authentication:** Should Admin/Trainer login use **Flowdesk SSO** or **standalone MOS Tracker authentication**?
3. **Hosting Preference:** Any preferred cloud provider (e.g., AWS, GCP, Azure, Vercel + Managed Postgres)?
