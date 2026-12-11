# Developer Onboarding Guide

Welcome to **HaiHire**. This guide sets up a complete local multi-tenant workspace (Next.js 16 frontend, NestJS 12 backend, PostgreSQL 19, Valkey 9, and Silo S3 storage).

---

## 1. Prerequisites

- **Node.js `26.x`** (matching `node:26-alpine` production images)
- **`pnpm` `12.x`** (`corepack enable` or `npm i -g pnpm@12`, matching `packageManager` in [package.json](../../package.json))
- **Docker Engine / Docker Desktop** with Compose v2

---

## 2. Initial Workspace Bootstrap

```bash
# 1. Clone and install dependencies
pnpm install

# 2. Copy root environment template (Single Source of Truth)
cp .env.example .env

# 3. Start infrastructure services (PostgreSQL 19.0, Silo pgsty/silo, Valkey 9.2.1, Caddy Gateway :8080)
# Note: if upgrading an existing local PG 17 volume (`haihire_postgres_data` or `staging_postgres_data`),
# remove or dump/restore that volume first before starting postgres:19.0-alpine (`/var/lib/postgresql`).
docker compose up -d

# 4. Generate Prisma 7 client and push schema
pnpm db:generate
pnpm db:update

# 5. Populate development workspace data
pnpm db:seed
```

---

## 3. Running Services Locally

Start both apps simultaneously via Turborepo:

```bash
pnpm dev
```

Or run them independently:

```bash
pnpm dev:api   # NestJS watch server via tsx (BACKEND_PORT in .env, default 3001)
pnpm dev:web   # Next.js 16 dev server (FRONTEND_PORT in .env, default 3000)
```

> **Local Docker Staging (`:8081`):** To test full production Docker images (`NODE_ENV=production`, standalone Next.js, automatic `prisma migrate deploy`) locally alongside Dev (`:8080`), copy `.env.staging.example` to `.env.staging` (configuring SMTP credentials) and run `docker compose --env-file .env.staging -f docker-compose.staging.yml up -d --build`.

Verify core infrastructure ports from [docker-compose.yml](../../docker-compose.yml) and [.env.example](../../.env.example):

| Service            | Env Variable                        | Standard Host Port | Role in Stack                                      |
| :----------------- | :---------------------------------- | :----------------: | :------------------------------------------------- |
| Caddy App Gateway  | `GATEWAY_PORT`                      |       `8080`       | Unified entry point (`/api/*`, `/events/*`, `/*`)  |
| Next.js Portal     | `FRONTEND_PORT`                     |       `3000`       | Upstream SSR/UI server behind Caddy                |
| NestJS API         | `BACKEND_PORT`                      |       `3001`       | Upstream REST/SSE backend behind Caddy             |
| PostgreSQL 19      | `POSTGRES_PORT`                     |       `5432`       | Primary relational database (`haihire_db`)         |
| Valkey / Redis     | `REDIS_PORT`                        |       `6379`       | BullMQ queues, rate limiting, SSE pub/sub          |
| MinIO S3 / Console | `MINIO_PORT` / `MINIO_CONSOLE_PORT` |  `9000` / `9001`   | Private S3 resume/logo object storage              |
| Mailpit SMTP / UI  | `—` (dev-only fixed loopback ports) |  `1025` / `8025`   | Local SMTP inbox catcher (`http://localhost:8025`) |

> **Inspecting System Emails Locally via Mailpit:** To preview real delivered system emails (workspace invites, test emails) in Mailpit instead of console `SIMULATED` logs, set `SYSTEM_EMAIL_PROVIDER="SMTP"`, `SYSTEM_EMAIL_SMTP_HOST="localhost"`, `SYSTEM_EMAIL_SMTP_PORT=1025`, `SYSTEM_EMAIL_SMTP_USER="mailpit"`, and `SYSTEM_EMAIL_SMTP_PASS="mailpit"` in your local `.env`, then open `http://localhost:8025`.

---

## 4. Database, Seeding & Prisma Workflow

HaiHire uses **Prisma `7`** with `@prisma/adapter-pg` and `apps/api/prisma.config.ts`:

```bash
pnpm db:verify     # Validate src/prisma/schema.prisma
pnpm db:generate   # Regenerate Prisma Client
pnpm db:update     # Push schema updates (prisma db push)
pnpm db:seed       # Seed demo organization and users
```

> **Windows PowerShell Note:** Execute commands separately rather than chaining with `&&`.

---

## 5. First Verification Run

Run unit suites and static architecture checks before opening your first PR:

```bash
pnpm test
pnpm lint
pnpm typecheck
pnpm check:all:fast
```

For full team expectations and coding rules, continue to [Engineering Conventions](../architecture/conventions.md) and [Definition of Done](definition-of-done.md).
