# MOS Tracker

**Status:** Phase 0 Closed — Ready for Phase 1: Detailed Technical Architecture & Implementation Planning  
**Category:** Student Performance & Assessment Platform  
**Ecosystem:** Integrated with Flowdesk (Master Data: Colleges, Courses, Batches) & Central Google Sheets (One-Way Sync)

## Phase 0 Closure Status

- **Initial Product Discovery:** COMPLETE
- **Business Requirements Consolidation:** COMPLETE
- **Product Design Foundation:** COMPLETE
- **Initial Role and Permission Definition:** COMPLETE
- **Next Phase:** Detailed Technical Architecture & Implementation Planning

## Documentation Index

| # | Document | Status | Description |
|---|----------|--------|-------------|
| 01 | [Project Overview](docs/01-project-overview.md) | Phase 0 Complete | Project summary, confirmed boundaries, and phase status |
| 02 | [Product Vision](docs/02-product-vision.md) | Phase 0 Complete | Product vision, target outcomes, and future vision |
| 03 | [Brand Identity](docs/03-brand-identity.md) | Phase 0 Complete | Finalized naming, descriptor, color palette, and brand principles |
| 04 | [Product Requirements](docs/04-product-requirements.md) | Phase 0 Complete | Confirmed business requirements, scope, and Admin/Trainer roles |
| 05 | [Feature Specifications](docs/05-feature-specifications.md) | Phase 0 Complete | Consolidated functional specs for all core modules |
| 06 | [System Architecture](docs/06-system-architecture.md) | Proposed (Phase 1) | High-level components, boundaries, and one-way sync topology |
| 07 | [Backend Architecture](docs/07-backend-architecture.md) | Pending Phase 1 | API, outbox/job worker, validation, and runtime decisions |
| 08 | [Database Architecture](docs/08-database-architecture.md) | Logical Model Complete | Confirmed data rules, conceptual model, and Phase 1 constraints |
| 09 | [Flowdesk Integration](docs/09-flowdesk-integration.md) | Boundaries Confirmed | Master data consumption, Parent Batch mapping, and sync options |
| 10 | [Security and Permissions](docs/10-security-and-permissions.md) | Roles Complete | Confirmed Admin/Trainer matrix and Phase 1 auth decisions |
| 11 | [UI/UX Design System](docs/11-ui-ux-design-system.md) | Phase 0 Complete | Design tokens, typography, component rules, and screen specs |
| 12 | [Testing Strategy](docs/12-testing-strategy.md) | Proposed (Phase 1) | Verification strategy for domain rules, RBAC, and outbox sync |
| 13 | [Deployment and Operations](docs/13-deployment-and-operations.md) | Pending Phase 1 | Hosting, CI/CD, backups, and outbox/sync monitoring |
| 14 | [Architecture Decision Records](docs/14-architecture-decision-records/README.md) | Active | Immutable log of accepted architectural and business decisions |
| 15 | [Open Questions and Decisions](docs/15-open-questions-and-decisions.md) | Active (Phase 1 List) | Confirmed requirements vs. pending Phase 1 technical decisions |
| 16 | [Project Roadmap](docs/16-project-roadmap.md) | Phase 0 Closed | Phase 0 closure and structured 10-part Phase 1 work plan |

## Working Rules

1. **Phase-gated execution:** Phase 0 is closed; no production SQL, migrations, or application code will be generated until Phase 1 technical planning is completed and approved.
2. **Source-of-truth discipline:** Flowdesk owns Colleges, Courses, and Batches; MOS Tracker owns Student Master Data, Enrollments, Parent Training Batches, Attendance, and Final Examination Marks; Google Sheets is a one-way downstream target.
3. **Mock Test isolation:** Existing Mock Test data remains in its current separate database and is deferred to future scope.
