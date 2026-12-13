# Decisions

Each entry is a gap or ambiguity in the brief, written as a question with two options and the trade-off.
Decisions below incorporate the chosen project rules (2026-12-12) so tests and implementation have a single source of truth.
Requirements that depend on a decision are marked `(D-xx)` in [requirements.md](requirements.md).

Where `CLAUDE.md` already assumes an answer, the entry says so, so the two files can be kept consistent.

---

## Authentication and users

### D-01 What does a user log in with?
- **A. Email + password.** Familiar; email is unique by nature.
- **B. Username + password (email optional).** Simpler validation, but needs its own uniqueness rule and gives no contact field.
- **Trade-off:** A needs email validation and case handling (D-08); B adds a field the brief never mentions.
- **Decision:** A (2026-12-12)

### D-02 What is the password policy?
- **A. Minimum length only (at least 8 characters, hashed with bcrypt).** Easy to test, matches current NIST guidance.
- **B. Length plus character classes (upper, digit, symbol).** Looks stricter to a reviewer.
- **Trade-off:** A is less code and fewer tests; B is more tests and more user friction for little real security gain.
- **Decision:** A — at least 8 characters, hashed with bcrypt (2026-12-12)

### D-50 Is there a maximum password length?
bcrypt only uses the first 72 bytes, and the bcrypt library raises an error above that (backend review, item 5).
- **A. At most 72 bytes (UTF-8): register returns `422 VALIDATION_ERROR`; login returns `401 INVALID_CREDENTIALS`.**
- **B. No limit; pre-hash long passwords before bcrypt.**
- **Trade-off:** A is simple and never silently ignores characters; B allows any length but adds a custom hashing scheme.
- **Decision:** A — at most 72 bytes; register `422`, login `401 INVALID_CREDENTIALS` (2026-12-12)

### D-03 How does someone become an admin?
- **A. Seeded: only through a seed command / CLI / env vars.** Registration always creates normal users and ignores any role field.
- **B. Register with an admin flag protected by a secret (e.g. `ADMIN_INVITE_CODE`).**
- **Trade-off:** A is simplest and safest but needs setup docs; B lets a reviewer create an admin from the UI but adds a secret-handling path and tests.
- **Decision:** A — seed command only; registration ignores any role field (2026-12-12)

### D-04 How is the role modelled and exposed?
- **A. `is_admin` boolean on the user; role claim in the JWT.** Frontend reads it from the token.
- **B. `role` enum (`user`, `admin`); frontend fetches it from a `GET /api/auth/me` endpoint (not in the brief).**
- **Trade-off:** A needs no extra endpoint but the UI trusts a claim until the token expires; B is extensible and always fresh, but adds an endpoint the brief does not list.
- **Decision:** A (2026-12-12)

### D-05 Token lifetime and refresh
- **A. Single access token, fixed lifetime (e.g. 60 min), no refresh.** User logs in again when it expires.
- **B. Short access token + refresh token endpoint.**
- **Trade-off:** A is small and fits the listed endpoints; B is better UX and closer to production but adds an endpoint, storage and many tests.
- **Decision:** A (2026-12-12)

### D-06 Where does the frontend keep the token?
- **A. `localStorage`, sent as `Authorization: Bearer`.** Simple; matches "token-based" in the brief.
- **B. httpOnly cookie set by the backend.** Not readable by JS (safer against XSS) but needs CSRF protection and CORS credentials.
- **Trade-off:** A is simpler and easy to test; B is safer but changes the backend auth contract and deployment.
- **Decision:** A (2026-12-12). **Superseded by D-55** (`sessionStorage`).

### D-07 What does register return?
- **A. `201` with the user and a token (auto-login).**
- **B. `201` with the user only; the UI sends the user to the login page.**
- **Trade-off:** A is one less step for the user; B keeps register and login separate and simpler to test.
- **Decision:** B (2026-12-12)

### D-08 Is email case-sensitive?
- **A. Normalise to lower case (trimmed) before storing and comparing.**
- **B. Store as typed; compare exactly.**
- **Trade-off:** A prevents `Bob@x.com` and `bob@x.com` being two accounts; B is simpler but allows near-duplicates and confusing login failures.
- **Decision:** A (2026-12-12)

### D-37 Any protection against login brute force?
- **A. Out of scope; documented as a known limitation.**
- **B. Simple rate limit per IP/email on login.**
- **Trade-off:** A keeps scope tight; B adds a dependency or in-memory state that is hard to test and to run with multiple workers.
- **Decision:** A (2026-12-12)

### D-43 Does logout do anything on the server?
- **A. No. Logout only deletes the token on the client.**
- **B. Server-side denylist of revoked tokens.**
- **Trade-off:** A is stateless and simple but a stolen token stays valid until expiry; B needs storage and a check on every request.
- **Decision:** A (2026-12-12)

## Events: reading

### D-09 Are the event list and search really protected?
The brief puts `GET /api/events` and `/search` under "Events (Protected)".
- **A. Yes: any logged-in user with a valid token; anonymous gets `401`.** Literal reading of the brief.
- **B. Public reads; only writes are protected.** Visitors can browse before signing up.
- **Trade-off:** A follows the brief "Events (Protected)" directly; B is a nicer product but deviates from the brief.
- **Decision:** A — yes, a valid token is required (2026-12-12)

### D-10 What counts as "upcoming"? (Events have a start time but no end time.)
- **A. `starts_at > now` (UTC, from injected clock); already started is `now >= starts_at`.** An event disappears from the list once started. Same rule as "cannot be booked".
- **B. Also show events in progress (needs an end time or a fixed duration).**
- **Trade-off:** A is one consistent rule everywhere; B needs a new field the brief does not list.
- **Decision:** A — `starts_at > now` (UTC from injected clock); `now >= starts_at` is already started (2026-12-12)

### D-11 Are sold-out upcoming events in the list?
- **A. Yes, with `seats_available = 0`.** The UI shows them with a disabled "Sold out" button (which the brief describes).
- **B. No, hide them.**
- **Trade-off:** A matches the brief's "button disabled if sold out" (which implies they are visible); B gives a cleaner list but makes that UI rule untestable.
- **Decision:** A (2026-12-12)

### D-12 Can admins see past events?
- **A. No. Admins see the same upcoming list as users.** Past events are not manageable through the UI.
- **B. Admin-only query parameter (e.g. `?include_past=true`) or admin list.**
- **Trade-off:** A is less code; B lets admins manage or delete old events but adds an endpoint variant.
- **Decision:** A (2026-12-12)

### D-13 Pagination for list and search?
- **A. None. Return all matching events.** Fine for a kata-sized dataset.
- **B. `limit`/`offset` with a default and maximum page size.**
- **Trade-off:** A is simpler; B scales and looks production-ready but adds tests, response envelope and UI controls.
- **Decision:** A (2026-12-12)

### D-14 How do `name` and `venue` filters match?
- **A. Case-insensitive "contains" (`ILIKE %text%`).**
- **B. Exact match (case-insensitive).**
- **Trade-off:** A is what a user expects from a search box but needs wildcard escaping (EVT-41); B is trivial but rarely useful.
- **Decision:** A (2026-12-12)

### D-15 Does search include past events?
- **A. No, search only within upcoming events (`starts_at > now`).** Consistent with the list.
- **B. Yes, search everything; the date range filter decides.**
- **Trade-off:** A keeps one definition of "visible event"; B lets users find history but shows unbookable events.
- **Decision:** A (2026-12-12)

### D-16 What are the date range parameters and are bounds inclusive?
- **A. Dates (`date_from` / `date_to`), both inclusive: `[from 00:00 UTC, to+1 day 00:00 UTC)`; inverted ranges (`min > max` or `from > to`) return `422`.**
- **B. Full ISO 8601 date-times with offset (`from`, `to`), `from` inclusive, `to` exclusive.**
- **Trade-off:** A gives clear boundaries and rejects bad input instead of ignoring it; B is precise per-timestamp but harder to build in the UI.
- **Decision:** A — `[from 00:00 UTC, to+1 day 00:00 UTC)` inclusive; inverted ranges -> `422` (2026-12-12)

### D-42 Is there a `GET /api/events/:id` endpoint?
The brief does not list one, but the edit form and booking dialog need one event's data.
- **A. Add it (protected like the list).**
- **B. Don't add it; the UI takes the event from the list it already has.**
- **Trade-off:** A gives fresh data and clean routes (`/admin/events/:id/edit`) but adds an endpoint outside the brief; B sticks to the brief but data may be stale and deep links don't work.
- **Decision:** A (2026-12-12)

## Events: writing

### D-17 Is category a fixed list?
- **A. Fixed enum only: `concert`, `conference`, `sports`, `theatre`.**
- **B. Free string, trimmed and lowercased, 1–50 characters; UI suggests `concert`, `conference`, `sports`, `theatre`.**
- **Trade-off:** B respects "e.g." in the brief as suggestive rather than exhaustive and normalizes case/whitespace; A is stricter but narrower than the brief wording.
- **Decision:** B — trimmed, lowercased free string (1–50 chars); UI suggests `concert`, `conference`, `sports`, `theatre` (2026-12-12)

### D-18 What format and comparison does the event code use?
- **A. Trimmed and upper-cased, with a unique constraint in the DB.**
- **B. Any non-empty string; uniqueness exact.**
- **Trade-off:** A treats `"rock-01"` and `"ROCK-01"` as the same code and enforces uniqueness in PostgreSQL; B is simpler but allows case duplicates.
- **Decision:** A — trimmed and upper-cased with a unique constraint in the DB (2026-12-12)

### D-54 Are event name and venue trimmed, and what are the text length limits?
- **A. Name and venue are stored trimmed, like code (D-18) and category (D-17). Limits apply after trimming: code 20, name 200, venue 200, category 50 characters; blank or longer returns `422 VALIDATION_ERROR`.**
- **B. Store name and venue exactly as sent; limits on the raw value.**
- **Trade-off:** A treats surrounding spaces as noise and matches the other text fields; B keeps the input byte for byte but lets padding push a valid name over the limit.
- **Decision:** A — trimmed; code 20, name 200, venue 200, category 50 after trimming (2026-12-12)

### D-19 Can an event be created (or moved) to a start time in the past?
- **A. No: `422 EVENT_IN_PAST` when `starts_at <= now` (UTC from injected clock).**
- **B. Yes (e.g. to record historical events).**
- **Trade-off:** A prevents unbookable/non-listed events on creation and avoids moving events into the past; B is simpler for historical fixtures.
- **Decision:** A (2026-12-12)

### D-20 Can an event be created with 0 seats?
- **A. Yes (`StrictInt`, `>= 0`); admin adds seats later.**
- **B. No (`StrictInt`, `>= 1`).**
- **Trade-off:** A supports creating an event first and adding seats later; B avoids 0-seat initial events.
- **Decision:** A (2026-12-12)

### D-51 Is there an upper limit on seats when creating an event?
- **A. Yes: `seats_available` at most 100,000 (`422 VALIDATION_ERROR` above). Add-seats stays at most 10,000 per request (D-27).**
- **B. Only the database integer limit.**
- **Trade-off:** A turns absurd values into a clear `422` instead of a database error; B is simpler.
- **Decision:** A — at most 100,000 on create; add-seats at most 10,000 per request (2026-12-12)

### D-21 Can the ticket price be 0?
- **A. Yes (free events allowed, `>= 0.00` in `NUMERIC(10,2)`).**
- **B. No, price must be > 0.**
- **Trade-off:** A supports free events; B is slightly simpler.
- **Decision:** A (2026-12-12)

### D-22 Is `PUT /api/events/:id` a full replacement or a partial update?
- **A. Full replacement: all editable fields required.** True PUT semantics.
- **B. Partial: only sent fields change.** PATCH-like behaviour on a PUT route.
- **Trade-off:** A is REST-correct and simple to validate; B is easier for clients but blurs PUT vs PATCH.
- **Decision:** A (2026-12-12)

### D-23 What happens to fields that may not be set through a request (e.g. `seats_available` in PUT, `id`, unknown fields)?
`CLAUDE.md` says PUT cannot change `seats_available`; `seats_available` changes only via booking, cancelling, and add-seats.
- **A. Reject with `422 VALIDATION_ERROR` (Pydantic `extra="forbid"` / explicit rejection of `seats_available` in PUT).**
- **B. Ignore silently.**
- **Trade-off:** A prevents silent mistakes where an admin thinks `PUT` updated `seats_available`; B is more permissive on unknown fields.
- **Decision:** A — `seats_available` cannot be changed via `PUT` (only booking, cancelling, and add-seats); reject disallowed fields with `422` (2026-12-12)

### D-52 Which request bodies reject unknown fields?
D-23 rejects disallowed fields; AUTH-08 says a role field on register is ignored (backend review, item 7).
- **A. Register keeps ignoring unknown fields (AUTH-08); every other request body rejects them with `422 VALIDATION_ERROR`.**
- **B. Every request body, register included, rejects unknown fields.**
- **Trade-off:** A keeps AUTH-08 as written; B is uniform but changes the register contract.
- **Decision:** A — register ignores unknown fields; all other bodies reject them with `422` (2026-12-12)

### D-24 Can an event be updated after it has started?
- **A. No: `409 EVENT_ALREADY_STARTED`.**
- **B. Yes (e.g. fix a typo in the venue).**
- **Trade-off:** A freezes started events; B allows post-start edits.
- **Decision:** A (2026-12-12)

### D-25 Can start time or price change when the event has bookings?
- **A. Allowed, but `starts_at` can only move to a future time (`> now`); bookings retain their snapshotted `unit_price` and `total_price`.**
- **B. Disallow changing `starts_at` once bookings exist.**
- **Trade-off:** A lets admins fix typos/reschedule into the future without letting someone move an event into the past to block cancellations, while preserving historical booking totals; B restricts rescheduling.
- **Decision:** A — allowed, only to a future time; booking prices snapshotted at booking time (2026-12-12)

### D-26 What happens when an admin deletes an event that has bookings?
- **A. Block with `409 EVENT_HAS_BOOKINGS` if any booking exists (confirmed or cancelled), enforced with FK `ON DELETE RESTRICT`.**
- **B. Soft delete / cascade bookings.**
- **Trade-off:** A keeps booking history intact and enforces referential integrity in the DB; B prevents deletion blocks at the cost of extra lifecycle complexity.
- **Decision:** A — `409 EVENT_HAS_BOOKINGS` if any booking exists (confirmed or cancelled); FK `ON DELETE RESTRICT` (2026-12-12)

### D-27 Add seats: allowed on started events? Upper limit?
- **A. Reject on started events (`409 EVENT_ALREADY_STARTED`); `StrictInt` >= 1 with a reasonable upper bound (e.g. 10 000 -> `422`).**
- **B. Always allowed; only DB integer limit.**
- **Trade-off:** A prevents accidental huge seat additions and keeps started events frozen; B is simpler.
- **Decision:** A (2026-12-12)

### D-49 What does delete return?
- **A. `204 No Content`.**
- **B. `200` with the deleted event.**
- **Trade-off:** A follows standard REST deletion; B returns payload details.
- **Decision:** A (2026-12-12)

## Bookings and cancellation

### D-28 Can admins book tickets?
- **A. Yes, an admin is also a user.**
- **B. No, admins only manage events (`403`).**
- **Trade-off:** A is one consistent rule for authenticated users; B adds role separation on booking.
- **Decision:** A (2026-12-12)

### D-29 Is there a maximum number of tickets per booking?
- **A. No cap beyond seats available (`StrictInt` >= 1).**
- **B. Cap per booking (e.g. 10), `422`.**
- **Trade-off:** A follows the brief directly; B adds a policy cap.
- **Decision:** A (2026-12-12)

### D-30 Can the same user book the same event more than once?
- **A. Yes, each booking is a separate record.**
- **B. No, one confirmed booking per user per event (`409`).**
- **Trade-off:** A supports multiple bookings by the same user; B restricts repeat bookings.
- **Decision:** A (2026-12-12)

### D-31 Which error wins when several booking rules fail at once?
- **A. Fixed order: not found (`404`) -> started (`409`) -> insufficient seats (`409`).**
- **B. Fixed order: not found (`404`) -> insufficient seats (`409`) -> started (`409`).**
- **Trade-off:** A reports that the event has already started first; either way the precedence is explicit and deterministic.
- **Decision:** A (2026-12-12)

### D-32 How are bad ticket counts reported?
- **A. Non-integers or integers < 1 (`0`, `-1`, `1.5`, `"2"`, `true`, `null`) use `StrictInt` / validation -> `422 VALIDATION_ERROR`; requesting more than `seats_available` -> `409 INSUFFICIENT_SEATS`.**
- **B. Separate `422 INVALID_TICKET_COUNT` for `< 1`.**
- **Trade-off:** A keeps validation errors under `422 VALIDATION_ERROR` and seat shortages under `409 INSUFFICIENT_SEATS`; B splits validation codes.
- **Decision:** A — `StrictInt` (>= 1) -> `422 VALIDATION_ERROR`; > available seats -> `409 INSUFFICIENT_SEATS` (2026-12-12)

### D-53 What if a booking's total price does not fit `NUMERIC(10,2)`?
- **A. Reject with `422 VALIDATION_ERROR`; nothing changes.**
- **B. Let the database error surface.**
- **Trade-off:** A gives a clear validation error; B returns `500`.
- **Decision:** A — `422 VALIDATION_ERROR` (2026-12-12)

### D-33 What does a user get when cancelling someone else's booking?
- **A. `403 FORBIDDEN`, nothing changes.**
- **B. `404 BOOKING_NOT_FOUND`.**
- **Trade-off:** A matches the brief's wording and makes authorization failure explicit; B hides existence.
- **Decision:** A — `403 FORBIDDEN`, nothing changes (2026-12-12)

### D-34 What does a successful cancel return?
- **A. `200` with the updated booking (status `cancelled`, `cancelled_at`).**
- **B. `204 No Content`.**
- **Trade-off:** A lets the client update state directly from the response; B returns an empty body.
- **Decision:** A (2026-12-12)

### D-35 Does "My bookings" include cancelled bookings, and in what order?
- **A. Include them (with status), newest booking first.**
- **B. Only confirmed bookings, ordered by event start time.**
- **Trade-off:** A shows full booking history including `cancelled` status; B shows only active upcoming bookings.
- **Decision:** A (2026-12-12)

### D-36 How do we stop overselling and double-cancelling under concurrency?
- **A. Booking: single atomic conditional `UPDATE events SET seats_available = seats_available - :n WHERE id = :id AND seats_available >= :n AND starts_at > :now RETURNING ...` in one transaction with booking insert (alternative considered: `SELECT ... FOR UPDATE`). Cancelling: `UPDATE bookings SET status = 'cancelled', cancelled_at = :now WHERE id = :id AND user_id = :uid AND status = 'confirmed' RETURNING ...` before returning seats in one transaction.**
- **B. Non-atomic check-then-update.**
- **Trade-off:** A prevents race windows between check and write and ensures only one concurrent cancel can win; `SELECT ... FOR UPDATE` is an alternative, while A does check + update in one statement.
- **Decision:** A (2026-12-12)

### D-40 What shape do booking items have?
- **A. Booking with a nested `event` summary object.**
- **B. Flat fields (`event_id`, `event_name`, `event_starts_at`, ...).**
- **Trade-off:** A groups event summary fields cleanly; B flattens fields onto the booking object.
- **Decision:** A (2026-12-12)

## API conventions

### D-38 How is money sent in JSON?
- **A. String: `"19.99"` (backed by `NUMERIC(10,2)` / `Decimal` in DB, storing `unit_price` and `total_price = unit_price * tickets` at booking time).**
- **B. Number: `19.99`.**
- **Trade-off:** A avoids IEEE-754 floating-point drift across serialization and preserves exact booking-time pricing; B uses JSON numbers.
- **Decision:** A — `NUMERIC(10,2)` with `unit_price` and `total_price = unit_price * tickets` stored at booking time, serialized as exact decimal string (2026-12-12)

### D-39 What type are ids?
- **A. UUID.**
- **B. Auto-increment integer.**
- **Trade-off:** A avoids sequential enumeration and is clean across systems; B uses simple integers.
- **Decision:** A (2026-12-12)

## Frontend

### D-41 Which time zone are event times shown in?
- **A. The browser's local time zone.**
- **B. The venue's time zone.**
- **Trade-off:** A uses the user's local browser timezone automatically; B requires venue timezone metadata.
- **Decision:** A (2026-12-12)

### D-44 Does cancel (and delete) ask for confirmation?
- **A. Yes, a confirm dialog.**
- **B. No, immediate action.**
- **Trade-off:** A prevents accidental cancellations/deletions; B adds one fewer click.
- **Decision:** A (2026-12-12)

### D-45 After booking or cancelling, how does the UI update?
- **A. Refetch from the server.**
- **B. Optimistic update, roll back on error.**
- **Trade-off:** A keeps UI state synced with server/seat counts; B updates optimistically first.
- **Decision:** A (2026-12-12)

### D-46 When does search run?
- **A. On submit (Search button).**
- **B. Live, debounced as the user types.**
- **Trade-off:** A is predictable and avoids excessive requests while typing; B updates as you type.
- **Decision:** A (2026-12-12)

### D-47 End-to-end browser tests?
- **A. Component/unit tests plus a manual responsive checklist with screenshots.**
- **B. Playwright end-to-end suite.**
- **Trade-off:** A keeps tooling lightweight; B adds full browser automation.
- **Decision:** A (2026-12-12)

### D-48 How does the frontend reach the API?
- **A. Vite dev proxy / same origin in production.**
- **B. Separate origins with CORS configured on the backend.**
- **Trade-off:** A avoids cross-origin complexity when proxied; B supports split frontend/backend origins.
- **Decision:** B (2026-12-12)

### D-55 Where is the token kept, and when is it cleared? (replaces D-06)
- **A. `sessionStorage`; cleared on logout and on a `401` response with code `UNAUTHORIZED`.** The token is gone when the tab closes.
- **B. `localStorage` (D-06).** The user stays logged in across tabs and restarts.
- **Trade-off:** A limits how long a token lives in the browser and keeps the backend contract unchanged; B is more convenient but leaves the token behind until it expires. Neither protects against XSS; an httpOnly cookie would, but it changes the backend (D-06 B).
- **Decision:** A — `sessionStorage`, cleared on logout and on a `401` with code `UNAUTHORIZED` (2026-12-12)
- **Amended (2026-12-12):** originally "on any `401`". A failed login also returns `401`, with code `INVALID_CREDENTIALS`, and must not log the user out (UI-114), so only `UNAUTHORIZED` clears the token (UI-09, UI-68, UI-124).

### D-56 Who decides whether an event has started or has enough seats?
- **A. The server. The UI pre-checks (disables buttons, limits the quantity) only to help the user, and always shows the server's `EVENT_ALREADY_STARTED` or `INSUFFICIENT_SEATS` when it comes back.**
- **B. The UI blocks the request when its own check fails.**
- **Trade-off:** A stays correct when the browser clock is wrong or seats sold since the page loaded; B saves a request but can disagree with the server.
- **Decision:** A — the server is authoritative; the UI only pre-checks (2026-12-12)

### D-57 How does the UI do money arithmetic?
The API sends money as 2-decimal strings (D-38).
- **A. Parse the string into integer cents, multiply and add in cents, format back to 2 decimals. Never use floats.**
- **B. `parseFloat` and round when displaying.**
- **Trade-off:** A is exact (`19.99 × 3 = 59.97`); B is shorter but can show rounding errors.
- **Decision:** A — integer cents, never floats (2026-12-12)

### D-58 Which currency is shown?
The API has no currency field.
- **A. INR, defined once as a single constant used by the price formatter.**
- **B. No currency symbol, plain numbers.**
- **Trade-off:** A reads better and is one line to change; B avoids assuming a currency but looks unfinished.
- **Decision:** A — INR from a single constant (2026-12-12)

### D-59 How are times shown and filtered in the UI?
- **A. The API sends UTC ISO 8601 strings; the UI shows them in the user's local time (D-41). Date filters are UTC days (D-16), and the filter form says so.**
- **B. Convert the user's local dates to UTC bounds before searching.**
- **Trade-off:** A matches the backend's date filter exactly and is honest about it; B feels more natural but needs a backend change, because `date_from` / `date_to` are days, not instants.
- **Decision:** A — show local time; date filters are UTC days and labelled as such (2026-12-12)

### D-60 When is an event "low stock", and is there a seat bar?
- **A. Low stock means fewer than 10 seats left (1–9). No seat bar, because events have no capacity field, only `seats_available`.**
- **B. A percentage of capacity, with a progress bar.**
- **Trade-off:** A works with the data the API has; B needs a new `capacity` field on the backend.
- **Decision:** A — fewer than 10 seats; no seat bar (2026-12-12)

### D-61 Is there a maximum number of tickets per booking? (checked against the backend)
The backend has no cap: `BookingRequest.tickets` is `StrictInt` with `ge=1` and no upper bound, and the domain only checks `tickets >= 1` and `tickets <= seats_available`. This confirms D-29 and BKG-19.
- **A. No cap: the UI allows `1` to `seats_available`.**
- **B. Add a UI-only cap (e.g. 10).**
- **Trade-off:** A matches the backend; B would block bookings the backend allows.
- **Decision:** A — the maximum is `seats_available` (2026-12-12)
- **Note:** a total price above `NUMERIC(10,2)` returns `422 VALIDATION_ERROR` (D-53, BKG-22).

### D-62 What does the UI show for `INTERNAL_ERROR`? (replaces the `INTERNAL_ERROR` note under D-61)
- **A. Its own fixed message, never the server's text:** "Something went wrong on our side. Please try again in a moment."
- **B. The server's `message`, like any other code.**
- **Trade-off:** A guarantees nothing internal reaches the user even if the backend's generic message regresses; B relies on API-02 alone.
- **Decision:** A — a fixed UI message; the server's text is never shown for `INTERNAL_ERROR` (2026-12-12)

### D-63 What does a blank text filter mean?
- **A. `name`, `venue` and `category` are trimmed; a filter that is then empty is ignored.** Matches what the filter form already sends (UI-196).
- **B. Compare the text exactly as sent.**
- **Trade-off:** A treats surrounding spaces as noise, as create and update do (D-54); B returns nothing for `category=` while `name=` returns everything.
- **Decision:** A — trimmed; blank means no filter (2026-12-13)

### D-64 How short may the JWT secret be?
- **A. At least 32 bytes (UTF-8), checked when the app starts.** The key length HS256 expects (RFC 7518).
- **B. Any non-empty value.**
- **Trade-off:** A stops a guessable secret from reaching a running system; B is easier for a quick local start.
- **Decision:** A — at least 32 bytes, otherwise the app does not start (2026-12-13)

### D-65 Should login take as long for an unknown email?
- **A. Yes: check the password against a dummy hash of the same cost.**
- **B. No, answer at once.**
- **Trade-off:** A stops response times showing which emails are registered; B is cheaper. Registration still reveals this through `EMAIL_TAKEN` (AUTH-04), so A closes only the login route.
- **Decision:** A (2026-12-13)

### D-66 Which `.env` file does the backend read?
- **A. Always `backend/.env`, found from the code's own location.**
- **B. The `.env` in whatever folder the process starts in.**
- **Trade-off:** A behaves the same from any folder; B allows a different file per folder but can silently load the wrong one or none.
- **Decision:** A (2026-12-13)

### D-67 How late may an event start?
An offset can push a year-9999 value into year 10000 in UTC. PostgreSQL stores it, but it cannot be read back, so the event list fails for everyone.
- **A. Reject a start after year 9999 in UTC with `422 VALIDATION_ERROR`.**
- **B. Set a much earlier business limit, e.g. a few years ahead.**
- **Trade-off:** A blocks only values the system cannot handle; B also catches typos but invents a rule the brief does not have.
- **Decision:** A (2026-12-13)

### D-68 What does login answer to a password that cannot be encoded?
A lone surrogate such as `\ud800` is valid in a JSON string but has no UTF-8 form.
- **A. `401 INVALID_CREDENTIALS`, as for a password over 72 bytes (D-50).**
- **B. `422 VALIDATION_ERROR`, as register answers.**
- **Trade-off:** A keeps login from revealing any password rule; B is consistent with register.
- **Decision:** A (2026-12-13)

### D-69 What happens to a NUL character in text?
PostgreSQL text cannot store it.
- **A. Reject with `422 VALIDATION_ERROR`, in event fields and search filters.**
- **B. Remove it and carry on.**
- **Trade-off:** A tells the client its input is wrong; B stores something other than what was sent.
- **Decision:** A (2026-12-13)

### D-70 What does `date_to=9999-12-31` return?
`date_to` is inclusive, and there is no day after this one to use as the upper bound.
- **A. Return the matching events: the date is valid and nothing can be later.**
- **B. Reject it with `422 VALIDATION_ERROR`.**
- **Trade-off:** A honours the inclusive rule for every valid date; B is simpler but refuses a valid input.
- **Decision:** A (2026-12-13)

### D-71 What does the UI show for an unknown URL?
Without a catch-all route the page is blank.
- **A. A "Page not found" page with a link home.**
- **B. Redirect to `/`.**
- **Trade-off:** A tells the user the address is wrong; B hides the mistake but never leaves them stuck.
- **Decision:** A (2026-12-13)

---

## Error codes

Every error uses `{"error": {"code": "...", "message": "..."}}`.

| Code | HTTP | When |
|------|------|------|
| `VALIDATION_ERROR` | 422 | Body or query fails validation: missing/blank field, wrong type (`StrictInt`), naive date-time, invalid email, weak password, inverted range, invalid category length, disallowed field. |
| `UNAUTHORIZED` | 401 | Missing, malformed, tampered, expired, or invalid-user token on a protected endpoint. |
| `INVALID_CREDENTIALS` | 401 | Login with an unknown email or wrong password (same code for both). |
| `FORBIDDEN` | 403 | Non-admin calls an admin-only endpoint; user tries to cancel another user's booking. |
| `EMAIL_TAKEN` | 409 | Registering with an email already in use (case-insensitive). |
| `EVENT_CODE_TAKEN` | 409 | Creating or updating an event with a code already used by another event (case-insensitive, trimmed/upper-cased). |
| `INSUFFICIENT_SEATS` | 409 | Requested ticket count exceeds available seats (including sold-out events). |
| `EVENT_ALREADY_STARTED` | 409 | Booking, cancelling, updating, or adding seats when `now >= starts_at` (UTC from injected clock). |
| `BOOKING_ALREADY_CANCELLED` | 409 | Attempting to cancel a booking that is already cancelled. |
| `EVENT_HAS_BOOKINGS` | 409 | Deleting an event that has any booking (confirmed or cancelled). |
| `EVENT_IN_PAST` | 422 | Creating or setting an event start time at or before `now` (or moving `starts_at` into the past). |
| `NOT_FOUND` | 404 | Unknown event/booking id or unknown route. |
| `METHOD_NOT_ALLOWED` | 405 | Known route called with an unsupported HTTP method. |
| `INTERNAL_ERROR` | 500 | Unexpected server error; generic message with no stack trace, SQL, token, or hash. |
