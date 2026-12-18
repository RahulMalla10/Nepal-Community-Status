# Nepal Community Status

When a road is blocked or the water stops running, it helps to know whether
anyone else has reported it. Nepal Community Status gives people a simple way
to share local infrastructure issues, see them on a map, and follow them as
they are reviewed.

Reports can include a location pin and photos or videos. Each report is labelled
as a **Community report**, **Verified**, or **Resolved**. Administrators review
reports and update their status; pending reports remain visible with their
community-report label.

This is a community information project, not an emergency-response service or
an official government platform.

## Features

- Register and sign in with email verification; securely hashed passwords and
  JWT-based sessions
- Report local infrastructure incidents with GPS/map locations, Nepal
  district/municipality/ward selection, and photo or video attachments
- Explore reports on an interactive map, search by district or ward, and view
  report details
- See community reports alongside verified and resolved incidents
- Admin dashboard for reviewing reports, changing status, and viewing audit
  history; verified accounts can be promoted to admin
- Two-report daily limit per reporter
- Separate Expo iOS and Android application in development under
  [`mobile/`](./mobile/)
- Docker Compose development setup and an Nginx production-like preview

## Mobile app

The native app is developed and released independently from the existing
website. See the [mobile setup, current implementation, and API discovery
notes](./mobile/README.md).

## Run locally with Docker Compose

This is the quickest way to run the frontend, API, and PostgreSQL together.
You’ll need Git and Docker Desktop (or another Docker Engine with Compose).

### 1. Get the project

```bash
git clone https://github.com/RahulMalla10/Nepal-Community-Status.git
cd Nepal-Community-Status
```

### 2. Create local configuration

From the project root, copy the example files.

**macOS / Linux**

```sh
cp .env.compose.example .env.compose
cp .env.example backend/.env
```

**Windows PowerShell**

```powershell
Copy-Item .env.compose.example .env.compose
Copy-Item .env.example backend/.env
```

Open `.env.compose` and replace the example PostgreSQL password and JWT secret
with fresh random values. You can generate them with:

```sh
openssl rand -hex 32
```

Use a different generated value for each secret. Keep `backend/.env` for
backend settings and SMTP credentials. To enable account verification emails,
set your SMTP host, port, username/password (if required), and sender address
there. Add the email you plan to use for the first admin as
`INITIAL_ADMIN_EMAIL=you@example.com`.

On Windows PowerShell, generate a URL-safe hex secret with:

```powershell
$bytes = New-Object byte[] 32
$rng = [Security.Cryptography.RandomNumberGenerator]::Create()
$rng.GetBytes($bytes)
[BitConverter]::ToString($bytes).Replace('-', '').ToLower()
$rng.Dispose()
```

The `.env` files contain local configuration and are ignored by Git. Never
commit them or share their contents.

### 3. Start the app (macOS, Linux, or Windows)

Install and start Docker Desktop (or Docker Engine with Compose), then run this
from the project root in Terminal, a Linux shell, or PowerShell:

```bash
docker compose --env-file .env.compose -f compose.yaml -f compose.dev.yaml up --build
```

This starts the PostgreSQL database, backend API, and frontend. The backend
runs migrations automatically. When ready:

- Frontend: <http://127.0.0.1:5173>
- API health: <http://127.0.0.1:8000/api/v1/health>
- API readiness (including database): <http://127.0.0.1:8000/api/v1/ready>
- API docs: <http://127.0.0.1:8000/docs>

View service status or follow backend, frontend, and database logs in another
terminal:

```bash
docker compose --env-file .env.compose -f compose.yaml -f compose.dev.yaml ps
docker compose --env-file .env.compose -f compose.yaml -f compose.dev.yaml logs -f postgres backend frontend
```

Stop the foreground stack with `Ctrl+C`, or stop a background stack with:

```bash
docker compose --env-file .env.compose -f compose.yaml -f compose.dev.yaml down
```

Stopping the stack preserves the database and uploaded media. Avoid
`docker compose down -v` unless you intend to permanently delete those volumes.

## Create the first admin account

1. Make sure `INITIAL_ADMIN_EMAIL` in `backend/.env` is the address you intend
   to use, and that SMTP is configured.
2. Register that address in the app and complete email verification.
3. From the project root, promote the verified account:

   ```bash
   docker compose --env-file .env.compose \
     -f compose.yaml -f compose.dev.yaml exec backend \
     python scripts/bootstrap_admin.py
   ```

4. Sign in with that same account. Admin access is shown after the account has
   been promoted.

The bootstrap command promotes an existing verified account; it does not
create one or set its password.

## Run checks

With the development Compose stack running, these commands run from the project
root:

```bash
docker compose --env-file .env.compose \
  -f compose.yaml -f compose.dev.yaml exec backend ruff check app migrations tests scripts
docker compose --env-file .env.compose \
  -f compose.yaml -f compose.dev.yaml exec backend pytest -q
docker compose --env-file .env.compose \
  -f compose.yaml -f compose.dev.yaml exec frontend npm run format:check
docker compose --env-file .env.compose \
  -f compose.yaml -f compose.dev.yaml exec frontend npm run lint
docker compose --env-file .env.compose \
  -f compose.yaml -f compose.dev.yaml exec frontend npm run build
```

## Production-like local preview

The preview serves the built frontend through Nginx at <http://127.0.0.1:8080>.
Stop the development stack first, then run from the project root:

```bash
docker compose --env-file .env.compose \
  -f compose.yaml -f compose.dev.yaml down
docker compose --env-file .env.compose \
  -f compose.yaml up --build
```

Check that it is responding:

```bash
curl --fail http://127.0.0.1:8080/health
curl --fail http://127.0.0.1:8080/api/v1/ready
```

## Tech stack

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, MapLibre GL,
  React Router, TanStack Query, React Hook Form, and Zod
- **Mobile:** Expo, React Native, TypeScript, and Expo Router
- **Backend:** Python 3.14, FastAPI, SQLAlchemy, Pydantic Settings, PyJWT,
  Argon2, and SlowAPI
- **Database:** PostgreSQL 17, psycopg, and Alembic migrations
- **Infrastructure:** Docker, Docker Compose, Nginx, and GitHub Actions
- **Checks:** pytest and Ruff for the backend; TypeScript, ESLint, and Prettier
  for the frontend; Trivy scans container images

## Data and account safety

The Compose stack keeps database records and uploaded media in persistent
volumes. The reset script is destructive: it removes application records,
accounts, and (unless `--keep-media` is specified) uploaded media. Back up
important data before resetting.

SMTP credentials, database passwords, and JWT secrets belong only in ignored
local environment files. The committed `.env.example` files contain placeholders
for setup and are not production credentials.
