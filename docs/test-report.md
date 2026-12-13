# Test report

Run on 2026-12-13 against commit `1b42d95`, plus the frontend coverage setup committed with this
report. Windows 11, Python 3.12.13, Node 24.19.0, PostgreSQL 16 (Docker), Vitest 5.1.2.

## Summary

| | Tests | Result | Line coverage | Branch coverage |
|---|---|---|---|---|
| Backend | 375 | all passed | 6 of 813 statements missed (99% combined) | 5 partial of 98 |
| Frontend | 359 | all passed | 100% (660 / 660) | 96.75% (388 / 401) |

`ruff check`, `eslint` and `tsc` reported no problems.

## Backend

| Folder | Tests | What it covers |
|---|---|---|
| `tests/unit` | 31 | Domain rules, no database |
| `tests/integration` | 338 | HTTP against a real PostgreSQL test database |
| `tests/concurrency` | 6 | Parallel requests on separate connections |

One warning, from a library: FastAPI's test client reports that using `httpx` with Starlette's
`TestClient` is deprecated.

```
Name                              Stmts   Miss Branch BrPart  Cover   Missing
-----------------------------------------------------------------------------
app\__init__.py                       0      0      0      0   100%
app\api\__init__.py                   0      0      0      0   100%
app\api\auth.py                      39      0      2      0   100%
app\api\bookings.py                  52      0      0      0   100%
app\api\errors.py                    36      1      4      1    95%   112
app\api\events.py                    78      0      2      0   100%
app\api\health.py                     5      0      0      0   100%
app\api\query_params.py              12      0      2      0   100%
app\api\security.py                  19      0      4      0   100%
app\cli.py                           27      1      4      1    94%   41
app\clock.py                         19      0      4      0   100%
app\config.py                        23      0      2      0   100%
app\db.py                             7      0      0      0   100%
app\dependencies.py                  12      0      0      0   100%
app\domain\__init__.py                0      0      0      0   100%
app\domain\bookings.py               30      0      8      0   100%
app\domain\errors.py                 17      0      0      0   100%
app\domain\events.py                 51      0     16      0   100%
app\domain\users.py                   4      0      0      0   100%
app\main.py                          24      0      2      0   100%
app\repositories\__init__.py          0      0      0      0   100%
app\repositories\bookings.py         21      0      0      0   100%
app\repositories\constraints.py       4      0      0      0   100%
app\repositories\events.py           73      2     22      2    96%   99, 135
app\repositories\models.py           40      0      0      0   100%
app\repositories\users.py            25      1      2      1    93%   25
app\services\__init__.py              0      0      0      0   100%
app\services\admin_seed.py           12      0      2      0   100%
app\services\authentication.py       21      0      4      0   100%
app\services\bookings.py             56      1      8      0    98%   64
app\services\events.py               65      0      6      0   100%
app\services\passwords.py            15      0      2      0   100%
app\services\registration.py          9      0      0      0   100%
app\services\tokens.py               17      0      2      0   100%
-----------------------------------------------------------------------------
TOTAL                               813      6     98      5    99%
```

## Frontend

33 test files, 359 tests. Every file under `src/` counts towards coverage, except the tests and
their helpers. Files not listed are fully covered.

```
File               | % Stmts | % Branch | % Funcs | % Lines | Uncovered Line #s
-------------------|---------|----------|---------|---------|-------------------
All files          |   99.71 |    96.75 |   99.57 |     100 |
 src               |    87.5 |       75 |     100 |     100 |
  main.tsx         |      80 |       50 |     100 |     100 | 10
 src/api           |   97.87 |      100 |      90 |     100 |
  client.ts        |   97.67 |      100 |    87.5 |     100 |
 src/components    |     100 |    96.37 |     100 |     100 |
  BookingDialog.tsx|     100 |    96.29 |     100 |     100 | 122
  Dialog.tsx       |     100 |    88.88 |     100 |     100 | 15,37
  EventFilters.tsx |     100 |    93.75 |     100 |     100 | 42
  messageForThrown.ts |  100 |       50 |     100 |     100 | 7
 src/domain        |     100 |    98.14 |     100 |     100 |
  formatEventDate.ts |   100 |       50 |     100 |     100 | 18
  token.ts         |     100 |     92.3 |     100 |     100 | 24
 src/pages         |     100 |    95.28 |     100 |     100 |
  AdminEventsPage.tsx |  100 |     90.9 |     100 |     100 | 27-47
  DashboardPage.tsx |    100 |       96 |     100 |     100 | 144
  MyBookingsPage.tsx |   100 |    94.44 |     100 |     100 | 42
```

## Not covered by these tests

- There are no end-to-end browser tests (D-47).
- The layout at 375px, 768px and 1280px (UI-51) is a manual check.

## Run it again

Start the databases with `docker compose up -d`, then:

```sh
cd backend && uv run ruff check . && uv run pytest -q --cov --cov-report=term
```

```sh
cd frontend && npm ci && npm run lint && npm run typecheck && npm test -- --run --coverage
```
