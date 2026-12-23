# CANAVO Setup Guide (for developers)

This guide takes you from the source code to a running local copy, then to a live production installation with web and mobile apps under your own brand.

All commands run from the repository root unless a step says otherwise. Replace placeholders such as `yourdomain.com`, `api.yourdomain.com` and `admin@example.com` with your own values.

---

## Table of contents

1. [Overview and architecture](#1-overview-and-architecture)
2. [Prerequisites](#2-prerequisites)
3. [Local setup, step by step](#3-local-setup-step-by-step)
4. [Environment variables reference](#4-environment-variables-reference)
5. [Creating the first Super Admin in production](#5-creating-the-first-super-admin-in-production)
6. [Production deployment](#6-production-deployment)
7. [Email, SMS, payments, WhatsApp, storage, Redis and push](#7-email-sms-payments-whatsapp-storage-redis-and-push)
8. [Building the mobile apps with EAS](#8-building-the-mobile-apps-with-eas)
9. [Rebranding](#9-rebranding)
10. [Backups and restore](#10-backups-and-restore)
11. [Upgrades and migrations](#11-upgrades-and-migrations)
12. [Running the tests](#12-running-the-tests)
13. [Security checklist for going live](#13-security-checklist-for-going-live)
14. [Troubleshooting FAQ](#14-troubleshooting-faq)

---

## 1. Overview and architecture

CANAVO is a multi-tenant (SaaS) point-of-sale and business management system for restaurants, canteens and cinemas, built for India (GST, UPI, khata). One installation serves many client businesses. Each business's data is isolated from every other business.

### 1.1 Repository layout

| Folder | What it is |
|---|---|
| `apps/api` | REST API: Express 5, Prisma ORM, PostgreSQL, Socket.io (live updates), pg-boss background jobs. Swagger UI at `/docs`. |
| `apps/web` | Web app: Next.js 14, installable as a PWA, offline billing through IndexedDB. |
| `apps/mobile` | Staff mobile app: Expo SDK 51 (Android and iOS). A standalone npm project, not part of the root workspaces. |
| `packages/shared` | Shared TypeScript: GST engine, invoice numbering, roles and permissions (`rbac.ts`), modules (`modules.ts`), feature flags (`features.ts`), validation schemas, receipt formatter. |
| `docs/` | Deployment, operations runbooks, API docs (`docs/api/openapi.json`, Postman collection), QA records. |

All money is stored and calculated as **integer paise** (₹1 = 100 paise).

### 1.2 How the pieces fit together

```
 Browser (web app / PWA) ──HTTPS──┐
                                  ├──▶ API (Express + Socket.io) ──TLS──▶ PostgreSQL 16
 Phone (Expo app)        ──HTTPS──┘          │                               ▲
                                             │                               │
                                  optional Redis (2+ API instances)   Worker (background jobs,
                                                                       daily backups) ──▶ off-site
                                                                                           S3 / R2 / B2
```

- **Web** calls the API at the URL baked in at build time (`NEXT_PUBLIC_API_URL`). The API allows the web origin through `CORS_ORIGINS`.
- **Worker** runs scheduled jobs: delivery auto-assign, KOT release, reservations, alerts, stock checks, CRM messages, scheduled report emails, the daily backup and clean-up. It is the same code as the API started with `node dist/worker.js`. With `JOBS_MODE=embedded` the API runs the jobs itself and you don't need a separate worker.
- **Tenant isolation** has two layers: Prisma adds a `businessId` filter to every query, and PostgreSQL row-level security (RLS) refuses other businesses' rows. RLS only works when the API connects as a **normal (non-superuser) database role**.

### 1.3 Roles

| Role (as shown in the app) | Scope |
|---|---|
| Super Admin | The platform operator. Onboards businesses, chooses modules, suspends/archives, creates owners. Cannot see any business's sales, staff or customers. |
| Platform Support | Read-only platform console, plus support views a business owner grants. |
| Business Owner | Everything in one business: all outlets, staff, settings, integrations, data export. |
| Outlet Manager | One or more outlets, including GST and tax settings. |
| Cashier, Waiter / Captain, Kitchen Staff, Delivery Staff, Inventory Manager, Accountant, Auditor | Day-to-day roles. Owners can also create custom roles that narrow a built-in role. |

---

## 2. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| Node.js | 20 or later (22 recommended; CI and the Docker image use 22) | `engines.node` is `>=20` |
| npm | 10+ (the repo pins `npm@11.16.0` in `packageManager`) | npm workspaces |
| Docker + Docker Compose | Recent | Local PostgreSQL 16, and the production API image |
| PostgreSQL | 16 | Provided by `docker-compose.yml` locally |
| Git | Any | Optional if you received a zip |
| For mobile | Expo CLI (via `npx expo`), EAS CLI `>= 10` (`npm install -g eas-cli`), an Expo account | Android Studio / Xcode only for emulators or local builds |
| For publishing apps | Google Play Console and Apple Developer accounts | Only when you release to the stores |

---

## 3. Local setup, step by step

### 3.1 Get the code

Unzip the download (or clone your copy of the repository), then open a terminal in the project folder:

```bash
cd canavo
```

### 3.2 Install dependencies

```bash
npm install
npm run build -w @canavo/shared
```

`npm install` also runs `prisma generate` for the API. The shared package must be built once before the API and web app can use it (and again whenever you change it).

### 3.3 Start PostgreSQL

```bash
npm run db:up
```

This runs `docker compose up -d postgres`: PostgreSQL 16 on **localhost:5433**, user `canavo`, password `canavo`, database `canavo`.

### 3.4 Create the environment files

```bash
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

The defaults work locally without changes. Every optional integration falls back safely in development (see [section 4](#4-environment-variables-reference)).

### 3.5 Run the database migrations

```bash
npm run db:migrate
```

This runs `prisma migrate dev` in `apps/api` and creates every table, RLS policy and index.

### 3.6 Load demo data (optional but recommended)

```bash
npm run db:seed
```

Creates a demo business with an outlet, staff, menu, tables, inventory, customers, offers and 30 days of sales history. Each module's seed is idempotent, so you can run it again.

Demo logins — password `Canavo@123`, staff attendance PIN `1234`:

| Role | Email | Phone (OTP login) |
|---|---|---|
| Super Admin | admin@canavo.local | 9876500000 |
| Business Owner | owner@canavo.local | 9876500005 |
| Outlet Manager | manager@canavo.local | 9876500001 |
| Cashier | cashier@canavo.local | 9876500002 |
| Kitchen Staff | kitchen@canavo.local | 9876500003 |
| Delivery Staff | delivery@canavo.local | 9876500004 |
| Inventory Manager | inventory@canavo.local | 9876500006 |
| Waiter / Captain | waiter@canavo.local | 9876500007 |
| Accountant | accountant@canavo.local | 9876500008 |
| Auditor | auditor@canavo.local | 9876500009 |
| Platform Support | support@canavo.local | 9876500010 |

In development the login OTP is printed in the API log and also shown on the login screen. Demo coupons: `WELCOME50`, `FEST10`.

> The demo seed **refuses to run** when `NODE_ENV=production`, and the production API refuses to start while any demo login is active. Never seed a production database.

### 3.7 Start the API and the web app

```bash
npm run dev
```

- API: http://localhost:4000 (Swagger UI at http://localhost:4000/docs, health at `/health`, readiness at `/ready`)
- Web: http://localhost:3000

If port 3000 is taken, run the web app on another port from `apps/web` with `npx next dev -p 3001`, and add `http://localhost:3001` to `CORS_ORIGINS` in `apps/api/.env`.

To run the background jobs in their own process (like production), set `JOBS_MODE=worker` in `apps/api/.env` and start the worker in a second terminal:

```bash
npm run worker -w @canavo/api
```

### 3.8 Run the mobile app with Expo

The mobile app has its own dependencies:

```bash
cd apps/mobile
npm install
cp .env.example .env
```

Edit `apps/mobile/.env` and set `EXPO_PUBLIC_API_URL` (no trailing slash). A phone cannot reach `localhost` on your computer:

| Device | Value |
|---|---|
| Physical phone on the same Wi-Fi | `http://<your computer's LAN IP>:4000` (macOS: `ipconfig getifaddr en0`; Windows: `ipconfig`; Linux: `hostname -I`) |
| Android emulator | `http://10.0.2.2:4000` |
| iOS simulator | `http://localhost:4000` |

Then start Metro:

```bash
npx expo start
```

Scan the QR code with Expo Go. After editing `.env`, restart with `npx expo start -c`. Allow port 4000 through your firewall.

Bluetooth thermal printing, camera scanning and real push notifications need a **development build** rather than Expo Go:

```bash
npx eas build --profile development --platform android
```

### 3.9 Share with other devices (optional)

`./scripts/share.sh` serves the web app and the API on one port (8080) and opens a public HTTPS ngrok link (needs a free ngrok account and `ngrok config add-authtoken <YOUR_TOKEN>`). `./scripts/share.sh --local` skips ngrok so devices on the same Wi-Fi can open `http://<this-computer-ip>:8080`. GPS clock-in and "use my location" need HTTPS, so phones should use the ngrok link. For the mobile app, set `EXPO_PUBLIC_API_URL=https://<your-ngrok-domain>/api`.

---

## 4. Environment variables reference

Files:

| File | Used by |
|---|---|
| `apps/api/.env` (from `.env.example`, or `.env.production.example` for production) | API and worker |
| `apps/web/.env.local` (from `.env.example`; production: `.env.production.example`) | Web app (build time) |
| `apps/mobile/.env` (from `.env.example`) or the `env` block of a profile in `apps/mobile/eas.json` | Mobile app (build time) |

The API validates its variables at start-up (`apps/api/src/env.ts`). An empty value counts as "not set".

### 4.1 API — core

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `NODE_ENV` | Yes in production | `development`, `test` or `production`. Production turns on the safety checks below. | `production` |
| `PORT` | No (default `4000`) | HTTP port. | `4000` |
| `DATABASE_URL` | **Yes** | PostgreSQL connection used by the app. Must be a non-superuser role (RLS). Add `?sslmode=require` for external hosts. Optional pool settings: `connection_limit`, `pool_timeout`. | `postgresql://canavo_app:PASSWORD@db-host:5432/canavo?connection_limit=10&pool_timeout=10` |
| `DATABASE_URL_UNPOOLED` | **Yes** (Prisma `directUrl`) | Direct, non-pooled connection used by migrations. Same as `DATABASE_URL` unless you use a pooler (Neon `-pooler` host, PgBouncer). | `postgresql://USER:PASSWORD@ep-xxxx.region.aws.neon.tech/neondb?sslmode=require` |
| `CORS_ORIGINS` | Yes in production | Comma-separated browser origins allowed to call the API. One `*` per entry is allowed for subdomains. Must not be `*` alone. | `https://app.yourdomain.com,https://*.vercel.app` |
| `PUBLIC_API_URL` | Yes in production | Public URL of this API. Used in receipt links, webhook URLs and image URLs. Must not be localhost in production. | `https://api.yourdomain.com` |
| `WEB_APP_URL` | Yes in production | Web app URL. Password setup and reset links point here. Must not be localhost in production. | `https://app.yourdomain.com` |
| `AUTH_COOKIE_DOMAIN` | No | Set when web and API share a parent domain (`app.` + `api.`). Web sessions then use httpOnly cookies. | `.yourdomain.com` |
| `TRUST_PROXY` | No (default `loopback, linklocal, uniquelocal`) | Which proxies may set `X-Forwarded-For` (rate limits, IP whitelist, audit IPs). Must not trust everyone (`true`, `*`). Use a hop count (e.g. `1`) behind a single reverse proxy if needed. | `loopback, linklocal, uniquelocal` |

### 4.2 API — secrets

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `JWT_ACCESS_SECRET` | **Yes** | Signs access tokens. At least 32 characters. | `openssl rand -hex 32` |
| `JWT_REFRESH_SECRET` | **Yes** | Signs refresh tokens. At least 32 characters, different from the others. | `openssl rand -hex 32` |
| `RECEIPT_LINK_SECRET` | **Yes** | Signs public receipt links. At least 32 characters, different from the others. | `openssl rand -hex 32` |
| `DATA_ENCRYPTION_KEY` | **Yes in production** | 32 bytes as 64 hex characters or base64. Encrypts Aadhaar numbers and each store's integration secrets (AES-256-GCM). In development a key is derived from `JWT_ACCESS_SECRET` with a warning. **Back it up**: it cannot be recovered from the database. | `openssl rand -base64 32` |

In production the three JWT/receipt secrets must not contain `change-me` or start with `ci-`, `test-`, `it-`, `qa-`, and all three must differ.

### 4.3 API — platform email

Platform email sends password setup/reset links, platform alerts and acts as the fallback for stores without their own mail server. **In production you need email (SMTP or a mail API) or SMS (section 4.4).**

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `SMTP_HOST` | One email option | SMTP server. Blank (and no mail API) = emails are written to `storage/outbox/` instead of sent. | `smtp.yourprovider.com` |
| `SMTP_PORT` | No (default `587`) | SMTP port. | `587` |
| `SMTP_USER` | With SMTP | SMTP user. | `no-reply@yourdomain.com` |
| `SMTP_PASS` | With SMTP | SMTP password or app password. | — |
| `SMTP_FROM` | Recommended | Sender as `Name <address>`. Also the sender for the mail API. | `YourBrand <no-reply@yourdomain.com>` |
| `MAIL_API_PROVIDER` | Alternative to SMTP | Send over HTTPS instead of SMTP: `brevo`, `resend` or `gmail`. Use it on hosts that block SMTP ports. | `brevo` |
| `MAIL_API_KEY` | With `brevo` / `resend` | The provider's API key. | — |
| `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` | With `gmail` | Google OAuth client and a refresh token with the `gmail.send` scope. | — |

### 4.4 API — platform SMS (MSG91)

| Variable | Required | Meaning |
|---|---|---|
| `MSG91_AUTH_KEY` | No (but email or SMS is required in production) | MSG91 auth key. Blank in development: OTP is logged and shown on the login screen. |
| `MSG91_TEMPLATE_ID` | With MSG91 | DLT-approved OTP template for staff login OTP. |
| `MSG91_ALERT_TEMPLATE_ID` | With MSG91 for alerts/password links | DLT flow template with a `##message##` variable. `MSG91_AUTH_KEY` + `MSG91_ALERT_TEMPLATE_ID` satisfy the production messaging requirement. |

### 4.5 API — payments (platform Razorpay)

Stores normally enter **their own** Razorpay keys in the app (Settings → Integrations). These variables are the **platform's** account.

| Variable | Required | Meaning |
|---|---|---|
| `RAZORPAY_SHARED_ACCOUNT` | No (default `false`) | `true` = stores without their own keys collect through the platform account. `false` = they get a plain `upi://pay` QR for the outlet's UPI ID, confirmed by the cashier. |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | No | Platform Razorpay API keys. |
| `RAZORPAY_WEBHOOK_SECRET` | No | Secret for the platform webhook `POST {PUBLIC_API_URL}/webhooks/razorpay`. |

Blank everywhere = mock mode in development.

### 4.6 API — WhatsApp fallback (WATI)

| Variable | Required | Meaning |
|---|---|---|
| `WATI_API_URL`, `WATI_API_TOKEN` | No | Server-wide WATI account, used only for stores without their own WhatsApp setup. Blank = `wa.me` click-to-chat links. |
| `WATI_RECEIPT_TEMPLATE` | No (default `receipt_share`) | Template name for receipts through the fallback. |

### 4.7 API — images, push, storage

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Recommended in production | Image hosting for menu photos and logos. Blank = files under `storage/uploads/`, served by the API. | — |
| `CLOUDINARY_FOLDER` | No (default `canavo`) | Folder in your Cloudinary account. | `yourbrand` |
| `EXPO_ACCESS_TOKEN` | No | Expo access token, only if your Expo project uses "enhanced security" for push. | — |
| `STORAGE_DIR` | No (default `apps/api/storage`) | Root for uploads, backups and the email outbox. | `/data/storage` |

### 4.8 API — jobs, scaling, logging, metrics

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `JOBS_MODE` | No (default `embedded`) | `embedded` = jobs run inside the API. `worker` = only the worker process (`node dist/worker.js` / `npm run worker -w @canavo/api`) runs them. | `worker` |
| `REDIS_URL` | Only for 2+ API instances | Shares Socket.io rooms between instances. | `redis://redis:6379` |
| `LOG_FORMAT` | No (default `pretty`) | `pretty` or `json` (use `json` in production). | `json` |
| `LOG_LEVEL` | No (default `info`) | `fatal`, `error`, `warn`, `info`, `debug`, `trace`, `silent`. | `info` |
| `METRICS_TOKEN` | No | 16+ characters. Bearer token for `GET /metrics` (Prometheus). Without it `/metrics` is closed in production. | — |

### 4.9 API — backups

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `BACKUP_RETENTION` | No (default `14`) | Number of daily platform backups kept on local disk. | `14` |
| `BACKUP_S3_BUCKET` | Strongly recommended | Off-site copy bucket (S3, Cloudflare R2, Backblaze B2, MinIO). Set on API **and** worker. | `yourbrand-backups` |
| `BACKUP_S3_REGION` | No (default `ap-south-1`) | Bucket region. | `ap-south-1` |
| `BACKUP_S3_ENDPOINT` | For R2 / B2 / MinIO | Custom S3 endpoint (leave empty for AWS). | `https://<account>.r2.cloudflarestorage.com` |
| `BACKUP_S3_PREFIX` | No (default `canavo-backups/`) | Key prefix in the bucket. | `backups/` |
| `BACKUP_S3_ACCESS_KEY_ID`, `BACKUP_S3_SECRET_ACCESS_KEY` | With S3 | Keys that can write (ideally not delete). | — |
| `BACKUP_OFFSITE_DIR` | Alternative to S3 | A mounted directory for off-site copies. | `/mnt/backup` |

### 4.10 API — overrides (use with care)

| Variable | Meaning |
|---|---|
| `ALLOW_NO_MESSAGING=true` | Demo servers only: start in production without email or SMS. Password links are then not delivered. |
| `SKIP_PROD_CONFIG_CHECK=1` | Emergencies only: skip the production configuration checks. |
| `ALLOW_DEMO_SEED=1` | Throwaway demo servers only: allow the demo seed and demo logins in production. |
| `RAZORPAY_BASE_URL`, `MSG91_BASE_URL`, `WHATSAPP_META_BASE_URL`, `WHATSAPP_META_GRAPH_VERSION` (default `v21.0`) | API base URLs. Normally leave at defaults. |

### 4.11 Web app

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `NEXT_PUBLIC_API_URL` | **Yes** | API base URL, **no trailing slash**. Baked in at build time (also into the Content-Security-Policy), so rebuild after changing it. `/api` works behind a same-origin gateway. | `https://api.yourdomain.com` |
| `NEXT_PUBLIC_SESSION_MODE` | No (default `auto`) | `auto` = httpOnly cookies when the browser shares cookies with the API, otherwise localStorage. `storage` forces localStorage, `cookie` forces cookies. | `auto` |

### 4.12 Mobile app

| Variable | Required | Meaning | Example |
|---|---|---|---|
| `EXPO_PUBLIC_API_URL` | **Yes** | API base URL, no trailing slash. Set per profile in `apps/mobile/eas.json` for store builds. | `https://api.yourdomain.com` |
| `EAS_PROJECT_ID` | For push | EAS project ID (from `eas init`). Without it the app skips push registration; in-app notifications still work. | — |

### 4.13 What the API refuses in production

With `NODE_ENV=production` the API and worker exit at start-up, naming each problem, if:

- a JWT/receipt secret is a placeholder, or two of them are identical;
- `DATA_ENCRYPTION_KEY` is missing;
- `PUBLIC_API_URL` or `WEB_APP_URL` points at localhost;
- `CORS_ORIGINS` is `*`;
- `TRUST_PROXY` trusts every address;
- neither email (`SMTP_HOST`, or `MAIL_API_PROVIDER` with its key/token) nor SMS (`MSG91_AUTH_KEY` + `MSG91_ALERT_TEMPLATE_ID`) is configured;
- any demo login (`@canavo.local`) is active.

---

## 5. Creating the first Super Admin in production

The production database starts empty. Create the first platform Super Admin once, from a shell where the API's environment (`DATABASE_URL`) is available — for example inside the API container, or the Render shell:

```bash
ADMIN_NAME='Platform Admin' \
ADMIN_EMAIL='admin@example.com' \
ADMIN_PHONE='98xxxxxxxx' \
ADMIN_PASSWORD='a-Strong-Passw0rd' \
npm run create-admin -w @canavo/api
```

Rules enforced by `apps/api/scripts/create-platform-admin.ts`:

- `ADMIN_PHONE` must be a 10-digit Indian mobile number (starting 6–9).
- `ADMIN_PASSWORD` must be at least 12 characters with upper case, lower case and a digit.
- It refuses if a user with that email or phone already exists.

With the Docker setup of Option A, run it inside the API container (the image includes the script and its tools):

```bash
docker exec -it canavo-api sh -c "cd /repo && ADMIN_NAME='Platform Admin' ADMIN_EMAIL='admin@example.com' ADMIN_PHONE='98xxxxxxxx' ADMIN_PASSWORD='a-Strong-Passw0rd' npm run create-admin -w @canavo/api"
```

Then:

1. Sign in to the web app with that email and password.
2. Turn on two-step login under **Account → Security** (needed to open a business's support view).
3. Onboard businesses from **Platform → Businesses → New business**. Each owner receives a link to set their own password.
4. Add further platform admins under **Platform → Platform admins**.

---

## 6. Production deployment

Two tested options. Both use the same API Docker image (`apps/api/Dockerfile`), which runs `npx prisma migrate deploy` and then `node dist/index.js` on start.

### Option A: single VPS with Docker, a reverse proxy and PostgreSQL

Good for one server you control (2 vCPU / 4 GB RAM is a comfortable start).

**A1. Prepare the server**

1. Ubuntu 22.04/24.04 (or similar). Point two DNS A records at the server: `app.yourdomain.com` and `api.yourdomain.com`.
2. Install Docker Engine with the Compose plugin, Node.js 22 (for building and running the web app) and Caddy (or Nginx + Certbot).
3. Open ports 80 and 443 only. Keep PostgreSQL private.
4. Copy the code to the server, for example `/opt/canavo`.

**A2. PostgreSQL with a non-superuser app role**

RLS is bypassed by superusers, and the `POSTGRES_USER` of the official image is a superuser. Create a separate owner role for the app:

```bash
docker run -d --name canavo-db --restart unless-stopped \
  -e POSTGRES_PASSWORD='SUPERUSER_PASSWORD' \
  -v canavo_pgdata:/var/lib/postgresql/data \
  --network canavo-net postgres:16-alpine
```

(Create the network first with `docker network create canavo-net`.) Then:

```bash
docker exec -it canavo-db psql -U postgres -c "CREATE ROLE canavo_app LOGIN PASSWORD 'APP_PASSWORD';"
docker exec -it canavo-db psql -U postgres -c "CREATE DATABASE canavo OWNER canavo_app;"
```

Check later, connected as the app role: `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` must return `f | f`.

You can use a managed PostgreSQL 16 instead; the same non-superuser rule applies.

**A3. Build and run the API and worker**

Create `/opt/canavo/apps/api/.env.production` from `apps/api/.env.production.example` and fill it in (section 4). At minimum:

```bash
NODE_ENV=production
DATABASE_URL=postgresql://canavo_app:APP_PASSWORD@canavo-db:5432/canavo
DATABASE_URL_UNPOOLED=postgresql://canavo_app:APP_PASSWORD@canavo-db:5432/canavo
CORS_ORIGINS=https://app.yourdomain.com
PUBLIC_API_URL=https://api.yourdomain.com
WEB_APP_URL=https://app.yourdomain.com
AUTH_COOKIE_DOMAIN=.yourdomain.com
JWT_ACCESS_SECRET=...        # openssl rand -hex 32
JWT_REFRESH_SECRET=...       # openssl rand -hex 32 (different)
RECEIPT_LINK_SECRET=...      # openssl rand -hex 32 (different)
DATA_ENCRYPTION_KEY=...      # openssl rand -base64 32
SMTP_HOST=...                # or MAIL_API_PROVIDER + MAIL_API_KEY, or MSG91
SMTP_FROM=YourBrand <no-reply@yourdomain.com>
JOBS_MODE=worker
LOG_FORMAT=json
```

Build and start:

```bash
cd /opt/canavo
docker build -f apps/api/Dockerfile -t canavo-api .

docker run -d --name canavo-api --restart unless-stopped --network canavo-net \
  --env-file apps/api/.env.production \
  -v canavo_storage:/repo/apps/api/storage \
  -p 127.0.0.1:4000:4000 canavo-api

docker run -d --name canavo-worker --restart unless-stopped --network canavo-net \
  --env-file apps/api/.env.production \
  -v canavo_worker_storage:/repo/apps/api/storage \
  canavo-api node dist/worker.js
```

The API applies migrations on every start. Check `curl http://127.0.0.1:4000/ready` → `{"ok":true,"db":"up"}`.

To skip the separate worker on a small server, set `JOBS_MODE=embedded` and don't start `canavo-worker`.

**A4. Build and run the web app**

```bash
cd /opt/canavo
npm ci
NEXT_PUBLIC_API_URL=https://api.yourdomain.com npm run build -w @canavo/shared
NEXT_PUBLIC_API_URL=https://api.yourdomain.com npm run build -w @canavo/web
npm run start -w @canavo/web      # next start -p 3000
```

Keep it running with a process manager (systemd service or `pm2 start "npm run start -w @canavo/web" --name canavo-web`). `NEXT_PUBLIC_API_URL` is read at build time, so rebuild whenever it changes.

**A5. Reverse proxy with HTTPS (Caddy)**

`/etc/caddy/Caddyfile`:

```
app.yourdomain.com {
    reverse_proxy 127.0.0.1:3000
}

api.yourdomain.com {
    reverse_proxy 127.0.0.1:4000
}
```

`sudo systemctl reload caddy`. Caddy obtains certificates automatically and proxies WebSockets (Socket.io) without extra settings. With Nginx, add `proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade";` and `proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;` to the API location, and set `client_max_body_size 10m;` for image uploads.

**A6. Finish**

1. Create the first Super Admin ([section 5](#5-creating-the-first-super-admin-in-production)).
2. Run the post-deploy checks ([section 6.3](#63-after-every-deployment)).
3. Set up backups ([section 10](#10-backups-and-restore)).

### Option B: Render (API + worker) + Vercel (web) + Neon (database)

The repository includes `render.yaml` (API, worker and a Render Postgres database) and `apps/web/vercel.json`.

**B1. Database on Neon**

1. Create a Neon project with PostgreSQL 16 in a region close to your users.
2. Copy two connection strings:
   - the **pooled** URL (host contains `-pooler`) → `DATABASE_URL`, with `?sslmode=require`;
   - the **direct** URL (no `-pooler`) → `DATABASE_URL_UNPOOLED` (Prisma `directUrl`, used by migrations).
3. Neon's default role is a normal owner role, so RLS is enforced. Confirm with `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname = current_user;` (both `f`).

To use Render Postgres instead, keep the `databases:` block in `render.yaml`; it wires both variables automatically. With Neon, delete the `databases:` block and the `fromDatabase` entries, and set the two URLs by hand on both services.

**B2. API and worker on Render**

1. Render → **New → Blueprint** → select your repository. It creates `canavo-api` (Docker web service, health check `/ready`, 5 GB disk at `/repo/apps/api/storage`) and `canavo-worker` (same image, `node dist/worker.js`).
2. Change `region` in `render.yaml` if you want (it ships with `singapore`).
3. Fill in the variables marked `sync: false` on `canavo-api`: `DATA_ENCRYPTION_KEY`, `CORS_ORIGINS`, `PUBLIC_API_URL`, `WEB_APP_URL`, email or SMS, and any optional ones. The JWT secrets are generated by Render. The worker copies most values from the API (`fromService`); set the `BACKUP_S3_*` variables on the worker too.
4. Render's free plan blocks outbound SMTP ports. Use `MAIL_API_PROVIDER` (`brevo`, `resend` or `gmail`) or a paid plan. `MAIL_API_PROVIDER`, `MAIL_API_KEY` and the `GMAIL_*` variables are not listed in `render.yaml`; add them by hand to **both** services.
5. Deploy. Check `https://<your-api>/ready`.
6. Custom domain: Render → canavo-api → Settings → Custom Domains → add `api.yourdomain.com` and create the CNAME shown. Update `PUBLIC_API_URL`.
7. Keep `numInstances: 1` until you set `REDIS_URL`. More than one instance also needs Cloudinary (each instance has its own disk).

**B3. Web on Vercel**

1. Vercel → **Add New → Project** → import the repository.
2. **Root Directory:** `apps/web`. Keep "Include files outside the root directory" on (the build needs `packages/shared`).
3. `apps/web/vercel.json` already sets the install command (`npm ci` at the repo root) and the build command (shared package, then web).
4. Environment Variables (Production and Preview): `NEXT_PUBLIC_API_URL=https://api.yourdomain.com` (no trailing slash). Optional: `NEXT_PUBLIC_SESSION_MODE`.
5. Deploy. Add the Vercel domain and any custom domain (`app.yourdomain.com`) to the API's `CORS_ORIGINS`, e.g. `https://app.yourdomain.com,https://*.vercel.app`, and redeploy the API.
6. Recommended: web on `app.yourdomain.com`, API on `api.yourdomain.com`, and `AUTH_COOKIE_DOMAIN=.yourdomain.com` on the API for httpOnly cookie sessions.

**B4. Finish**

Create the first Super Admin from the Render shell of `canavo-api` ([section 5](#5-creating-the-first-super-admin-in-production)), then run the checks below.

### 6.3 After every deployment

1. `https://api.yourdomain.com/ready` returns `{"ok":true,"db":"up"}`.
2. Sign in to the web app as an owner; the sidebar shows the business logo and name.
3. Bill one item on the POS; the Kitchen display shows **Live** and receives the ticket. Then cancel the bill.
4. Open **Reports → Sales**.
5. Check server logs for errors.

A scripted version exists for **staging only** (never production): `SMOKE_API_URL=https://<staging-api> npm run test:smoke -w @canavo/api`.

### 6.4 Rollback

- Web: redeploy the previous build (Vercel: Deployments → Promote to Production).
- API and worker: run the previous image/deploy for both together.
- Database migrations are forward-only. Roll the API back only if the old code works with the new columns (additive migrations do); otherwise restore the database to just before the deploy.

---

## 7. Email, SMS, payments, WhatsApp, storage, Redis and push

There are two levels of integration:

- **Platform level** (environment variables, section 4): staff login OTP, password links, platform alerts, and fallbacks.
- **Per store** (in the app, **Settings → Integrations**, owner only): each business connects its own Razorpay, email (SMTP), SMS (MSG91) and WhatsApp (Meta Cloud API or WATI). No server change or redeploy per store. Secrets are encrypted with `DATA_ENCRYPTION_KEY`, write-only (only "configured" and the last 4 characters are shown), excluded from data exports and invisible to platform staff. Each integration has a **Test connection** button.

### 7.1 Email

Choose one platform method:

- **SMTP:** set `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`.
- **Brevo or Resend over HTTPS:** `MAIL_API_PROVIDER=brevo` (or `resend`), `MAIL_API_KEY=...`, `SMTP_FROM=YourBrand <no-reply@yourdomain.com>` (verify the sender domain with the provider).
- **Gmail API:** `MAIL_API_PROVIDER=gmail`, plus `GMAIL_CLIENT_ID`, `GMAIL_CLIENT_SECRET`, `GMAIL_REFRESH_TOKEN` from a Google Cloud OAuth client with the `gmail.send` scope; `SMTP_FROM` should be the Gmail address.

A store's own SMTP server (Settings → Integrations → Email) sends its reports and notifications. In production it must be a public host on port 25, 465, 587 or 2525.

### 7.2 SMS (MSG91)

1. Register sender IDs and templates on the DLT portal, then add them in MSG91.
2. Platform: `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_ID` (OTP), `MSG91_ALERT_TEMPLATE_ID` (flow template with a `##message##` variable).
3. Per store (Settings → Integrations → SMS): Auth key, Sender ID (DLT), OTP template ID, Alert flow template ID. Used for customer OTP on the store's online ordering page and staff alerts.

### 7.3 Payments (Razorpay / UPI)

Per store, in Settings → Integrations → Razorpay:

1. Enter the Key ID and Key secret (Razorpay Dashboard → Account & Settings → API Keys).
2. In Razorpay → Webhooks, add the store's webhook URL shown on the page (`{PUBLIC_API_URL}/webhooks/razorpay/<store key>`), a secret (enter the same secret in CANAVO as "Webhook secret"), and the events `qr_code.credited`, `refund.processed`, `refund.failed`.
3. Press **Test connection**.

Without store keys: if `RAZORPAY_SHARED_ACCOUNT=true`, the platform account collects; otherwise the POS shows a plain UPI QR for the outlet's UPI VPA (Settings → Outlet & devices → Payments) and the cashier confirms receipt.

### 7.4 WhatsApp

Per store, Settings → Integrations → WhatsApp: choose **Meta Cloud API** (Phone number ID, Access token, Default template language) or **WATI** (API endpoint, API token). Template names, languages, variables, a preview and a test send per message type are under **Settings → WhatsApp templates**. Template text is written and approved in Meta WhatsApp Manager. Without a provider, every send falls back to a `wa.me` click-to-chat link.

### 7.5 Image storage (Cloudinary)

Create a Cloudinary account and set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (and optionally `CLOUDINARY_FOLDER`). Uploads accept JPEG, PNG and WebP up to 5 MB. Without Cloudinary, images are stored in `STORAGE_DIR/uploads` on the API's disk — fine for one server, but not for several instances, and not included in the platform backup.

### 7.6 Redis

Only needed for two or more API instances: set `REDIS_URL` (any Redis 6+). Background jobs never run twice regardless (pg-boss).

### 7.7 Push notifications

1. In `apps/mobile`, run `eas init` and set the printed project ID as `EAS_PROJECT_ID` (shell, CI or EAS environment variables).
2. Android (FCM v1): create a Firebase project with an Android app using your package name, then upload a service-account key with `eas credentials` → Android → Push Notifications (FCM V1).
3. iOS (APNs): `eas credentials` → iOS → Push Notifications.
4. Optional: `EXPO_ACCESS_TOKEN` on the API if your Expo project uses enhanced push security.

### 7.8 Maps

Delivery maps use plain Leaflet with OpenStreetMap tiles, and address search uses OpenStreetMap Nominatim. No API key is needed. For heavy traffic, consider a commercial tile provider (respect the OpenStreetMap tile usage policy); if you change the tile host, also update the Content-Security-Policy in `apps/web/next.config.mjs`.

---

## 8. Building the mobile apps with EAS

1. Install the EAS CLI and sign in: `npm install -g eas-cli` then `eas login`.
2. Build the shared package once from the repo root: `npm run build -w @canavo/shared`.
3. In `apps/mobile`:
   - `eas init` and set `EAS_PROJECT_ID` (section 7.7).
   - Set your bundle IDs and app name in `app.config.ts` (section 9).
   - Edit `eas.json`: set `EXPO_PUBLIC_API_URL` in the `preview` and `production` profiles to your API URL; replace the `REPLACE_WITH_…` values in `submit.production.ios`; put your Play service-account key at the path in `submit.production.android.serviceAccountKeyPath` (`./secrets/play-service-account.json`, never commit it).
4. Version numbers: bump `BUILD` in `app.config.ts` for every store upload (`appVersionSource` is `local`), and `VERSION` for user-visible releases.
5. Build:

```bash
eas build --platform android --profile production   # .aab
eas build --platform ios --profile production       # .ipa
eas build --platform android --profile preview      # installable .apk for testing
```

6. Submit:

```bash
eas submit --platform android --profile production --latest
eas submit --platform ios --profile production --latest
```

Let EAS manage signing and back up the Android keystore with `eas credentials`. Store listing, privacy and permission declarations (location in background during delivery runs, camera, Bluetooth) are described in `apps/mobile/STORE_RELEASE.md`.

---

## 9. Rebranding

### 9.1 Product name

Run the rebrand script from the repository root:

```bash
npm run rebrand -- "New Name"
```

Options: `--slug yourname` (lower-case letters and digits only; default: the name lower-cased without spaces), `--tagline "Your tagline"`, and `--dry-run` to preview without changing files.

What it changes, in every text file of the project:

- `CANAVO` → the name in upper case, `Canavo` → the name as typed, and `canavo` → the slug. This covers user-facing text, emails and receipts, the workspace package names (`@canavo/api` becomes `@yourname/api`), database and Docker names in the example configs, demo logins (`owner@canavo.local` becomes `owner@yourname.local`), the mobile app name, scheme and bundle IDs (`in.canavo.app` becomes `in.yourname.app`) and the service worker cache name.
- The tagline "Canteen Avatar Order" → your `--tagline`.
- File names that contain the brand.

Lockfiles are updated in place (only workspace names change there), so `npm ci` keeps working. After running it: review with `git diff`, run `npm install` and `npm run build`, and from then on use your new package names in the commands of this guide (for example `npm run create-admin -w @yourname/api`).

What it does not change: images (see 9.2), the names of databases that already exist, and your domains (see 9.5). Run it on a fresh copy, before your first production deployment.

### 9.2 Logo and icons

| Where | File |
|---|---|
| Web favicon / PWA icon | `apps/web/public/icon.svg` |
| Web app name, short name, theme colour | `apps/web/public/manifest.webmanifest` |
| Mobile icon, adaptive icon, splash, notification icon, favicon | `apps/mobile/assets/` (`icon.png`, `adaptive-icon.png`, `splash.png`, `notification-icon.png`, `favicon.png`) |
| Each business's own logo | In the app: Settings → Outlet & devices → Outlet profile → Logo (owners do this themselves) |

### 9.3 Colours

| Where | Setting |
|---|---|
| Default web accent colour | `DEFAULT_ACCENT` in `packages/shared/src/appearance.ts` (default `#C2410C`) |
| Mobile primary colour, splash and background | `PRIMARY` and `backgroundColor` in `apps/mobile/app.config.ts` |
| Per business | In the app: Account → Appearance → Business brand → Brand colour |

### 9.4 Mobile identifiers

In `apps/mobile/app.config.ts` change `name`, `slug`, `scheme`, `ios.bundleIdentifier` and `android.package` (default `in.canavo.app`) to your own reverse-domain ID, e.g. `com.yourdomain.pos`. Also update the permission explanation texts (`LOCATION_WHY`, `CAMERA_WHY`, etc.) if they mention the old name. Change identifiers **before** the first store upload — they cannot be changed afterwards.

### 9.5 Domain and email sender

- API: `PUBLIC_API_URL`, `WEB_APP_URL`, `CORS_ORIGINS`, `AUTH_COOKIE_DOMAIN`, `SMTP_FROM`, `CLOUDINARY_FOLDER`.
- Web: `NEXT_PUBLIC_API_URL`.
- Mobile: `EXPO_PUBLIC_API_URL` in `eas.json`.
- Service worker cache name: bump `VERSION` in `apps/web/public/sw.js` (e.g. `yourbrand-shell-v1`) so browsers drop the old cached shell.

---

## 10. Backups and restore

| Layer | How |
|---|---|
| Provider backups / point-in-time recovery (PITR) | Turn PITR on with your database provider (Neon, Render, RDS) before going live. Best recovery point (minutes). |
| Platform backup | The worker makes one automatic backup per day (Asia/Kolkata), keeping the newest `BACKUP_RETENTION`. The Super Admin can create one any time in **Admin → Backups**, and restore from the same screen. Backups cannot be downloaded from the app. |
| Off-site copy | Set `BACKUP_S3_*` (or `BACKUP_OFFSITE_DIR`) on API **and** worker. Each backup is copied right after it is written. Add a bucket lifecycle rule (e.g. delete after 90 days), versioning or object lock, and write-only keys. |
| Images | Cloudinary keeps them; otherwise snapshot the storage disk/volume. |
| Secrets | Keep `DATA_ENCRYPTION_KEY` and the JWT secrets in a password manager. They are not in the database. |
| Per-business export | Owners download their own data (JSON or CSV) in **Admin → Export data**. |

### 10.1 Restore

1. Stop the worker (no jobs during the restore).
2. **PITR:** restore to a new database at the chosen time in the provider console, point `DATABASE_URL` / `DATABASE_URL_UNPOOLED` on API and worker to it, and redeploy.
   **Platform backup:** Admin → Backups → pick a backup (local, or "Off-site only") → Restore.
3. Verify: `psql "$DATABASE_URL" -f apps/api/scripts/qa/post-deploy-verify.sql` (must list no problems), `/ready`, and a test bill.
4. Start the worker.

The platform restore refuses a backup made with a different set of migrations. If your app role is not the table owner, it needs `TRUNCATE` on all tables and `USAGE, SELECT, UPDATE` on all sequences.

### 10.2 Restore drill

Monthly and before go-live, against a **staging copy** (never production):

```bash
DATABASE_URL=<staging-url> npm run backup:drill -w @canavo/api
```

It backs up, restores into a scratch database, and compares row counts and paid totals.

### 10.3 pg_dump

A superuser `pg_dump`/`pg_restore` is exact. A `pg_dump` run as a non-superuser table owner fails because of `FORCE ROW LEVEL SECURITY`; on Neon/Render rely on PITR and the platform backup.

---

## 11. Upgrades and migrations

1. Back up first (provider snapshot or Admin → Backups → Create).
2. Pull or unzip the new version over your copy (keep your `.env` files and any branding changes; using Git makes merging easier).
3. `npm install` and `npm run build -w @canavo/shared`.
4. Locally, apply new migrations with `npm run db:migrate`.
5. In production, migrations run automatically when the API container starts (`prisma migrate deploy`). Without Docker: `npm run prisma:deploy -w @canavo/api` with `DATABASE_URL` and `DATABASE_URL_UNPOOLED` set.
6. Deploy API and worker together, then the web app, then run the checks in section 6.3.
7. Release new mobile builds only if the mobile app changed (bump `BUILD`).

To change the database schema yourself, edit `apps/api/prisma/schema.prisma` and run `npm run db:migrate` (it prompts for a migration name). Commit the generated folder in `apps/api/prisma/migrations`. New business-owned tables also need RLS policies, following the existing migrations.

New behaviour can be shipped behind per-business feature flags (`packages/shared/src/features.ts`), which the Super Admin switches on per business.

---

## 12. Running the tests

| Command | What it runs |
|---|---|
| `npm test` | Unit tests across shared, API and web (Turbo + Vitest) |
| `npm run typecheck` / `npm run lint` / `npm run build` | Type check, lint and build everything |
| `npm run test:integration -w @canavo/api` | Real-PostgreSQL integration suite (RLS, idempotency, outbox, jobs, auth…). Uses `IT_DATABASE_URL` or the local Docker database (`canavo_it`). Redis tests use `IT_REDIS_URL`. |
| `npm run test:api -w @canavo/api` | API-level integration tests |
| `npm run test:db -w @canavo/api` | Database tests |
| `SMOKE_API_URL=http://localhost:4000 npm run test:smoke -w @canavo/api` | Smoke suite against a running server (staging only, never production) |
| `npm run test:smoke-pack`, `npm run test:critical`, `npm run test:regression` | Regression packs |
| `npm run security:secrets`, `npm run security:sast` | Secret scan and static analysis |
| `cd apps/mobile && npm test` | Mobile unit tests (Jest) |
| `cd apps/mobile && npm run typecheck` | Mobile type check |

CI configuration: `.github/workflows/ci.yml`.

---

## 13. Security checklist for going live

- [ ] `NODE_ENV=production` on API and worker; the API starts without "Refusing to start" errors.
- [ ] Three different, random JWT/receipt secrets (≥ 32 characters).
- [ ] `DATA_ENCRYPTION_KEY` set and stored in a password manager.
- [ ] Database role is **not** superuser and has no `BYPASSRLS` (`SELECT rolsuper, rolbypassrls …` returns `f | f`).
- [ ] Database not reachable from the internet (private network or IP allow list), TLS for external connections.
- [ ] `CORS_ORIGINS` lists only your web domains.
- [ ] HTTPS everywhere; `PUBLIC_API_URL` and `WEB_APP_URL` use `https://`.
- [ ] `TRUST_PROXY` matches your proxy setup (not `true`/`*`).
- [ ] Web on `app.` and API on `api.` of your domain with `AUTH_COOKIE_DOMAIN` set (httpOnly cookie sessions).
- [ ] Email or SMS works: send yourself a password reset link.
- [ ] Demo seed never run on production; no `@canavo.local` users.
- [ ] First Super Admin created with a strong password; two-step login turned on (Account → Security).
- [ ] Optional: Super-admin IP whitelist (Admin → System settings). Test carefully — a wrong entry locks you out.
- [ ] Consider turning on "Require two-step login for owners and managers" per business (Platform → business → Feature switches).
- [ ] `METRICS_TOKEN` set if you expose `/metrics`; otherwise it stays closed.
- [ ] PITR on, off-site backups configured, restore drill done once.
- [ ] Cloudinary configured (or the uploads volume is backed up).
- [ ] `.env` files and store-signing keys are not committed or included in images.
- [ ] Server OS, Docker and Node kept up to date; only ports 80/443 open.

---

## 14. Troubleshooting FAQ

**The web app still calls the old API after I changed `NEXT_PUBLIC_API_URL`.**
The value is baked in at build time — rebuild and redeploy the web app. Then clear the PWA cache: the service worker caches the app shell and static files. In the browser open DevTools → Application → Service workers → **Unregister**, then Storage → **Clear site data**, and reload. Installed PWAs may need to be closed and reopened. When you deploy a change like this to many users, bump `VERSION` in `apps/web/public/sw.js` so every browser drops the old cache.

**The browser console shows "blocked by Content Security Policy" for API calls.**
The CSP allows only the API origin from `NEXT_PUBLIC_API_URL` at build time. Set it correctly and rebuild.

**"CORS error" / requests blocked in the browser.**
Add the exact web origin (scheme + host + port, no trailing slash) to `CORS_ORIGINS` on the API, e.g. `https://app.yourdomain.com`. Wildcards work per subdomain (`https://*.vercel.app`). Restart the API. Native mobile apps are not affected by CORS.

**Emails are not sent; the API logs a connection timeout to the SMTP host.**
Some hosts (e.g. Render's free plan, many cloud VMs) block outbound SMTP ports 25/465/587. Use `MAIL_API_PROVIDER=brevo|resend|gmail` with its key/token (HTTPS), or a host/plan that allows SMTP. In development, unsent emails are written to `apps/api/storage/outbox`.

**Migrations fail or hang on Neon / PgBouncer ("prepared statement already exists", advisory lock timeout).**
Migrations need a direct connection. Set `DATABASE_URL_UNPOOLED` (Prisma `directUrl`) to the non-pooled host (no `-pooler`), and keep the pooled URL in `DATABASE_URL`.

**"Refusing to start in production" in the logs.**
Read the listed problems (section 4.13) and fix each variable. Don't use `SKIP_PROD_CONFIG_CHECK=1` except in an emergency.

**One business can see another's data in testing / RLS tests fail.**
The API is connected as a superuser or a `BYPASSRLS` role. Use a normal owner role (section 6, A2).

**Live updates (kitchen display "Reconnecting…") don't work behind my proxy.**
The proxy must forward WebSocket upgrades on `/socket.io` (Caddy does by default; Nginx needs the `Upgrade`/`Connection` headers). With 2+ API instances, set `REDIS_URL`.

**The phone app can't reach the API in development.**
Use your computer's LAN IP (not `localhost`), the same Wi-Fi network, and allow port 4000 in the firewall. Restart Metro with `npx expo start -c` after editing `.env`.

**Bluetooth printing or camera scanning doesn't work in Expo Go.**
They are native modules: build a development client (`npx eas build --profile development --platform android`). Bluetooth printing is Android-only; iOS uses the system print dialog.

**GPS clock-in or "use my location" fails on the web.**
Browsers allow location only on HTTPS (or localhost). Use your HTTPS domain or the ngrok link from `./scripts/share.sh`.

**Uploaded images disappear after a redeploy.**
Without Cloudinary, images live on the API's disk. Mount a persistent volume at `/repo/apps/api/storage` (Docker) or configure Cloudinary.

**Password setup links point to localhost.**
Set `WEB_APP_URL` to your web app's public URL.

**`npm run db:seed` says it refuses to seed in production.**
Correct — the seed creates demo logins with a published password. Use `npm run create-admin -w @canavo/api` instead.

**Port 3000 or 5433 is already in use locally.**
Run the web app on another port (`npx next dev -p 3001` in `apps/web`, and add it to `CORS_ORIGINS`), or change the host port in `docker-compose.yml` and in `DATABASE_URL`/`DATABASE_URL_UNPOOLED`.
