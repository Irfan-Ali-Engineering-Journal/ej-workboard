# EJ Workboard — Milestone Prompts & Build Guide

This guide organizes all **Antigravity prompts** used to build **Engineering Journal Workboard (EJ Workboard)** by **engineering milestone and stage**, from initial wireframes and architecture through implementation, security review, and Docker handoff.

---

## Milestone & Stage Index

| Stage / Milestone | Title | Purpose |
| :--- | :--- | :--- |
| [Stage 0.1](#stage-01--low-fidelity-wireframes) | Low-Fidelity Wireframes | Plan 6 grayscale UX screens before coding |
| [Stage 0.2](#stage-02--product-overview--role-boundaries) | Product Overview & Role Boundaries | Lock in Admin, Project Manager, and Member scopes |
| [Stage 0.3](#stage-03--product-context--ambiguity-analysis) | Product Context & Ambiguity Analysis | Surface ambiguities without writing code |
| [Stage 0.4](#stage-04--prd-acceptance-criteria--milestone-plan) | PRD, Acceptance Criteria & Plan | Generate `PRD.md`, `acceptance-criteria.md`, `implementation-plan.md` |
| [Stage 0.5](#stage-05--technical-architecture-erd--api-contracts) | Technical Architecture & Contracts | Design modular monolith, ERD, and REST API guide |
| [Milestone M1](#milestone-m1--repository-foundation--docker-infrastructure) | Repository & Docker Infrastructure | Scaffold Next.js, NestJS, PostgreSQL, and `/api` proxy |
| [Milestone M1.5](#milestone-m15--frontend-visual-foundation) | Frontend Visual Foundation | Build all routes and reusable UI with isolated mock data |
| [Milestone M2.0](#milestone-m20--database-schema--prisma-migrations) | Database Schema & Migrations | Implement 13 Prisma models, indexes, and SQL constraints |
| [Milestone M2](#milestone-m2--authentication--workspace-registration) | Authentication & Registration | Atomic workspace registration, login, refresh rotation, logout |
| [Milestone M3](#milestone-m3--invitations-members--rbac) | Invitations, Members & RBAC | Hashed invite links, role guards, last-Admin protection |
| [Milestone M4](#milestone-m4--projects--project-membership) | Projects & Project Membership | Project CRUD, archive, PM 1-active-project enforcement |
| [Milestone M5](#milestone-m5--task-management--permissions) | Task Management & Permissions | Task CRUD, filters, assignee validation, Member boundaries |
| [Milestone M5.5](#milestone-m55--frontend-to-backend-api-integration) | Frontend–Backend Integration | Replace mocks with TanStack Query + same-origin `/api` |
| [Milestone M6](#milestone-m6--kanban-ordering-comments--activity) | Kanban, Comments & Activity | Persistent column ordering, comments, transactional audit logs |
| [Milestone M7](#milestone-m7--dashboards-profile--workspace-settings) | Dashboards, Profile & Settings | Role-scoped dashboards, profile, Admin-only settings |
| [Milestone M8.1](#milestone-m81--built-in-project-templates) | Built-In Project Templates | 4 built-in templates creating real, editable tasks |
| [Milestone M8.2](#milestone-m82--deterministic-demo-data--safe-reset) | Demo Data & Safe Reset | Idempotent seeding and `is_demo`-only reset |
| [Milestone M8.3](#milestone-m83--security--quality-review) | Security & Quality Review | Audit RBAC, races, IDOR, and run regression tests |
| [Milestone M8.4](#milestone-m84--clean-docker-run--repository-handoff) | Clean Docker Run & Handoff | Verify clean startup, README, and Git handoff |

---

## Stage 0.1 — Low-Fidelity Wireframes

**Goal:** Generate 6 low-fidelity grayscale planning wireframes before writing any code.

```text
Create six separate grayscale low-fidelity wireframe images for a web application named “EJ Workboard”, a project and task management tool for software engineering teams.

IMPORTANT VISUAL RULES:
- These must be low-fidelity UX wireframes, not polished UI mockups.
- Use grayscale only: white, light gray, medium gray, dark gray, and black.
- Use simple boxes, lines, placeholder text, basic icons, and rough component shapes.
- No gradients, no colorful accents, no realistic photographs, no decorative illustrations.
- Keep a consistent desktop web-app frame, sidebar, top bar, spacing system, and typography hierarchy across all screens.
- Make every screen readable and realistic at 1440x900 desktop proportions.
- Export each screen as a separate image, with its screen name clearly identified outside the UI.

SCREENS:
1. Admin Dashboard: left sidebar, top bar, summary cards for total projects, active tasks, overdue tasks, team members; project progress section; recent activity; tasks due soon.
2. Projects Listing: page heading, search and filters, “New Project” action, project cards/table with project key, status, progress, project manager, member count, due date.
3. Project Details: project title and key, description, status, progress, tabs for Overview, Board, Members; project summary and recent activity.
4. Kanban Board: columns Backlog, Todo, In Progress, In Review, Done; task cards showing ID, title, priority, assignee initials, due date; filters and add-task action.
5. Task Details: task title, type, priority, status, description, assignee, reporter, due date, comments, activity history.
6. Team and Invitations: member table with name, email, role, project assignment and status; invite member action; pending invitations list; role labels.

The six screens should look like one coherent product and should be suitable as planning artifacts for a developer handoff. Do not create a presentation slide; create actual application wireframe screens.
```

**Exit Criteria:** 6 distinct grayscale wireframes with consistent navigation, Kanban columns, and task fields.

---

## Stage 0.2 — Product Overview & Role Boundaries

**Goal:** Turn the product definition into a concise overview with explicit role boundaries and open questions.

```text
Review the product definition below and turn it into a concise product overview for the EJ Workboard project.

Product: EJ Workboard, a workspace-based project and task management application for software engineering teams.

Roles:
- Admin: workspace owner; manages workspace settings, members, invitations, roles, and every project.
- Project Manager: manages exactly one active assigned project, its members, and tasks. Cannot manage workspace settings, workspace roles, or any other project.
- Member: views assigned projects, creates permitted tasks, updates status only for tasks assigned to them, and comments. Cannot manage members, roles, or assign tasks to other people.

Core features:
- Authentication and workspace registration.
- Manual shareable invitation links.
- Projects and project membership.
- Task management and Kanban board.
- Comments and activity history.
- Role-specific dashboards.
- Project templates and deterministic demo data.
- Profile and workspace settings.

Output:
1. A concise product summary.
2. Primary user journeys for each role.
3. Explicit in-scope and out-of-scope features.
4. Important permission boundaries.
5. Open questions or contradictions that require a decision.

Do not write application code yet. Do not silently invent new features. Ask only about genuine product ambiguities.
```

**Exit Criteria:** Three roles and scopes are explicit; no out-of-scope features added; no code written yet.

---

## Stage 0.3 — Product Context & Ambiguity Analysis

**Goal:** Establish full product scope, security rules, and non-goals, and resolve ambiguities before planning.

```text
You are the product analyst and senior software architect for this repository.

We are building “Engineering Journal Workboard” (EJ Workboard), a workspace-based project and task management application for software engineering teams.

PRODUCT SCOPE
- Authentication: register, login, logout, refresh session, change password.
- Workspace: registration creates a workspace and its first Admin owner.
- Members and invitations: Admin can invite users through manually shareable invitation links. No email provider.
- Roles: exactly Admin, Project Manager, Member.
- Projects: Admin manages all projects; Project Manager manages exactly one active assigned project; Member can access only projects they belong to.
- Tasks: Task, Bug, Feature; priorities Low, Medium, High, Critical; statuses Backlog, Todo, In Progress, In Review, Done.
- Task details: title, description, type, priority, status, assignee, reporter, due date, comments, activity.
- Kanban board: drag/drop updates status and ordering persistently.
- Dashboards: role-specific.
- Templates: Software Product Development, Bug Fixing/Maintenance, Website Launch, Mobile Application Development.
- Demo data: deterministic seed and Admin-controlled load/reset. Reset must remove only explicitly marked demo records.
- Profile and workspace settings.
- Initials-based avatars only; no image upload.

ROLE RULES
Admin:
- Workspace owner and full workspace/project administration.
- Can manage members, invitations, roles, settings, and every project.
- The last active Admin cannot be removed or demoted.

Project Manager:
- Can manage exactly one active assigned project, including project members and tasks.
- Cannot manage workspace settings, workspace roles, or other projects.
- Must not have more than one active project assignment.

Member:
- Can view assigned projects.
- Can create permitted tasks.
- Can update status only for tasks assigned to them.
- Can comment.
- Cannot manage members, roles, or assign/reassign tasks to other people.

SECURITY AND DATA RULES
- Enforce authorization on the backend; frontend hiding is not security.
- Invitation tokens and refresh tokens must be stored as hashes.
- Validate that an assignee is an active member of the project.
- Use transactions for registration/workspace membership, invitation acceptance, and task changes plus activity logs.
- Project keys must be unique within a workspace.
- Avoid logging passwords, raw tokens, or sensitive secrets.
- Use indexes for frequent filters and joins.

OUT OF SCOPE
No email delivery provider, cloud database, file/object storage, WebSockets, billing, external integrations, custom permission builder, mobile application, or AI feature inside the final product.

TASK
1. Summarize the product.
2. List role-specific user journeys.
3. Identify ambiguous or conflicting requirements.
4. Propose acceptance criteria for each feature group.
5. Do not write application code yet.
6. Do not add features outside the stated scope.
7. Ask concise clarification questions only if a decision is genuinely required.
```

**Exit Criteria:** Clarifications resolved before generating formal docs.

---

## Stage 0.4 — PRD, Acceptance Criteria & Milestone Plan

**Goal:** Create `docs/PRD.md`, `docs/acceptance-criteria.md`, and `docs/implementation-plan.md`.

```text
Create the initial product and delivery documentation for EJ Workboard.

Create:
- docs/PRD.md
- docs/acceptance-criteria.md
- docs/implementation-plan.md

Requirements:
1. Use the confirmed product scope and role rules from the conversation.
2. Organize the PRD into problem statement, goals, non-goals, personas, user journeys, functional requirements, non-functional requirements, permissions, data rules, and risks.
3. Write testable acceptance criteria for authentication, workspace creation, invitations, role management, projects, project membership, tasks, Kanban, comments, activity, dashboards, templates, demo data, profile, and settings.
4. Break implementation into milestones with dependencies and explicit exit criteria:
   M1 repository foundation and Docker infrastructure;
   M2 database schema, migrations, authentication, workspace registration;
   M3 invitations, workspace members, and role enforcement;
   M4 projects, project manager assignment, and project members;
   M5 task CRUD, assignment, and filters;
   M6 Kanban ordering, comments, and activity;
   M7 dashboards, profile, and settings;
   M8 templates, demo data, security review, tests, and documentation.
5. Include failure cases and permission edge cases, not only happy paths.
6. Keep the scope limited to the agreed product.
7. Do not generate application code.
8. At the end, list unresolved decisions separately instead of silently making assumptions.
```

---

## Stage 0.5 — Technical Architecture, ERD & API Contracts

**Goal:** Create `docs/architecture.md`, `docs/database-design.md`, `docs/api-guide.md`, and `docs/technical-decisions.md`.

```text
Act as a principal-level software architect. Design the technical architecture for EJ Workboard. Do not implement application code yet.

STACK
Frontend: Next.js + TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod.
Backend: NestJS + TypeScript, REST API, modular monolith.
Database: PostgreSQL with Prisma ORM.
Runtime: Docker Compose with frontend, backend, and postgres services.

ARCHITECTURE REQUIREMENTS
- Separate frontend and backend applications in one monorepo.
- NestJS modules: auth, users, workspaces, members, invitations, projects, project-members, tasks, comments, activity, dashboard, templates, demo-data, health.
- Use DTO validation, centralized error handling, configuration validation, structured logging, and backend authorization guards/policies.
- Browser requests must use same-origin /api. Configure a Next.js rewrite/proxy to http://backend:4000 for server-side Docker networking. Never make the browser resolve the Docker service hostname directly.
- Use refresh-session rotation and store only token hashes.
- Use Prisma migrations, not schema push, as the normal migration workflow.

DATA MODEL
Design these entities:
users, workspaces, workspace_members, invitations, invitation_projects, projects, project_members, tasks, comments, activity_logs, refresh_sessions, project_templates, project_template_tasks.

Include:
- Fields, types, relationships, uniqueness constraints, indexes, deletion behavior, and status enums.
- Project Manager maximum one active project assignment.
- Project key unique per workspace.
- Task assignee must be an active project member.
- Invitation token and refresh token hashes only.
- Explicit demo-data provenance marker so demo reset cannot delete real records.
- Template-created projects/tasks are real user data and must never be removed by demo reset.

API CONTRACTS
Define REST endpoints, request/response DTOs, pagination/filter conventions, status codes, and authorization requirements for each module.

DOCUMENTS TO CREATE
- docs/architecture.md
- docs/database-design.md
- docs/api-guide.md
- docs/technical-decisions.md

Also include:
1. Mermaid architecture diagram.
2. Mermaid ER diagram.
3. Authentication and invitation sequence diagrams.
4. A role-permission matrix.
5. Key security risks and mitigations.

Do not create source code yet. Identify any database constraint that cannot be expressed directly in Prisma and explain how to enforce it safely.
```

---

## Milestone M1 — Repository Foundation & Docker Infrastructure

**Goal:** Scaffold `frontend/`, `backend/`, `docker-compose.yml`, `.env.example`, `.gitignore`, `AGENTS.md`, and `README.md`.

```text
Implement milestone M1: repository foundation and local Docker infrastructure for EJ Workboard.

Create this structure:
engineering-journal-workboard/
  frontend/
  backend/
  docs/
  docker-compose.yml
  .env.example
  .gitignore
  AGENTS.md
  README.md

Requirements:
1. Scaffold frontend as a Next.js TypeScript application in frontend/.
2. Scaffold backend as a NestJS TypeScript application in backend/.
3. Add PostgreSQL as a Docker Compose service with a named persistent volume and health check.
4. Add frontend and backend services with Dockerfiles suitable for local development.
5. Backend must wait for PostgreSQL health before starting.
6. Expose frontend on port 3000 and backend on port 4000; PostgreSQL may expose 5432 for local DB tools.
7. Add an internal Docker network.
8. Configure Next.js so browser code calls same-origin /api. Add a server-side rewrite/proxy from /api to http://backend:4000. Do not put the Docker hostname into browser-side code.
9. Add a backend health endpoint and ensure the container health check can use it.
10. Add .env.example with placeholder values for database credentials, DATABASE_URL, JWT secrets/TTLs, frontend URL, ports, and invitation TTL. Never create or commit real secrets.
11. Add .gitignore for node_modules, build output, .env files, logs, coverage, and local editor files.
12. Add README instructions for prerequisites, environment setup, starting, stopping, logs, and troubleshooting.
13. Explain that this is a local development/demo setup, not production hardened. Production requires TLS, secret management, backups, hardening, monitoring, and deployment-specific configuration.
14. Do not implement product features yet.
15. Run relevant lint/type/build checks and fix issues caused by this milestone.

Before finishing, report files created, commands run, and any remaining issues.
```

---

## Milestone M1.5 — Frontend Visual Foundation

**Goal:** Build all public & authenticated Next.js routes with reusable components and an isolated mock repository.

```text
Implement the frontend foundation for EJ Workboard. Work only inside frontend/ unless a shared contract clarification is required.

STACK
Next.js App Router, TypeScript, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod.

DESIGN DIRECTION
- Professional SaaS project-management interface.
- Clean, calm, modern visual hierarchy with accessible contrast.
- Persistent left navigation, top bar, page headings, consistent spacing and responsive behavior.
- Use initials avatars only; no image upload.
- Use reusable components and design tokens; avoid duplicated page markup.

ROUTES
Public:
- /login
- /register
- /invite/[token]

Authenticated:
- /app/dashboard
- /app/projects
- /app/projects/[projectId]
- /app/projects/[projectId]/board
- /app/my-tasks
- /app/tasks/[taskId]
- /app/team
- /app/invitations
- /app/settings
- /app/profile

SCREENS
- Role-aware dashboard with summary cards, project progress, activity, and due tasks.
- Projects list with search, filters, project cards/table, create action.
- Project overview with tabs for Overview, Board, Members.
- Kanban columns Backlog, Todo, In Progress, In Review, Done.
- Task detail with type, priority, status, assignee, reporter, due date, comments, activity.
- Team and invitations with role, status, and project assignment.
- Settings and profile screens.
- Login, registration, and invitation acceptance screens.

FRONTEND RULES
1. Create reusable layout, navigation, form, dialog, table, badge, avatar, empty-state, loading, and error components.
2. Use TanStack Query as the server-state layer, but isolate the API client in a dedicated module.
3. Keep temporary mock data in a dedicated mock-data/repository layer. Do not hardcode fake API calls inside components.
4. Define TypeScript domain types based on docs/api-guide.md.
5. Keep route access and role-aware UI states explicit, but do not treat frontend visibility as authorization.
6. Use Zod and React Hook Form for forms.
7. Provide loading, empty, success, and error states.
8. Do not create fake functionality that appears persisted. Clearly mark unfinished interactions.
9. Do not implement backend code in this task.
10. Run lint and type checks; fix errors.

At the end, list routes/screens completed, reusable components, and known UI gaps.
```

---

## Milestone M2.0 — Database Schema & Prisma Migrations

**Goal:** Author `backend/prisma/schema.prisma`, enums, indexes, and versioned SQL migrations.

```text
Implement the database layer for EJ Workboard in backend/ using Prisma and PostgreSQL.

Use the approved docs/database-design.md as the source of truth. Create Prisma models for:
users, workspaces, workspace_members, invitations, invitation_projects, projects, project_members, tasks, comments, activity_logs, refresh_sessions, project_templates, project_template_tasks.

Requirements:
- Use explicit enums for workspace roles, project/task statuses, task types, priorities, invitation status, and membership status.
- Add createdAt/updatedAt where appropriate.
- Add foreign keys, indexes, and unique constraints for common lookup paths.
- Enforce unique project key within a workspace.
- Model the Project Manager one-active-project rule safely. If Prisma cannot express a partial unique constraint, add a documented SQL migration or transactional service-level enforcement with concurrency protection. Do not pretend an application-only check is race-proof.
- Task assignee must be an active member of the project; document the service-level transaction/validation required.
- Store only hashes for invitation tokens and refresh tokens.
- Add explicit demo provenance fields/relations to demo-created records. Demo reset must be able to target only records marked as demo.
- Template-created projects and tasks must be ordinary real user records, not demo records.
- Add safe cascade/restrict behavior. Do not cascade-delete a workspace or user in a way that silently destroys unrelated user data.
- Include indexes for workspace, project, status, assignee, due date, and common joins.
- Create and apply a versioned Prisma migration.
- Add a seed script placeholder only if required; do not yet insert demo data.
- Update docs/database-design.md with any implementation differences.
- Run Prisma format, validate, migration checks, and TypeScript checks.

Do not implement the API modules in this task. Report any database-level constraints that need service-level enforcement.
```

---

## Milestone M2 — Authentication & Workspace Registration

**Goal:** Implement `/auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/me`, and `/auth/change-password`.

```text
Implement milestone M2: authentication and initial workspace registration in backend/.

Use NestJS modules, Prisma, DTO validation, and the approved API contracts.

Implement:
- POST /auth/register
- POST /auth/login
- POST /auth/refresh
- POST /auth/logout
- GET /auth/me
- POST /auth/change-password
- Workspace creation during registration.

SECURITY:
1. Hash passwords with a modern password hashing algorithm and appropriate parameters.
2. Use short-lived access tokens and rotating refresh sessions.
3. Store only refresh-token hashes in the database.
4. Rotate refresh tokens and revoke the previous session on refresh.
5. Revoke the current refresh session on logout.
6. Validate request bodies with DTOs.
7. Never log passwords, raw tokens, or secrets.
8. Use generic authentication errors where appropriate to avoid account enumeration.
9. Read secrets and TTLs from validated environment configuration.
10. Do not hardcode secrets.

TRANSACTION:
- User creation, workspace creation, and initial Admin membership must be atomic.
- The first user in the new workspace is the workspace owner and Admin.

Also implement:
- Auth guards and current-user context.
- Consistent error response shape.
- Unit/integration tests for registration, login, refresh rotation, logout, invalid credentials, and workspace creation.
- Update docs/api-guide.md with actual behavior.

Do not implement invitations or project features yet. Run tests, lint, and type checks.
```

---

## Milestone M3 — Invitations, Members & RBAC

**Goal:** Implement manual shareable invite links, role management, last-Admin protection, and `RolesGuard`.

```text
Implement milestone M3: workspace members, invitations, and role-based authorization.

Use the existing auth and Prisma modules.

INVITATIONS
- Admin can create an invitation with email, role, and expiry.
- Project Manager invitations must include exactly one project assignment.
- Member invitations may include permitted project memberships according to the approved product rules.
- Generate a cryptographically secure random token; store only its hash.
- Return the raw invitation URL once to the Admin so it can be copied manually. Do not send email.
- Accept invitation by token, validate expiry/status/email rules, and atomically create or link the user membership and project membership.
- Prevent token reuse and handle revoked/expired invitations.

MEMBERSHIP / ROLES
- Admin can list members, update allowed roles, revoke invitations, and remove members according to policy.
- The last active Admin cannot be removed or demoted.
- Project Manager must have at most one active project assignment.
- Project Manager cannot manage workspace settings, workspace roles, or other projects.
- Member cannot manage members, roles, or assign/reassign tasks to other people.

AUTHORIZATION
- Implement backend guards/policies/services for each operation.
- Never rely on frontend-only visibility checks.
- Return 401 for unauthenticated and 403 for authenticated but unauthorized requests.
- Validate membership and project scope on every relevant request.

TESTS
Cover role escalation attempts, last Admin protection, Project Manager second-project assignment, invalid/expired/reused invitation, revoked invitation, unauthorized membership operations, and atomic invitation acceptance.

Update docs/api-guide.md and acceptance criteria with actual endpoint behavior. Run tests, lint, and type checks.
```

---

## Milestone M4 — Projects & Project Membership

**Goal:** Implement projects CRUD, archive/unarchive, PM assignment, and project members.

```text
Implement milestone M4: project management and project membership in backend/.

Endpoints should follow docs/api-guide.md. Implement:
- Project create, list, detail, update, archive/unarchive.
- Project member list and permitted membership changes.
- Project Manager assignment and project manager reassignment.
- Project progress summary based on task status.
- Workspace-scoped unique project keys.

AUTHORIZATION:
- Admin can manage all projects in the workspace.
- Project Manager can manage only their single active assigned project.
- Member can view only projects where they have active membership.
- Only authorized roles can create/archive projects and manage project members.
- Validate every project ID against the authenticated user's workspace and access scope.
- Do not trust workspaceId, role, or membership IDs supplied by the client without server-side verification.

DATA INTEGRITY:
- Ensure project members are active workspace members.
- Enforce the Project Manager one-active-project rule safely under concurrent requests.
- Use transactions for multi-step membership and assignment changes.
- Preserve historical activity where appropriate when archiving.
- Add pagination and filters for project listing.

Add tests for cross-workspace access, unauthorized project access, project-key collision, inactive member assignment, Project Manager scope, and archive behavior. Update API docs and run all relevant checks.
```

---

## Milestone M5 — Task Management & Permissions

**Goal:** Implement task CRUD, status updates, filtering, assignee validation, and Member boundaries.

```text
Implement milestone M5: task management in backend/.

TASK FIELDS
- title, description, type (Task/Bug/Feature), priority (Low/Medium/High/Critical),
  status (Backlog/Todo/In Progress/In Review/Done), project, assignee, reporter, dueDate.
- Include createdAt and updatedAt.
- Use soft deletion/archive only if the approved requirements specify it; otherwise follow documented deletion policy.

ENDPOINTS
- Create task.
- List tasks with pagination and filters.
- Get task detail.
- Update task fields.
- Update task status through a dedicated operation if needed.
- Delete/archive task according to the documented policy.

PERMISSIONS
- Admin can manage tasks across workspace projects.
- Project Manager can manage tasks only in their one assigned project.
- Member can create permitted tasks in assigned projects.
- Member cannot assign/reassign a task to another person.
- Member can update status only for tasks assigned to them.
- Member cannot modify protected fields such as reporter, assignee, or project.
- Validate all project/task IDs against workspace and membership scope.

DATA INTEGRITY
- Assignee must be an active member of the task's project.
- A task cannot be moved to a project the actor cannot manage.
- Validate due dates and enum values.
- Use transactions for task mutation and corresponding activity records once activity module is available.
- Avoid mass assignment: explicitly map allowed DTO fields.

Add tests for all role/field permission combinations, invalid assignee, cross-project task access, filtering, pagination, and validation. Update API docs. Run tests, lint, and type checks.
```

---

## Milestone M5.5 — Frontend-to-Backend API Integration

**Goal:** Replace mock repositories with real API-backed TanStack Query hooks and in-memory token refresh.

```text
Integrate the existing EJ Workboard frontend with the implemented NestJS backend APIs.

IMPORTANT:
- Preserve the established frontend design and routes.
- Replace temporary mock repositories with real API-backed repositories.
- Do not rewrite screens unnecessarily.
- Follow docs/api-guide.md as the source of truth for endpoint paths and DTOs.

API CLIENT
1. Create a centralized typed API client.
2. Browser code must call same-origin /api only.
3. Next.js server-side rewrite/proxy forwards /api requests to http://backend:4000 inside Docker.
4. Never expose or use the Docker hostname in browser-side JavaScript.
5. Normalize API errors and handle 401/403/404/422/500 states.
6. Use TanStack Query for query caching, invalidation, mutations, loading, and error states.
7. Avoid duplicating server state in local component state.

AUTH
- Connect registration, login, logout, refresh, current-user, and change-password flows.
- Protect authenticated routes and redirect appropriately.
- Do not store long-lived secrets in localStorage.
- Follow the backend's actual cookie/token transport design; do not invent a different auth model.
- Ensure refresh behavior avoids infinite retry loops.

FEATURE INTEGRATION
- Connect dashboard, projects, project details, team, invitations, tasks, and profile/settings to actual endpoints already implemented.
- Remove fake success behavior and mock mutations.
- Keep mock data only if it is clearly isolated for story/demo previews; production app routes must use real APIs.
- Use React Hook Form and Zod for request forms.
- Invalidate/refetch the correct TanStack Query keys after mutations.
- Render permission-aware controls, but rely on backend authorization for security.
- Add empty, loading, error, and success states.

TESTING
- Add frontend tests for API client behavior and key form states.
- Run frontend lint, type check, and build.
- Run backend tests and verify frontend/backend integration.
- Update README with actual environment variables and API proxy behavior.

At the end, list every route connected to real APIs and any remaining mock-only screen.
```

---

## Milestone M6 — Kanban Ordering, Comments & Activity

**Goal:** Implement persistent drag/drop ordering, task comments, and transactional activity logs.

```text
Implement milestone M6: persistent Kanban ordering, comments, and activity history.

KANBAN
- Columns: Backlog, Todo, In Progress, In Review, Done.
- Support drag/drop between columns and reordering within a column.
- Persist status and ordering through backend API.
- Validate that the actor can move the task.
- Handle concurrent or stale updates safely; return the latest task state.
- Provide optimistic UI only if failed requests roll back cleanly.

COMMENTS
- Add, list, and display task comments.
- Enforce project/task access on every request.
- Do not allow editing/deleting another user's comment unless explicitly authorized by the product rules.
- Escape/render user-generated content safely; do not inject raw HTML.

ACTIVITY
- Record relevant events: project creation/update/archive, membership changes, task creation/update/status change, comment creation, and invitation events where appropriate.
- Store actor, action, entity type/id, timestamp, and safe metadata.
- Never store passwords, raw tokens, or secrets.
- Write activity rows in the same transaction as the mutation when consistency requires it.

FRONTEND
- Connect board drag/drop to real mutations.
- Add loading and error handling.
- Update task detail comments and activity timeline.
- Ensure activity visibility respects project access.

Add tests for board ordering, unauthorized moves, comment permissions, transaction rollback, and activity creation. Update API documentation and run checks.
```

---

## Milestone M7 — Dashboards, Profile & Workspace Settings

**Goal:** Implement backend-scoped dashboards, profile/initials, and Admin-only settings.

```text
Implement milestone M7: role-specific dashboards, profile, and workspace settings.

DASHBOARDS
- Admin: workspace-wide project/task/member summary, overdue tasks, recent activity, upcoming due dates.
- Project Manager: data only for the single assigned active project.
- Member: assigned projects, assigned tasks, and personal due/overdue summary.
- All dashboard queries must enforce scope in the backend, not by fetching everything and filtering in the frontend.

PROFILE
- View/update permitted profile fields.
- Initials avatar derived from the user's name.
- Change password with current-password verification.
- Logout and session revocation.

WORKSPACE SETTINGS
- Admin-only settings endpoints and UI.
- Project Manager and Member must receive 403 for workspace administration endpoints.
- Do not expose settings controls to unauthorized users as an alternative to backend enforcement.

FRONTEND
- Connect all dashboard cards and widgets to real APIs.
- Add skeleton/loading, empty, and error states.
- Ensure counts and lists are based on the authenticated user's authorization scope.
- Keep date/time formatting consistent.

Add tests for dashboard data isolation by role, profile updates, password change, logout, and workspace-settings authorization. Run frontend and backend checks.
```

---

## Milestone M8.1 — Built-In Project Templates

**Goal:** Seed the 4 built-in templates and allow transactional project creation with real, editable tasks.

```text
Implement project templates for EJ Workboard using project_templates and project_template_tasks.

BUILT-IN TEMPLATES
1. Software Product Development
2. Bug Fixing and Maintenance
3. Website Launch
4. Mobile Application Development

REQUIREMENTS
- Admin and authorized Project Managers can select a template when creating a project, subject to project creation permissions.
- Template list includes name, description, category, and ordered task definitions.
- When a project is created from a template, create normal editable task records for that project.
- Template-created projects and tasks are real user data. Do not mark them as demo records.
- Template application must be transactional: project and all initial tasks are created together or not at all.
- Store template reference/snapshot if useful for provenance, but do not couple future project task edits to the template.
- Allow the user to edit/delete generated tasks as permitted by role rules.
- Add validation and authorization.
- Seed the four built-in templates idempotently.
- Add tests for template availability, project creation, task generation, transaction rollback, permissions, and demo-reset protection.
- Update docs and frontend template selection UI.

Do not add a custom template builder or template marketplace.
```

---

## Milestone M8.2 — Deterministic Demo Data & Safe Reset

**Goal:** Implement idempotent demo seeding and Admin-controlled reset that never deletes real or template-created data.

```text
Implement deterministic demo data for EJ Workboard with strict data-safety boundaries.

SEEDING
- Create a deterministic, idempotent seed script.
- Use stable identifiers/upsert patterns so repeated seed runs do not create duplicates.
- Create realistic sample workspace members, projects, project memberships, tasks, comments, and activity.
- Ensure seeded demo records carry an explicit demo provenance marker.
- Keep seed data clearly distinguishable from user-created records.
- Do not hardcode production credentials.
- For local demo credentials, use environment variables such as DEMO_ADMIN_PASSWORD and document that they are local-only. If no password is supplied, print a safe setup instruction rather than silently using a weak default.

ADMIN CONTROLS
- Add Admin-only “Load demo data” and “Reset demo data” actions.
- Show a confirmation dialog before reset.
- Explain in the UI that only demo records will be removed.
- Protect the endpoints with backend Admin authorization.

RESET SAFETY — CRITICAL
- Delete only records explicitly marked as demo-created.
- Delete in dependency-safe order and use a transaction.
- Never delete the workspace itself or the Admin owner account.
- Never delete records merely because they belong to a demo workspace if they are not explicitly marked demo.
- Never delete real user-created projects, tasks, comments, or activity.
- Never delete projects/tasks created from templates; template-generated records are real data.
- Never delete a user-created record that happens to reference a seeded template.
- If provenance is missing or ambiguous, preserve the record.
- Return a summary of exactly what was removed.

TESTS
1. Seed is idempotent.
2. Reset removes demo records.
3. Reset preserves manually created project and tasks.
4. Reset preserves template-generated project and tasks.
5. Reset preserves workspace and Admin owner.
6. Non-Admin cannot load/reset demo data.
7. Failure rolls back without partial deletion.

Update README with demo instructions and document local-only credential handling. Run all tests and checks.
```

---

## Milestone M8.3 — Security & Quality Review

**Goal:** Audit all 13 security/quality areas, fix confirmed defects, and add regression tests.

```text
Perform a production-minded quality and security review of the completed EJ Workboard implementation.

Do not add new product features. Inspect the existing code and fix defects within the approved scope.

REVIEW AREAS
1. Authentication/session handling: password hashing, refresh rotation, logout, token hash storage, expiry, cookie/token handling.
2. Authorization: Admin, Project Manager, Member boundaries on every backend endpoint.
3. Tenant isolation: cross-workspace and cross-project IDOR attempts.
4. Project Manager one-active-project invariant, including concurrency/race conditions.
5. Last active Admin protection.
6. Task assignee must be an active project member.
7. Member cannot assign tasks to others or update unassigned task status.
8. Invitation expiry, revocation, single-use, hashed token storage, and atomic acceptance.
9. Demo seed idempotency and reset safety; preserve all real and template-generated data.
10. Input validation, output handling, error responses, and safe logging.
11. Frontend loading, empty, error, success, and responsive states.
12. API proxy behavior: browser uses same-origin /api; Docker backend hostname is server-side only.
13. Environment validation and absence of committed secrets.

RUN
- Backend unit and integration tests.
- Frontend tests.
- Lint and type checks.
- Production builds for frontend and backend.
- Prisma schema validation and migration checks.
- Any existing end-to-end tests.

PROCESS
- First report findings with severity, file/location, reproduction, and impact.
- Fix confirmed defects in small, reviewable changes.
- Add regression tests for each important fix.
- Do not weaken authorization or remove tests to make the suite pass.
- Do not claim a check passed unless it was actually executed.
- Finish with a concise report of checks run, results, remaining risks, and known limitations.
```

---

## Milestone M8.4 — Clean Docker Run & Repository Handoff

**Goal:** Prepare a clean Docker run, verify documentation/security hygiene, and produce a final handoff report.

```text
Prepare EJ Workboard for a clean local run and repository handoff.

FINALIZATION
1. Verify README includes prerequisites, environment setup, Docker Compose startup, migrations, seed/demo data, test commands, troubleshooting, and shutdown.
2. Ensure .env.example is complete and contains placeholders only.
3. Ensure no real .env, secrets, tokens, passwords, or local database files are tracked.
4. Verify Docker Compose can build and start the application from a clean state.
5. Ensure database migrations run in the documented order.
6. Ensure health checks report service readiness.
7. Ensure frontend browser traffic uses same-origin /api and the Next.js server proxies to backend.
8. Verify demo seed and reset instructions.
9. Document that local Docker configuration is not production hardened.
10. Document production requirements: TLS, secret management, secure cookie/domain configuration, database backups and restore testing, monitoring, rate limiting, security headers, least-privilege database credentials, and deployment-specific scaling.
11. Run final frontend/backend lint, type checks, tests, and production builds.
12. Review git status and ensure only intended files are staged.

Do not push to a remote unless the user has configured and explicitly requested the target repository. If remote details are missing, provide the exact commands the user can run after reviewing the changes.

Produce a final handoff report:
- Implemented features.
- Architecture and technology stack.
- Commands to run locally.
- Tests and checks executed with real results.
- Known limitations and production-hardening tasks.
```

---

## Docker Command Reference

```bash
# Validate Compose configuration
docker compose config

# Build and start the application
docker compose up --build -d

# Check service status and health
docker compose ps

# Follow service logs
docker compose logs -f

# Run the seed script inside the backend container
docker compose exec backend npx prisma db seed

# Stop containers while preserving the database volume
docker compose down

# WARNING: remove containers AND persistent database volume (deletes local DB data)
docker compose down -v
```
