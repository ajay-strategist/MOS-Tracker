# ADR-008: Standalone Authentication & Backend-Enforced RBAC

- **Status:** Accepted (Phase 1.1–1.3)
- **Date:** 2026-11-30
- **Deciders:** Senior Engineering Team

## Context

Flowdesk's internal authentication/OIDC endpoints are not present in this workspace and cannot be assumed without verification. Sharing frontend cookies across applications does not provide secure backend authorization.

## Decision

Implement **standalone MOS Tracker authentication** (email + Argon2/bcrypt password hash + HTTP-only signed JWT session cookies) with strict **server-side RBAC middleware** (`ADMIN` and `TRAINER`) on every API route. Design behind an `AuthProvider` abstraction so Flowdesk OIDC can be added later if verified.

## Consequences

- Zero coupling to unverified Flowdesk auth endpoints.
- Complete backend enforcement of all Admin vs. Trainer permission boundaries.
