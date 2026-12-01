# ADR-005: Attendance Session Model and Role Permissions

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

Student attendance is owned by MOS Tracker (separate from Flowdesk Employee Attendance) and requires clear session granularity, role boundaries, and auditability.

## Decision

1. **Session-Based Model:** Attendance is recorded per **Morning** and **Afternoon** session independently, supporting **Present**, **Absent**, and **Late** statuses as well as occasional/random single-day records (no assumption that every calendar day has attendance).
2. **Role Permissions & Immutability:**
   - Trainers have access to all batches and can record attendance for all batches without a separate submission/approval workflow.
   - Once saved, attendance **cannot** be edited by Trainers.
   - **Only Admins** can correct saved attendance, and all corrections must be recorded in an audit trail.
3. **Reporting:** Support student-wise, batch-wise, parent-batch-wise, and college-wise reports displaying total recorded sessions, present count, absent count, late count, and attendance percentage.

## Consequences

- UI and API must enforce write-once semantics for Trainers on saved attendance sessions and route all post-save corrections through an audited Admin-only endpoint.
- Exact attendance percentage weighting for `Late` will be finalized during technical planning.
