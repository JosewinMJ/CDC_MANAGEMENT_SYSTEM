# Career Development Centre (CDC) Management System — TypeScript Monorepo

Modernized institutional placement, internship, faculty mentorship, and daily DSA tracker platform built with a `pnpm` monorepo (`shared-types`, `backend`, `web`). The previous Laravel/MySQL implementation is preserved in [`legacy/`](./legacy/).

## Stack Architecture

- **Frontend (`web/`)**: React 19, TypeScript, Vite 8, React Router 7, TanStack Query 5, CSS Modules + custom design kit tokens (`web/src/design-kit/`), `@react-oauth/google` Sign-In + credential-free 3-portal direct selector.
- **Backend (`backend/`)**: Node.js + Express 5 (TypeScript), Prisma 7 ORM (`@prisma/adapter-pg`), shared Zod 4 validation (`@cdc/shared-types`), Google OAuth + JWT auth & RBAC, Helmet, CORS, Redis-backed rate limiting (with in-memory fallback), PDFKit dossier/executive reports, SheetJS (`.xlsx`/`.csv`) import/export, Supabase private bucket storage (with local disk fallback).
- **Database & Hosting**: PostgreSQL (Supabase), Supabase Storage (`cdc-certificates` private bucket), Redis, Docker (`docker-compose.yml`), Render (`render.yaml`).
- **Tooling & Quality**: `pnpm` workspaces, Vitest, Testing Library, `axe-core`, Supertest, Playwright, ESLint 9, Prettier, `dependency-cruiser`.

## Local Development (Docker)

```bash
docker compose up --build
```

- Web UI: `http://localhost:5173`
- API Health: `http://localhost:4000/health`

## Local Development (Node + PostgreSQL)

1. Configure `backend/.env` from `backend/.env.example` (`DATABASE_URL`, optional `REDIS_URL`, `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GOOGLE_CLIENT_ID`).
2. Generate Prisma Client, apply migrations, and seed demo institutional records:
   ```bash
   pnpm --filter @cdc/backend prisma:generate
   pnpm --filter @cdc/backend prisma:migrate
   pnpm --filter @cdc/backend db:seed
   ```
3. Start development servers:
   ```bash
   pnpm dev
   ```

## Quality & Verification Commands

```bash
pnpm build
pnpm test
pnpm lint
pnpm format:check
pnpm depcruise
```
