# Technical Architecture: Engineering Journal Workboard (EJ Workboard)

**Architecture Style:** Modular Monolith (NestJS) + Decoupled SPA/SSR Frontend (Next.js) + PostgreSQL  
**Runtime:** Docker Compose (`frontend`, `backend`, `postgres`)

---

## 1. System Overview & Monorepo Structure

EJ Workboard is structured as a single monorepo containing two independent TypeScript applications and shared infrastructure configuration:

```text
engineering-journal-workboard/
├── apps/
│   ├── backend/          # NestJS REST API (Modular Monolith + Prisma)
│   └── frontend/         # Next.js App Router (Tailwind, shadcn/ui, TanStack Query, RHF, Zod)
├── docs/                 # Architecture, PRD, Database, API, and ADRs
├── docker-compose.yml    # Local orchestration: frontend, backend, postgres
└── .env.example          # Environment variable template
```

### Runtime & Networking Topology
- **Browser → Frontend (`localhost:3000`):** The browser communicates exclusively with the Next.js server on same-origin `/api/*`.
- **Frontend → Backend (`http://backend:4000`):** Next.js `rewrites` in `next.config` proxy `/api/:path*` to `http://backend:4000/api/:path*` over the internal Docker bridge network. The browser never resolves `backend:4000` directly, eliminating CORS complexity and hiding internal service topology.
- **Backend → PostgreSQL (`postgres:5432`):** NestJS connects to PostgreSQL via Prisma ORM using connection pooling and Prisma Migrate.

---

## 2. Architecture Diagram

```mermaid
flowchart LR
    Browser["Browser Client (Next.js UI)"] -->|Same-origin /api/*| NextProxy["Next.js Server & Rewrite Proxy (:3000)"]
    NextProxy -->|Docker network http://backend:4000| NestAPI["NestJS Modular Monolith (:4000)"]
    
    subgraph NestJS_Modules["NestJS Modules"]
        direction TB
        CrossCutting["Global Pipes, Exception Filter, Redacting Logger, Env Config"]
        Guards["JwtAuthGuard & Policy/Role Guards"]
        Domain["auth | users | workspaces | members | invitations\nprojects | project-members | tasks | comments\nactivity | dashboard | templates | demo-data | health"]
    end

    NestAPI --> CrossCutting --> Guards --> Domain
    Domain -->|Prisma Client & Transactions| Postgres["PostgreSQL (:5432)"]
```

---

## 3. Frontend Architecture (`apps/frontend`)

- **Framework:** Next.js (App Router) with TypeScript.
- **UI & Styling:** Tailwind CSS + `shadcn/ui` accessible primitives; deterministic initials-based avatar component (no image uploads).
- **Server State:** TanStack Query (`@tanstack/react-query`) for caching, optimistic Kanban UI with rollback on `403`/`409`, and query invalidation.
- **Forms & Validation:** React Hook Form + Zod schemas mirroring backend DTO constraints.
- **API Client:** Thin `fetch` wrapper targeting `/api/*`, automatically handling `401` responses by calling `POST /api/auth/refresh` once before retrying or redirecting to `/login`.

---

## 4. Backend Architecture (`apps/backend`)

NestJS is organized as a **modular monolith** with strict module boundaries and zero circular dependencies:

### 4.1 Modules
| Module | Responsibility |
| :--- | :--- |
| `health` | Liveness & PostgreSQL readiness check (`GET /api/health`). |
| `auth` | Registration, login, refresh-session rotation, logout, password change, JWT strategy. |
| `users` | User profile read/update, password verification helpers. |
| `workspaces` | Workspace creation (via registration), workspace settings read/update. |
| `members` | Workspace member listing, role updates, member removal/deactivation, last-Admin protection. |
| `invitations` | Single-use hashed invite creation, revocation, listing, and atomic acceptance (with optional `invitation_projects`). |
| `projects` | Project CRUD, workspace-unique key enforcement, project listing scoped by role. |
| `project-members` | Project membership CRUD, `MANAGER` vs `MEMBER` role assignment, max-1-active-PM enforcement. |
| `tasks` | Task CRUD, filtering/pagination, assignee-is-active-member validation, Member permission checks. |
| `comments` | Task comment listing and creation with transactional activity logging. |
| `activity` | Immutable task activity timeline queries and internal transactional log writer. |
| `dashboard` | Role-scoped aggregation queries (`Admin`, `Project Manager`, `Member`). |
| `templates` | Built-in project template listing and transactional project + starter task seeding. |
| `demo-data` | Deterministic demo dataset seeding and `is_demo` cascade reset (`Admin` only). |

### 4.2 Cross-Cutting Concerns
1. **Configuration Validation:** Startup env validation (e.g., `DATABASE_URL`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `PORT`) fails fast if required variables are missing or malformed.
2. **DTO Validation:** Global `ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true })` strips/rejects unknown fields to prevent mass assignment.
3. **Centralized Error Handling:** Global `HttpExceptionFilter` normalizes Prisma errors (e.g., `P2002` unique violation → `409 Conflict`, `P2025` not found → `404`) and application errors into a consistent JSON envelope without leaking stack traces in production.
4. **Structured Logging:** JSON logger with automatic redaction of `password`, `currentPassword`, `newPassword`, `refreshToken`, `token`, and `authorization` headers.
5. **Authorization Guards & Policies:**
   - `JwtAuthGuard` verifies access token and attaches active user + workspace membership context.
   - `WorkspaceRoleGuard` enforces `@Roles(...)` (`ADMIN`, `PROJECT_MANAGER`, `MEMBER`).
   - `ProjectPolicyService` evaluates project-level permissions (`MANAGER` vs `MEMBER` on a specific project, plus `Member` task-ownership/assignee checks).

---

## 5. Authentication & Invitation Sequence Diagrams

### 5.1 Login & Refresh-Session Rotation

```mermaid
sequenceDiagram
    actor U as User (Browser)
    participant N as Next.js Proxy (/api)
    participant A as NestJS Auth Module
    participant DB as PostgreSQL

    U->>N: POST /api/auth/login (email, password)
    N->>A: Forward to http://backend:4000/api/auth/login
    A->>DB: Find user + verify password hash
    A->>DB: Insert refresh_sessions (tokenHash, familyId, expiresAt)
    A-->>N: 200 OK (accessToken, refreshToken, user)
    N-->>U: 200 OK

    Note over U,DB: Access token expires; client refreshes session
    U->>N: POST /api/auth/refresh (refreshToken)
    N->>A: Forward request
    A->>DB: Lookup refresh_sessions by SHA-256(refreshToken)
    alt Token valid & not revoked
        A->>DB: TX: Revoke old session + Insert rotated refresh_sessions
        A-->>N: 200 OK (new accessToken, new refreshToken)
        N-->>U: 200 OK
    else Token already revoked (reuse detected)
        A->>DB: Revoke entire token family (familyId)
        A-->>N: 401 Unauthorized
        N-->>U: 401 Unauthorized
    end
```

### 5.2 Single-Use Invitation Creation & Acceptance

```mermaid
sequenceDiagram
    actor Admin as Admin User
    actor Invitee as Invited User
    participant API as NestJS Invitations Module
    participant DB as PostgreSQL

    Admin->>API: POST /api/invitations (role, projectAssignments?)
    API->>API: Generate 32-byte random token & SHA-256 hash
    API->>DB: TX: Insert invitations (tokenHash) + invitation_projects
    API-->>Admin: 201 Created (raw shareable invite link returned once)

    Admin-->>Invitee: Shares invite link manually
    Invitee->>API: POST /api/invitations/accept (token, name, email, password)
    API->>DB: Lookup invitations by SHA-256(token)
    alt Valid, unexpired, unrevoked, unaccepted
        API->>DB: TX: Create user + workspace_member + project_members + mark invitation accepted
        API->>DB: Create refresh_sessions (hashed)
        API-->>Invitee: 201 Created (accessToken, refreshToken, user)
    else Invalid, expired, revoked, or already used
        API-->>Invitee: 400 / 410 Gone
    end
```

---

## 6. Role-Permission Matrix

| Capability | Admin | PM (Managed Project) | PM (Other Project as Member) | Member (Assigned Project) | Member (Unassigned) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Workspace settings (`GET`/`PATCH`) | Yes | No | No | No | No |
| Invitations (`POST`/`GET`/`DELETE`) | Yes | No | No | No | No |
| Workspace members & roles (`PATCH`/`DELETE`) | Yes* | No | No | No | No |
| Demo data (`POST /demo/load`, `/demo/reset`) | Yes | No | No | No | No |
| Projects (`POST`/`PATCH`/`DELETE`) | Yes | No | No | No | No |
| Project members (`POST`/`DELETE`) | Yes | Yes | No | No | No |
| View project & tasks | Yes | Yes | Yes | Yes | No |
| Create tasks (`Task`, `Bug`, `Feature`) | Yes | Yes | Self-assign / unassigned | Self-assign / unassigned | No |
| Edit non-status task fields | Yes | Yes | Own/reported only | Own/reported only | No |
| Assign/reassign task to others | Yes | Yes | No | No | No |
| Update task status / Kanban move | Yes | Yes | Assigned to self only | Assigned to self only | No |
| Comment on tasks | Yes | Yes | Yes | Yes | No |
| View task activity | Yes | Yes | Yes | Yes | No |

*\*Cannot demote or deactivate the last active `ADMIN` in the workspace.*
