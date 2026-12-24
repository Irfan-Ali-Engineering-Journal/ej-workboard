# Product Requirements Document (PRD): Engineering Journal Workboard (EJ Workboard)

**Version:** 1.0  
**Status:** Draft (Pre-Implementation)  
**Target Stack:** Node.js (NestJS), Next.js, PostgreSQL

---

## 1. Problem Statement

Software engineering teams need a focused, workspace-scoped project and task management tool that enforces clear operational boundaries between workspace administrators, single-project leads, and individual contributors. Many general-purpose tools either overcomplicate permissions with custom policy builders or fail to enforce role and project boundaries on the backend, leading to accidental cross-project edits, unvalidated task assignments, and inconsistent audit trails.

**EJ Workboard** solves this by providing a disciplined, self-contained workboard with strict backend-enforced role-based access control (`Admin`, `Project Manager`, `Member`), persistent Kanban workflows, deterministic demo data for evaluation, and transactional auditability—without external SaaS dependencies.

---

## 2. Goals

1. **Strict Backend-Enforced Access Control:** Enforce workspace and project permissions on every API endpoint, ensuring `Admin`, `Project Manager`, and `Member` boundaries cannot be bypassed via direct API calls.
2. **Focused Project Leadership:** Restrict `Project Manager` users to managing at most one active project at a time while still allowing them to participate as a `Member` on other projects.
3. **Predictable Task & Kanban Execution:** Provide structured task tracking (`Task`, `Bug`, `Feature`), persistent drag-and-drop Kanban ordering, comments, and transactional activity logs.
4. **Zero-Dependency Onboarding:** Support workspace creation on registration and manual, single-use, hashed invitation links without requiring an email delivery provider.
5. **Safe Evaluation via Demo Mode:** Provide deterministic demo data seeding and Admin-controlled cascade reset that removes only demo-marked records.
6. **Transactional & Security Integrity:** Protect credentials and tokens (hashed refresh and invitation tokens, no sensitive logging) and maintain data consistency via database transactions and indexes.

---

## 3. Non-Goals (Out of Scope)

The following are explicitly **excluded** from EJ Workboard:
- Email delivery providers or automated email notifications
- Cloud-managed databases (local PostgreSQL only)
- File/object storage or image/avatar uploads (initials-based avatars only)
- WebSockets or real-time push synchronization
- Billing, subscriptions, or payment processing
- External third-party integrations (GitHub, Slack, Jira, etc.)
- Custom permission builders or dynamic roles beyond `Admin`, `Project Manager`, `Member`
- Native mobile applications
- AI features inside the final product

---

## 4. Personas

| Persona | Role | Primary Responsibilities & Constraints |
| :--- | :--- | :--- |
| **Workspace Owner / Engineering Lead** | `Admin` | Creates the workspace on registration. Manages workspace settings, invitations, user roles, all projects, and demo data. Cannot be removed/demoted if they are the last active `Admin`. |
| **Project Lead** | `Project Manager` | Manages **one** active assigned project (project members and all tasks within that project). Can also be added as a regular `Member` on other projects. Cannot access workspace settings, invitations, or other projects' management. |
| **Software Engineer / Contributor** | `Member` | Views assigned projects, creates tasks, self-assigns or edits non-status fields on tasks they report or own, comments, and updates task status **only** for tasks assigned to them. Cannot manage members, roles, or assign tasks to others. |

---

## 5. User Journeys

### 5.1 Unauthenticated & Onboarding
1. **Workspace Registration:** A new user registers with name, email, password, and workspace name. The backend atomically creates the user, workspace, and active `Admin` membership, then issues session tokens.
2. **Invitation Acceptance:** An invited user opens a manually shared, single-use invitation link. They register with their name and password (bound to the invitation's pre-assigned role and workspace). The backend validates the hashed token, atomically creates the user and workspace membership, marks the invitation consumed, and issues session tokens.
3. **Authentication Lifecycle:** A registered user logs in, refreshes their session using a hashed refresh token, or logs out (invalidating the refresh token).

### 5.2 Admin
1. **Dashboard:** Views workspace-wide summary metrics (total projects, task distribution by status/priority, member counts).
2. **Members & Invitations:** Generates single-use invitation links with a pre-assigned role (`Admin`, `Project Manager`, `Member`), revokes unused invitations, changes member roles, and removes/deactivates members (blocked if targeting the last active `Admin`).
3. **Projects & Templates:** Creates projects (blank or from one of the 4 templates) with a workspace-unique key, assigns a `Project Manager` (blocked if that PM already manages an active project), and manages project memberships.
4. **Demo Data:** Triggers deterministic demo data load for evaluation, and resets demo data (cascade-deleting all records inside `is_demo` projects and all `is_demo` records while preserving non-demo data).
5. **Settings & Profile:** Updates workspace settings, edits own profile, changes password, and views initials-based avatar.

### 5.3 Project Manager
1. **Dashboard:** Views metrics scoped to their active managed project (and summary of any other projects where they are a `Member`).
2. **Managed Project Administration:** Adds/removes active workspace members to/from their managed project, creates/edits tasks, assigns/reassigns tasks to active project members, drags/drops Kanban cards, comments, and reviews activity logs.
3. **Cross-Project Participation (as Member):** On other projects where they are added as a `Member`, operates strictly under `Member` permissions.
4. **Profile:** Updates own profile and changes password; blocked from workspace settings and role management.

### 5.4 Member
1. **Dashboard:** Views metrics for assigned projects and tasks assigned to them.
2. **Project & Kanban Execution:** Views assigned projects, creates tasks (`Task`, `Bug`, `Feature`), optionally self-assigns, edits non-status fields on tasks they created or are assigned to, updates `status` (including Kanban drag/drop) **only** on tasks assigned to them, and posts comments.
3. **Profile:** Updates own profile and changes password.

---

## 6. Functional Requirements

### 6.1 Authentication & Session Management
- **FR-AUTH-01:** Register a new user and create a new workspace with the user as its first `Admin`.
- **FR-AUTH-02:** Login with email and password; issue access token and refresh token.
- **FR-AUTH-03:** Refresh session using a valid refresh token (stored as a hash).
- **FR-AUTH-04:** Logout to revoke/invalidate the active refresh token.
- **FR-AUTH-05:** Authenticated users can change their password after verifying their current password.

### 6.2 Workspace, Members & Invitations
- **FR-WS-01:** Each user account belongs to a single workspace.
- **FR-WS-02:** `Admin` can generate single-use, manually shareable invitation links with a pre-assigned role (`Admin`, `Project Manager`, `Member`).
- **FR-WS-03:** `Admin` can list and revoke pending invitations.
- **FR-WS-04:** `Admin` can view workspace members, update their workspace roles, and remove/deactivate members.
- **FR-WS-05:** The system must prevent removing or demoting the last active `Admin` in a workspace.

### 6.3 Projects & Templates
- **FR-PROJ-01:** `Admin` can create, view, update, and manage all projects in the workspace.
- **FR-PROJ-02:** Project keys must be unique within a workspace.
- **FR-PROJ-03:** Creating a project supports optional initialization from four built-in templates:
  1. `Software Product Development`
  2. `Bug Fixing/Maintenance`
  3. `Website Launch`
  4. `Mobile Application Development`
- **FR-PROJ-04:** `Admin` can assign a `Project Manager` to a project; a `Project Manager` must not hold more than one active managed project assignment at a time.
- **FR-PROJ-05:** `Admin` (on any project) and `Project Manager` (on their single managed project) can add/remove active workspace members to/from the project.

### 6.4 Tasks, Kanban, Comments & Activity
- **FR-TASK-01:** Tasks support types (`Task`, `Bug`, `Feature`), priorities (`Low`, `Medium`, `High`, `Critical`), and statuses (`Backlog`, `Todo`, `In Progress`, `In Review`, `Done`).
- **FR-TASK-02:** Task details include `title`, `description`, `type`, `priority`, `status`, `assignee`, `reporter`, `dueDate`, `comments`, and `activity`.
- **FR-TASK-03:** Task `assignee` must be validated as an active member of the task's project.
- **FR-TASK-04:** Tasks support filtering (e.g., by status, priority, type, assignee, search query).
- **FR-KANBAN-01:** Kanban board displays tasks grouped by the 5 statuses and ordered persistently within each column.
- **FR-KANBAN-02:** Dragging and dropping a task card persists both status changes and column ordering to PostgreSQL.
- **FR-COMM-01:** Any active project member (`Admin`, `Project Manager`, `Member`) can view and post comments on tasks in projects they can access.
- **FR-ACT-01:** All task creations, updates (status, priority, assignee, fields), and comments record an immutable activity log entry.

### 6.5 Dashboards, Profile, Settings & Demo Data
- **FR-DASH-01:** Role-specific dashboards display tailored summaries for `Admin`, `Project Manager`, and `Member`.
- **FR-PROF-01:** Users can view/update their profile; avatars are rendered strictly from user initials (no image upload).
- **FR-SET-01:** `Admin` can view and update workspace settings.
- **FR-DEMO-01:** `Admin` can load a deterministic demo dataset flagged with `is_demo = true`.
- **FR-DEMO-02:** `Admin` can reset demo data, which cascade-deletes all records inside `is_demo` projects and any remaining `is_demo = true` records without affecting non-demo data.

---

## 7. Non-Functional Requirements

- **NFR-SEC-01 (Backend Authorization):** All role, workspace, and project checks must be enforced in NestJS guards/services; UI hiding is never treated as security.
- **NFR-SEC-02 (Token & Password Hashing):** Passwords must use a strong adaptive hash (e.g., bcrypt/argon2). Refresh tokens and invitation tokens must be stored only as cryptographic hashes.
- **NFR-SEC-03 (Log Hygiene):** Passwords, raw refresh tokens, raw invitation tokens, and secrets must never be written to logs or returned in error payloads.
- **NFR-DATA-01 (Transactionality):** Registration + workspace + `Admin` membership, invitation acceptance + membership, task mutations + activity logs, and demo reset must execute inside database transactions.
- **NFR-PERF-01 (Indexing):** Frequent filter and join columns (`workspace_id`, `project_id`, `user_id`, `status`, `assignee_id`, `is_demo`, token hashes) must be indexed.
- **NFR-LOCAL-01 (Self-Contained):** Runs locally via Docker/PostgreSQL with zero cloud DB or external SaaS dependencies.

---

## 8. Permissions Matrix

| Action | Admin | Project Manager (Managed Project) | Project Manager (Other Project as Member) | Member (Assigned Project) | Member (Unassigned Project) |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Manage workspace settings | Yes | No | No | No | No |
| Create/revoke invitations | Yes | No | No | No | No |
| Change workspace roles / remove members | Yes* | No | No | No | No |
| Load / reset demo data | Yes | No | No | No | No |
| Create projects / assign PMs | Yes | No | No | No | No |
| Manage project members | Yes | Yes | No | No | No |
| View project & tasks | Yes | Yes | Yes | Yes | No |
| Create tasks | Yes | Yes | Yes (self-assign or unassigned) | Yes (self-assign or unassigned) | No |
| Edit non-status task fields | Yes | Yes | Own/reported tasks only | Own/reported tasks only | No |
| Assign/reassign task to others | Yes | Yes | No | No | No |
| Update task status (incl. Kanban) | Yes | Yes | Only if assigned to self | Only if assigned to self | No |
| Comment on tasks | Yes | Yes | Yes | Yes | No |

*\*Admin cannot remove or demote the last active Admin in the workspace.*

---

## 9. Data Rules

1. **Workspace Scoping:** Every domain entity (`projects`, `invitations`, `users`, etc.) is scoped to a `workspace_id`. Cross-workspace access is impossible.
2. **Unique Project Key:** `(workspace_id, key)` must have a unique constraint.
3. **Single Active PM Assignment:** A user with workspace role `Project Manager` may have at most one active `MANAGER` project membership.
4. **Assignee Validity:** A task's `assignee_id` (when non-null) must reference an active member of that task's `project_id`.
5. **Audit Trail Atomicity:** Every task mutation or comment write must insert an `activity_logs` record in the same SQL transaction.
6. **Demo Isolation & Cascade:** Demo records carry `is_demo = true`. Demo reset cascade-deletes `is_demo` projects (and all child records within them, even if created by a non-demo user) plus any standalone `is_demo` records.

---

## 10. Risks

| Risk | Impact | Mitigation |
| :--- | :--- | :--- |
| **Authorization Bypass on Direct API Calls** | High | Enforce NestJS guards + service-level ownership/membership checks on every endpoint; write negative authorization tests for every role. |
| **Kanban Ordering Race Conditions** | Medium | Perform column reorder updates inside transactions with deterministic position spacing or row locking. |
| **PM Role / Project State Drift** | Medium | Enforce single active PM assignment at both service logic and database index levels (partial unique index). |
| **Accidental Deletion of Real Data During Demo Reset** | High | Explicitly scope reset to `is_demo = true` records and test reset with mixed demo + real user data. |
| **Token Leakage in Logs** | High | Redact `password`, `token`, `authorization` headers in NestJS logger/interceptors. |
