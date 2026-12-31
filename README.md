# Backend Starter Kit

A production-ready, modular **Node.js + TypeScript + Express + PostgreSQL** foundation you can build real projects on — not just a JWT/RBAC template. Add modules as you need them, or generate new ones with one command.

## Quick start (one command setup)

```bash
npm run setup     # install deps + create .env
npm run dev       # API on http://localhost:3000  (docs: /api/docs)
npm test          # full test suite — no database or Redis required
```

With Docker (PostgreSQL + Redis + API + worker):

```bash
docker compose up --build
```

## What's inside

### Modular architecture
`src/modules/{auth,users,roles,notifications,files,audit}` — every module has
`routes / controller / service / repository / dto / validation`, so features stay
isolated and the codebase doesn't turn into spaghetti.

Generate a new module instantly:

```bash
npm run generate:module -- products
# creates src/modules/products/{products.routes,controller,service,repository,dto,validation,test}.ts
```

### Advanced authentication
- Access token (15m) + refresh token with **rotation** and **reuse detection** (a replayed refresh token revokes the whole session family)
- Token revocation / logout, **session management** (list + revoke sessions)
- Email verification, forgot/reset password (hashed, expiring, single-use tokens; reset revokes all sessions)
- **Account lockout** after repeated failed logins
- Optional **2FA (TOTP)** setup/verify/disable, enforced at login

### Advanced RBAC + permissions
Create your own roles and link permissions like `users:create`, `users:read`,
`roles:update`, `audit:read`. `requirePermission("users:create")` middleware plus
**resource-level authorization** (owner-or-permission) helpers.

### Background jobs
Redis + **BullMQ** queue with retries (exponential backoff), failed-job records,
delayed/scheduled jobs, a separate worker (`npm run worker`), and `GET /api/v1/jobs`
monitoring. If Redis is unavailable it gracefully falls back to an in-process queue
with the same semantics — the API never blocks waiting for 10,000 emails.

### Caching
Redis cache layer (in-memory fallback) with an explicit invalidation strategy:
cached reads are invalidated by prefix after every mutation (see users list).
Also powers rate limiting counters.

### API design
- Versioning: `/api/v1/...` (v2 pattern included)
- Unified errors everywhere:
  ```json
  { "success": false, "message": "Validation failed", "code": "VALIDATION_ERROR",
    "errors": [{ "field": "email", "message": "Invalid email format" }], "requestId": "..." }
  ```
- Custom error classes, Zod validation, Swagger/OpenAPI at `/api/docs` (+ `/api/openapi.json`)
- **Idempotency**: send `Idempotency-Key` on POSTs; retries replay the stored response,
  same key + different body → `409`, records expire (default 24h)

### Observability
Structured JSON logging with request IDs (`x-request-id`), health/readiness endpoints,
`GET /api/v1/metrics` (uptime, request totals by status/route). OpenTelemetry can be
added at the logger/metrics seam.

### Testing
Vitest + Supertest unit/integration/API tests covering the hard paths — token reuse,
lockout, 2FA, permission denial, cache invalidation, idempotency conflicts, job
retries/rollback — with coverage config (`npm run test:coverage`). Tests need **no**
external DB/Redis.

### Developer experience
Docker Compose (PostgreSQL 16 + Redis 7 + API + worker), Zod env validation,
Prisma schema with indexes + seed, GitHub Actions CI (lint/typecheck/test/build with
Postgres+Redis services), ESLint + Prettier, Husky pre-commit, one-command setup.

### Database
`prisma/schema.prisma` mirrors every model with indexes (sessions by family/expiry,
audit by actor/action/time, idempotency expiry, job status/runAt…), migration +
seed scripts, and a transaction helper example with rollback. **Repositories are
Prisma-backed when `DATABASE_URL` is set** (client lazy-loaded, built-in
roles/permissions auto-seeded) and fall back to the in-memory store when it is
absent, so tests/dev need zero setup.

### Email & file storage
Verification/reset emails go through a provider abstraction (`src/lib/email.ts`):
set `SMTP_HOST` (+ `SMTP_PORT/USER/PASS`, `EMAIL_FROM`) to send real mail via
nodemailer/SMTP from the background `email` job; unset, mail is logged in dev.
Uploads go through `src/lib/storage.ts`: set `S3_BUCKET` (+ `S3_REGION`,
optional `S3_ENDPOINT`/`S3_FORCE_PATH_STYLE` for MinIO/R2) for S3-compatible
object storage; unset, bytes are held in memory. The DB stores only `storageKey`.

## Environment variables

The configuration schema in [`src/config/env.ts`](src/config/env.ts) reads the
process environment. The values in [`.env.example`](.env.example) are examples,
not necessarily defaults. The current `dev`, `start` and `worker` scripts do not
automatically load a `.env` file: copying the example alone does not set the
process environment. Export the variables or explicitly load the file in your
runtime or deployment. Unset variables with a default use the schema
value shown below. The in-memory development mode needs no database, Redis,
SMTP or S3 credentials. Angle-bracket placeholders must be replaced, not copied
as actual credentials.

| Variable | Required? | Default when unset | Example | Purpose |
| --- | --- | --- | --- | --- |
| `NODE_ENV` | Optional | `development` | `production` | Runtime mode |
| `PORT` | Optional | `3000` | `8080` | API listen port |
| `APP_URL` | Optional | `http://localhost:3000` | `https://app.example.com` | Base URL for email links |
| `CORS_ORIGIN` | Optional | `*` | `http://localhost:5173` | Comma-separated allowed origins, or `*` |
| `DATABASE_URL` | For PostgreSQL persistence | Unset (in-memory) | `postgresql://user:password@localhost:5432/app` | Database connection string (fictional credentials) |
| `REDIS_URL` | For Redis cache and jobs | Unset (in-memory fallback) | `redis://localhost:6379` | Redis connection string |
| `JWT_ACCESS_SECRET` | Required in production | Built-in development placeholder | `<unique-access-secret>` | Access-token signing key, at least 16 characters |
| `JWT_REFRESH_SECRET` | Optional (currently unused by auth) | Built-in development placeholder | `<unused-refresh-config>` | Schema validates at least 16 characters; no refresh-token signing or verification uses it |
| `ACCESS_TOKEN_TTL` | Optional | `15m` | `30m` | Access-token lifetime |
| `REFRESH_TOKEN_TTL_DAYS` | Optional | `30` | `7` | Refresh-session lifetime in days |
| `JWT_ACCESS_EXPIRES_IN` | Ignored (sample-only name) | Not read | `15m` | Use `ACCESS_TOKEN_TTL` instead |
| `JWT_REFRESH_EXPIRES_IN` | Ignored (sample-only name) | Not read | `7d` | Use `REFRESH_TOKEN_TTL_DAYS=7` instead |
| `BCRYPT_ROUNDS` | Optional | `10` | `12` | Password hashing cost (4–15) |
| `RATE_LIMIT_WINDOW_MS` | Optional | `900000` | `60000` | Rate-limit window in milliseconds |
| `RATE_LIMIT_MAX` | Optional | `300` | `200` | General request limit per window |
| `AUTH_RATE_LIMIT_MAX` | Optional | `50` | `20` | Auth request limit per window |
| `MAX_FAILED_LOGINS` | Optional | `5` | `5` | Failed attempts before lockout |
| `LOCKOUT_MINUTES` | Optional | `15` | `30` | Account lockout duration |
| `IDEMPOTENCY_TTL_HOURS` | Optional | `24` | `12` | Idempotency record lifetime |
| `MAX_UPLOAD_BYTES` | Optional | `5242880` | `1048576` | Upload limit per file in bytes |
| `EMAIL_FROM` | Optional | `Backend Starter Kit <no-reply@localhost>` | `no-reply@example.com` | Sender address |
| `SMTP_HOST` | For SMTP delivery | Unset (dev log) | `smtp.example.com` | Mail server |
| `SMTP_PORT` | Optional | `587` | `465` | SMTP server port |
| `SMTP_SECURE` | Optional | `false` | `true` | Use implicit TLS for SMTP |
| `SMTP_USER` | If SMTP requires authentication | Unset | `<smtp-user>` | SMTP username |
| `SMTP_PASS` | If SMTP requires authentication | Unset | `<smtp-password>` | SMTP password |
| `S3_BUCKET` | For object storage | Unset (in-memory) | `example-bucket` | S3-compatible bucket |
| `S3_REGION` | Optional | `us-east-1` | `eu-west-1` | Object storage region |
| `S3_ENDPOINT` | Optional | Unset | `http://localhost:9000` | Custom S3-compatible endpoint |
| `S3_ACCESS_KEY_ID` | If using explicit S3 credentials | Unset (SDK credential chain) | `<access-key-id>` | Access key identifier |
| `S3_SECRET_ACCESS_KEY` | If using explicit S3 credentials | Unset (SDK credential chain) | `<secret-access-key>` | Secret key |
| `S3_FORCE_PATH_STYLE` | Optional | `false` | `true` | Use path-style S3 addresses |

For production, set a strong access-token signing secret and do not use example
credentials. The current schema rejects an access secret starting with `dev-`
in production. Refresh tokens are opaque random values, not JWTs: the server
stores and looks them up by their SHA-256 hash. Although the schema accepts
`JWT_REFRESH_SECRET`, the current auth implementation does not read it.
The two boolean flags use Zod's coercion: any non-empty environment string
(including `false` and `0`) becomes true; an empty string or an unset flag
becomes false. Leave a flag unset to use its false default. The expiry names
in the sample file listed as ignored are not recognized by this version of the
schema.

## Going to production (read this)

With no `DATABASE_URL`, the kit runs on an **in-memory store** so it works and tests
pass with zero setup. To persist data, point `DATABASE_URL` at PostgreSQL and run
`npm run db:generate && npm run db:deploy && npm run db:seed` — repositories then
use Prisma automatically. Set `REDIS_URL` for Redis + BullMQ, `SMTP_HOST` for real
email, and `S3_BUCKET` for object storage (see `.env.example`).

## Security checklist before you ship
- [ ] Set a strong `JWT_ACCESS_SECRET` (app rejects access secrets starting with `dev-` in production)
- [ ] Restrict `CORS_ORIGIN` to your frontend origins
- [ ] Serve over HTTPS; put the API behind your reverse proxy/load balancer
- [ ] Tune rate limits (`RATE_LIMIT_MAX`, `AUTH_RATE_LIMIT_MAX`) and lockout settings
- [ ] Set `S3_BUCKET` for object storage; scan/validate file types for your use case
- [ ] Set `SMTP_HOST` for real email; never return verification/reset tokens (dev-only)
- [ ] Review roles/permissions; keep `admin` assignments minimal
- [ ] Enable log shipping + error tracking; alert on failed jobs (`GET /api/v1/jobs`)
- [ ] Back up PostgreSQL; test restores

Built-in protections: Helmet secure headers, CORS config, rate limiting, input
validation, bcrypt password hashing, request-size limits (1mb JSON, 5mb uploads),
parameterized queries via Prisma (SQL-injection safe), hashed tokens at rest.

## API overview
| Area | Endpoints |
|---|---|
| Auth | `POST /api/v1/auth/register|login|refresh|logout|verify-email|forgot-password|reset-password`, `POST /auth/2fa/setup|verify|disable`, `GET/DELETE /auth/sessions` |
| Users | `GET/POST /api/v1/users`, `GET/PATCH/DELETE /users/:id`, `POST /users/:id/roles` |
| Roles | `GET/POST /api/v1/roles`, `GET /roles/permissions`, `PATCH/DELETE /roles/:id` |
| Notifications | `GET/POST /api/v1/notifications`, `PATCH /notifications/:id/read` |
| Files | `POST/GET /api/v1/files`, `GET /files/:id`, `GET /files/:id/download`, `DELETE /files/:id` |
| Audit | `GET /api/v1/audit` |
| Ops | `GET /api/v1/health`, `/health/ready`, `/metrics`, `/jobs`, `/api/docs` |

## Scripts
`dev` · `build` · `start` · `worker` · `test` · `test:coverage` · `lint` · `typecheck` ·
`generate:module` · `db:migrate` · `db:deploy` · `db:seed` · `test:integration` · `setup`

## Example requests
More requests for auth, users, roles, files and notifications: [examples](examples/README.md).

```bash
# Register + login
curl -X POST localhost:3000/api/v1/auth/register -H 'content-type: application/json' \
  -d '{"email":"a@example.com","name":"A","password":"password123"}'
curl -X POST localhost:3000/api/v1/auth/login -H 'content-type: application/json' \
  -d '{"email":"a@example.com","password":"password123"}'
# Paginated, filtered, sorted users (needs users:read)
curl 'localhost:3000/api/v1/users?page=1&limit=20&q=ali&emailVerified=true&sortBy=name&sortOrder=asc' \
  -H 'authorization: Bearer <accessToken>'
# Idempotent create
curl -X POST localhost:3000/api/v1/users -H 'authorization: Bearer <accessToken>' \
  -H 'Idempotency-Key: 123e4567-e89b-12d3-a456-426614174000' -H 'content-type: application/json' \
  -d '{"email":"b@example.com","name":"B","password":"password123"}'
curl localhost:3000/api/v1/health
```
List endpoints return `{ items, total, page, limit, totalPages }` and support
`page`, `limit` (max 100), `sortBy`, `sortOrder`, plus resource filters.

## Diagrams
Architecture, ERD, auth, authorization, request lifecycle, jobs, CI/CD and
module diagrams (Mermaid): [docs/diagrams](docs/diagrams/README.md).

## Troubleshooting
| Symptom | Fix |
|---|---|
| `prisma generate` network error | Retry on a network that can reach Prisma's CDN; in-memory mode needs no generate |
| 401 on every request | Access token expired (15m) — call `POST /auth/refresh`; check `JWT_*_SECRET` unchanged |
| 403 | Missing permission — check the user's roles via `GET /roles/permissions` |
| Jobs not running | Set `REDIS_URL` and run `npm run worker`; check `GET /api/v1/jobs` |
| Data lost on restart | In-memory mode — set `DATABASE_URL`, run `db:generate && db:deploy && db:seed` |
| Port in use | See [Docker and Prisma](#docker-and-prisma) |
| Emails only logged | Set `SMTP_HOST` (+ user/pass) for real delivery |

### Docker and Prisma

**`port is already allocated` or `EADDRINUSE`**
- Cause: another program uses port 3000, 5432 (PostgreSQL) or 6379 (Redis).
- Fix with Docker: in `docker-compose.yml`, change the number on the left, for example `"3001:3000"`. Changing `PORT` in `.env` has no effect there.
- Fix without Docker: set the variable when you start the API: `PORT=3001 npm run dev`.

**`DATABASE_URL` is in `.env`, but data is lost on restart**
- Cause: `npm run dev`, `start` and `worker` don't load `.env`, so the API uses the in-memory store. The log has no `prisma: connected` line after the first request.
- Fix: export the variables first (bash or zsh): `set -a; . ./.env; set +a; npm run dev`.

**Prisma can't connect, or rejects the URL (`P1000`, `P1001`, `P1013`)**
- Cause: `DATABASE_URL` has a wrong format, host or password.
- Fix: use `postgresql://USER:PASSWORD@HOST:5432/DATABASE`. From your computer the host is `localhost`; between Compose containers it is `postgres`. Encode special characters in the password: `@` is `%40` and `#` is `%23`.

**`Failed to load @prisma/client` or `@prisma/client did not initialize yet`**
- Cause: the Prisma client was not generated, or `prisma/schema.prisma` changed since then.
- Fix: run `npm run db:generate` and restart the API. The Docker image does this during the build, so there run `docker compose up --build`.

**`The table ... does not exist` (`P2021`)**
- Cause: the database is empty. `docker compose up` starts PostgreSQL but does not create the tables, and the repository has no migration files yet.
- Fix: with the containers running, create the tables from your computer:

  ```bash
  export DATABASE_URL=postgresql://starter:starter@localhost:5432/starter
  npm run db:migrate   # creates the first migration if there is none
  npm run db:seed      # roles, permissions and an admin user
  ```

**`cache: redis unavailable, using in-memory fallback`**
- Cause: `REDIS_URL` is set, but the API could not reach Redis. The host is `localhost` from your computer and `redis` between Compose containers.
- Effect: the cache and the rate-limit counters stay in the memory of that process and are lost on restart.
- Fix: start Redis (`docker compose up -d redis`), then restart the API. It tries to connect only once. To work without Redis, leave `REDIS_URL` unset.

## License
MIT
