# 11 — UI/UX Design System

**Status:** Phase 0 Complete (Design Foundation; No Production UI Code)

## 1. Design Identity & Tokens (Light Theme Default)

Aligned with [03 — Brand Identity](03-brand-identity.md) (**MOS Tracker** — *Student Performance & Assessment Platform*):

### Color Tokens
- **Primary (`--color-primary`):** `#183153` (Deep Navy) — top bar/sidebar, primary headers
- **Primary Action (`--color-primary-action`):** `#2878C8` (Blue) — primary CTAs, active tabs, focus rings
- **Accent (`--color-accent`):** `#16A6A0` (Teal) — secondary highlights, progress/completion indicators
- **Background (`--color-bg`):** `#F2F5F9` (Light Grey) — page canvas
- **Surfaces (`--color-surface`):** `#FFFFFF` (White) — cards, data tables, drawers, modals
- **Semantic Status Tokens (WCAG AA compliant):**
  - *Success / Present / Synced:* Deep green text on soft green tint
  - *Warning / Late / Pending Sync:* Amber/ochre text on soft amber tint
  - *Danger / Absent / Sync Failed / Not Found:* Crimson text on soft red tint
  - *Neutral / Historical:* Slate grey on subtle cool grey

### Typography & Spacing Recommendations
- **Font Family:** Clean sans-serif UI font (e.g., `Inter` or system sans stack) with `tabular-nums` enabled for phone numbers, registration numbers, attendance percentages, marks, and dates.
- **Scale:** Clear hierarchy (`24px` page title, `18px` section header, `14px` body/table cells, `12px` captions/badges).
- **Spacing & Radius:** `4px` base grid (`8px`, `12px`, `16px`, `24px`), crisp `1px` light borders, subtle card elevation (`#FFFFFF` on `#F2F5F9`), `6px–8px` border radius.

## 2. Component Guidelines

1. **Data-Dense Tables:** Sticky headers, horizontal scroll on smaller viewports, clear distinction between current vs. historical enrollments, and inline status badges.
2. **Forms & Inputs:** Clear labels, inline validation, phone-number lookup fields with instant feedback, and read-only lock indicators on auto-populated student fields during marks entry.
3. **Dropdowns & Filters:** Searchable selectors for Parent Training Batch, Flowdesk Sub-batch, College, Course, and `Test` / `Retest`.
4. **Dialogs & Notifications:** Confirmation modals for Admin-only actions, non-blocking toast notifications for save/sync status, and a dedicated **Student Not Found — Issue Report** modal for Trainers and Admins.
5. **System States:** Consistent loading skeletons, empty states with clear next actions, inline validation errors, and Google Sheets sync status indicators (`Pending`, `Synced`, `Failed`).
6. **Role-Aware Controls:** UI hides or disables Admin-only actions (Parent Batch creation, batch-wise student import, MasterStudent/Enrollment edits, attendance corrections, manual Google Sheets sync retry) for Trainer accounts, backed by strict server-side RBAC.
7. **Responsive Breakpoints:** Desktop-first for analytics/imports/admin review; tablet & mobile responsive for Trainer session attendance and marks entry.

## 3. Key Screen Descriptions

1. **Parent Training Batch Workspace:** Header showing Parent Batch name (e.g., `SIMS 1 MBA 2627`), linked Flowdesk Sub-batches, and quick tabs for *Students*, *Attendance*, *Final Exams*, and *Reports*. (*Create/Manage Parent Batch* and *Import Students* actions visible to **Admin only**.)
2. **Session Attendance Screen:** Filter by Parent Batch / Sub-batch, Date, and Session (`Morning` / `Afternoon`). Fast `Present` / `Absent` / `Late` toggles. Saved rows lock automatically for Trainers; **Admins** see an audited *Correct* action.
3. **Final Exam Marks Entry Sheet:** Available to both **Admins and Trainers**. Add row → enter phone number → auto-populates Student Name + Enrollment/Sub-batch (read-only) → defaults Exam Date (today), Proctor (`KVJ Analytics`), Type (`Test`), Voucher ID, and Marks. Triggers **Student Not Found** popup with *Report Issue* action if missing from Parent Batch.
4. **Master Student Profile & History View:** Read-only for Trainers; **Admin** can edit `MasterStudent` / `StudentEnrollment` details (with phone change audit). Shows immutable UUID, globally unique phone number, all linked `StudentEnrollment` records (with College Registration Numbers), attendance summary, and Test/Retest exam attempt history.
5. **Admin Operations & Sync Queue (Admin Only):** Review **Student Not Found** reports, cross-course duplicate enrollment approval requests, and **Central Google Sheet** sync statuses with **manual retry** controls.
