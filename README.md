# Event Ticket Booking System

Users register, search upcoming events, book tickets and cancel their bookings. Admins create,
edit and delete events and add seats. Built test-first as a TDD exercise.

- **Backend:** Python, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, pytest.
- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Vitest, React Testing Library.
- **Specification:** [requirements](docs/requirements.md) and [decisions](docs/decisions.md).

## Screenshots

Each page at 375px, 768px and 1280px, with demo data. On narrow screens the admin table
scrolls sideways inside its own box.

### Events

| 375px | 768px | 1280px |
|---|---|---|
| ![Events at 375px](screenshots/events-375.png) | ![Events at 768px](screenshots/events-768.png) | ![Events at 1280px](screenshots/events-1280.png) |

### Booking tickets

| 375px | 768px | 1280px |
|---|---|---|
| ![Booking tickets at 375px](screenshots/booking-375.png) | ![Booking tickets at 768px](screenshots/booking-768.png) | ![Booking tickets at 1280px](screenshots/booking-1280.png) |

### My bookings

| 375px | 768px | 1280px |
|---|---|---|
| ![My bookings at 375px](screenshots/bookings-375.png) | ![My bookings at 768px](screenshots/bookings-768.png) | ![My bookings at 1280px](screenshots/bookings-1280.png) |

### Admin

| 375px | 768px | 1280px |
|---|---|---|
| ![Admin at 375px](screenshots/admin-375.png) | ![Admin at 768px](screenshots/admin-768.png) | ![Admin at 1280px](screenshots/admin-1280.png) |

### Log in

| 375px | 768px | 1280px |
|---|---|---|
| ![Log in at 375px](screenshots/login-375.png) | ![Log in at 768px](screenshots/login-768.png) | ![Log in at 1280px](screenshots/login-1280.png) |

### Register

| 375px | 768px | 1280px |
|---|---|---|
| ![Register at 375px](screenshots/register-375.png) | ![Register at 768px](screenshots/register-768.png) | ![Register at 1280px](screenshots/register-1280.png) |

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

Results and coverage from the last full run are in the [test report](docs/test-report.md).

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

## My AI Usage

### Tools

- **Planning:** ChatGPT, Gemini, Grok, DeepSeek and Claude (claude.ai), to compare strategies and
  write a playbook.
- **Building:** Claude Code, for the RED, GREEN and refactor steps of the backend and frontend.
- **Finishing:** Claude Code also reviewed the project, drafted documentation including this
  section, wrote the test report, took the screenshots and redacted the session transcripts.

### How I worked with it

- [CLAUDE.md](CLAUDE.md) sets the rules: one behaviour per cycle, stop after RED, never edit a test
  to make code pass, never commit. The `/red`, `/green`, `/refactor` and `/review` commands in
  `.claude/commands/` repeat them at each step.
- Claude wrote tests and code. I checked that each RED failed for a business reason, read the
  change and made the commits.
- Choices the brief did not cover are recorded in [decisions](docs/decisions.md) before they
  were built.

### Where it went wrong

The full list, with what I did about each, is in [AI notes](docs/ai-notes.md). For example:

- It added an admin check to delete before any test asked for it; I asked for a regression test.
- Create and update responses echoed the request instead of the stored event. The tests passed, and
  a later requirement-coverage review found it.
- It used a CI action tag that does not exist.
- A mutation check showed a behaviour on the login page that no test required.

### Where the history falls short

- Most AI-assisted commits lack the `Co-authored-by` trailer. Claude Code was used throughout, so
  read the history as AI-assisted whether or not a commit says so. I did not rewrite pushed history
  to add the trailers.
- A few commits hold a test together with its fix, or have a subject that does not match the diff.
  [AI notes](docs/ai-notes.md) lists the ones I found.
- Before pushing the last backend fixes, I reordered commits so that the tests for BKG-16, BKG-22
  and BKG-23 come before their fixes, using a script Claude wrote.

Session transcripts are indexed in [prompts/SESSIONS.md](prompts/SESSIONS.md).
