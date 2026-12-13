# Event Ticket Booking System

Users register, search upcoming events, book tickets and cancel their bookings. Admins create,
edit and delete events and add seats. Built test-first as a TDD exercise.

- **Backend:** Python, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, pytest.
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Vitest, React Testing Library.
- **Specification:** [requirements](docs/requirements.md) and [decisions](docs/decisions.md).

## Getting started

You need Docker, [uv](https://docs.astral.sh/uv/), Python 3.12 or newer and a current Node.js LTS.

Start the two PostgreSQL databases (development and test) from the project root:

```sh
docker compose up -d
```

### Backend

Copy `backend/.env.example` to `backend/.env` and set `JWT_SECRET`. It must be at least 32 bytes;
this prints a suitable one (run it in `backend/`):

```sh
uv run python -c "import secrets; print(secrets.token_urlsafe(48))"
```

Then, in `backend/`:

```sh
uv sync
uv run alembic upgrade head
uv run uvicorn app.main:create_app --factory --reload
```

The API is at `http://localhost:8000`, with interactive documentation at `/docs`.

### Admin account

Registration only creates normal users. To create an admin, or promote an existing user, set
`ADMIN_EMAIL` and `ADMIN_PASSWORD` and run the seed command in `backend/`.

PowerShell:

```powershell
$env:ADMIN_EMAIL = "admin@example.com"
$env:ADMIN_PASSWORD = "<choose a password>"
uv run python -m app.cli seed-admin
```

bash:

```sh
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='<choose a password>' uv run python -m app.cli seed-admin
```

### Frontend

In `frontend/`:

```sh
npm ci
npm run dev
```

The app is at `http://localhost:5173`. To use another API address, copy `frontend/.env.example`
to `frontend/.env` and set `VITE_API_URL`.

## Tests

The backend tests need the test database from `docker compose up -d`.

```sh
cd backend && uv run ruff check . && uv run pytest -q
```

```sh
cd frontend && npm run lint && npm run typecheck && npm test -- --run
```

## Configuration

The backend reads these environment variables, or `backend/.env` (copy `backend/.env.example`).

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | `postgresql+psycopg://tickets:tickets@localhost:5432/tickets` | Database for the running app and Alembic. |
| `TEST_DATABASE_URL` | `postgresql+psycopg://tickets:tickets@localhost:5433/tickets_test` | Database for pytest; its name must end in `_test`. |
| `JWT_SECRET` | none (required) | Secret that signs access tokens, at least 32 bytes; the app refuses to start without it (D-64). |
| `ACCESS_TOKEN_MINUTES` | `60` | Access token lifetime (D-05). |
| `BCRYPT_ROUNDS` | `12` | bcrypt cost factor (4 to 31). |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | The only browser origin allowed by CORS (D-48). One exact origin, never `*`. |

## Known limitations

These are deliberate scope choices; the decision behind each is in [decisions](docs/decisions.md).

- **No pagination.** The event list, search and "My bookings" return every matching row (D-13).
  That suits a small dataset; a large one would need `limit` and `offset`.
- **No login rate limit**, so password guessing is not slowed down beyond bcrypt's cost (D-37).
- **Registration reveals whether an email is taken** (`EMAIL_TAKEN`), although login does not
  (D-65).
- **Logout only clears the browser.** A copied token stays valid until it expires (D-43), and
  there are no refresh tokens (D-05).
- **The token is kept in `sessionStorage`**, which scripts on the page can read (D-55).
- **Past events are hidden from everyone**, admins included (D-12).
- **There is no `GET /api/events/{id}`** yet, although D-42 chose to add it; the edit form is
  filled from the event list.
