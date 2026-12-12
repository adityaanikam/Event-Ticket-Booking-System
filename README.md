# Event Ticket Booking System

## Configuration

The backend reads these environment variables, or `backend/.env` (copy `backend/.env.example`).

| Variable | Default | Purpose |
|----------|---------|---------|
| `DATABASE_URL` | `postgresql+psycopg://tickets:tickets@localhost:5432/tickets` | Database for the running app and Alembic. |
| `TEST_DATABASE_URL` | `postgresql+psycopg://tickets:tickets@localhost:5433/tickets_test` | Database for pytest; its name must end in `_test`. |
| `JWT_SECRET` | none (required) | Secret that signs access tokens; the app refuses to start without it. |
| `ACCESS_TOKEN_MINUTES` | `60` | Access token lifetime (D-05). |
| `BCRYPT_ROUNDS` | `12` | bcrypt cost factor (4 to 31). |
| `FRONTEND_ORIGIN` | `http://localhost:5173` | The only browser origin allowed by CORS (D-48). One exact origin, never `*`. |
