# AGENTS.md — Repository Engineering Guidelines

This file provides instructions for AI coding agents and contributors working in **EJ Workboard**.

## Repository Layout
- `frontend/` — Next.js (App Router, TypeScript, Tailwind CSS). Browser code must only call same-origin `/api/*`.
- `backend/` — NestJS (TypeScript, modular monolith). Runs on port `4000`.
- `docs/` — Product, architecture, database, API, and ADR documentation.
- `docker-compose.yml` — Local development stack (`frontend`, `backend`, `postgres`).

## Hard Rules
1. **Same-Origin `/api` Only:** Never reference `http://backend:4000` or internal Docker hostnames in browser-side code. Use `/api/*` and rely on Next.js server-side rewrites.
2. **Backend-Enforced Authorization:** UI hiding is never security. Enforce workspace role, project membership, and task ownership/assignee policies in NestJS guards and services.
3. **Database Migrations:** Always use Prisma migrations (`prisma migrate dev` / `prisma migrate deploy`). Never use `prisma db push` as the normal workflow.
4. **No Sensitive Logging:** Never log passwords, raw refresh tokens, raw invitation tokens, or JWT secrets.
5. **No Real Secrets in Git:** Never commit `.env` files or real credentials; update `.env.example` with placeholders only.
6. **Scope Discipline:** Do not add out-of-scope features (email providers, cloud DBs, file uploads, WebSockets, billing, external integrations, mobile app, or AI features).
