# IMS Core

IMS Core is a controlled ISO document library for Shree Cement Limited. It manages document upload, automatic numbering, three-level approval (HOD, MR, IMS Admin), amendments, deletion requests, role-based access, reports with Excel export, and in-app notifications.

The repository uses npm workspaces with three packages:

- `packages/shared`: Zod schemas, enums, error codes, and shared TypeScript types.
- `apps/api`: Node.js 22+ and Express 5 REST API with Kysely, PostgreSQL 17, server sessions, local file storage, and Excel streaming export.
- `apps/web`: React 19 and Vite frontend with React Router, TanStack Query, and plain CSS.

## Prerequisites

- Node.js 22.22 or newer
- PostgreSQL 17 running on `localhost:5432` (native install, no Docker)
- Git

## First-time setup

1. Copy the example environment files:

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env
```

2. Edit `apps/api/.env` and replace `SESSION_SECRET` with a random string of at least 32 characters. Update database passwords if you changed them in `scripts/setup-db.sql`.

3. Install dependencies:

```bash
npm install
```

4. Run the one-time database setup script as the PostgreSQL superuser:

```bash
psql -h localhost -U postgres -d postgres -f scripts/setup-db.sql
```

This creates the `ims_owner` and `ims_app` roles plus the `ims` and `ims_test` databases without touching any other database.

5. Apply database migrations and load demo data:

```bash
npm run migrate
npm run seed
```

6. Start the API, shared watcher, and web app together:

```bash
npm run dev
```

Open `http://localhost:5173` in your browser. The API runs on `http://localhost:4000` and Vite proxies `/api` requests to it.

## Demo sign-in accounts

Local demo sign-in is enabled when `AUTH_DEV_LOGIN=true` in `apps/api/.env` and `VITE_AUTH_DEV_LOGIN=true` in `apps/web/.env`. The API refuses to start if `AUTH_DEV_LOGIN=true` is combined with `NODE_ENV=production`.

| Email | Role | Scope |
|---|---|---|
| `user@example.com` | User | Assigned to `S1 / Mines / Phase-II` |
| `hod@example.com` | HOD | Mapped approver for `S1 / Mines` |
| `mr@example.com` | MR (Unit Head) | Mapped approver for `S1` |
| `admin@example.com` | IMS Admin | Level 3 approver and Setup access |

No passwords are used for local demo sign-in. In production, configure the OIDC variables in `apps/api/.env` and set `AUTH_DEV_LOGIN=false`.

## Commands

| Command | Purpose |
|---|---|
| `npm run dev` | Build shared, then watch shared, API, and web together |
| `npm run build` | Build shared, API, and web for production |
| `npm run typecheck` | Type-check all workspaces |
| `npm run lint` | Run ESLint across the repository |
| `npm test` | Build shared, run API tests against `ims_test`, and run web tests |
| `npm run test:e2e` | Run the Playwright end-to-end approval lifecycle test |
| `npm run migrate` | Run pending PostgreSQL migrations as `ims_owner` |
| `npm run seed` | Load idempotent demo data into `ims` (refuses production) |

## Verification checklist

```bash
npm run typecheck && npm run lint && npm test && npm run build && npx playwright install chromium && npm run test:e2e && npm audit
```

## Notes

- Files uploaded in local development are saved under `apps/api/storage` (gitignored).
- Plant map coordinates in `apps/api/seeds/master.ts` are approximate demo values. The dashboard shows a unit summary list when `VITE_GOOGLE_MAPS_API_KEY` is blank, and Google Maps (`region=IN`) when a key is set.
- Never commit `.env` files, `storage/`, `docs/`, or PDF files.
