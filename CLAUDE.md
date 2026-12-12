# Working agreement for Claude Code

Project: Event Ticket Booking System (TDD kata).
Backend: Python, FastAPI, SQLAlchemy 2, Alembic, PostgreSQL, pytest.
Frontend: React, TypeScript, Vite, Tailwind CSS, Vitest, React Testing Library.
Requirements and decisions: docs/requirements.md and docs/decisions.md. Read them before any task.

## How we work (strict TDD)
- Never write production code unless a failing test requires it.
- One behaviour per cycle. Do not build anything the current test does not demand.
- RED: write the smallest test for one behaviour, run it, show me the failing output, then STOP.
  It must fail on a business assertion (e.g. "expected 409 EVENT_ALREADY_STARTED, got 201"),
  not on an ImportError, a missing fixture or a database error. If the only way to get there is a stub
  (an empty function or route), add the minimal stub so the failure is a business failure, and tell me you did.
- GREEN: write the simplest code that passes. Run the WHOLE suite. Show the result. STOP.
- REFACTOR: only when everything is green. No change in behaviour. Run the suite again afterwards.
- Never edit or delete an existing test to make code pass. If you think a test is wrong, say why and stop.
- Never run `git commit` or `git push`. I review and commit every step myself.
- Ask before adding a dependency, changing the architecture or touching files outside the task.
- If a requirement is unclear, check docs/decisions.md. If it is not covered there, ask me. Do not guess.

## Backend architecture
- `app/domain/`: pure Python. No FastAPI or SQLAlchemy imports. Business rules live here.
- `app/services/`: use cases. They coordinate domain rules, repositories and transactions.
- `app/repositories/`: database access with SQLAlchemy.
- `app/api/`: routers, Pydantic schemas, auth dependencies, mapping errors to HTTP. No business rules.
- Money: `Decimal` / `NUMERIC(10,2)`. Never use floats.
- Timestamps: timezone-aware UTC. The API accepts ISO 8601 with an offset and rejects naive datetimes.
- Integers from the client (tickets, seats) use Pydantic `StrictInt`: `true`, `false`, `1.5` and `"2"` are rejected.

## Time
- Services get an injected `Clock`. Each operation reads `now = clock.now()` ONCE and passes that value
  to the domain rules and into every query that needs it.
- Never call `datetime.now()` in domain code or services, and never use the database's `now()` /
  `CURRENT_TIMESTAMP` for business rules. Only the injected clock decides what "now" is.

## Seats and concurrency (see docs/decisions.md)
- Booking: one transaction. A single atomic conditional update
  `UPDATE events SET seats_available = seats_available - :n
   WHERE id = :id AND seats_available >= :n AND starts_at > :now RETURNING ...`
  and then the booking insert. If no row comes back, work out which rule failed and raise that error.
- Cancelling: one transaction. `UPDATE bookings SET status='cancelled', cancelled_at=:now
  WHERE id=:id AND user_id=:uid AND status='confirmed' RETURNING ...`, check the event has not started,
  then give the seats back. If any step fails, the whole transaction rolls back.
- `seats_available` only changes through booking, cancelling and `add-seats`. PUT /events cannot change it.

## Errors
Every error response has the shape `{"error": {"code": "SOME_CODE", "message": "Human readable"}}`.
The codes and status codes are listed in docs/decisions.md. Do not invent new ones without asking.
Error messages and logs never include password hashes, tokens or stack traces.

## Tests
- `backend/tests/unit/`: domain rules only, no database, fast.
- `backend/tests/integration/`: HTTP plus a real PostgreSQL test database. The default `db` fixture runs each
  test in a transaction that is rolled back.
- `backend/tests/concurrency/`: uses the `committed_db` fixture. The setup data is really committed, each worker
  thread opens its own connection and session, and the tables are truncated afterwards. Never use the rollback
  fixture for multi-connection tests.
- Test names describe behaviour and start with the requirement ID, e.g.
  `test_BKG_02_more_tickets_than_available_is_rejected_and_seats_are_unchanged`.
- Every rejection test also checks that the state did not change (seats, booking status, row counts).
- Backend: `cd backend && ruff check . && pytest -q`
- Frontend: `cd frontend && npm run lint && npm run typecheck && npm test -- --run`

## Frontend
- Put rules (can this event be booked? can this booking be cancelled?) in pure functions in `src/domain/`, with unit tests.
- Components stay thin. Talk to the API only through `src/api/`.
- Disabling a button is only for UX. The backend enforces every rule.
- Every page has loading, empty and error states. Layout works from 375px wide.
- Submit buttons are disabled while a request is in flight, so a double click sends one request.

## Style
- Prefer clear names to comments. A comment explains *why*, not *what*.
- Small functions. No dead code, no leftover print / console.log.
