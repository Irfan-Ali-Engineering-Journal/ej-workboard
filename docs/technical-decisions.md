# Technical Decisions & Security Architecture: EJ Workboard

---

## 1. Architecture Decision Records (ADRs)

### ADR-001: Modular Monolith in NestJS vs. Microservices
- **Decision:** Build the backend as a single NestJS modular monolith with 14 domain/infrastructure modules.
- **Rationale:** Strict transactional boundaries (e.g., task update + activity log, invitation acceptance + project assignment, demo cascade reset) are simpler, faster, and more reliable in a single PostgreSQL transaction than across distributed services.

### ADR-002: Same-Origin `/api` Proxy via Next.js Rewrites
- **Decision:** Browser requests always target `/api/*` on the Next.js origin (`:3000`). Next.js proxies `/api/:path*` to `http://backend:4000/api/:path*` inside Docker.
- **Rationale:** Avoids exposing internal Docker hostnames (`backend:4000`) to the browser, eliminates cross-origin preflight overhead, and keeps deployment topology uniform.

### ADR-003: Refresh-Session Rotation with Reuse Detection
- **Decision:** Store only SHA-256 hashes of refresh tokens in `refresh_sessions` with a `family_id`. Every `POST /auth/refresh` revokes the presented token and issues a new one in the same family.
- **Rationale:** If a stolen refresh token is replayed after rotation, the backend detects reuse of a revoked token and immediately revokes the entire `family_id`, forcing re-authentication.

### ADR-004: Prisma Migrate Only (No `prisma db push`)
- **Decision:** All schema changes must use `prisma migrate dev` / `prisma migrate deploy`.
- **Rationale:** `db push` cannot version-control custom PostgreSQL constraints (such as our partial unique index for single active PM assignment) and risks drift across environments.

### ADR-005: Explicit `is_demo` Provenance + Project-Level Cascade Reset
- **Decision:** Tag demo users, workspace memberships, projects, project members, tasks, comments, and activity logs with `is_demo = true`. Template-created projects always use `is_demo = false`.
- **Rationale:** Ensures `POST /api/demo/reset` removes demo projects (cascading to any child records inside them) and demo users without ever touching real or template-created projects.

---

## 2. Key Security Risks & Mitigations

| Security Risk | Threat Scenario | Concrete Mitigation |
| :--- | :--- | :--- |
| **Broken Object-Level Authorization (BOLA/IDOR)** | A `Member` calls `GET /api/tasks/:id` or `PATCH /api/tasks/:id/move` for a project they don't belong to, or a task assigned to someone else. | Every project/task/comment/activity endpoint runs `ProjectPolicyService` checking `project_members` and `assignee_id === currentUser.id` on the backend. |
| **Privilege Escalation via Mass Assignment** | Client sends `role: "ADMIN"` or `isDemo: false` in `PATCH /users/me` or `POST /auth/register`. | Global `ValidationPipe` with `whitelist: true` and `forbidNonWhitelisted: true` strips/rejects unexpected DTO properties. |
| **Token Theft / Database Read Exposure** | Attacker gains read access to PostgreSQL and extracts raw refresh or invitation tokens. | Only SHA-256 hashes are persisted in `refresh_sessions.token_hash` and `invitations.token_hash`. Raw tokens are returned once at creation and never stored. |
| **Refresh Token Replay** | Attacker intercepts a refresh token and uses it after the legitimate user has already refreshed. | Rotation with `family_id` reuse detection revokes all sessions in that token family on replay. |
| **Sensitive Data in Logs** | Passwords, JWTs, or invite tokens leak into container stdout logs on validation/500 errors. | Structured logger redacts `password`, `currentPassword`, `newPassword`, `token`, `refreshToken`, and `authorization` headers. |
| **Last Admin Lockout** | Admin demotes or deletes themselves when no other active `ADMIN` exists. | `MembersService` locks active `ADMIN` rows (`FOR UPDATE`) in a transaction and rejects the operation with `409 Conflict` if count would become `0`. |
| **PM Multi-Project Race Condition** | Concurrent requests assign the same `Project Manager` as `MANAGER` on two projects simultaneously. | Enforced by PostgreSQL partial unique index `uq_pm_one_active_project` in addition to service-layer checks. |
