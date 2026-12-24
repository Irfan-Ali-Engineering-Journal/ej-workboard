# Acceptance Criteria: Engineering Journal Workboard (EJ Workboard)

All criteria below are written to be verified via automated integration/e2e tests and manual QA. Every feature group includes **happy paths**, **failure cases**, and **permission edge cases**.

---

## 1. Authentication

### Happy Paths
- **AC-AUTH-01:** `POST /auth/login` with valid email and password returns `200`, an access token, and a refresh token; the refresh token is stored in PostgreSQL as a hash (never plaintext).
- **AC-AUTH-02:** `POST /auth/refresh` with a valid, unrevoked refresh token returns `200` with a new access token (and rotated refresh token if rotation is enabled).
- **AC-AUTH-03:** `POST /auth/logout` invalidates the refresh token in PostgreSQL; subsequent `POST /auth/refresh` with that token returns `401`.
- **AC-AUTH-04:** `POST /auth/change-password` with valid current password and new password updates the password hash and returns `200`.

### Failure & Edge Cases
- **AC-AUTH-05:** `POST /auth/login` with wrong password or non-existent email returns `401` with a generic error message (no user enumeration) and logs no password.
- **AC-AUTH-06:** `POST /auth/change-password` with an incorrect current password returns `400` or `401` and leaves the existing password unchanged.
- **AC-AUTH-07:** Expired, malformed, or tampered JWTs and refresh tokens return `401` on protected endpoints.

---

## 2. Workspace Creation (Registration)

### Happy Paths
- **AC-WS-01:** `POST /auth/register` with valid user details and workspace name creates the `User`, `Workspace`, and `Admin` membership atomically in one transaction and returns `201`.

### Failure & Edge Cases
- **AC-WS-02:** `POST /auth/register` with an already-registered email returns `409` and rolls back without creating an orphan workspace.
- **AC-WS-03:** `POST /auth/register` with missing/invalid required fields (e.g., weak password, empty workspace name) returns `400` and creates zero database rows.

---

## 3. Invitations

### Happy Paths
- **AC-INV-01:** `Admin` calls `POST /invitations` with a target role (`Admin`, `Project Manager`, `Member`); returns `201` with a shareable invitation link/token. Only the token hash is stored in PostgreSQL.
- **AC-INV-02:** `Admin` calls `GET /invitations` to list pending/accepted/revoked invitations (raw token is never returned after creation).
- **AC-INV-03:** `Admin` calls `DELETE /invitations/:id` (or revoke) to invalidate a pending invitation.
- **AC-INV-04:** An unauthenticated user opens a valid invitation link and submits registration details; backend validates the token hash, atomically creates the user in the workspace with the pre-assigned role, and marks the invitation as consumed (`acceptedAt != null`).

### Failure & Edge Cases
- **AC-INV-05:** Attempting to accept an already-used, revoked, or expired invitation returns `400` or `410` and creates no user.
- **AC-INV-06:** `Project Manager` or `Member` calling `POST /invitations`, `GET /invitations`, or `DELETE /invitations/:id` receives `403`.
- **AC-INV-07:** Accepting an invitation with an email that already exists in the system returns `409` and does not consume the invitation.

---

## 4. Role Management & Workspace Members

### Happy Paths
- **AC-ROLE-01:** `Admin` can list all workspace members (`GET /members`) and update a member's workspace role (`PATCH /members/:id/role`) between `Admin`, `Project Manager`, and `Member`.
- **AC-ROLE-02:** `Admin` can remove/deactivate a non-last-Admin member (`DELETE /members/:id`), revoking their active sessions.

### Failure & Edge Cases
- **AC-ROLE-03:** Attempting to demote or remove the **last active `Admin`** in the workspace returns `400` or `409` and preserves their `Admin` role and active status.
- **AC-ROLE-04:** `Project Manager` or `Member` calling role-change or member-removal endpoints receives `403`.
- **AC-ROLE-05:** Demoting a `Project Manager` who currently manages an active project converts their active `MANAGER` project assignment to `MEMBER` inside the same transaction so non-PMs never retain `MANAGER` authority.

---

## 5. Projects

### Happy Paths
- **AC-PROJ-01:** `Admin` can create a project (`POST /projects`) with a name, workspace-unique key, and optional template; returns `201`.
- **AC-PROJ-02:** `Admin` can list and view all projects in the workspace (`GET /projects`, `GET /projects/:id`).
- **AC-PROJ-03:** `Project Manager` can view their managed project and any other project where they are a `Member`.
- **AC-PROJ-04:** `Member` can list and view **only** projects where they are an active project member.

### Failure & Edge Cases
- **AC-PROJ-05:** Creating a project with a duplicate `key` in the same workspace returns `409`.
- **AC-PROJ-06:** `Project Manager` or `Member` attempting `POST /projects` or `DELETE /projects/:id` receives `403`.
- **AC-PROJ-07:** `Member` (or `Project Manager`) requesting `GET /projects/:id` for a project they do not belong to receives `403` (or `404` per API convention, never leaking project data).

---

## 6. Project Membership & PM Assignment

### Happy Paths
- **AC-PMEM-01:** `Admin` can assign a workspace `Project Manager` to a project (`MANAGER` project role) when that user has `0` active `MANAGER` project assignments.
- **AC-PMEM-02:** `Admin` (on any project) and `Project Manager` (on their single managed project) can add/remove active workspace members as `MEMBER` on that project.
- **AC-PMEM-03:** A workspace `Project Manager` can be added as a `MEMBER` on another project while still managing their one active project.

### Failure & Edge Cases
- **AC-PMEM-04:** Assigning a `Project Manager` as `MANAGER` on a **second** active project returns `409` and is blocked at both service and DB constraint levels.
- **AC-PMEM-05:** Assigning a workspace `Member` as `MANAGER` of a project without promoting their workspace role returns `400`/`409`.
- **AC-PMEM-06:** `Project Manager` attempting to add/remove members on a project where they are only a `MEMBER` (or not a member) receives `403`.
- **AC-PMEM-07:** `Member` attempting to add/remove project members receives `403`.

---

## 7. Tasks

### Happy Paths
- **AC-TASK-01:** `Admin` and `Project Manager` (on managed project) can create, read, update, and delete tasks (`Task`, `Bug`, `Feature`), set priorities (`Low`, `Medium`, `High`, `Critical`), set statuses (`Backlog`, `Todo`, `In Progress`, `In Review`, `Done`), and assign/reassign to any active member of that project.
- **AC-TASK-02:** `Member` (and `Project Manager` acting as `Member` on another project) can create tasks in their assigned project, either unassigned or assigned to themselves (`assigneeId = currentUser.id`).
- **AC-TASK-03:** `Member` can edit non-status fields (`title`, `description`, `type`, `priority`, `dueDate`) on tasks they reported or are assigned to.
- **AC-TASK-04:** `Member` can update `status` on tasks assigned to them (`assigneeId === currentUser.id`).
- **AC-TASK-05:** `GET /projects/:id/tasks` supports filtering by `status`, `priority`, `type`, `assigneeId`, and search text.

### Failure & Edge Cases
- **AC-TASK-06:** Assigning a task to a user who is **not** an active member of that project returns `400` or `422`.
- **AC-TASK-07:** `Member` attempting to assign or reassign a task to another user (`assigneeId != currentUser.id`) returns `403`.
- **AC-TASK-08:** `Member` attempting to update `status` on an unassigned task or a task assigned to someone else returns `403`.
- **AC-TASK-09:** `Member` attempting to edit non-status fields on a task they neither reported nor are assigned to returns `403`.
- **AC-TASK-10:** Invalid enum values for `type`, `priority`, or `status` return `400`.

---

## 8. Kanban Board

### Happy Paths
- **AC-KAN-01:** Kanban view groups tasks into the 5 status columns (`Backlog`, `Todo`, `In Progress`, `In Review`, `Done`) ordered by persisted column position.
- **AC-KAN-02:** Dragging a task within the same column or across columns persists the new `status` and `position` in PostgreSQL and survives full page reload.

### Failure & Edge Cases
- **AC-KAN-03:** `Member` dragging a task not assigned to them to another status column is rejected by the backend (`403`) and the UI reverts the card to its persisted state.
- **AC-KAN-04:** Concurrent or rapid drag/drop updates do not corrupt column ordering or produce duplicate/invalid statuses.

---

## 9. Comments

### Happy Paths
- **AC-COM-01:** Any active project member (`Admin`, `Project Manager`, `Member`) can list and post comments on tasks inside projects they have access to.
- **AC-COM-02:** Posting a comment writes both the comment and an activity log entry inside the same transaction.

### Failure & Edge Cases
- **AC-COM-03:** Empty/whitespace-only comments return `400`.
- **AC-COM-04:** Users who are not members of the task's project (excluding `Admin`) receive `403` when reading or posting comments.

---

## 10. Activity

### Happy Paths
- **AC-ACT-01:** Task detail view displays chronological activity entries for task creation, field edits, status transitions, assignee changes, and comments.
- **AC-ACT-02:** Activity entries are created atomically within the same transaction as the triggering task/comment mutation; if activity logging fails, the mutation rolls back.

### Failure & Edge Cases
- **AC-ACT-03:** Activity logs are immutable via the API (no `PATCH`/`DELETE` endpoints for activity records).
- **AC-ACT-04:** Users without access to the project receive `403` when requesting task activity.

---

## 11. Dashboards

### Happy Paths
- **AC-DASH-01:** `Admin` dashboard displays workspace-wide counts (projects, tasks by status/priority, active members).
- **AC-DASH-02:** `Project Manager` dashboard displays metrics scoped to their managed project (and clearly separates any projects where they are a `Member`).
- **AC-DASH-03:** `Member` dashboard displays only their assigned projects and tasks assigned to them.

### Failure & Edge Cases
- **AC-DASH-04:** Dashboard API endpoints never leak counts, titles, or task data from projects the requesting user cannot access.

---

## 12. Templates

### Happy Paths
- **AC-TPL-01:** Creating a project with any of the 4 templates (`Software Product Development`, `Bug Fixing/Maintenance`, `Website Launch`, `Mobile Application Development`) seeds the template's predefined tasks/structure atomically in the project creation transaction.

### Failure & Edge Cases
- **AC-TPL-02:** Supplying an unknown template identifier returns `400` and creates no project.

---

## 13. Demo Data

### Happy Paths
- **AC-DEMO-01:** `Admin` can trigger Demo Data Load (`POST /demo/load`), deterministically seeding demo users, demo projects, demo tasks, comments, and activity logs marked with `is_demo = true`.
- **AC-DEMO-02:** `Admin` can trigger Demo Data Reset (`POST /demo/reset`), which cascade-deletes all `is_demo = true` projects (including any child records created inside them) and any remaining `is_demo = true` records in a single transaction.
- **AC-DEMO-03:** Non-demo projects, tasks, and users remain completely intact after Demo Data Reset.

### Failure & Edge Cases
- **AC-DEMO-04:** `Project Manager` or `Member` calling `/demo/load` or `/demo/reset` receives `403`.
- **AC-DEMO-05:** Calling `/demo/load` twice does not duplicate demo records or fail ungracefully (idempotent or returns clear conflict/already-loaded state).

---

## 14. Profile

### Happy Paths
- **AC-PROF-01:** Authenticated user can view and update their profile name (`GET /profile`, `PATCH /profile`).
- **AC-PROF-02:** Avatar is rendered deterministically from the user's initials across the UI; no image upload endpoints exist.

### Failure & Edge Cases
- **AC-PROF-03:** Profile update cannot escalate `role` or change `workspaceId` (extra/forbidden fields are stripped or rejected with `400`).

---

## 15. Settings

### Happy Paths
- **AC-SET-01:** `Admin` can view and update workspace settings (`GET /workspace/settings`, `PATCH /workspace/settings`, e.g., workspace name).

### Failure & Edge Cases
- **AC-SET-02:** `Project Manager` or `Member` attempting to update workspace settings receives `403`.
