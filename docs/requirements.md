# Requirements

Every requirement is one small, testable statement. The **Test** column names the test that proves it.

Conventions:

- Backend test names follow `test_<ID>_<behaviour>`, e.g. `test_BKG_07_...`. Prefix shows the folder:
  `unit:` = `backend/tests/unit/`, `int:` = `backend/tests/integration/`, `conc:` = `backend/tests/concurrency/`.
- Frontend tests: `fe-unit:` = pure function in `src/lib/` (Vitest), `fe:` = component/page test (Vitest + React Testing Library).
- "now" in every test comes from a fixed, injected clock.
- Every rejection test also asserts that state did not change (seats, booking status, row counts).
- `(D-xx)` marks a requirement whose exact behaviour depends on an open question in [decisions.md](decisions.md).
  The test is written once that decision is made.
- Error codes refer to the proposed table in [decisions.md](decisions.md#error-codes).

---

## 1. Authentication (AUTH)

| ID | Requirement | Test |
|----|-------------|------|
| AUTH-01 | A visitor can register with an email and password and gets `201` with the new user's id, email and role. | `int: test_AUTH_01_register_with_valid_data_creates_user` |
| AUTH-02 | The stored password is a hash, never the plain password. | `int: test_AUTH_02_password_is_stored_hashed` |
| AUTH-03 | No API response ever contains the password or its hash. | `int: test_AUTH_03_register_and_login_responses_never_contain_password_fields` |
| AUTH-04 | Registering with an email that is already registered returns `409 EMAIL_ALREADY_REGISTERED` and the user count is unchanged. | `int: test_AUTH_04_duplicate_email_is_rejected_and_no_user_is_created` |
| AUTH-05 | Email uniqueness ignores letter case (D-08). | `int: test_AUTH_05_email_differing_only_in_case_is_treated_as_duplicate` |
| AUTH-06 | Registering with a missing or malformed email returns `422 VALIDATION_ERROR`. | `int: test_AUTH_06_invalid_email_is_rejected` |
| AUTH-07 | Registering with a password that breaks the password policy returns `422 VALIDATION_ERROR` (D-02). | `int: test_AUTH_07_weak_password_is_rejected` |
| AUTH-08 | A visitor cannot make themselves an admin through the register request (D-03). | `int: test_AUTH_08_register_cannot_grant_admin_role` |
| AUTH-09 | Logging in with correct credentials returns `200` with an access token (D-05). | `int: test_AUTH_09_login_with_correct_credentials_returns_token` |
| AUTH-10 | Logging in with a wrong password returns `401 INVALID_CREDENTIALS`. | `int: test_AUTH_10_wrong_password_is_rejected` |
| AUTH-11 | Logging in with an unknown email returns the same `401 INVALID_CREDENTIALS` (no hint which part was wrong). | `int: test_AUTH_11_unknown_email_gives_same_error_as_wrong_password` |
| AUTH-12 | A protected endpoint called without a token returns `401 UNAUTHENTICATED`. | `int: test_AUTH_12_missing_token_is_rejected` |
| AUTH-13 | A protected endpoint called with a malformed token or a bad signature returns `401 UNAUTHENTICATED`. | `int: test_AUTH_13_tampered_token_is_rejected` |
| AUTH-14 | A protected endpoint called with an expired token returns `401 UNAUTHENTICATED` (D-05). | `int: test_AUTH_14_expired_token_is_rejected` |
| AUTH-15 | A token whose user no longer exists returns `401 UNAUTHENTICATED`. | `int: test_AUTH_15_token_for_unknown_user_is_rejected` |
| AUTH-16 | A non-admin calling any admin-only endpoint gets `403 FORBIDDEN` and nothing changes. (One test per admin endpoint: create, update, delete, add-seats.) | `int: test_AUTH_16_non_admin_cannot_<action>_and_state_is_unchanged` |
| AUTH-17 | The token says who the user is and whether they are an admin, so the frontend can show admin UI (D-04). | `int: test_AUTH_17_token_identifies_user_and_role` |

## 2. Events: create (EVT-01 to EVT-14)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-01 | An admin can create an event with code, name, venue, category, start date-time, ticket price and seats; the response is `201` with all fields plus a unique id. | `int: test_EVT_01_admin_creates_event` |
| EVT-02 | Two created events never get the same id. | `int: test_EVT_02_each_event_gets_a_unique_id` |
| EVT-03 | Creating an event whose code already exists returns `409 EVENT_CODE_TAKEN` and the event count is unchanged. | `int: test_EVT_03_duplicate_code_on_create_is_rejected_and_no_event_is_created` |
| EVT-04 | Code uniqueness ignores letter case and surrounding spaces (D-18). | `int: test_EVT_04_code_differing_only_in_case_is_a_duplicate` |
| EVT-05 | The database itself rejects a duplicate code (unique index), so two concurrent creates cannot both succeed. | `conc: test_EVT_05_concurrent_creates_with_same_code_create_only_one_event` |
| EVT-06 | A missing or blank code, name or venue returns `422 VALIDATION_ERROR`. | `int: test_EVT_06_blank_required_text_field_is_rejected` |
| EVT-07 | A category outside the allowed set returns `422 VALIDATION_ERROR` (D-17). | `int: test_EVT_07_unknown_category_is_rejected` |
| EVT-08 | A start date-time without a timezone offset returns `422 VALIDATION_ERROR`. | `int: test_EVT_08_naive_datetime_is_rejected` |
| EVT-09 | A start date-time with any offset is stored and returned as the same instant in UTC. | `int: test_EVT_09_start_time_with_offset_is_normalised_to_utc` |
| EVT-10 | Creating an event that starts at or before now is rejected with `422 EVENT_IN_PAST` (D-19). | `unit: test_EVT_10_event_cannot_be_scheduled_in_the_past` + `int:` same name |
| EVT-11 | A negative ticket price returns `422 VALIDATION_ERROR`; a zero price follows D-21. | `int: test_EVT_11_negative_price_is_rejected` |
| EVT-12 | A price with more than 2 decimal places, or above the column limit, returns `422 VALIDATION_ERROR`; prices are exact decimals, never floats (D-38). | `int: test_EVT_12_price_with_too_many_decimals_is_rejected` |
| EVT-13 | Seats must be a strict integer: `true`, `1.5`, `"2"` and negative numbers return `422 VALIDATION_ERROR`; zero follows D-20. | `int: test_EVT_13_non_integer_or_negative_seats_are_rejected` |
| EVT-14 | Field length limits (code, name, venue) are enforced with `422 VALIDATION_ERROR`. | `int: test_EVT_14_overlong_text_fields_are_rejected` |

## 3. Events: list upcoming (EVT-20 to EVT-26)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-20 | `GET /api/events` returns events that start after now. | `int: test_EVT_20_list_contains_future_events` |
| EVT-21 | An event that has already started is not in the list. | `int: test_EVT_21_list_excludes_started_events` |
| EVT-22 | An event starting exactly at now is not in the list (boundary) (D-10). | `int: test_EVT_22_event_starting_exactly_now_is_excluded` |
| EVT-23 | The list is ordered by start date-time, earliest first; ties broken by id. | `int: test_EVT_23_list_is_ordered_by_start_time` |
| EVT-24 | Sold-out upcoming events are listed (with 0 seats) or hidden, per D-11. | `int: test_EVT_24_sold_out_events_<included/excluded>` |
| EVT-25 | With no upcoming events the response is `200` with an empty list. | `int: test_EVT_25_no_upcoming_events_returns_empty_list` |
| EVT-26 | The list requires a valid token, or is public, per D-09. | `int: test_EVT_26_list_access_rule` |

## 4. Events: search (EVT-30 to EVT-42)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-30 | Search by `name` returns events whose name contains the text, ignoring case (D-14). | `int: test_EVT_30_search_by_partial_name_ignores_case` |
| EVT-31 | Search by `venue` returns events whose venue contains the text, ignoring case. | `int: test_EVT_31_search_by_venue` |
| EVT-32 | Search by `category` returns only events of that category. | `int: test_EVT_32_search_by_category` |
| EVT-33 | Search by date range returns events starting inside the range; bound handling per D-16. | `int: test_EVT_33_search_by_date_range_includes_boundaries` |
| EVT-34 | Search by `min_price` / `max_price` returns events whose price is inside the range, bounds included. | `int: test_EVT_34_search_by_price_range_includes_boundaries` |
| EVT-35 | Only one bound of a range may be given (e.g. only `min_price`). | `int: test_EVT_35_open_ended_ranges_work` |
| EVT-36 | Several filters combine with AND. | `int: test_EVT_36_filters_combine_with_and` |
| EVT-37 | Search with no filters returns the same result as the upcoming list. | `int: test_EVT_37_search_without_filters_equals_list` |
| EVT-38 | Search only returns upcoming events, or all events, per D-15. | `int: test_EVT_38_search_excludes_started_events` |
| EVT-39 | A range whose lower bound is above its upper bound returns `422 VALIDATION_ERROR`. | `int: test_EVT_39_inverted_range_is_rejected` |
| EVT-40 | A badly typed filter (e.g. `min_price=abc`, naive date-time, unknown category) returns `422 VALIDATION_ERROR`. | `int: test_EVT_40_malformed_filter_is_rejected` |
| EVT-41 | `%` and `_` in text filters match literally, not as wildcards. | `int: test_EVT_41_like_wildcards_are_matched_literally` |
| EVT-42 | No matches returns `200` with an empty list. | `int: test_EVT_42_no_match_returns_empty_list` |

## 5. Events: update (EVT-50 to EVT-60)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-50 | An admin can update an event's details; the response is `200` with the new values and a later GET shows them. | `int: test_EVT_50_admin_updates_event` |
| EVT-51 | Updating an event's code to another event's code returns `409 EVENT_CODE_TAKEN` and the event is unchanged. | `int: test_EVT_51_update_to_existing_code_is_rejected_and_event_is_unchanged` |
| EVT-52 | Updating an event while keeping its own code succeeds (it does not clash with itself). | `int: test_EVT_52_update_keeping_own_code_succeeds` |
| EVT-53 | PUT cannot change `seats_available`: sending it is rejected or ignored per D-23, and seats are unchanged. | `int: test_EVT_53_put_cannot_change_seats_available` |
| EVT-54 | Update applies the same field validation as create (EVT-06 to EVT-14). | `int: test_EVT_54_update_validates_fields_like_create` |
| EVT-55 | Full replacement vs partial update follows D-22. | `int: test_EVT_55_update_semantics` |
| EVT-56 | Updating an unknown event id returns `404 EVENT_NOT_FOUND`. | `int: test_EVT_56_update_unknown_event_returns_404` |
| EVT-57 | Changing the ticket price does not change the total price of existing bookings. | `int: test_EVT_57_price_change_does_not_alter_existing_bookings` |
| EVT-58 | Updating an event that has already started is allowed or rejected per D-24. | `int: test_EVT_58_update_of_started_event` |
| EVT-59 | Moving an event's start time into the past is rejected per D-19. | `int: test_EVT_59_cannot_move_event_into_the_past` |
| EVT-60 | Changing start time or other details of an event with bookings follows D-25. | `int: test_EVT_60_update_of_event_with_bookings` |

## 6. Events: delete (EVT-65 to EVT-68)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-65 | An admin can delete an event with no bookings; the response is per D-49 and a later GET/list no longer shows it. | `int: test_EVT_65_admin_deletes_event_without_bookings` |
| EVT-66 | Deleting an unknown event id returns `404 EVENT_NOT_FOUND`. | `int: test_EVT_66_delete_unknown_event_returns_404` |
| EVT-67 | Deleting an event that has bookings follows D-26 (blocked with `409 EVENT_HAS_BOOKINGS`, or soft delete / cancel bookings); booking rows are never silently lost. | `int: test_EVT_67_delete_event_with_bookings` |
| EVT-68 | After deletion the event's code can or cannot be reused, consistent with D-26. | `int: test_EVT_68_code_reuse_after_delete` |

## 7. Events: add seats (EVT-70 to EVT-76)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-70 | An admin adding `n` seats increases `seats_available` by exactly `n`; the response is `200` with the updated event. | `int: test_EVT_70_add_seats_increases_seats_available` |
| EVT-71 | `seats` must be a strict integer of at least 1: `0`, `-1`, `1.5`, `"2"`, `true`, `null` and a missing field return `422 VALIDATION_ERROR` and seats are unchanged. | `int: test_EVT_71_invalid_seat_count_is_rejected_and_seats_are_unchanged` |
| EVT-72 | Adding seats to an unknown event returns `404 EVENT_NOT_FOUND`. | `int: test_EVT_72_add_seats_to_unknown_event_returns_404` |
| EVT-73 | Adding seats to an event that has started is allowed or rejected per D-27. | `int: test_EVT_73_add_seats_to_started_event` |
| EVT-74 | Adding seats beyond the upper limit (if any, D-27) returns `422 VALIDATION_ERROR`. | `int: test_EVT_74_add_seats_above_limit_is_rejected` |
| EVT-75 | Adding seats to a sold-out event makes it bookable again. | `int: test_EVT_75_add_seats_reopens_sold_out_event` |
| EVT-76 | Add-seats running at the same time as bookings never loses an update (final seats = start + added − booked). | `conc: test_EVT_76_add_seats_and_bookings_in_parallel_lose_no_update` |

## 8. Bookings: book tickets (BKG)

| ID | Requirement | Test |
|----|-------------|------|
| BKG-01 | Booking `n` tickets for an upcoming event with enough seats returns `201` with the booking. | `int: test_BKG_01_booking_with_enough_seats_succeeds` |
| BKG-02 | A successful booking decreases `seats_available` by exactly `n`. | `int: test_BKG_02_successful_booking_decreases_seats_by_ticket_count` |
| BKG-03 | The stored booking holds the user, the event, the number of tickets, the total price, the booking date-time and status `confirmed`. | `int: test_BKG_03_booking_record_is_stored_with_all_fields` |
| BKG-04 | Total price = ticket price at booking time × tickets, as an exact decimal (e.g. 19.99 × 3 = 59.97). | `unit: test_BKG_04_total_price_is_price_times_tickets_exactly` |
| BKG-05 | The booking date-time is the injected clock's now, in UTC. | `int: test_BKG_05_booked_at_is_clock_now` |
| BKG-06 | `tickets` of `0` or a negative number is rejected (code per D-32) and seats are unchanged, no booking row. | `int: test_BKG_06_zero_or_negative_tickets_are_rejected_and_seats_are_unchanged` |
| BKG-07 | `tickets` that is not a strict integer (`1.5`, `"2"`, `true`, `null`, missing) returns `422 VALIDATION_ERROR` and seats are unchanged. | `int: test_BKG_07_non_integer_tickets_are_rejected_and_seats_are_unchanged` |
| BKG-08 | More tickets than seats available returns `409 NOT_ENOUGH_SEATS`, seats are unchanged and no booking is stored. | `int: test_BKG_08_more_tickets_than_available_is_rejected_and_seats_are_unchanged` |
| BKG-09 | Booking exactly the remaining seats succeeds and leaves 0 seats (boundary). | `int: test_BKG_09_booking_all_remaining_seats_succeeds` |
| BKG-10 | Booking a sold-out event (0 seats) returns `409 NOT_ENOUGH_SEATS` and nothing changes. | `int: test_BKG_10_sold_out_event_cannot_be_booked` |
| BKG-11 | Booking an event that has already started returns `409 EVENT_ALREADY_STARTED`; seats unchanged, no booking. | `unit: test_BKG_11_started_event_is_not_bookable` + `int: test_BKG_11_booking_started_event_is_rejected_and_seats_are_unchanged` |
| BKG-12 | Booking an event that starts exactly now is rejected (boundary). | `int: test_BKG_12_event_starting_now_cannot_be_booked` |
| BKG-13 | When an event has both started and has too few seats, the error returned follows D-31. | `int: test_BKG_13_error_precedence_started_vs_not_enough_seats` |
| BKG-14 | Booking an unknown event returns `404 EVENT_NOT_FOUND` and no booking is stored. | `int: test_BKG_14_booking_unknown_event_returns_404` |
| BKG-15 | Booking without a token returns `401 UNAUTHENTICATED`. | `int: test_BKG_15_booking_requires_authentication` |
| BKG-16 | Seat decrement and booking insert happen in one transaction: if the insert fails, seats are restored. | `int: test_BKG_16_failed_booking_insert_rolls_back_seat_decrement` |
| BKG-17 | Many users booking the last seats at the same time never oversell: seats never go below 0 and booked tickets + remaining seats = starting seats. | `conc: test_BKG_17_parallel_bookings_never_oversell` |
| BKG-18 | The database rejects `seats_available < 0` and `tickets < 1` (check constraints), as a safety net. | `int: test_BKG_18_database_constraints_reject_negative_seats_and_tickets` |
| BKG-19 | A per-booking ticket cap, if any, is enforced (D-29). | `int: test_BKG_19_ticket_cap_per_booking` |
| BKG-20 | A user may book the same event more than once, or not, per D-30. | `int: test_BKG_20_repeat_booking_by_same_user` |
| BKG-21 | Whether an admin can book follows D-28. | `int: test_BKG_21_admin_booking_rule` |

## 9. Bookings: my bookings (BKG-30 to BKG-36)

| ID | Requirement | Test |
|----|-------------|------|
| BKG-30 | `GET /api/bookings/me` returns the logged-in user's bookings. | `int: test_BKG_30_my_bookings_lists_own_bookings` |
| BKG-31 | It never returns another user's bookings. | `int: test_BKG_31_my_bookings_excludes_other_users_bookings` |
| BKG-32 | Each item shows booking id, tickets, total price, booked-at, status, and enough event data to display it (id, code, name, venue, start time) (D-40). | `int: test_BKG_32_my_bookings_items_include_event_summary` |
| BKG-33 | Cancelled bookings are included with status `cancelled`, or excluded, per D-35. | `int: test_BKG_33_cancelled_bookings_in_my_bookings` |
| BKG-34 | The list is ordered newest booking first (D-35). | `int: test_BKG_34_my_bookings_newest_first` |
| BKG-35 | With no bookings the response is `200` with an empty list. | `int: test_BKG_35_no_bookings_returns_empty_list` |
| BKG-36 | Without a token the response is `401 UNAUTHENTICATED`. | `int: test_BKG_36_my_bookings_requires_authentication` |

## 10. Cancellation (CAN)

| ID | Requirement | Test |
|----|-------------|------|
| CAN-01 | The booking's owner can cancel a confirmed booking before the event starts; response per D-34. | `int: test_CAN_01_owner_cancels_confirmed_booking_before_start` |
| CAN-02 | Cancelling sets status to `cancelled` and stores the cancel time (clock now). | `int: test_CAN_02_cancel_marks_booking_cancelled_with_timestamp` |
| CAN-03 | Cancelling returns exactly the booking's tickets to `seats_available`. | `int: test_CAN_03_cancel_returns_tickets_to_seats_available` |
| CAN-04 | Cancelling does not change the booking's tickets or total price. | `int: test_CAN_04_cancel_keeps_tickets_and_total_price` |
| CAN-05 | Another user trying to cancel gets `403 FORBIDDEN` or `404 BOOKING_NOT_FOUND` (D-33); booking and seats unchanged. | `int: test_CAN_05_other_user_cannot_cancel_and_nothing_changes` |
| CAN-06 | An admin cannot cancel another user's booking (only the user who made it). | `int: test_CAN_06_admin_cannot_cancel_someone_elses_booking` |
| CAN-07 | Cancelling an already cancelled booking returns `409 BOOKING_ALREADY_CANCELLED` and seats are not returned twice. | `int: test_CAN_07_second_cancel_is_rejected_and_seats_are_unchanged` |
| CAN-08 | Cancelling after the event has started returns `409 EVENT_ALREADY_STARTED`; status and seats unchanged. | `unit: test_CAN_08_booking_of_started_event_is_not_cancellable` + `int: test_CAN_08_cancel_after_start_is_rejected_and_nothing_changes` |
| CAN-09 | Cancelling when the event starts exactly now is rejected (boundary). | `int: test_CAN_09_cancel_at_start_time_is_rejected` |
| CAN-10 | Cancelling an unknown booking id returns `404 BOOKING_NOT_FOUND`. | `int: test_CAN_10_cancel_unknown_booking_returns_404` |
| CAN-11 | Status change and seat return happen in one transaction: if returning seats fails, the booking stays `confirmed`. | `int: test_CAN_11_failed_seat_return_rolls_back_cancel` |
| CAN-12 | Two cancels of the same booking at the same time return seats exactly once. | `conc: test_CAN_12_parallel_double_cancel_returns_seats_once` |
| CAN-13 | Cancelling without a token returns `401 UNAUTHENTICATED`. | `int: test_CAN_13_cancel_requires_authentication` |

## 11. API-wide behaviour (API)

| ID | Requirement | Test |
|----|-------------|------|
| API-01 | Every error response has the shape `{"error": {"code": "...", "message": "..."}}`, including validation, 401, 403, 404 and 405 errors. | `int: test_API_01_all_errors_use_the_standard_shape` (parametrised) |
| API-02 | An unexpected server error returns `500 INTERNAL_ERROR` with a generic message: no stack trace, SQL, token or hash. | `int: test_API_02_unexpected_error_hides_internals` |
| API-03 | Money is returned as an exact decimal with 2 places, in the JSON form chosen in D-38. | `int: test_API_03_money_is_serialised_exactly` |
| API-04 | Date-times are returned in ISO 8601 UTC with an offset. | `int: test_API_04_datetimes_are_returned_as_utc_iso8601` |
| API-05 | A malformed id in the path (wrong type) returns `404` or `422` per D-39. | `int: test_API_05_malformed_path_id` |
| API-06 | Unknown JSON fields in request bodies are rejected or ignored per D-23. | `int: test_API_06_unknown_body_fields` |
| API-07 | `GET /api/health` returns `200` with `{"status": "ok"}`, needs no token, and doesn't touch the database. | `int: test_API_07_health_returns_ok` |

## 12. Persistence (DATA)

| ID | Requirement | Test |
|----|-------------|------|
| DATA-01 | Data is stored in PostgreSQL (not in memory) and created by Alembic migrations that run from an empty database. | `int: test_DATA_01_migrations_upgrade_from_empty_database` |
| DATA-02 | Money columns are `NUMERIC(10,2)`; date-time columns are timezone-aware. | `int: test_DATA_02_column_types_for_money_and_time` |
| DATA-03 | `events.code` has a unique index; `bookings` reference `users` and `events` with foreign keys. | `int: test_DATA_03_schema_constraints_exist` |

## 13. Frontend (UI)

### Auth screens

| ID | Requirement | Test |
|----|-------------|------|
| UI-01 | The register form has labelled email and password fields and a submit button. | `fe: RegisterPage › renders labelled email and password fields` |
| UI-02 | The register form shows field errors before sending (empty or invalid email, weak password) and sends no request. | `fe: RegisterPage › blocks submit and shows errors for invalid input` |
| UI-03 | A successful registration logs the user in or sends them to login, per D-07. | `fe: RegisterPage › after success goes to <dashboard/login>` |
| UI-04 | A server error on register (e.g. email taken) is shown next to the form. | `fe: RegisterPage › shows server error message` |
| UI-05 | The login form sends credentials, stores the token (D-06) and goes to the dashboard. | `fe: LoginPage › logs in and redirects to dashboard` |
| UI-06 | Failed login shows "Invalid email or password" and stays on the page. | `fe: LoginPage › shows invalid credentials message` |
| UI-07 | Logout clears the token and returns to login. | `fe: Header › logout clears session` |
| UI-08 | Visiting a protected page while logged out redirects to login. | `fe: ProtectedRoute › redirects anonymous user to login` |
| UI-09 | Any `401` from the API logs the user out and redirects to login. | `fe: api client › 401 clears session` |

### Dashboard, search and booking

| ID | Requirement | Test |
|----|-------------|------|
| UI-10 | The dashboard shows each upcoming event's name, venue, category, date and time, price and seats left. | `fe: DashboardPage › renders event cards with all details` |
| UI-11 | The dashboard has loading, empty ("No upcoming events") and error (with retry) states. | `fe: DashboardPage › shows loading, empty and error states` |
| UI-12 | Typing a name and/or choosing venue, category, date range or price range calls the search API with those parameters. | `fe: EventFilters › sends selected filters to search API` |
| UI-13 | The filter form refuses an inverted range (from > to) before sending. | `fe-unit: validateFilters › rejects inverted date and price ranges` |
| UI-14 | "Clear filters" resets the form and shows all upcoming events. | `fe: EventFilters › clear resets to full list` |
| UI-15 | `canBook(event, now)` is false when seats are 0, false when the event has started (start ≤ now), true otherwise. | `fe-unit: canBook › sold out / started / bookable` |
| UI-16 | The Book button is disabled and labelled "Sold out" or "Started" when `canBook` is false. | `fe: EventCard › disables Book when sold out or started` |
| UI-17 | The Book button lets the user choose a whole number of tickets from 1 to seats available (and any cap from D-29). | `fe: BookingDialog › quantity limited to 1..max` |
| UI-18 | The booking dialog shows the total (price × tickets) computed without float errors. | `fe-unit: totalPrice › 19.99 × 3 = 59.97` |
| UI-19 | A successful booking shows a confirmation and updates the event's seats left. | `fe: BookingDialog › success shows confirmation and refreshes seats` |
| UI-20 | A booking error (e.g. not enough seats, event started) is shown in plain words and the event data is refreshed. | `fe: BookingDialog › shows server error and refreshes event` |
| UI-21 | The confirm button is disabled while the request is in flight; a double click sends one request. | `fe: BookingDialog › double click sends one request` |
| UI-22 | Dates and times are shown in the zone chosen in D-41, in a readable format. | `fe-unit: formatEventDate › formats in chosen zone` |

### My bookings

| ID | Requirement | Test |
|----|-------------|------|
| UI-30 | "My Bookings" lists each booking's event name, date, tickets, total price, booked date and status. | `fe: MyBookingsPage › renders bookings` |
| UI-31 | The page has loading, empty ("You have no bookings") and error states. | `fe: MyBookingsPage › shows loading, empty and error states` |
| UI-32 | `canCancel(booking, now)` is true only for a `confirmed` booking whose event has not started. | `fe-unit: canCancel › confirmed+future / cancelled / started` |
| UI-33 | The Cancel button appears only when `canCancel` is true. | `fe: BookingRow › shows Cancel only when cancellable` |
| UI-34 | Cancelling asks for confirmation (D-44), then marks the booking cancelled and hides the button. | `fe: BookingRow › cancel updates status` |
| UI-35 | A cancel error is shown and the list is refreshed. | `fe: BookingRow › shows cancel error` |
| UI-36 | The cancel button is disabled while the request is in flight. | `fe: BookingRow › double click sends one cancel` |

### Admin

| ID | Requirement | Test |
|----|-------------|------|
| UI-40 | Admin links and pages are visible only to admins; a non-admin opening an admin URL is redirected. | `fe: AdminRoute › hides and guards admin pages for non-admins` |
| UI-41 | The "Add event" form has labelled fields for every event field and validates them before sending. | `fe: EventForm › validates required fields` |
| UI-42 | A duplicate code error (`EVENT_CODE_TAKEN`) is shown on the code field. | `fe: EventForm › shows code taken error on code field` |
| UI-43 | The "Edit event" form is prefilled and does not offer `seats_available` as an editable field. | `fe: EditEventPage › prefilled, seats not editable` |
| UI-44 | Delete asks for confirmation, then removes the event from the list; a blocked delete (D-26) shows the reason. | `fe: AdminEventList › delete confirms and handles errors` |
| UI-45 | The "Add seats" form accepts only whole numbers ≥ 1 and shows the new seat count on success. | `fe: AddSeatsForm › validates and updates count` |
| UI-46 | All admin submit buttons are disabled while a request is in flight. | `fe: EventForm › double click sends one request` |

### Cross-cutting

| ID | Requirement | Test |
|----|-------------|------|
| UI-50 | Components call the backend only through `src/api/`, which adds the bearer token and turns the error shape into a message. | `fe: api client › adds token and maps error body` |
| UI-51 | Every page works from 375px wide with no horizontal scroll. | Manual check at 375px, 768px, 1280px, recorded with screenshots in README (or e2e, D-47) |
| UI-52 | Every form control has an accessible label; buttons have accessible names. | Covered by RTL `getByLabelText` / `getByRole` queries in the tests above |
| UI-53 | Disabled buttons are only UX: the backend rejects the same actions (covered by BKG and CAN tests). | Backend tests BKG-08, BKG-11, CAN-07, CAN-08 |

## 14. Process and deliverables (checked by review, not by code)

| ID | Requirement | Check |
|----|-------------|-------|
| DEL-01 | Commit history shows red → green → refactor steps, with AI co-author trailers on AI-assisted commits. | `git log` review |
| DEL-02 | README explains the project, setup and run steps for backend and frontend, screenshots, and a "My AI Usage" section. | README review |
| DEL-03 | A test report (backend and frontend results, coverage) is in the repo. | File exists and matches a fresh run |
| DEL-04 | `prompts/` holds every AI session, unedited (only credentials, personal data and local paths redacted). | `prompts/SESSIONS.md` index complete |
