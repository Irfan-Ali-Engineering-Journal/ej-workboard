# Implementation Plan: Engineering Journal Workboard (EJ Workboard)

**Architecture:** Monorepo with NestJS backend (`/apps/api`), Next.js frontend (`/apps/web`), and local PostgreSQL via Docker Compose.

---

## Milestone Dependency Graph

```
M1 (Repo & Docker)
 └──▶ M2 (DB Schema, Migrations, Auth, Workspace Registration)
       └──▶ M3 (Invitations, Workspace Members, Role Enforcement)
             └──▶ M4 (Projects, PM Assignment, Project Members)
                   └──▶ M5 (Task CRUD, Assignment, Filters)
                         ├──▶ M6 (Kanban Ordering, Comments, Activity)
                         │     └──▶ M7 (Dashboards, Profile, Settings)
                         └──────────────▶ M8 (Templates, Demo Data, Security Review, Tests, Docs)
```

---

## M1: Repository Foundation and Docker Infrastructure

### Dependencies
- None (starting milestone).

### Scope
- Initialize monorepo directory structure (`apps/api`, `apps/web`, shared config/types if needed).
- Scaffold NestJS application (`apps/api`) and Next.js App Router application (`apps/web`).
- Configure `docker-compose.yml` for local PostgreSQL (with persistent volume and healthcheck).
- Configure `.env.example` files, TypeScript strictness, ESLint, and Prettier.
- Add healthcheck endpoint (`GET /health`) verifying API and PostgreSQL connectivity.

### Exit Criteria
- `docker compose up -d` starts PostgreSQL cleanly and passes healthcheck.
- `apps/api` and `apps/web` build and boot locally without errors.
- `GET /health` returns `200 OK` with database connectivity confirmed.

---

## M2: Database Schema, Migrations, Authentication, Workspace Registration

### Dependencies
- **M1** completed.

### Scope
- Design and apply initial PostgreSQL schema & migrations covering: `workspaces`, `users`, `refresh_tokens`, `invitations`, `projects`, `project_members`, `tasks`, `comments`, `activity_logs`, including indexes and partial unique constraint for single active PM assignment.
- Implement password hashing, JWT access tokens, and hashed refresh token persistence/rotation.
- Implement transactional `POST /auth/register` (creates `User` + `Workspace` + `Admin` role).
- Implement `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, and `POST /auth/change-password`.
- Configure global validation pipes and log redaction for sensitive fields (`password`, `token`, `authorization`).
- Build Next.js login and workspace registration pages with session handling.

### Exit Criteria
- Migrations run cleanly from an empty PostgreSQL database.
- Registration creates user + workspace + `Admin` atomically; failed registration leaves zero partial rows.
- Login, refresh, logout, and change-password pass integration tests; refresh tokens are verified to be stored only as hashes.

---

## M3: Invitations, Workspace Members, and Role Enforcement

### Dependencies
- **M2** completed.

### Scope
- Implement NestJS `RolesGuard` and workspace-scoped authorization decorators.
- Implement `Admin`-only invitation endpoints (`POST /invitations`, `GET /invitations`, `DELETE /invitations/:id`) storing only hashed tokens.
- Implement transactional `POST /invitations/accept` (validates token hash, creates user with pre-assigned role, marks invitation consumed).
- Implement workspace member management (`GET /members`, `PATCH /members/:id/role`, `DELETE /members/:id`) with **last active Admin** protection.
- Build Next.js Admin Members & Invitations UI (copyable invite link, role selector, member list).

### Exit Criteria
- `Admin` can invite, change roles, and remove members; `Project Manager` and `Member` receive `403` on all member/invite admin endpoints.
- Last active `Admin` cannot be demoted or removed (verified by automated tests).
- Used, revoked, or expired invitation tokens are rejected.

---

## M4: Projects, Project Manager Assignment, and Project Members

### Dependencies
- **M3** completed.

### Scope
- Implement project CRUD (`POST /projects`, `GET /projects`, `GET /projects/:id`, `PATCH /projects/:id`, `DELETE /projects/:id`) with workspace-unique `key` enforcement.
- Implement project membership endpoints (`GET /projects/:id/members`, `POST /projects/:id/members`, `DELETE /projects/:id/members/:userId`) with project-level role (`MANAGER` vs `MEMBER`).
- Enforce single active `MANAGER` project assignment per `Project Manager` (both in service transaction and DB partial unique index), while allowing PMs to join other projects as `MEMBER`.
- Build Next.js Projects list, project creation modal, and Project Members management UI.

### Exit Criteria
- Duplicate project keys in the same workspace return `409`.
- Assigning a second active managed project to a `Project Manager` returns `409`.
- `Project Manager` can manage members only on their managed project, not on projects where they are `MEMBER`.
- `Member` sees only projects they belong to.

---

## M5: Task CRUD, Assignment, and Filters

### Dependencies
- **M4** completed.

### Scope
- Implement task endpoints (`POST /projects/:id/tasks`, `GET /projects/:id/tasks`, `GET /tasks/:id`, `PATCH /tasks/:id`, `DELETE /tasks/:id`).
- Enforce task validation (`type`, `priority`, `status`) and active project member validation for `assigneeId`.
- Enforce granular `Member` permissions: create tasks (unassigned or self-assigned), edit non-status fields on own/reported tasks, update `status` only when `assigneeId === currentUser.id`, block assigning to others.
- Implement query filtering (`status`, `priority`, `type`, `assigneeId`, search).
- Build Next.js Task List, Filter bar, and Task Detail drawer/page.

### Exit Criteria
- Assigning a task to a non-member of the project is rejected (`400`/`422`).
- Negative authorization tests verify all `Member` and cross-project `PM` boundaries return `403`.
- Task filters return accurate, indexed results.

---

## M6: Kanban Ordering, Comments, and Activity

### Dependencies
- **M5** completed.

### Scope
- Implement persistent Kanban column ordering (`position` field) and transactional move/reorder endpoint (`PATCH /tasks/:id/move`).
- Implement comments (`GET /tasks/:id/comments`, `POST /tasks/:id/comments`).
- Implement transactional `activity_logs` recording on all task mutations and comments, plus `GET /tasks/:id/activity`.
- Build Next.js drag-and-drop Kanban board, Task Comments thread, and Activity timeline.

### Exit Criteria
- Dragging and dropping tasks across or within columns persists `status` and `position` across page reloads.
- `Member` drag-and-drop on unassigned or other-assigned tasks is rejected by the backend (`403`) and reverted in UI.
- Every task mutation and comment atomically creates an immutable activity log entry.

---

## M7: Dashboards, Profile, and Settings

### Dependencies
- **M6** completed (or M5 for task metrics, M6 for full board/activity integration).

### Scope
- Implement role-specific dashboard aggregation endpoints (`GET /dashboard`) scoped strictly to user role and accessible projects.
- Implement profile endpoints (`GET /profile`, `PATCH /profile`) and deterministic initials-based avatar component.
- Implement `Admin`-only workspace settings endpoints (`GET /workspace/settings`, `PATCH /workspace/settings`).
- Build Next.js role-specific Dashboards (`Admin`, `Project Manager`, `Member`), Profile page (with password change), and Workspace Settings page.

### Exit Criteria
- Each role sees only authorized metrics on their dashboard.
- Initials avatars render consistently with no image upload functionality.
- Non-Admin users receive `403` on workspace settings mutations.

---

## M8: Templates, Demo Data, Security Review, Tests, and Documentation

### Dependencies
- **M4** (projects) and **M6** (tasks/comments/activity) completed; **M7** completed for full E2E verification.

### Scope
- Implement the 4 project templates (`Software Product Development`, `Bug Fixing/Maintenance`, `Website Launch`, `Mobile Application Development`) in project creation.
- Implement `Admin`-only deterministic demo data load (`POST /demo/load`) and cascade demo reset (`POST /demo/reset`).
- Conduct security review: verify backend guards on all routes, token/password hashing, no secret logging, SQL injection/ORM safety, and DB indexes.
- Complete unit, integration, and E2E test suites (covering happy paths, failure cases, and permission edge cases).
- Finalize `README.md` with local setup, Docker commands, and architecture overview.

### Exit Criteria
- All 4 templates seed projects atomically.
- Demo load is deterministic; demo reset cascade-deletes `is_demo` projects and records while preserving 100% of non-demo records.
- Full test suite passes with zero skipped security/authorization tests.
- Security checklist and `README.md` are verified complete.
