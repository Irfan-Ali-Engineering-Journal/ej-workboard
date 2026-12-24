# API Guide: Engineering Journal Workboard (EJ Workboard)

**Base URL (Browser):** `/api` (proxied by Next.js to `http://backend:4000/api`)  
**Auth Scheme:** `Authorization: Bearer <accessToken>`  
**Validation:** Strict DTO validation (`whitelist: true`, `forbidNonWhitelisted: true`)

---

## 1. Conventions

### Pagination & Filtering
List endpoints supporting pagination accept:
- `page` (default `1`, min `1`)
- `limit` (default `20`, max `100`)

Paginated response envelope:
```json
{
  "items": [],
  "meta": { "page": 1, "limit": 20, "total": 42, "totalPages": 3 }
}
```

### Standard Error Envelope
```json
{
  "statusCode": 403,
  "error": "Forbidden",
  "message": "Members cannot assign tasks to other users",
  "timestamp": "2026-12-23T12:00:00.000Z",
  "path": "/api/tasks/123"
}
```

---

## 2. Endpoints by Module

### 2.1 `health`
| Method | Path | Auth | Purpose | Status Codes |
| :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Liveness & PostgreSQL ping | `200`, `503` |

### 2.2 `auth`
| Method | Path | Auth | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | `{ name, email, password, workspaceName }` | Creates user + workspace + `ADMIN` membership atomically. Returns `{ accessToken, refreshToken, user, workspace }`. | `201`, `400`, `409` |
| `POST` | `/api/auth/login` | Public | `{ email, password }` | Returns `{ accessToken, refreshToken, user, workspace }`. Generic `401` on invalid credentials. | `200`, `400`, `401` |
| `POST` | `/api/auth/refresh` | Public | `{ refreshToken }` | Rotates hashed refresh session; revokes token family on reuse. Returns `{ accessToken, refreshToken }`. | `200`, `400`, `401` |
| `POST` | `/api/auth/logout` | Bearer | `{ refreshToken }` | Revokes the presented refresh session for the authenticated user. | `204`, `401` |
| `GET` | `/api/auth/me` | Bearer | — | Returns `{ user, workspace }` from the verified session. | `200`, `401` |
| `POST` | `/api/auth/change-password` | Bearer | `{ currentPassword, newPassword }` | Verifies current password, updates hash, and revokes active refresh sessions. | `200`, `400`, `401` |

### 2.3 `users` (Profile)
| Method | Path | Auth | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/users/me` | Bearer | — | Current user profile + workspace role + computed initials. | `200`, `401` |
| `PATCH` | `/api/users/me` | Bearer | `{ name }` | Updates display name (no role/workspace escalation). | `200`, `400`, `401` |

### 2.4 `workspaces` (Settings)
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/workspaces/current` | `ADMIN` | — | Workspace metadata (`id`, `name`, `slug`). `403` for non-Admins. | `200`, `401`, `403` |
| `PATCH` | `/api/workspaces/current` | `ADMIN` | `{ name }` | Updates workspace settings. `403` for non-Admins. | `200`, `400`, `403` |

### 2.5 `members` (Workspace Members)
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/members` | Bearer (Any) | Query: `role?, status?, page?, limit?` | Lists workspace members with active project counts and `managedProjectId`. | `200`, `401` |
| `PATCH` | `/api/members/:memberId/role` | `ADMIN` | `{ role: "ADMIN" \| "PROJECT_MANAGER" \| "MEMBER" }` | Changes workspace role. Blocked if demoting last active `ADMIN`. Demoting a `PROJECT_MANAGER` converts active `MANAGER` project roles to `MEMBER`. | `200`, `403`, `404`, `409` |
| `DELETE` | `/api/members/:memberId` | `ADMIN` | — | Soft-deactivates member, project memberships, and active refresh sessions. Blocked if last active `ADMIN`. | `204`, `403`, `404`, `409` |

### 2.6 `invitations`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/invitations` | `ADMIN` | `{ email, role, expiresInHours?, projectAssignments?: [{ projectId, projectRole? }] }` | Creates single-use hashed invite. `PROJECT_MANAGER` requires exactly 1 project (`MANAGER`). Returns `{ id, email, role, status, expiresAt, inviteUrl, projectAssignments }` (raw link shown once). | `201`, `400`, `403`, `409` |
| `GET` | `/api/invitations` | `ADMIN` | Query: `status? (PENDING\|ACCEPTED\|REVOKED\|EXPIRED)` | Lists invitations without raw tokens or hashes. | `200`, `403` |
| `DELETE` | `/api/invitations/:id` | `ADMIN` | — | Revokes pending invitation. | `204`, `403`, `404`, `409` |
| `POST` | `/api/invitations/accept` | Public | `{ token, name, email, password }` | Validates token hash, expiry, status, and matching email; atomically creates user, workspace membership, project memberships, and refresh session. | `201`, `400`, `409`, `410` |

### 2.7 `projects`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects` | `ADMIN` | `{ name, key, description?, templateId? }` | Creates real (`isDemo: false`) project with uppercase workspace-unique `key` and optional transactional template tasks. | `201`, `400`, `403`, `409` |
| `GET` | `/api/projects` | Bearer (Any) | Query: `status?, search?, page?, limit?` | `ADMIN`: all; `PM`/`MEMBER`: active assigned projects only. Includes `taskCounts` progress summary. | `200`, `401` |
| `GET` | `/api/projects/:projectId` | Project Member / `ADMIN` | — | Returns project details, `taskCounts`, and `callerProjectRole`. | `200`, `403`, `404` |
| `PATCH` | `/api/projects/:projectId` | `ADMIN` | `{ name?, description?, status? }` | Updates project metadata/status. | `200`, `403`, `404` |
| `POST` | `/api/projects/:projectId/archive` | `ADMIN` | — | Archives project while preserving tasks/history. | `200`, `403`, `404`, `409` |
| `POST` | `/api/projects/:projectId/unarchive` | `ADMIN` | — | Restores archived project to `ACTIVE`. | `200`, `403`, `404`, `409` |

### 2.8 `project-members`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/projects/:projectId/members` | Project Member / `ADMIN` | — | Lists active members of the project. | `200`, `403`, `404` |
| `POST` | `/api/projects/:projectId/members` | `ADMIN` or Project `MANAGER` | `{ workspaceMemberId, projectRole?: "MANAGER" \| "MEMBER" }` | Only `ADMIN` can assign `MANAGER`; enforces max 1 active `MANAGER` project per PM. | `201`, `400`, `403`, `409` |
| `PUT` | `/api/projects/:projectId/manager` | `ADMIN` | `{ workspaceMemberId }` | Assigns or reassigns the project's `MANAGER`, converting any prior `MANAGER` to `MEMBER` atomically. | `200`, `400`, `403`, `404`, `409` |
| `DELETE` | `/api/projects/:projectId/members/:workspaceMemberId` | `ADMIN` or Project `MANAGER` | — | Soft-deactivates project member (`MANAGER` cannot remove another `MANAGER`). | `204`, `403`, `404` |

### 2.9 `tasks`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/projects/:projectId/tasks` | Project Member / `ADMIN` | `{ title, description?, type, priority, status?, assigneeId?, dueDate? }` | `MEMBER` may only leave `assigneeId` null or set to self. Validates active project member. Writes `activity_logs`. | `201`, `400`, `403`, `422` |
| `GET` | `/api/projects/:projectId/tasks` | Project Member / `ADMIN` | Query: `status?, priority?, type?, assigneeId?, search?, page?, limit?` | Filtered, paginated tasks ordered by `position` / `createdAt`. | `200`, `403`, `404` |
| `GET` | `/api/tasks/:taskId` | Project Member / `ADMIN` | — | Full task detail. | `200`, `403`, `404` |
| `PATCH` | `/api/tasks/:taskId` | Project Member / `ADMIN` | `{ title?, description?, type?, priority?, status?, assigneeId?, dueDate? }` | Enforces `MEMBER` field/status/assignee rules. Writes `activity_logs` in same TX. | `200`, `400`, `403`, `422` |
| `PATCH` | `/api/tasks/:taskId/status` | Project Member / `ADMIN` | `{ status }` | Dedicated status transition. `MEMBER` allowed only if `assigneeId === currentUser.id`. Writes `activity_logs`. | `200`, `400`, `403` |
| `PATCH` | `/api/tasks/:taskId/move` | Project Member / `ADMIN` | `{ status, position }` | Persists Kanban column & ordering. `MEMBER` allowed only if `assigneeId === currentUser.id`. Writes `activity_logs`. | `200`, `400`, `403` |
| `DELETE` | `/api/tasks/:taskId` | `ADMIN` or Project `MANAGER` | — | Deletes task. | `204`, `403`, `404` |

### 2.10 `comments`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/tasks/:taskId/comments` | Project Member / `ADMIN` | Query: `page?, limit?` | Lists comments chronologically. | `200`, `403`, `404` |
| `POST` | `/api/tasks/:taskId/comments` | Project Member / `ADMIN` | `{ body }` | Creates comment + `COMMENT_ADDED` activity log in one TX. | `201`, `400`, `403`, `409` |
| `DELETE` | `/api/comments/:commentId` | Author / `ADMIN` | — | Deletes own comment (`403` for another user's comment). | `204`, `403`, `404` |

### 2.11 `activity`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/tasks/:taskId/activity` | Project Member / `ADMIN` | Query: `page?, limit?` | Chronological immutable task audit entries. | `200`, `403`, `404` |
| `GET` | `/api/projects/:projectId/activity` | Project Member / `ADMIN` | Query: `page?, limit?` | Project-scoped activity entries. | `200`, `403`, `404` |
| `GET` | `/api/activity` | Bearer (Any) | Query: `page?, limit?` | Workspace activity scoped to caller's accessible projects (`ADMIN`: all). | `200`, `401` |

### 2.12 `dashboard`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/dashboard` | Bearer (Any) | — | Returns role-specific summary metrics scoped strictly to authorized projects/tasks. | `200`, `401` |

### 2.13 `templates`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `GET` | `/api/templates` | Bearer (Any) | — | Lists the 4 built-in project templates (`name`, `category`, `description`, `taskCount`, ordered `tasks`). | `200`, `401` |

### 2.14 `demo-data`
| Method | Path | Auth / Role | Request DTO | Response / Notes | Codes |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `POST` | `/api/demo/load` | `ADMIN` | — | Idempotent seed of demo users, projects, tasks, comments, activity (`is_demo = true`). | `201`, `403` |
| `POST` | `/api/demo/reset` | `ADMIN` | — | Transactional dependency-safe delete of `is_demo = true` records only; returns deletion counts. Preserves workspace, Admin, and real/template records. | `200`, `403` |
