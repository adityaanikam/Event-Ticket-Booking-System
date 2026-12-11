# Decisions

Each entry is a gap or ambiguity in the brief, written as a question with two options and the trade-off.
**Nothing is decided yet.** Fill in the `Decision` line (and the date) when you choose.
Requirements that depend on a decision are marked `(D-xx)` in [requirements.md](requirements.md).

Where `CLAUDE.md` already assumes an answer, the entry says so, so the two files can be kept consistent.

---

## Authentication and users

### D-01 What does a user log in with?
- **A. Email + password.** Familiar; email is unique by nature.
- **B. Username + password (email optional).** Simpler validation, but needs its own uniqueness rule and gives no contact field.
- **Trade-off:** A needs email validation and case handling (D-08); B adds a field the brief never mentions.
- **Decision:** _open_

### D-02 What is the password policy?
- **A. Minimum length only (e.g. 8 characters).** Easy to test, matches current NIST guidance.
- **B. Length plus character classes (upper, digit, symbol).** Looks stricter to a reviewer.
- **Trade-off:** A is less code and fewer tests; B is more tests and more user friction for little real security gain.
- **Decision:** _open_

### D-03 How does someone become an admin?
- **A. Seeded: a CLI command / migration / env vars create the admin account.** Registration always creates normal users.
- **B. Register with an admin flag protected by a secret (e.g. `ADMIN_INVITE_CODE`).**
- **Trade-off:** A is simplest and safest but needs setup docs; B lets a reviewer create an admin from the UI but adds a secret-handling path and tests.
- **Decision:** _open_

### D-04 How is the role modelled and exposed?
- **A. `is_admin` boolean on the user; role claim in the JWT.** Frontend reads it from the token.
- **B. `role` enum (`user`, `admin`); frontend fetches it from a `GET /api/auth/me` endpoint (not in the brief).**
- **Trade-off:** A needs no extra endpoint but the UI trusts a claim until the token expires; B is extensible and always fresh, but adds an endpoint the brief does not list.
- **Decision:** _open_

### D-05 Token lifetime and refresh
- **A. Single access token, fixed lifetime (e.g. 60 min), no refresh.** User logs in again when it expires.
- **B. Short access token + refresh token endpoint.**
- **Trade-off:** A is small and fits the listed endpoints; B is better UX and closer to production but adds an endpoint, storage and many tests.
- **Decision:** _open_

### D-06 Where does the frontend keep the token?
- **A. `localStorage`, sent as `Authorization: Bearer`.** Simple; matches "token-based" in the brief.
- **B. httpOnly cookie set by the backend.** Not readable by JS (safer against XSS) but needs CSRF protection and CORS credentials.
- **Trade-off:** A is simpler and easy to test; B is safer but changes the backend auth contract and deployment.
- **Decision:** _open_

### D-07 What does register return?
- **A. `201` with the user and a token (auto-login).**
- **B. `201` with the user only; the UI sends the user to the login page.**
- **Trade-off:** A is one less step for the user; B keeps register and login separate and simpler to test.
- **Decision:** _open_

### D-08 Is email case-sensitive?
- **A. Normalise to lower case (trimmed) before storing and comparing.**
- **B. Store as typed; compare exactly.**
- **Trade-off:** A prevents `Bob@x.com` and `bob@x.com` being two accounts; B is simpler but allows near-duplicates and confusing login failures.
- **Decision:** _open_

### D-37 Any protection against login brute force?
- **A. Out of scope; documented as a known limitation.**
- **B. Simple rate limit per IP/email on login.**
- **Trade-off:** A keeps scope tight; B adds a dependency or in-memory state that is hard to test and to run with multiple workers.
- **Decision:** _open_

### D-43 Does logout do anything on the server?
- **A. No. Logout only deletes the token on the client.**
- **B. Server-side denylist of revoked tokens.**
- **Trade-off:** A is stateless and simple but a stolen token stays valid until expiry; B needs storage and a check on every request.
- **Decision:** _open_

## Events: reading

### D-09 Are the event list and search really protected?
The brief puts `GET /api/events` and `/search` under "Events (Protected)".
- **A. Yes: any logged-in user; anonymous gets `401`.** Literal reading of the brief.
- **B. Public reads; only writes are protected.** Visitors can browse before signing up.
- **Trade-off:** A follows the brief exactly; B is a nicer product but deviates from the brief and must be explained.
- **Decision:** _open_

### D-10 What counts as "upcoming"? (Events have a start time but no end time.)
- **A. `starts_at > now`.** An event disappears from the list the moment it starts. Same rule as "cannot be booked".
- **B. Also show events in progress (needs an end time or a fixed duration).**
- **Trade-off:** A is one consistent rule everywhere; B needs a new field the brief does not list.
- **Decision:** _open_

### D-11 Are sold-out upcoming events in the list?
- **A. Yes, with `seats_available = 0`.** The UI shows them with a disabled "Sold out" button (which the brief describes).
- **B. No, hide them.**
- **Trade-off:** A matches the brief's "button disabled if sold out" (which implies they are visible); B gives a cleaner list but makes that UI rule untestable.
- **Decision:** _open_

### D-12 Can admins see past events?
- **A. No. Admins see the same upcoming list as users.** Past events are not manageable through the UI.
- **B. Admin-only query parameter (e.g. `?include_past=true`) or admin list.**
- **Trade-off:** A is less code; B lets admins manage or delete old events but adds an endpoint variant.
- **Decision:** _open_

### D-13 Pagination for list and search?
- **A. None. Return all matching events.** Fine for a kata-sized dataset.
- **B. `limit`/`offset` with a default and maximum page size.**
- **Trade-off:** A is simpler; B scales and looks production-ready but adds tests, response envelope and UI controls.
- **Decision:** _open_

### D-14 How do `name` and `venue` filters match?
- **A. Case-insensitive "contains" (`ILIKE %text%`).**
- **B. Exact match (case-insensitive).**
- **Trade-off:** A is what a user expects from a search box but needs wildcard escaping (EVT-41); B is trivial but rarely useful.
- **Decision:** _open_

### D-15 Does search include past events?
- **A. No, search only within upcoming events.** Consistent with the list.
- **B. Yes, search everything; the date range filter decides.**
- **Trade-off:** A keeps one definition of "visible event"; B lets users find history but shows unbookable events.
- **Decision:** _open_

### D-16 What are the date range parameters and are bounds inclusive?
- **A. Dates (`date_from=2026-12-20&date_to=2026-12-31`), both inclusive whole days, interpreted in UTC.**
- **B. Full ISO 8601 date-times with offset (`from`, `to`), `from` inclusive, `to` exclusive.**
- **Trade-off:** A is easy for a date picker but "whole day in UTC" may not match the user's local day; B is precise and timezone-correct but harder to build in the UI.
- **Decision:** _open_

### D-42 Is there a `GET /api/events/:id` endpoint?
The brief does not list one, but the edit form and booking dialog need one event's data.
- **A. Add it (protected like the list).**
- **B. Don't add it; the UI takes the event from the list it already has.**
- **Trade-off:** A gives fresh data and clean routes (`/admin/events/:id/edit`) but adds an endpoint outside the brief; B sticks to the brief but data may be stale and deep links don't work.
- **Decision:** _open_

## Events: writing

### D-17 Is category a fixed list?
- **A. Fixed enum: `concert`, `conference`, `sports`, `theatre` (maybe `other`).**
- **B. Free text.**
- **Trade-off:** A gives reliable filtering and a dropdown in the UI; B is flexible but makes category search fragile (`Concert` vs `concerts`).
- **Decision:** _open_

### D-18 What format and comparison does the event code use?
- **A. Trimmed, stored upper case, pattern like `^[A-Z0-9-]{3,20}$`; uniqueness case-insensitive.**
- **B. Any non-empty string; uniqueness exact.**
- **Trade-off:** A prevents `rock-2026` vs `ROCK-2026` clashes and needs extra validation tests; B is simpler but "unique" becomes weaker.
- **Decision:** _open_

### D-19 Can an event be created (or moved) to a start time in the past?
- **A. No: `422 EVENT_IN_PAST`.**
- **B. Yes (e.g. to record historical events).**
- **Trade-off:** A prevents useless, never-listed events; B is simpler and useful for seeding/test data.
- **Decision:** _open_

### D-20 Can an event be created with 0 seats?
- **A. Yes (`seats >= 0`); admin adds seats later.**
- **B. No (`seats >= 1`).**
- **Trade-off:** A supports "announce now, release seats later"; B avoids events that are sold out from birth.
- **Decision:** _open_

### D-21 Can the ticket price be 0?
- **A. Yes (free events).**
- **B. No, price must be > 0.**
- **Trade-off:** A supports free events with a total of 0.00; B is a simpler rule but excludes a real use case.
- **Decision:** _open_

### D-22 Is `PUT /api/events/:id` a full replacement or a partial update?
- **A. Full replacement: all editable fields required.** True PUT semantics.
- **B. Partial: only sent fields change.** PATCH-like behaviour on a PUT route.
- **Trade-off:** A is REST-correct and simple to validate; B is easier for clients but blurs PUT vs PATCH and needs "not provided vs null" handling.
- **Decision:** _open_

### D-23 What happens to fields that may not be set through a request (e.g. `seats_available` in PUT, `id`, unknown fields)?
`CLAUDE.md` already says PUT cannot change `seats_available`. Open is *how*.
- **A. Reject with `422 VALIDATION_ERROR` (Pydantic `extra="forbid"`).**
- **B. Ignore silently.**
- **Trade-off:** A tells the client clearly that the field is not allowed; B is forgiving but hides client mistakes (admin thinks seats changed).
- **Decision:** _open_

### D-24 Can an event be updated after it has started?
- **A. No: `409 EVENT_ALREADY_STARTED`.**
- **B. Yes (e.g. fix a typo in the venue).**
- **Trade-off:** A freezes history so bookings stay meaningful; B is more flexible for admins.
- **Decision:** _open_

### D-25 Can start time or price change when the event has bookings?
- **A. Yes. Bookings keep their own total price (snapshot); start time changes apply to everyone.**
- **B. Price yes; start time not once there are bookings (`409`).**
- **Trade-off:** A is simple and realistic (events get rescheduled) but can make a booking non-cancellable when moved earlier; B protects booked users but adds a rule and an error code.
- **Decision:** _open_

### D-26 What happens when an admin deletes an event that has bookings?
- **A. Block it: `409 EVENT_HAS_BOOKINGS` (confirmed bookings only, or any booking).**
- **B. Soft delete: mark the event deleted, hide it from lists, cancel its confirmed bookings; booking history stays.**
- **Trade-off:** A is simple and never loses data but admins can't remove such events; B is user-friendly but adds a status, filtering everywhere, and decisions about code reuse (EVT-68).
  (Hard delete with cascade is ruled out by the "booking record must be stored" rule.)
- **Decision:** _open_

### D-27 Add seats: allowed on started events? Upper limit?
- **A. Reject on started events (`409 EVENT_ALREADY_STARTED`); max per request (e.g. 10 000).**
- **B. Always allowed; only limit is the integer column.**
- **Trade-off:** A keeps started events frozen and stops typos like 500000; B is simpler.
- **Decision:** _open_

### D-49 What does delete return?
- **A. `204 No Content`.**
- **B. `200` with the deleted event.**
- **Trade-off:** A is the REST convention; B lets the UI show what was deleted without keeping a copy.
- **Decision:** _open_

## Bookings and cancellation

### D-28 Can admins book tickets?
- **A. Yes, an admin is also a user.**
- **B. No, admins only manage events (`403`).**
- **Trade-off:** A is simpler (one rule for all logged-in users); B separates roles but needs an extra rule and test.
- **Decision:** _open_

### D-29 Is there a maximum number of tickets per booking?
- **A. No cap beyond seats available.** Exactly what the brief says.
- **B. Cap per booking (e.g. 10), `422`.**
- **Trade-off:** A follows the brief; B stops one user buying everything but invents a rule.
- **Decision:** _open_

### D-30 Can the same user book the same event more than once?
- **A. Yes, each booking is a separate record.**
- **B. No, one confirmed booking per user per event (`409`).**
- **Trade-off:** A is simpler and allows "bring two more friends"; B keeps "My bookings" tidy but needs a new error code and a partial unique index.
- **Decision:** _open_

### D-31 Which error wins when several booking rules fail at once?
Example: event has started *and* has fewer seats than requested.
- **A. Fixed order: not found → started → not enough seats.**
- **B. Fixed order: not found → not enough seats → started.**
- **Trade-off:** A gives the more useful message ("this event has started" is final); B is equally valid. Either way, it must be fixed and tested, because the atomic update only tells us *that* a rule failed.
- **Decision:** _open_

### D-32 How are bad ticket counts reported?
- **A. Everything invalid (`0`, `-1`, `1.5`, `"2"`, `true`) is `422 VALIDATION_ERROR`; too many is `409 NOT_ENOUGH_SEATS`.**
- **B. A specific `422 INVALID_TICKET_COUNT` for integer < 1 (type errors stay `VALIDATION_ERROR`); too many is `409 NOT_ENOUGH_SEATS`.**
- **Trade-off:** A relies on Pydantic only and has fewer codes; B gives the client a clearer, rule-specific code but needs custom error mapping.
- **Decision:** _open_

### D-33 What does a user get when cancelling someone else's booking?
- **A. `403 FORBIDDEN`.** Honest about why.
- **B. `404 BOOKING_NOT_FOUND`.** Does not reveal that the booking id exists.
- **Trade-off:** A is clearer for debugging; B leaks no information about other users' bookings.
- **Decision:** _open_

### D-34 What does a successful cancel return?
- **A. `200` with the updated booking (status `cancelled`, `cancelled_at`).**
- **B. `204 No Content`.**
- **Trade-off:** A lets the UI update in place without refetching; B is minimal.
- **Decision:** _open_

### D-35 Does "My bookings" include cancelled bookings, and in what order?
- **A. Include them (with status), newest booking first.**
- **B. Only confirmed bookings, ordered by event start time.**
- **Trade-off:** A gives a full history and matches the brief's "status (confirmed or cancelled)"; B is a cleaner "what am I going to" view.
- **Decision:** _open_

### D-36 How do we stop overselling under concurrency?
`CLAUDE.md` already assumes **A**; listed so the choice is explicit.
- **A. One atomic conditional `UPDATE ... WHERE seats_available >= :n AND starts_at > :now RETURNING`.**
- **B. `SELECT ... FOR UPDATE` row lock, check in Python, then update.**
- **Trade-off:** A is one round trip and cannot oversell, but on failure a second query is needed to find which rule failed; B keeps rule checks in the domain layer but holds a lock longer and is easier to get wrong.
- **Decision:** _open_

### D-40 What shape do booking items have?
- **A. Booking with a nested `event` summary object.**
- **B. Flat fields (`event_id`, `event_name`, `event_starts_at`, ...).**
- **Trade-off:** A is cleaner and reuses the event schema; B is simpler to render in a table.
- **Decision:** _open_

## API conventions

### D-38 How is money sent in JSON?
- **A. String: `"19.99"`.** No float rounding anywhere.
- **B. Number: `19.99`.**
- **Trade-off:** A is exact end to end but the frontend must parse it; B is convenient but JSON numbers are floats in JS, so totals can drift.
- **Decision:** _open_

### D-39 What type are ids?
- **A. UUID.** Not guessable; a malformed id is `422` (or mapped to `404`).
- **B. Auto-increment integer.**
- **Trade-off:** A hides counts and works across environments; B is shorter, easier to read in tests and URLs, but enumerable.
- **Decision:** _open_

## Frontend

### D-41 Which time zone are event times shown in?
- **A. The browser's local time zone.**
- **B. The venue's time zone (needs a new `timezone` field on events).**
- **Trade-off:** A needs no extra data; B is correct for travellers but adds a field the brief does not list.
- **Decision:** _open_

### D-44 Does cancel (and delete) ask for confirmation?
- **A. Yes, a confirm dialog.**
- **B. No, but show an undo-free success message.**
- **Trade-off:** A prevents accidental, irreversible actions; B is faster but risky.
- **Decision:** _open_

### D-45 After booking or cancelling, how does the UI update?
- **A. Refetch from the server.**
- **B. Optimistic update, roll back on error.**
- **Trade-off:** A is always correct and simple; B feels faster but adds rollback logic and tests.
- **Decision:** _open_

### D-46 When does search run?
- **A. On submit (Search button).**
- **B. Live, debounced as the user types.**
- **Trade-off:** A is simpler to test and sends fewer requests; B feels modern but needs debounce/cancel logic and fake timers in tests.
- **Decision:** _open_

### D-47 End-to-end browser tests?
- **A. None; component tests plus a manual checklist with screenshots.**
- **B. Playwright for a few happy paths (and the 375px check).**
- **Trade-off:** A avoids a new dependency and CI setup; B proves the full stack works together but is slower and needs a running backend.
- **Decision:** _open_

### D-48 How does the frontend reach the API?
- **A. Vite dev proxy / same origin in production (no CORS).**
- **B. Separate origins with CORS configured on the backend.**
- **Trade-off:** A is simpler and safer; B matches common free hosting (e.g. frontend on Vercel, backend elsewhere).
- **Decision:** _open_

---

## Error codes

Proposed. Every error uses `{"error": {"code": "...", "message": "..."}}`.
Rows marked with a decision only exist if that decision goes that way.

| Code | HTTP | When |
|------|------|------|
| `VALIDATION_ERROR` | 422 | Body or query fails validation: missing field, wrong type (`StrictInt`), naive date-time, bad email, weak password, inverted range, unknown category, unknown field (D-23). |
| `UNAUTHENTICATED` | 401 | Protected endpoint called with no token, a malformed or tampered token, an expired token, or a token for a user that no longer exists. |
| `INVALID_CREDENTIALS` | 401 | Login with an unknown email or a wrong password (same code for both). |
| `FORBIDDEN` | 403 | Non-admin calls an admin-only endpoint; another user cancels a booking (if D-33 = A); admin books (if D-28 = B). |
| `EMAIL_ALREADY_REGISTERED` | 409 | Register with an email that is already in use. |
| `EVENT_NOT_FOUND` | 404 | Event id does not exist (update, delete, add-seats, book, get by id). |
| `EVENT_CODE_TAKEN` | 409 | Create or update with a code another event already has. |
| `EVENT_IN_PAST` | 422 | Create or update with a start time at or before now (if D-19 = A). |
| `EVENT_ALREADY_STARTED` | 409 | Book or cancel when the event's start time is at or before now; update or add-seats on a started event (if D-24 / D-27 = A). |
| `EVENT_HAS_BOOKINGS` | 409 | Delete an event that has bookings (if D-26 = A). |
| `INVALID_TICKET_COUNT` | 422 | `tickets` is an integer below 1 (if D-32 = B). |
| `NOT_ENOUGH_SEATS` | 409 | `tickets` is more than `seats_available` (includes sold-out events). |
| `BOOKING_NOT_FOUND` | 404 | Booking id does not exist (or belongs to another user, if D-33 = B). |
| `BOOKING_ALREADY_CANCELLED` | 409 | Cancel a booking whose status is already `cancelled`. |
| `NOT_FOUND` | 404 | Unknown route. |
| `METHOD_NOT_ALLOWED` | 405 | Known route, wrong HTTP method. |
| `INTERNAL_ERROR` | 500 | Any unexpected error. Generic message; no stack trace, SQL, token or hash. |

Possible additions, only if the related decision needs them: `ALREADY_BOOKED` (409, D-30 = B),
`TICKET_LIMIT_EXCEEDED` (422, D-29 = B), `EVENT_HAS_BOOKINGS` for start-time changes (409, D-25 = B),
`TOO_MANY_REQUESTS` (429, D-37 = B).
