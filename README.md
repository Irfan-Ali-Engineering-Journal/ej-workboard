# Engineering Journal Workboard (EJ Workboard)

Workspace-based project and task management application for software engineering teams.

> **Important Notice:** This repository and its Docker Compose configuration are intended for **local development and demonstration only**, not production-hardened deployment. Production deployments require TLS termination, proper secret management, automated database backups, OS/container hardening, centralized monitoring/alerting, and environment-specific configuration.

---

## Prerequisites

- [Docker](https://docs.docker.com/get-docker/) and Docker Compose v2+
- [Node.js](https://nodejs.org/) v20+ and `npm` (for local tooling, linting, and typechecking outside containers)

---

## Environment Setup

1. Copy the example environment file:
   ```bash
   cp .env.example .env
   ```
2. Review `.env` and replace placeholder secrets (`POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` — each JWT secret must be at least 32 characters).
3. Key environment variables:
   - `DATABASE_URL`: PostgreSQL connection string (`@postgres:5432` inside Docker, `@localhost:5432` from host CLI).
   - `JWT_ACCESS_SECRET`, `JWT_ACCESS_TTL` (`15m`), `JWT_REFRESH_SECRET`, `JWT_REFRESH_TTL` (`7d`).
   - `INVITATION_TTL_HOURS` (`72`), `FRONTEND_URL` (`http://localhost:3000`).
   - `BACKEND_INTERNAL_URL` (`http://backend:4000`): Used exclusively by Next.js server-side rewrites to proxy browser `/api/*` requests to NestJS over the internal Docker network. Browser code only ever calls same-origin `/api/*`.

---

## Running with Docker Compose

### Start all services
```bash
docker compose up --build -d
```
- **Frontend:** http://localhost:3000 (browser requests to `/api/*` are proxied server-side by Next.js to `http://backend:4000`)
- **Backend API:** http://localhost:4000 (health check: `GET http://localhost:4000/api/health`)
- **PostgreSQL:** `localhost:5432` (for local DB clients)

### View logs
```bash
docker compose logs -f
# Or for a single service:
docker compose logs -f backend
docker compose logs -f frontend
docker compose logs -f postgres
```

### Stop services
```bash
docker compose down
```
To also remove the persistent PostgreSQL volume (`pgdata`):
```bash
docker compose down -v
```

---

## Local Verification (Lint, Typecheck, Build)

```bash
# Backend
cd backend && npm run lint && npm run build

# Frontend
cd frontend && npm run lint && npx tsc --noEmit && npm run build
```

---

## Demo Data & Seeding (Local Development Only)

- **UI Controls (Admin only):** Go to **Settings → Demo Data Management** to click **Load Demo Data** (`POST /api/demo/load`) or **Reset Demo Data** (`POST /api/demo/reset`).
- **Reset Safety:** Reset deletes **only** records explicitly marked `isDemo = true` inside a single database transaction. Your workspace, Admin account, manually created projects/tasks, and template-created projects/tasks are preserved.
- **CLI Seeding:**
  ```bash
  cd backend && npx prisma db seed
  ```
  - Always seeds the 4 built-in project templates idempotently.
  - To also seed a local demo workspace and Admin account via CLI, set `DEMO_ADMIN_PASSWORD` (min 8 characters) in `.env` before running `npx prisma db seed`. If `DEMO_ADMIN_PASSWORD` is omitted, demo user creation is skipped rather than using a weak default password. Never use demo credentials in production.

---

## Troubleshooting

- **Backend fails to start or exits immediately:** Ensure `.env` exists and `DATABASE_URL` points to `@postgres:5432` when running inside Docker Compose. Check Postgres readiness with `docker compose ps` and `docker compose logs postgres`.
- **Port already in use (`3000`, `4000`, or `5432`):** Stop conflicting local processes or override `FRONTEND_PORT`, `BACKEND_PORT`, or `POSTGRES_PORT` in `.env`.
- **`/api/*` requests fail from the browser:** Verify `backend` is healthy (`curl http://localhost:4000/api/health`) and `BACKEND_INTERNAL_URL=http://backend:4000` is set for the `frontend` service.

---

## Documentation

- [PRD](docs/PRD.md)
- [Acceptance Criteria](docs/acceptance-criteria.md)
- [Implementation Plan](docs/implementation-plan.md)
- [Architecture](docs/architecture.md)
- [Database Design](docs/database-design.md)
- [API Guide](docs/api-guide.md)
- [Technical Decisions](docs/technical-decisions.md)
- [Milestone Prompts & Build Guide](docs/video-prompts-guide.md)
