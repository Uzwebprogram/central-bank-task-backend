# URM — backend

API and auth layer for the User & Role Management panel. NestJS 11 works as a
backend-for-frontend (BFF) in front of Keycloak; PostgreSQL holds users, roles,
sessions, the audit log and demo business data.

Frontend: [central-bank-task](https://github.com/Uzwebprogram/central-bank-task) ·
live demo (mock API): https://central-bank-task.vercel.app

## How auth works

```
browser ──▶ nginx ──┬─ /       SPA (static)
 (one origin)       ├─ /api    NestJS BFF ──▶ PostgreSQL
                    └─ /auth   Keycloak   ◀── (internal network)
```

1. `GET /api/v1/auth/login` starts the OIDC authorization code flow with PKCE
   (S256), `state` and `nonce`. They travel in a short-lived, AES-256-GCM
   encrypted, HttpOnly cookie.
2. Keycloak checks the password (policy, brute-force lockout, password history)
   and redirects to `/api/v1/auth/callback`.
3. The BFF exchanges the code with a confidential client secret, finds the user
   by `keycloak_id`, refuses blocked or unknown accounts and creates a server-side
   session. Keycloak tokens are stored encrypted in the `sessions` table; the
   browser only gets a random id in `__Host-urm_sid`
   (`HttpOnly; Secure; SameSite=Strict; Path=/`). Only its SHA-256 hash is stored.
4. Every request: session lookup → idle and absolute timeouts → on writes an
   `Origin` check plus the `X-CSRF-Token` synchronizer token → refresh of the
   Keycloak token under a row lock (refresh tokens are single-use) → role check.
5. Logout revokes the refresh token and ends the Keycloak SSO session. Keycloak
   back-channel logout and admin actions (block, delete, password change) end the
   app sessions as well.

Roles are **not** taken from the token: they live in `user_roles` and are read on
every request, so a change applies immediately. `ADMIN` passes every role check
and can only be given by the seed.

## Stack

| Area       | Choice                                                                    |
| ---------- | ------------------------------------------------------------------------- |
| Runtime    | Node 22, NestJS 11, Express                                               |
| Database   | PostgreSQL 16, postgres.js (plain SQL), own migrator with rollback        |
| Identity   | Keycloak 26 (realm import, custom login theme in uz/ru/en)                |
| OIDC       | openid-client 6, jose (logout token verification)                         |
| Validation | class-validator DTOs, zod for environment variables                       |
| Security   | helmet, throttler, encrypted token storage, CSRF guard, nginx rate limits |
| Logs       | pino with request ids, cookies and CSRF headers redacted                  |
| Docs       | Swagger at `/api/docs` when `SWAGGER_ENABLED=true`, behind Basic auth (`SWAGGER_USER` / `SWAGGER_PASSWORD`) |
| Tests      | Jest unit tests, e2e with Supertest against a real PostgreSQL             |

## API

All responses use one envelope:

```json
{ "success": true, "message": "…", "data": {}, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
{ "success": false, "statusCode": 409, "code": "EMAIL_TAKEN", "message": "…", "details": [{ "field": "email", "message": "…" }] }
```

Messages follow `Accept-Language` (`uz` default, `ru`, `en`).

| Method               | Path                                    | Role      |
| -------------------- | --------------------------------------- | --------- |
| GET                  | `/api/v1/auth/login`, `/auth/callback`  | public    |
| GET                  | `/api/v1/auth/session`                  | signed in |
| POST                 | `/api/v1/auth/logout`                   | signed in |
| GET / DELETE         | `/api/v1/auth/sessions`                 | signed in |
| GET                  | `/api/v1/roles`                         | signed in |
| GET / POST           | `/api/v1/users`                         | ADMIN     |
| GET                  | `/api/v1/users/stats`                   | ADMIN     |
| GET / PATCH / DELETE | `/api/v1/users/:id`                     | ADMIN     |
| PATCH                | `/api/v1/users/:id/status`              | ADMIN     |
| GET                  | `/api/v1/payments`, `/payments/summary` | PAYMENT   |
| GET                  | `/api/v1/reports`, `/reports/summary`   | REPORTS   |
| GET                  | `/api/v1/audit-logs`                    | ADMIN     |
| GET                  | `/api/v1/api-logs`                      | ADMIN     |
| GET                  | `/api/v1/health`                        | public    |

## Run everything with Docker

Both repositories side by side:

```bash
git clone https://github.com/Uzwebprogram/central-bank-task.git
git clone https://github.com/Uzwebprogram/central-bank-task-backend.git
cd central-bank-task-backend
cp .env.example .env        # fill in the secrets: openssl rand -base64 32
docker compose up -d --build
docker compose logs -f seed # creates roles, the admin and demo users once
```

Open http://localhost:8080. Demo accounts (password from `DEMO_PASSWORD`,
`Demo@2026` by default):

| Email                    | Roles            |
| ------------------------ | ---------------- |
| admin@bank.uz            | ADMIN            |
| aziz.karimov@bank.uz     | PAYMENT          |
| dilnoza.yusupova@bank.uz | REPORTS          |
| sardor.t@bank.uz         | PAYMENT, REPORTS |
| jasur.m@bank.uz          | blocked          |

For a real server put TLS in front (or terminate it in nginx), set
`PUBLIC_URL=https://…` and `COOKIE_SECURE=true`.

## Local development without Docker

Requirements: Node 22, PostgreSQL 16, Java 21 for Keycloak.

```bash
pnpm install
# Keycloak: unpack the release, copy infra/keycloak/themes/urm to themes/ and
# realm-urm.json to data/import/, then:
KC_DB=postgres KC_HEALTH_ENABLED=true KC_HTTP_RELATIVE_PATH=/auth bin/kc.sh build
KC_HOSTNAME=http://localhost:5173/auth KC_HOSTNAME_BACKCHANNEL_DYNAMIC=true \
KC_PROXY_HEADERS=xforwarded KC_HTTP_ENABLED=true KC_HTTP_PORT=8081 \
PUBLIC_URL=http://localhost:5173 API_INTERNAL_URL=http://localhost:3000 … \
bin/kc.sh start --optimized --import-realm

# API (env vars as in .env.example, KEYCLOAK_INTERNAL_URL=http://localhost:8081/auth,
# KEYCLOAK_PUBLIC_URL=http://localhost:5173/auth, PUBLIC_URL=http://localhost:5173)
pnpm db:migrate && pnpm db:seed
pnpm start:dev

# frontend repo: pnpm dev — Vite proxies /api to :3000 and /auth to :8081
```

## Scripts

| Command                                       | What it does                                                 |
| --------------------------------------------- | ------------------------------------------------------------ |
| `pnpm start:dev`                              | API with watch mode                                          |
| `pnpm build` / `pnpm start`                   | production build / run                                       |
| `pnpm db:migrate` / `db:rollback` / `db:seed` | database tasks (migrations also run on start)                |
| `pnpm test`                                   | unit tests                                                   |
| `pnpm test:e2e`                               | e2e tests (needs `TEST_DATABASE_URL`, the database is reset) |
| `pnpm lint` / `pnpm typecheck`                | static checks                                                |

## Project layout

```
src/
  common/      guards' helpers, decorators, DTOs, error filter, crypto
  config/      env schema and typed config
  database/    postgres client, migrations, seed
  i18n/        uz / ru / en messages
  modules/
    auth/      OIDC client, sessions, guard, auth endpoints
    identity/  Keycloak Admin API client
    users/ roles/ payments/ reports/ audit/ health/
    api-logs/  middleware that logs every request (user, IP, endpoint, masked body)
  shared/      contracts shared with the frontend (roles, validation, errors)
infra/
  keycloak/    image, realm, login theme
  nginx/       reverse proxy + SPA image
  postgres/    init script for the Keycloak database
test/          e2e tests with fake Keycloak clients
```
