# ADR-001: Data Ownership and System Boundaries

- **Status:** Accepted
- **Date:** 2026-11-30
- **Deciders:** Project Stakeholders

## Context

MOS Tracker is a new Student Performance Tracking & Assessment Management Platform operating alongside Flowdesk and an existing Mock Test system. Clear system-of-record boundaries are required to prevent data duplication, conflicting edits, and premature coupling.

## Decision

1. **MOS Tracker owns Student Master Data:** All student profiles, contact details, phone numbers, identification info, college/course/batch associations, enrollments, status, and history are created, uploaded, and maintained directly inside MOS Tracker.
2. **Flowdesk owns Master Data for Colleges, Courses, and Batches:** MOS Tracker consumes these entities from Flowdesk via integration and must not duplicate or independently redefine them. Flowdesk Employee Attendance remains out of scope.
3. **Existing Mock Test Data remains separate:** The existing Mock Test database remains separate and unchanged for now. No data migration, schema redesign, or new Mock Test engine is assumed at this stage; future integration will be discussed independently.
4. **MOS Tracker owns Final Examination Marks:** MOS Tracker will manage Final Examination Marks via structured bulk imports and controlled updates (exact schema and import format remain pending requirements).

## Consequences

- MOS Tracker requires full CRUD, bulk upload, validation, and lifecycle history capabilities for student profiles and enrollments.
- MOS Tracker must reference Flowdesk Colleges, Courses, and Batches by stable external IDs.
- Analytics combining Mock Test data with Attendance and Final Examination Marks will be designed after the future Mock Test integration contract is defined.
