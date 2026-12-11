Act as a strict senior reviewer at a software craftsmanship company. Scope: $ARGUMENTS

Review the code against docs/requirements.md, docs/decisions.md and CLAUDE.md. Look for:
- requirements with no test, or tests that would still pass if the rule were broken
- race conditions and transaction boundaries (booking, cancelling, adding seats), partial writes on failure
- one clock value per operation; no datetime.now() or database now() in business rules
- input validation (StrictInt, booleans, reversed ranges, naive datetimes), error shapes that do not match
- business logic in the wrong layer, unclear names, duplication
- frontend states that are missing (loading, empty, error, disabled reasons, double submit)

Security checklist:
- passwords: hashed with bcrypt, never returned, never logged
- JWT: signature checked, algorithm pinned (no "none"), expiry enforced, secret from env
- role escalation: registration cannot set role; admin routes check the role on the server
- access to another user's data: bookings/me and cancel only touch the caller's bookings; changing an ID in the URL leaks nothing
- SQL injection: only parameterised queries / ORM
- CORS: only the frontend origin, not "*" with credentials
- error messages and logs: no stack traces, hashes or tokens
- dependencies: run `pip-audit` and `npm audit --omit=dev` and report what they find

Give a numbered list. For each item: file and line, the problem, why it matters, and a suggested fix.
Mark each one as MUST, SHOULD or NIT. Change nothing. I will decide which items to accept.
