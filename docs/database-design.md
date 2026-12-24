# Database Design: Engineering Journal Workboard (EJ Workboard)

**Database:** PostgreSQL 16  
**ORM & Migrations:** Prisma ORM with versioned SQL migrations (`prisma migrate`)

---

## 1. Entity-Relationship Diagram

```mermaid
erDiagram
    workspaces ||--o{ workspace_members : has
    workspaces ||--o{ invitations : issues
    workspaces ||--o{ projects : owns

    users ||--o{ workspace_members : belongs_to
    users ||--o{ refresh_sessions : holds
    users ||--o{ invitations : creates
    users ||--o{ projects : creates
    users ||--o{ tasks : reports
    users ||--o{ tasks : assigned_to
    users ||--o{ comments : writes
    users ||--o{ activity_logs : performs

    invitations ||--o{ invitation_projects : preassigns
    projects ||--o{ invitation_projects : referenced_by

    projects ||--o{ project_members : has
    workspace_members ||--o{ project_members : participates_in

    projects ||--o{ tasks : contains
    tasks ||--o{ comments : has
    tasks ||--o{ activity_logs : tracks

    project_templates ||--o{ project_template_tasks : defines
```

---

## 2. Enums

- `WorkspaceRole`: `ADMIN`, `PROJECT_MANAGER`, `MEMBER`
- `ProjectMemberRole`: `MANAGER`, `MEMBER`
- `MembershipStatus`: `ACTIVE`, `INACTIVE`
- `ProjectStatus`: `ACTIVE`, `ARCHIVED`
- `TaskType`: `TASK`, `BUG`, `FEATURE`
- `TaskPriority`: `LOW`, `MEDIUM`, `HIGH`, `CRITICAL`
- `TaskStatus`: `BACKLOG`, `TODO`, `IN_PROGRESS`, `IN_REVIEW`, `DONE`
- `InvitationStatus`: `PENDING`, `ACCEPTED`, `REVOKED`, `EXPIRED`
- `ActivityAction`: `TASK_CREATED`, `TASK_UPDATED`, `TASK_STATUS_CHANGED`, `TASK_ASSIGNED`, `TASK_MOVED`, `COMMENT_ADDED`

---

## 3. Table Specifications

### 3.1 `users`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK, default `gen_random_uuid()` |
| `email` | `VARCHAR(255)` | `UNIQUE`, `NOT NULL`, normalized lowercase |
| `name` | `VARCHAR(120)` | `NOT NULL` |
| `password_hash` | `TEXT` | `NOT NULL` (bcrypt/argon2) |
| `is_active` | `BOOLEAN` | `NOT NULL`, default `true` |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL`, default `now()` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(email)`, `INDEX(is_demo)`.

### 3.2 `workspaces`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `name` | `VARCHAR(120)` | `NOT NULL` |
| `slug` | `VARCHAR(120)` | `UNIQUE`, `NOT NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

*Note: Workspaces themselves are not marked `is_demo`; demo data is seeded inside an existing workspace.*

### 3.3 `workspace_members`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `workspace_id` | `UUID` | FK → `workspaces(id)` `ON DELETE RESTRICT` |
| `user_id` | `UUID` | FK → `users(id)` `ON DELETE RESTRICT`, `UNIQUE(user_id)` (single-workspace user model) |
| `role` | `WorkspaceRole` | `NOT NULL` |
| `status` | `MembershipStatus` | `NOT NULL`, default `ACTIVE` |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(workspace_id, user_id)`, `UNIQUE(user_id)`, `INDEX(workspace_id, role, status)`, `INDEX(is_demo)`.

### 3.4 `refresh_sessions`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `user_id` | `UUID` | FK → `users(id)` `ON DELETE CASCADE` |
| `token_hash` | `CHAR(64)` | `UNIQUE`, `NOT NULL` (SHA-256 hex of refresh token) |
| `family_id` | `UUID` | `NOT NULL` (tracks rotation chain for reuse detection) |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `revoked_at` | `TIMESTAMPTZ` | `NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(token_hash)`, `INDEX(user_id, revoked_at)`, `INDEX(family_id)`.

### 3.5 `invitations`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `workspace_id` | `UUID` | FK → `workspaces(id)` `ON DELETE RESTRICT` |
| `invited_by_id` | `UUID` | FK → `users(id)` `ON DELETE RESTRICT` |
| `email` | `VARCHAR(255)` | `NOT NULL`, normalized lowercase |
| `role` | `WorkspaceRole` | `NOT NULL` |
| `status` | `InvitationStatus` | `NOT NULL`, default `PENDING` |
| `token_hash` | `CHAR(64)` | `UNIQUE`, `NOT NULL` (SHA-256 hex of invite token) |
| `expires_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `accepted_at` | `TIMESTAMPTZ` | `NULL` |
| `revoked_at` | `TIMESTAMPTZ` | `NULL` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(token_hash)`, `INDEX(workspace_id, status)`, `INDEX(workspace_id, email, status)`.

### 3.6 `invitation_projects`
Allows an `Admin` to optionally pre-assign project memberships on an invitation (applied atomically upon acceptance).

| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `invitation_id` | `UUID` | FK → `invitations(id)` `ON DELETE CASCADE` |
| `project_id` | `UUID` | FK → `projects(id)` `ON DELETE CASCADE` |
| `project_role` | `ProjectMemberRole` | `NOT NULL`, default `MEMBER` |

**Indexes:** `UNIQUE(invitation_id, project_id)`.

### 3.7 `projects`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `workspace_id` | `UUID` | FK → `workspaces(id)` `ON DELETE RESTRICT` |
| `key` | `VARCHAR(16)` | `NOT NULL`, uppercase alphanumeric (e.g., `EJW`) |
| `name` | `VARCHAR(120)` | `NOT NULL` |
| `description` | `TEXT` | `NULL` |
| `status` | `ProjectStatus` | `NOT NULL`, default `ACTIVE` |
| `created_by_id` | `UUID` | FK → `users(id)` `ON DELETE RESTRICT` |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(workspace_id, key)`, `INDEX(workspace_id, status)`, `INDEX(is_demo)`.  
*Template-created projects always set `is_demo = false`.*

### 3.8 `project_members`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `project_id` | `UUID` | FK → `projects(id)` `ON DELETE CASCADE` |
| `workspace_member_id` | `UUID` | FK → `workspace_members(id)` `ON DELETE RESTRICT` |
| `project_role` | `ProjectMemberRole` | `NOT NULL` (`MANAGER` or `MEMBER`) |
| `status` | `MembershipStatus` | `NOT NULL`, default `ACTIVE` |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(project_id, workspace_member_id)`, `INDEX(workspace_member_id, project_role, status)`, `INDEX(is_demo)`, plus **custom partial unique index** (see Section 4).

### 3.9 `tasks`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `project_id` | `UUID` | FK → `projects(id)` `ON DELETE CASCADE` |
| `task_number` | `INTEGER` | `NOT NULL` (sequential per project, e.g., `EJW-12`) |
| `title` | `VARCHAR(200)` | `NOT NULL` |
| `description` | `TEXT` | `NULL` |
| `type` | `TaskType` | `NOT NULL` |
| `priority` | `TaskPriority` | `NOT NULL` |
| `status` | `TaskStatus` | `NOT NULL`, default `BACKLOG` |
| `position` | `INTEGER` | `NOT NULL` (ordering within `(project_id, status)` column) |
| `reporter_id` | `UUID` | FK → `users(id)` `ON DELETE RESTRICT` |
| `assignee_id` | `UUID` | `NULL`, FK → `users(id)` `ON DELETE SET NULL` |
| `due_date` | `TIMESTAMPTZ` | `NULL` |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `UNIQUE(project_id, task_number)`, `INDEX(project_id, status, position)`, `INDEX(project_id, assignee_id)`, `INDEX(project_id, priority, type)`, `INDEX(due_date)`, `INDEX(is_demo)`.

### 3.10 `comments`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `task_id` | `UUID` | FK → `tasks(id)` `ON DELETE CASCADE` |
| `author_id` | `UUID` | FK → `users(id)` `ON DELETE RESTRICT` |
| `body` | `TEXT` | `NOT NULL` |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `INDEX(task_id, created_at)`, `INDEX(is_demo)`.

### 3.11 `activity_logs`
| Column | Type | Constraints / Notes |
| :--- | :--- | :--- |
| `id` | `UUID` | PK |
| `task_id` | `UUID` | FK → `tasks(id)` `ON DELETE CASCADE` |
| `actor_id` | `UUID` | FK → `users(id)` `ON DELETE RESTRICT` |
| `action` | `ActivityAction` | `NOT NULL` |
| `metadata` | `JSONB` | `NOT NULL`, default `{}` (e.g., `{ field, from, to }`) |
| `is_demo` | `BOOLEAN` | `NOT NULL`, default `false` |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL` |

**Indexes:** `INDEX(task_id, created_at)`, `INDEX(is_demo)`.

### 3.12 `project_templates` & `project_template_tasks`
**`project_templates`:**
- `id` (`UUID` PK), `slug` (`VARCHAR(64)` `UNIQUE`), `name` (`VARCHAR(120)`), `category` (`VARCHAR(64)`), `description` (`TEXT`), `default_key_prefix` (`VARCHAR(8)`).
- Seeded idempotently with the 4 built-in templates: `Software Product Development`, `Bug Fixing and Maintenance`, `Website Launch`, `Mobile Application Development`.
- `projects.template_id` (`UUID NULL`, `ON DELETE SET NULL`) records optional provenance without coupling future task edits to the template.

**`project_template_tasks`:**
- `id` (`UUID` PK), `template_id` (`UUID` FK → `project_templates(id)` `ON DELETE CASCADE`), `title` (`VARCHAR(200)`), `description` (`TEXT`), `type` (`TaskType`), `priority` (`TaskPriority`), `status` (`TaskStatus`), `position` (`INTEGER`).

---

## 4. Constraints That Cannot Be Expressed Directly in Prisma

Prisma's `schema.prisma` DSL has structural limitations for several domain invariants. Below is each constraint and its safe enforcement strategy:

| Constraint | Why Prisma Cannot Express It | Safe Enforcement Strategy |
| :--- | :--- | :--- |
| **1. Project Manager max 1 active `MANAGER` project assignment** | Prisma `@@unique` does not support conditional `WHERE` clauses (partial unique indexes). | Add a **custom SQL partial unique index** inside a Prisma migration (`--create-only` then edit SQL):<br>`CREATE UNIQUE INDEX uq_pm_one_active_project ON project_members (workspace_member_id) WHERE project_role = 'MANAGER' AND status = 'ACTIVE';` |
| **2. Task assignee must be an active member of the task's project** | Prisma cannot express cross-table conditional FKs (`assignee_id` exists in `project_members` for `project_id` with `status = 'ACTIVE'`). | Enforce inside `TasksService` within a `prisma.$transaction` using row locking (`SELECT ... FOR UPDATE` on `project_members` where `project_id = task.projectId AND user_id = assigneeId AND status = 'ACTIVE'`). Optionally reinforce with a PostgreSQL `BEFORE INSERT OR UPDATE` trigger on `tasks`. |
| **3. Last active `ADMIN` cannot be removed or demoted** | Aggregate count rules (`COUNT(*) >= 1`) cannot be declared in Prisma schema. | Enforce in `MembersService` inside a serializable/locked transaction: lock `workspace_members` rows for `workspace_id` with `role = 'ADMIN' AND status = 'ACTIVE'` (`FOR UPDATE`), reject with `409 Conflict` if count would drop to `0`. |
| **4. Same-workspace consistency (`project_members` ↔ `projects`)** | Prisma single-column FKs do not verify that `project.workspace_id == workspace_member.workspace_id`. | Enforce in `ProjectMembersService` transaction, and optionally add composite FKs `(workspace_id, project_id)` in raw SQL migration. |
| **5. Demo-data cascade isolation** | Real users can create tasks/comments inside a demo project. | `projects` cascade-deletes `project_members`, `tasks`, `comments`, and `activity_logs`. Demo reset runs in a single transaction: `DELETE FROM projects WHERE is_demo = true;` followed by `DELETE FROM workspace_members WHERE is_demo = true;` and `DELETE FROM users WHERE is_demo = true;`. Non-demo projects (`is_demo = false`) and template-created projects (`is_demo = false`) are never matched. |
