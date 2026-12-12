# AI notes: where Claude Code got it wrong, and what I did

I ran every commit myself (`git cai`). I never let Claude change a test to make it pass, except where I approved a change to the rule the test checks (entry 1). Claude Code was used for every RED, GREEN and refactor; I checked each RED for a business failure before committing it.

| # | Where | What Claude did | What I did |
|---|-------|-----------------|------------|
| 1 | EVT-21/22 (events list) | Test timing went past the 60-minute token lifetime, so the test failed for the wrong reason | Approved changing the clock offsets in the test, not the rule. Kept the fixed clock within the token lifetime from then on |
| 2 | EVT-43 (list ordering) | Its test used identical start times, so the order was not really tested | Claude fixed it itself when it noticed |
| 3 | Delete event (EVT-65/66) | Added `require_admin` to delete before any test asked for it | Asked for a regression test for it, and it followed |
| 4 | AUTH-10/11, EVT-03/04, EVT-07/11/13 | Offered unhandled exceptions (domain errors, database constraint errors) as the RED, because no handler or validation existed yet | Accepted these as REDs because the failure was on the business rule, not on setup. Kept the test client's default behaviour so real crashes still show a traceback |
| 5 | AUTH-06/07 and AUTH-12..14 | Committed a test and its fix together | Noted it. From then on I checked `git status` after every RED so the test commit holds only tests |
| 6 | Refactor commit `c0cfc73` | The test config contained `bcrypt_rounds: 4` before the setting existed (it arrived in `393311c`) | Left it as it is, because it was already pushed. Never rewrite pushed history |
| 7 | Second RED while the first was failing | Claude refused to write a second RED while the first one was still failing | I agreed: one behaviour per cycle, so I committed the first GREEN before the next RED |
| 8 | CORS-01..03 | Invented requirement IDs that were not in the spec | Accepted, because decision D-48 requires CORS. Claude added the rows to `docs/requirements.md` |
| 9 | API-03 and EVT-09/API-04 | Create and update responses repeated the request instead of the stored event, so a price of `"10"` came back as `"10"` and a `+02:00` time came back unchanged. The earlier tests did not catch it | Found by the requirement-coverage check in the backend review. Fixed with the test first (API-03, then EVT-09) |
| 10 | API-06 and AUTH-12 | Claude noticed that unknown query parameters were checked before the token, so a missing token gave 422 instead of 401, and wrote the AUTH-12 test for it. A good catch. Its first GREEN was committed together with that test | I split those commits into feat, test and fix before pushing, so the history shows the test failing before the fix |
| 11 | Backend review (20 items) | Reported 7 MUST, 7 SHOULD and 6 NIT items | Accepted and fixed 1, 2, 3, 4, 5, 6, 7, 12 and 13. Deferred 8, 9, 10, 11, 15, 16, 17 and 20 to the whole-project review. Rejected 14 (403 on someone else's booking was chosen on purpose in D-33, and ids are random UUIDs), 18 (a comment is enough) and 19 (cosmetic) |