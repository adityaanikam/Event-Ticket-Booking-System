# Requirements

Every requirement is one small, testable statement. The **Test** column names the test that proves it.

Conventions:

- Backend test names follow `test_<ID>_<behaviour>`, e.g. `test_BKG_07_...`. Prefix shows the folder:
  `unit:` = `backend/tests/unit/`, `int:` = `backend/tests/integration/`, `conc:` = `backend/tests/concurrency/`.
- Frontend tests: `fe-unit:` = pure function in `src/lib/` (Vitest), `fe:` = component/page test (Vitest + React Testing Library).
- "now" in every test comes from a fixed, injected clock (UTC).
- Every rejection test also asserts that state did not change (seats, booking status, row counts).
- `(D-xx)` notes the design decision in [decisions.md](decisions.md) that governs that requirement.
- Error codes refer to the error-code table in [decisions.md](decisions.md#error-codes).

---

## 1. Authentication (AUTH)

| ID | Requirement | Test |
|----|-------------|------|
| AUTH-01 | A visitor can register with a valid email and password and gets `201` with the new user's id, email and role (D-01, D-07). | `int: test_AUTH_01_register_with_valid_data_creates_user` |
| AUTH-02 | The stored password is a hash (bcrypt), never the plain password (D-02). | `int: test_AUTH_02_password_is_stored_hashed` |
| AUTH-03 | No API response ever contains the password or its hash. | `int: test_AUTH_03_register_and_login_responses_never_contain_password_fields` |
| AUTH-04 | Registering with an email that is already registered returns `409 EMAIL_TAKEN` and the user count is unchanged. | `int: test_AUTH_04_duplicate_email_is_rejected_and_no_user_is_created` |
| AUTH-05 | Email uniqueness ignores letter case and trims whitespace (D-08). | `int: test_AUTH_05_email_differing_only_in_case_is_treated_as_duplicate` |
| AUTH-06 | Registering with a missing or malformed email returns `422 VALIDATION_ERROR`. | `int: test_AUTH_06_invalid_email_is_rejected` |
| AUTH-07 | Registering with a password shorter than 8 characters returns `422 VALIDATION_ERROR` (D-02). | `int: test_AUTH_07_weak_password_is_rejected` |
| AUTH-08 | A visitor cannot make themselves an admin through registration; any role field is ignored and only a seed command creates admins (D-03). | `int: test_AUTH_08_register_cannot_grant_admin_role` |
| AUTH-09 | Logging in with correct credentials returns `200` with an access token (D-05). | `int: test_AUTH_09_login_with_correct_credentials_returns_token` |
| AUTH-10 | Logging in with a wrong password returns `401 INVALID_CREDENTIALS`. | `int: test_AUTH_10_wrong_password_is_rejected` |
| AUTH-11 | Logging in with an unknown email returns the same `401 INVALID_CREDENTIALS` (no hint which part was wrong). | `int: test_AUTH_11_unknown_email_gives_same_error_as_wrong_password` |
| AUTH-12 | A protected endpoint called without a token returns `401 UNAUTHORIZED`. | `int: test_AUTH_12_missing_token_is_rejected` |
| AUTH-13 | A protected endpoint called with a malformed token or a bad signature returns `401 UNAUTHORIZED`. | `int: test_AUTH_13_tampered_token_is_rejected` |
| AUTH-14 | A protected endpoint called with an expired token returns `401 UNAUTHORIZED` (D-05). | `int: test_AUTH_14_expired_token_is_rejected` |
| AUTH-15 | A token whose user no longer exists returns `401 UNAUTHORIZED`. | `int: test_AUTH_15_token_for_unknown_user_is_rejected` |
| AUTH-16 | A non-admin calling any admin-only endpoint gets `403 FORBIDDEN` and nothing changes (create, update, delete, add-seats). | `int: test_AUTH_16_non_admin_cannot_<action>_and_state_is_unchanged` |
| AUTH-17 | The token identifies the user and whether they are an admin so the frontend can display admin UI (D-04). | `int: test_AUTH_17_token_identifies_user_and_role` |
| AUTH-18 | The `seed_admin` command creates an admin user (D-03); running it again for an existing email creates no duplicate, makes that user an admin and keeps their password. | `int: test_AUTH_18_seed_admin_creates_admin_user`, `int: test_AUTH_18_running_seed_admin_twice_creates_no_duplicate`, `int: test_AUTH_18_seed_admin_promotes_existing_user_and_keeps_password` |
| AUTH-19 | The app refuses to start when `JWT_SECRET` is shorter than 32 bytes (D-64). | `int: test_AUTH_19_app_refuses_to_start_with_a_secret_under_32_bytes` |
| AUTH-20 | Logging in with an unknown email does one bcrypt check at the configured cost, as a wrong password does, so the response time does not show which emails exist (D-65). | `int: test_AUTH_20_unknown_email_costs_one_password_check` |
| AUTH-21 | A login password containing a lone UTF-16 surrogate, which cannot be encoded as UTF-8, returns `401 INVALID_CREDENTIALS`, for a known or unknown email (D-68). | `int: test_AUTH_21_password_with_a_lone_surrogate_is_invalid_credentials` |

## 2. Events: create (EVT-01 to EVT-14)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-01 | An admin can create an event with code, name, venue, category, start date-time, ticket price and seats; the response is `201` with all fields plus a unique id. | `int: test_EVT_01_admin_creates_event` |
| EVT-02 | Two created events never get the same id (D-39). | `int: test_EVT_02_each_event_gets_a_unique_id` |
| EVT-03 | Creating an event whose code already exists returns `409 EVENT_CODE_TAKEN` and the event count is unchanged. | `int: test_EVT_03_duplicate_code_on_create_is_rejected_and_no_event_is_created` |
| EVT-04 | Code uniqueness ignores letter case and surrounding spaces, stored trimmed and upper-cased (D-18). | `int: test_EVT_04_code_differing_only_in_case_is_a_duplicate` |
| EVT-05 | The database rejects a duplicate code via a unique constraint so concurrent creates with the same code cannot both succeed (D-18). | `conc: test_EVT_05_concurrent_creates_with_same_code_create_only_one_event` |
| EVT-06 | A missing or blank code, name or venue returns `422 VALIDATION_ERROR`. | `int: test_EVT_06_blank_required_text_field_is_rejected` |
| EVT-07 | Category is trimmed and lowercased and must be 1–50 characters; empty or >50 chars returns `422 VALIDATION_ERROR` (D-17). | `int: test_EVT_07_invalid_category_is_rejected` |
| EVT-08 | A start date-time without a timezone offset returns `422 VALIDATION_ERROR`. | `int: test_EVT_08_naive_datetime_is_rejected` |
| EVT-09 | A start date-time with any offset is stored and returned as the same instant in UTC. | `int: test_EVT_09_start_time_with_offset_is_normalised_to_utc` |
| EVT-10 | Creating an event with `starts_at <= now` (UTC from injected clock) is rejected with `422 EVENT_IN_PAST` (D-10, D-19). | `unit: test_EVT_10_event_cannot_be_scheduled_in_the_past` + `int:` same name |
| EVT-11 | A negative ticket price returns `422 VALIDATION_ERROR`; a non-negative price (`>= 0.00`) is allowed (D-21). | `int: test_EVT_11_negative_price_is_rejected` |
| EVT-12 | A price with more than 2 decimal places or above `NUMERIC(10,2)` returns `422 VALIDATION_ERROR`; prices use exact decimals, never floats (D-38). | `int: test_EVT_12_price_with_too_many_decimals_is_rejected` |
| EVT-13 | Seats must be a `StrictInt` `>= 0`: `true`, `false`, `1.5`, `"2"`, `null`, and negative numbers return `422 VALIDATION_ERROR` (D-20). | `int: test_EVT_13_non_integer_or_negative_seats_are_rejected` |
| EVT-14 | Field length limits (code, name, venue, category) are enforced with `422 VALIDATION_ERROR` (D-17, D-18). | `int: test_EVT_14_overlong_text_fields_are_rejected` |
| EVT-15 | Creating or updating an event with a start that falls after year 9999 in UTC returns `422 VALIDATION_ERROR`; nothing is stored or changed (D-67). | `int: test_EVT_15_create_with_a_start_past_year_9999_is_rejected_and_nothing_is_stored`, `int: test_EVT_15_update_to_a_start_past_year_9999_is_rejected_and_the_event_is_unchanged` |
| EVT-16 | A NUL character in `event_code`, `name`, `venue` or `category` returns `422 VALIDATION_ERROR` on create and update; nothing is stored or changed (D-69). | `int: test_EVT_16_create_with_a_nul_character_is_rejected_and_nothing_is_stored`, `int: test_EVT_16_update_with_a_nul_character_is_rejected_and_the_event_is_unchanged` |

## 3. Events: list upcoming (EVT-20 to EVT-26)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-20 | `GET /api/events` returns upcoming events where `starts_at > now` (UTC from injected clock) (D-10). | `int: test_EVT_20_list_contains_future_events` |
| EVT-21 | An event that has already started (`now >= starts_at`) is excluded from the list (D-10). | `int: test_EVT_21_list_excludes_started_events` |
| EVT-22 | An event starting at `starts_at == now` is excluded (boundary) (D-10). | `int: test_EVT_22_event_starting_exactly_now_is_excluded` |
| EVT-23 | The list is ordered by start date-time, earliest first; ties broken by id. | `int: test_EVT_23_list_is_ordered_by_start_time` |
| EVT-24 | Sold-out upcoming events (`seats_available = 0`) are included in the list (D-11). | `int: test_EVT_24_sold_out_events_included` |
| EVT-25 | With no upcoming events the response is `200` with an empty list. | `int: test_EVT_25_no_upcoming_events_returns_empty_list` |
| EVT-26 | `GET /api/events` requires a valid token; missing or invalid token returns `401 UNAUTHORIZED` (D-09). | `int: test_EVT_26_list_requires_authentication` |

## 4. Events: search (EVT-30 to EVT-42)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-30 | Search by `name` returns matching events containing the text, case-insensitively (D-14). | `int: test_EVT_30_search_by_partial_name_ignores_case` |
| EVT-31 | Search by `venue` returns matching events containing the text, case-insensitively (D-14). | `int: test_EVT_31_search_by_venue` |
| EVT-32 | Search by `category` returns events matching the normalized category (D-17). | `int: test_EVT_32_search_by_category` |
| EVT-33 | Search by `date_from` / `date_to` uses inclusive UTC day bounds `[from 00:00 UTC, to+1 day 00:00 UTC)` (D-16). | `int: test_EVT_33_search_by_date_range_includes_boundaries` |
| EVT-34 | Search by `min_price` / `max_price` returns events whose price is within `[min_price, max_price]`, inclusive. | `int: test_EVT_34_search_by_price_range_includes_boundaries` |
| EVT-35 | Open-ended ranges work when only one bound (`min_price`, `max_price`, `date_from`, or `date_to`) is supplied. | `int: test_EVT_35_open_ended_ranges_work` |
| EVT-36 | Multiple search filters combine with logical AND. | `int: test_EVT_36_filters_combine_with_and` |
| EVT-37 | Search with no filters returns the same upcoming events as `GET /api/events` (D-10, D-15). | `int: test_EVT_37_search_without_filters_equals_list` |
| EVT-38 | Search excludes events that have already started (`now >= starts_at`) (D-10, D-15). | `int: test_EVT_38_search_excludes_started_events` |
| EVT-39 | An inverted range (`min_price > max_price` or `date_from > date_to`) returns `422 VALIDATION_ERROR` (D-16). | `int: test_EVT_39_inverted_range_is_rejected` |
| EVT-40 | A malformed filter (e.g. non-numeric price, invalid date, disallowed query field) returns `422 VALIDATION_ERROR`. | `int: test_EVT_40_malformed_filter_is_rejected` |
| EVT-41 | `%` and `_` in text filters match literally, not as SQL wildcards. | `int: test_EVT_41_like_wildcards_are_matched_literally` |
| EVT-42 | No matches returns `200` with an empty list. | `int: test_EVT_42_no_match_returns_empty_list` |
| EVT-43 | Text filters are passed to the database as bound parameters, so input such as `'; DROP TABLE events; --` is matched as plain text and never executed. | `int: test_EVT_43_sql_in_text_filters_is_plain_text` |
| EVT-44 | A blank (empty or whitespace-only) `name`, `venue` or `category` filter is ignored, and surrounding spaces are trimmed before matching (D-63). | `int: test_EVT_44_blank_text_filter_is_ignored`, `int: test_EVT_44_text_filter_is_trimmed` |
| EVT-45 | `date_to=9999-12-31`, the last calendar day, is accepted and returns the matching events (D-70). | `int: test_EVT_45_date_to_on_the_last_calendar_day_returns_events` |
| EVT-46 | A NUL character in the `name`, `venue` or `category` filter returns `422 VALIDATION_ERROR` (D-69). | `int: test_EVT_46_nul_character_in_a_text_filter_is_rejected` |

## 5. Events: update (EVT-50 to EVT-60)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-50 | An admin can update an event's details; the response is `200` with updated values and a subsequent GET reflects them (D-22). | `int: test_EVT_50_admin_updates_event` |
| EVT-51 | Updating an event's code to another event's code returns `409 EVENT_CODE_TAKEN` and the event is unchanged (D-18). | `int: test_EVT_51_update_to_existing_code_is_rejected_and_event_is_unchanged` |
| EVT-52 | Updating an event while keeping its own code succeeds without clashing with itself. | `int: test_EVT_52_update_keeping_own_code_succeeds` |
| EVT-53 | `PUT` cannot change `seats_available`; seats change only through booking, cancelling, and add-seats (D-23). | `int: test_EVT_53_put_cannot_change_seats_available` |
| EVT-54 | Update applies the same field validation as create (EVT-06 to EVT-14). | `int: test_EVT_54_update_validates_fields_like_create` |
| EVT-55 | `PUT /api/events/:id` requires full replacement of editable fields (D-22). | `int: test_EVT_55_update_requires_full_replacement` |
| EVT-56 | Updating an unknown event id returns `404 NOT_FOUND`. | `int: test_EVT_56_update_unknown_event_returns_404` |
| EVT-57 | Changing an event's ticket price does not alter `unit_price` or `total_price` of existing bookings (D-25, D-38). | `int: test_EVT_57_price_change_does_not_alter_existing_bookings` |
| EVT-58 | Updating an event after it has started (`now >= starts_at`) returns `409 EVENT_ALREADY_STARTED` (D-10, D-24). | `int: test_EVT_58_update_of_started_event_is_rejected` |
| EVT-59 | Moving an event's start time into the past (`starts_at <= now`) is rejected with `422 EVENT_IN_PAST` (D-19, D-25). | `int: test_EVT_59_cannot_move_event_into_the_past` |
| EVT-60 | When bookings exist, updating `starts_at` is allowed only to a future time (`> now`) (D-25). | `int: test_EVT_60_update_start_time_with_bookings_requires_future` |

## 6. Events: delete (EVT-65 to EVT-68)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-65 | An admin can delete an event with no bookings and receives `204 No Content`; a later GET no longer finds it (D-49). | `int: test_EVT_65_admin_deletes_event_without_bookings` |
| EVT-66 | Deleting an unknown event id returns `404 NOT_FOUND`. | `int: test_EVT_66_delete_unknown_event_returns_404` |
| EVT-67 | Deleting an event with any booking (confirmed or cancelled) returns `409 EVENT_HAS_BOOKINGS` and leaves bookings intact (D-26). | `int: test_EVT_67_delete_event_with_bookings_is_rejected` |
| EVT-68 | After an unbooked event is deleted, its code can be reused on a newly created event (D-18, D-26). | `int: test_EVT_68_code_reuse_after_delete` |

## 7. Events: add seats (EVT-70 to EVT-76)

| ID | Requirement | Test |
|----|-------------|------|
| EVT-70 | An admin adding `n` seats increases `seats_available` by `n` and returns `200` with the updated event. | `int: test_EVT_70_add_seats_increases_seats_available` |
| EVT-71 | `seats` must be a `StrictInt` `>= 1`: `0`, `-1`, `1.5`, `"2"`, `true`, `null`, or missing returns `422 VALIDATION_ERROR` with seats unchanged. | `int: test_EVT_71_invalid_seat_count_is_rejected_and_seats_are_unchanged` |
| EVT-72 | Adding seats to an unknown event returns `404 NOT_FOUND`. | `int: test_EVT_72_add_seats_to_unknown_event_returns_404` |
| EVT-73 | Adding seats to an event that has already started (`now >= starts_at`) returns `409 EVENT_ALREADY_STARTED` (D-10, D-27). | `int: test_EVT_73_add_seats_to_started_event_is_rejected` |
| EVT-74 | Adding seats above the configured upper limit per request returns `422 VALIDATION_ERROR` (D-27). | `int: test_EVT_74_add_seats_above_limit_is_rejected` |
| EVT-75 | Adding seats to a sold-out upcoming event makes it bookable again. | `int: test_EVT_75_add_seats_reopens_sold_out_event` |
| EVT-76 | Concurrent add-seats and bookings never lose an update (`final_seats = initial + added - booked`) (D-36). | `conc: test_EVT_76_add_seats_and_bookings_in_parallel_lose_no_update` |
| EVT-77 | Adding seats that would take `seats_available` above the database integer maximum (2,147,483,647) returns `422 VALIDATION_ERROR` with seats unchanged. | `int: test_EVT_77_add_seats_past_the_database_maximum_is_rejected` |

## 8. Bookings: book tickets (BKG)

| ID | Requirement | Test |
|----|-------------|------|
| BKG-01 | Booking `n` tickets for an upcoming event with sufficient seats returns `201` with the booking. | `int: test_BKG_01_booking_with_enough_seats_succeeds` |
| BKG-02 | A successful booking decreases `seats_available` by `n`. | `int: test_BKG_02_successful_booking_decreases_seats_by_ticket_count` |
| BKG-03 | The stored booking records user, event, ticket count, snapshotted `unit_price`, `total_price`, booking timestamp, and status `confirmed` (D-38). | `int: test_BKG_03_booking_record_is_stored_with_all_fields` |
| BKG-04 | `total_price = unit_price * tickets` computed as an exact `Decimal` (e.g. `19.99 * 3 = 59.97`) (D-38). | `unit: test_BKG_04_total_price_is_price_times_tickets_exactly` |
| BKG-05 | The booking timestamp is the injected clock's `now` in UTC. | `int: test_BKG_05_booked_at_is_clock_now` |
| BKG-06 | `tickets` of `0` or a negative integer returns `422 VALIDATION_ERROR` with seats unchanged and no booking created (D-32). | `int: test_BKG_06_zero_or_negative_tickets_are_rejected_and_seats_are_unchanged` |
| BKG-07 | Non-integer `tickets` (`1.5`, `"2"`, `true`, `null`, missing) returns `422 VALIDATION_ERROR` with seats unchanged (D-32). | `int: test_BKG_07_non_integer_tickets_are_rejected_and_seats_are_unchanged` |
| BKG-08 | Requesting more tickets than `seats_available` returns `409 INSUFFICIENT_SEATS` with seats unchanged and no booking stored (D-32). | `int: test_BKG_08_more_tickets_than_available_is_rejected_and_seats_are_unchanged` |
| BKG-09 | Booking all remaining `seats_available` succeeds and leaves `0` seats available. | `int: test_BKG_09_booking_all_remaining_seats_succeeds` |
| BKG-10 | Booking a sold-out event (`0` seats) returns `409 INSUFFICIENT_SEATS` with state unchanged (D-32). | `int: test_BKG_10_sold_out_event_cannot_be_booked` |
| BKG-11 | Booking an event with `now >= starts_at` returns `409 EVENT_ALREADY_STARTED` with seats unchanged and no booking (D-10). | `unit: test_BKG_11_started_event_is_not_bookable` + `int: test_BKG_11_booking_started_event_is_rejected_and_seats_are_unchanged` |
| BKG-12 | Booking an event starting at `starts_at == now` is rejected with `409 EVENT_ALREADY_STARTED` (D-10). | `int: test_BKG_12_event_starting_now_cannot_be_booked` |
| BKG-13 | When an event is both started and has insufficient seats, `409 EVENT_ALREADY_STARTED` is returned first (D-31). | `int: test_BKG_13_error_precedence_started_vs_insufficient_seats` |
| BKG-14 | Booking an unknown event id returns `404 NOT_FOUND` with no booking stored. | `int: test_BKG_14_booking_unknown_event_returns_404` |
| BKG-15 | Booking without a valid token returns `401 UNAUTHORIZED`. | `int: test_BKG_15_booking_requires_authentication` |
| BKG-16 | Seat decrement and booking insert run in one transaction; if booking insert fails, seat decrement rolls back (D-36). | `int: test_BKG_16_failed_booking_insert_rolls_back_seat_decrement`, `int: test_BKG_16_failed_booking_leaves_no_open_transaction` |
| BKG-17 | Concurrent bookings on the last seats never oversell; `seats_available >= 0` and booked + remaining = initial seats (D-36). | `conc: test_BKG_17_parallel_bookings_never_oversell` |
| BKG-18 | Database check constraints reject `seats_available < 0` and `tickets < 1`. | `int: test_BKG_18_database_constraints_reject_negative_seats_and_tickets` |
| BKG-19 | Any `StrictInt` `>= 1` up to available seats is permitted without an artificial per-booking cap (D-29). | `int: test_BKG_19_no_artificial_ticket_cap_beyond_available_seats` |
| BKG-20 | A user can book the same event more than once as separate bookings (D-30). | `int: test_BKG_20_repeat_booking_by_same_user_succeeds` |
| BKG-21 | An authenticated admin user can book tickets just like any user (D-28). | `int: test_BKG_21_admin_can_book_tickets` |
| BKG-22 | A booking whose total price does not fit `NUMERIC(10,2)` returns `422 VALIDATION_ERROR` with seats unchanged and no booking stored (D-53). | `int: test_BKG_22_total_price_too_large_is_rejected_and_nothing_changes` |
| BKG-23 | A ticket count above the database integer maximum (2,147,483,647) is refused like any other shortage: `409 INSUFFICIENT_SEATS`, or `404 NOT_FOUND` for an unknown event, with state unchanged (D-31, D-32). | `int: test_BKG_23_huge_ticket_count_is_insufficient_seats_and_nothing_changes`, `int: test_BKG_23_huge_ticket_count_for_unknown_event_returns_404` |

## 9. Bookings: my bookings (BKG-30 to BKG-36)

| ID | Requirement | Test |
|----|-------------|------|
| BKG-30 | `GET /api/bookings/me` returns the authenticated user's bookings with `200`. | `int: test_BKG_30_my_bookings_lists_own_bookings` |
| BKG-31 | `GET /api/bookings/me` never includes another user's bookings. | `int: test_BKG_31_my_bookings_excludes_other_users_bookings` |
| BKG-32 | Each booking item includes booking id, tickets, `unit_price`, `total_price`, booked timestamp, status, and nested `event` summary (id, code, name, venue, starts_at) (D-38, D-40). | `int: test_BKG_32_my_bookings_items_include_event_summary` |
| BKG-33 | Cancelled bookings are included with status `cancelled` alongside confirmed bookings (D-35). | `int: test_BKG_33_cancelled_bookings_in_my_bookings` |
| BKG-34 | Bookings are ordered newest first (D-35). | `int: test_BKG_34_my_bookings_newest_first` |
| BKG-35 | When the user has no bookings, the response is `200` with an empty list. | `int: test_BKG_35_no_bookings_returns_empty_list` |
| BKG-36 | Calling `GET /api/bookings/me` without a valid token returns `401 UNAUTHORIZED`. | `int: test_BKG_36_my_bookings_requires_authentication` |

## 10. Cancellation (CAN)

| ID | Requirement | Test |
|----|-------------|------|
| CAN-01 | A booking's owner can cancel a `confirmed` booking before the event starts (`now < starts_at`) and gets `200` (D-10, D-34). | `int: test_CAN_01_owner_cancels_confirmed_booking_before_start` |
| CAN-02 | Cancelling sets status to `cancelled` and records `cancelled_at` using the injected clock's `now` in UTC (D-34). | `int: test_CAN_02_cancel_marks_booking_cancelled_with_timestamp` |
| CAN-03 | Cancelling restores `seats_available` by the booking's `tickets` count (D-36). | `int: test_CAN_03_cancel_returns_tickets_to_seats_available` |
| CAN-04 | Cancelling preserves the booking's `tickets`, `unit_price`, and `total_price`. | `int: test_CAN_04_cancel_keeps_tickets_and_total_price` |
| CAN-05 | Another user trying to cancel someone else's booking gets `403 FORBIDDEN` and state is unchanged (D-33). | `int: test_CAN_05_other_user_cannot_cancel_and_nothing_changes` |
| CAN-06 | An admin cannot cancel another user's booking unless they are the booking owner (`403 FORBIDDEN`) (D-33). | `int: test_CAN_06_admin_cannot_cancel_someone_elses_booking` |
| CAN-07 | Cancelling an already `cancelled` booking returns `409 BOOKING_ALREADY_CANCELLED` and does not return seats again. | `int: test_CAN_07_second_cancel_is_rejected_and_seats_are_unchanged` |
| CAN-08 | Cancelling when the event has already started (`now >= starts_at`) returns `409 EVENT_ALREADY_STARTED` with state unchanged (D-10). | `unit: test_CAN_08_booking_of_started_event_is_not_cancellable` + `int: test_CAN_08_cancel_after_start_is_rejected_and_nothing_changes` |
| CAN-09 | Cancelling when `starts_at == now` is rejected with `409 EVENT_ALREADY_STARTED` (D-10). | `int: test_CAN_09_cancel_at_start_time_is_rejected` |
| CAN-10 | Cancelling an unknown booking id returns `404 NOT_FOUND`. | `int: test_CAN_10_cancel_unknown_booking_returns_404` |
| CAN-11 | Booking status update and seat restoration run in one transaction; if seat restoration fails, status stays `confirmed` (D-36). | `int: test_CAN_11_failed_seat_return_rolls_back_cancel` |
| CAN-12 | Concurrent cancels of the same booking only transition once and return seats once (D-36). | `conc: test_CAN_12_parallel_double_cancel_returns_seats_once` |
| CAN-13 | Cancelling without a valid token returns `401 UNAUTHORIZED`. | `int: test_CAN_13_cancel_requires_authentication` |

## 11. API-wide behaviour (API)

| ID | Requirement | Test |
|----|-------------|------|
| API-01 | Every error response uses `{"error": {"code": "...", "message": "..."}}`, including validation (`422`), `401`, `403`, `404`, and `405`. | `int: test_API_01_all_errors_use_the_standard_shape` |
| API-02 | An unhandled error returns `500 INTERNAL_ERROR` with a generic message and no stack trace, SQL, token, or password hash. | `int: test_API_02_unexpected_error_hides_internals` |
| API-03 | Monetary amounts are serialized as exact 2-decimal strings (e.g. `"19.99"`) (D-38). | `int: test_API_03_money_is_serialised_exactly` |
| API-04 | Date-times in responses are serialized in ISO 8601 UTC format with offset (`Z` or `+00:00`). | `int: test_API_04_datetimes_are_returned_as_utc_iso8601` |
| API-05 | A malformed id in a path parameter returns `422 VALIDATION_ERROR` (or `404 NOT_FOUND` per D-39). | `int: test_API_05_malformed_path_id` |
| API-06 | Disallowed/unknown fields in request bodies are rejected with `422 VALIDATION_ERROR` (D-23). | `int: test_API_06_unknown_body_fields` |
| API-07 | `GET /api/health` returns `200` with `{"status": "ok"}`, needs no token, and does not touch the database. | `int: test_API_07_health_returns_ok` |
| API-08 | Settings are read from `backend/.env` whatever folder the app is started from; a `.env` in that folder is not loaded (D-66). | `int: test_API_08_env_file_in_the_current_folder_is_not_loaded` |

### CORS (D-48)

| ID | Requirement | Test |
|----|-------------|------|
| CORS-01 | A browser preflight from the configured `FRONTEND_ORIGIN` returns `200` with `Access-Control-Allow-Origin` equal to that exact origin. | `int: test_CORS_01_preflight_from_the_frontend_origin_is_allowed` |
| CORS-02 | A preflight or normal request from any other origin gets no `Access-Control-Allow-Origin` header. | `int: test_CORS_02_other_origins_get_no_allow_origin_header` |
| CORS-03 | The settings reject `FRONTEND_ORIGIN="*"` or an empty value at startup, so a wildcard can never be configured. | `int: test_CORS_03_wildcard_or_empty_frontend_origin_is_rejected` |

## 12. Persistence (DATA)

| ID | Requirement | Test |
|----|-------------|------|
| DATA-01 | Schema is created on PostgreSQL via Alembic migrations starting from an empty database. | `int: test_DATA_01_migrations_upgrade_from_empty_database` |
| DATA-02 | Money columns use `NUMERIC(10,2)` and timestamp columns are timezone-aware (`TIMESTAMPTZ`). | `int: test_DATA_02_column_types_for_money_and_time` |
| DATA-03 | `events.code` has a unique constraint/index and `bookings` reference `users` and `events` with foreign keys (`ON DELETE RESTRICT` on event). | `int: test_DATA_03_schema_constraints_exist` |

## 13. Frontend (UI)

### Auth screens

| ID | Requirement | Test |
|----|-------------|------|
| UI-01 | Register form renders labelled email and password fields and a submit button (D-01). | `fe: RegisterPage › renders labelled email and password fields` |
| UI-02 | Register form validates client-side (invalid email, password < 8 chars) before submitting and sends no request (D-02). | `fe: RegisterPage › blocks submit and shows errors for invalid input` |
| UI-03 | After successful registration, the user is routed to the login screen (D-07). | `fe: RegisterPage › after success goes to login` |
| UI-04 | Server registration errors (e.g. `EMAIL_TAKEN`) are displayed next to the form. | `fe: RegisterPage › shows server error message` |
| UI-05 | Login form submits credentials, stores the bearer token in `sessionStorage` (D-55), and navigates to the dashboard. | `fe: LoginPage › logs in and redirects to dashboard` |
| UI-06 | Failed login displays an invalid credentials message and stays on the login page. | `fe: LoginPage › shows invalid credentials message` |
| UI-07 | Logout clears the stored token and redirects to login (D-43). | `fe: Header › logout clears session` |
| UI-08 | Unauthenticated access to protected routes redirects to login. | `fe: ProtectedRoute › redirects anonymous user to login` |
| UI-09 | A `401` response with code `UNAUTHORIZED` from the API clears the stored session and redirects to login. | `fe: api client › 401 clears session` |
| UI-106 | `validateRegistration(email, password)` returns `{ ok: true }` for a well-formed email and a password of 8 or more characters and at most 72 UTF-8 bytes (D-02, D-50). | `fe-unit: validateRegistration › accepts valid input` |
| UI-107 | `validateRegistration` gives the email error "Enter your email." when the email is empty or only whitespace (the backend trims it, AUTH-06). | `fe-unit: validateRegistration › empty email` |
| UI-108 | `validateRegistration` gives the email error "Enter a valid email address." when the trimmed email does not have exactly one `@`, at least one character before it, and after it a dot with at least one character on each side. This shape check is deliberately looser than the backend's `EmailStr`; the server's `422` covers the rest (AUTH-06). | `fe-unit: validateRegistration › malformed email` |
| UI-109 | `validateRegistration` gives the password error "Enter your password." when the password is empty. Passwords are not trimmed. | `fe-unit: validateRegistration › empty password` |
| UI-110 | `validateRegistration` gives the password error "Use at least 8 characters." when the password has from 1 to 7 characters, counted in Unicode code points as the backend does (D-02, AUTH-07). | `fe-unit: validateRegistration › password under 8 characters` |
| UI-111 | `validateRegistration` gives the password error "That password is too long (72 bytes at most)." when the password is over 72 bytes in UTF-8, so a multi-byte character counts more than once (D-50). | `fe-unit: validateRegistration › password over 72 bytes` |
| UI-112 | `validateLogin(email, password)` gives the email error "Enter your email." when the email is empty or only whitespace, and the password error "Enter your password." when the password is empty. | `fe-unit: validateLogin › empty fields` |
| UI-113 | `validateLogin` returns `{ ok: true }` for any non-empty email and password, with no format, length or byte checks, so the UI reveals no rules at login (AUTH-11, D-50). | `fe-unit: validateLogin › accepts any non-empty input` |
| UI-150 | The login page shows a labelled Email field, a labelled Password field of type `password`, a "Log in" button and a link to the register page. | `fe: LoginPage › renders labelled fields, button and register link` |
| UI-151 | Submitting the login form with both fields empty shows the `validateLogin` messages for email and password and sends no request (UI-112). | `fe: LoginPage › empty submit shows both messages and sends nothing` |
| UI-152 | An email of only spaces counts as empty on the login form: the email message is shown and no request is sent (UI-112). | `fe: LoginPage › whitespace email counts as empty` |
| UI-153 | A password of only spaces is not trimmed on the login form, so no password message is shown for it (UI-112, UI-113). | `fe: LoginPage › whitespace password is not trimmed` |
| UI-154 | On the login form, a field with an error has `aria-invalid="true"` and an `aria-describedby` pointing at the id of its message; a field without an error has neither attribute. | `fe: LoginPage › field errors are associated with their fields` |
| UI-155 | A valid login submit sends one `POST /api/auth/login` through `request()` with the email trimmed and the password exactly as typed, surrounding spaces included. | `fe: LoginPage › sends trimmed email and untouched password` |
| UI-156 | While the login request is pending, the "Log in" button is disabled, and no further submit of the form (a click, Enter, or a submit event fired directly on the form) sends a second request. | `fe: LoginPage › duplicate submit sends one request` |
| UI-157 | A failed login request shows `messageForError` of the failure in a `role="alert"` element placed before the form (UI-06, UI-84..UI-89). | `fe: LoginPage › failure message is an alert above the form` |
| UI-158 | A `422 VALIDATION_ERROR` from login shows the server's message (UI-86). | `fe: LoginPage › validation error shows the server message` |
| UI-159 | A `500 INTERNAL_ERROR` from login shows the fixed `INTERNAL_ERROR` message, never the server's text (UI-89, D-62). | `fe: LoginPage › internal error shows the fixed message` |
| UI-160 | A network failure during login shows the network message (UI-88). | `fe: LoginPage › network failure shows the network message` |
| UI-161 | After a failed login request the "Log in" button is enabled again (UI-156). | `fe: LoginPage › button is enabled again after a failure` |
| UI-162 | Submitting the login form again clears the previous failure message. | `fe: LoginPage › resubmit clears the old failure message` |
| UI-163 | When the session has expired (`sessionExpired` is `true`, UI-141), the login page shows the notice "Your session has expired. Please log in again." (`SESSION_EXPIRED_NOTICE`) in a `role="status"` element; otherwise no such notice is shown. | `fe: LoginPage › session-expired notice only after an expiry` |
| UI-164 | When a later login submit passes `validateLogin`, the field messages and their `aria-invalid` / `aria-describedby` attributes from the previous attempt are removed. | `fe: LoginPage › a passing submit clears old field errors` |
| UI-165 | The register page's Password field is of type `password`, and the page has a link to the login page (UI-01). | `fe: RegisterPage › password field type and login link` |
| UI-166 | Submitting the register form with an empty or whitespace-only email and an empty password shows the `validateRegistration` messages for both fields and sends no request (UI-107, UI-109). | `fe: RegisterPage › empty submit shows both messages and sends nothing` |
| UI-167 | On the register form, a field with an error has `aria-invalid="true"` and an `aria-describedby` pointing at the id of its message; a field without an error has neither attribute. | `fe: RegisterPage › field errors are associated with their fields` |
| UI-168 | A password over 72 bytes in UTF-8 shows the `validateRegistration` 72-byte message on the register form and sends no request (UI-111, D-50). | `fe: RegisterPage › password over 72 bytes is rejected` |
| UI-169 | The register form does not trim the password: surrounding spaces count towards its length (UI-109). | `fe: RegisterPage › password is not trimmed` |
| UI-170 | A valid register submit sends one `POST /api/auth/register` through `request()` with the email trimmed and the password exactly as typed, surrounding spaces included. | `fe: RegisterPage › sends trimmed email and untouched password` |
| UI-171 | While the register request is pending, the "Register" button is disabled, and no further submit of the form (a click, Enter, or a submit event fired directly on the form) sends a second request. | `fe: RegisterPage › duplicate submit sends one request` |
| UI-172 | A failed register request shows `messageForError` of the failure in a `role="alert"` element placed before the form; the user stays on the register page and no token is stored (UI-04, UI-84..UI-89). | `fe: RegisterPage › failure message is an alert above the form` |
| UI-173 | A `422 VALIDATION_ERROR` from register shows the server's message (UI-86). | `fe: RegisterPage › validation error shows the server message` |
| UI-174 | A `500 INTERNAL_ERROR` from register shows the fixed `INTERNAL_ERROR` message, never the server's text (UI-89, D-62). | `fe: RegisterPage › internal error shows the fixed message` |
| UI-175 | A network failure during register shows the network message (UI-88). | `fe: RegisterPage › network failure shows the network message` |
| UI-176 | After a failed register request the "Register" button is enabled again (UI-171). | `fe: RegisterPage › button is enabled again after a failure` |
| UI-177 | Submitting the register form again clears the previous failure message. | `fe: RegisterPage › resubmit clears the old failure message` |
| UI-178 | When a later register submit passes `validateRegistration`, the field messages and their `aria-invalid` / `aria-describedby` attributes from the previous attempt are removed. | `fe: RegisterPage › a passing submit clears old field errors` |

### Dashboard, search and booking

| ID | Requirement | Test |
|----|-------------|------|
| UI-10 | Dashboard renders upcoming event cards with name, venue, category, date/time, price, and available seats. | `fe: DashboardPage › renders event cards with all details` |
| UI-11 | Dashboard provides loading, empty ("No upcoming events"), and error (with retry) states. | `fe: DashboardPage › shows loading, empty and error states` |
| UI-12 | Event filters send selected `name`, `venue`, `category`, `date_from`/`date_to`, and `min_price`/`max_price` params to search. | `fe: EventFilters › sends selected filters to search API` |
| UI-13 | Filter form rejects inverted date or price ranges before calling the API (D-16). | `fe-unit: validateFilters › rejects inverted date and price ranges`, `fe: EventFilters › shows the range error and does not search` |
| UI-14 | Clearing filters resets inputs and reloads upcoming events. | `fe: EventFilters › clear resets to full list` |
| UI-15 | `canBook(event, now)` returns `false` when `seats_available <= 0` or `now >= starts_at`, and `true` otherwise (D-10). | `fe-unit: canBook › sold out / started / bookable` |
| UI-16 | Book button is disabled and shows "Sold out" or "Started" when `canBook` is `false`. | `fe: EventCard › disables Book when sold out or started` |
| UI-17 | Booking dialog restricts ticket quantity to whole numbers from `1` up to `seats_available` (D-29, D-32). | `fe: BookingDialog › quantity limited to 1..max` |
| UI-18 | Retired: replaced by UI-92 and UI-93 (`totalCents`). Was: booking dialog computes `total_price` (`price * tickets`) without floating-point rounding errors (D-38). | — |
| UI-19 | Successful booking shows confirmation and refreshes event seat availability (D-45). | `fe: BookingDialog › success shows confirmation and refreshes seats` |
| UI-20 | Booking error displays a clear message and refreshes event data (D-45). | `fe: BookingDialog › shows server error and refreshes event` |
| UI-21 | Confirm button is disabled while a booking request is in flight so double-clicking sends one request. | `fe: BookingDialog › double click sends one request` |
| UI-22 | Event dates and times are formatted in the browser's local time zone (D-41). | `fe-unit: formatEventDate › formats in local zone` |

### My bookings

| ID | Requirement | Test |
|----|-------------|------|
| UI-30 | My Bookings lists each booking's event details, ticket count, total price, booked time, and status (D-35, D-40). | `fe: MyBookingsPage › renders bookings` |
| UI-31 | My Bookings provides loading, empty ("You have no bookings"), and error states. | `fe: MyBookingsPage › shows loading, empty and error states` |
| UI-32 | `canCancel(booking, now)` returns `true` only when status is `confirmed` and `now < event.starts_at` (D-10). | `fe-unit: canCancel › confirmed+future / cancelled / started` |
| UI-33 | Cancel action is rendered only when `canCancel(booking, now)` is `true`. | `fe: BookingRow › shows Cancel only when cancellable` |
| UI-34 | Cancelling prompts for confirmation (D-44), marks the booking `cancelled`, and hides the Cancel action. | `fe: BookingRow › cancel updates status` |
| UI-35 | Cancel failure shows an error message and refreshes the bookings list (D-45). | `fe: BookingRow › shows cancel error` |
| UI-36 | Cancel button is disabled while a cancel request is in flight so double-clicking sends one request. | `fe: BookingRow › double click sends one cancel` |

### Admin

| ID | Requirement | Test |
|----|-------------|------|
| UI-40 | Admin navigation and pages are restricted to admins; non-admins are redirected away. | `fe: AdminRoute › hides and guards admin pages for non-admins` |
| UI-41 | Create-event form has labelled fields for event attributes and validates required/valid inputs before submit. | `fe: EventForm › validates required fields` |
| UI-42 | Duplicate event code error (`EVENT_CODE_TAKEN`) is displayed on the code field. | `fe: EventForm › shows code taken error on code field` |
| UI-43 | Edit-event form pre-populates editable fields and omits `seats_available` as an editable input (D-23). | `fe: EditEventPage › prefilled, seats not editable` |
| UI-44 | Delete action asks for confirmation (D-44), removes deleted events, and surfaces errors such as `EVENT_HAS_BOOKINGS` (D-26). | `fe: AdminEventList › delete confirms and handles errors` |
| UI-45 | Add-seats form accepts whole numbers `>= 1` and displays the updated seat count on success. | `fe: AddSeatsForm › validates and updates count` |
| UI-46 | Admin form submit buttons are disabled while a request is in flight to prevent duplicate submissions. | `fe: EventForm › double click sends one request` |

### Cross-cutting

| ID | Requirement | Test |
|----|-------------|------|
| UI-50 | UI components access the backend exclusively through `src/api/`, attaching the bearer token and parsing `{"error": {"code", "message"}}`. | `fe: api client › adds token and maps error body` |
| UI-51 | Pages remain usable at `375px` width with no horizontal overflow (D-47). | Manual check at 375px, 768px, and 1280px with screenshots in README |
| UI-52 | Form inputs have accessible labels and interactive controls have accessible names. | Verified via RTL queries in UI tests |
| UI-53 | UI disabled states are UX only; backend enforces all authorization, capacity, and timing rules. | Backend `AUTH`, `EVT`, `BKG`, and `CAN` tests |

### Ticket state

| ID | Requirement | Test |
|----|-------------|------|
| UI-54 | `ticketState(event, now)` returns `started` when `now >= starts_at`, whatever the seat count (D-10, D-56). | `fe-unit: ticketState › started wins over seats` |
| UI-55 | `ticketState(event, now)` returns `sold_out` when the event has not started and `seats_available` is `0` (D-11). | `fe-unit: ticketState › sold out at 0 seats` |
| UI-56 | `ticketState(event, now)` returns `low_stock` when the event has not started and `seats_available` is from `1` to `9` (D-60). | `fe-unit: ticketState › low stock below 10 seats` |
| UI-57 | `ticketState(event, now)` returns `available` when the event has not started and `seats_available` is `10` or more (D-60). | `fe-unit: ticketState › available at 10 seats or more` |
| UI-96 | `seatsLabel(seats)` returns `"0 seats left"` when `seats` is `0`. | `fe-unit: seatsLabel › zero seats` |
| UI-97 | `seatsLabel(seats)` returns `"Only N left"` when `seats` is from `1` to `9` (e.g. `1` → `"Only 1 left"`, `9` → `"Only 9 left"`) (D-60). | `fe-unit: seatsLabel › only N left below 10 seats` |
| UI-98 | `seatsLabel(seats)` returns `"N seats left"` when `seats` is `10` or more (e.g. `10` → `"10 seats left"`) (D-60). | `fe-unit: seatsLabel › N seats left at 10 seats or more` |

### Booking

| ID | Requirement | Test |
|----|-------------|------|
| UI-58 | The quantity field accepts only whole numbers from `1` to the event's `seats_available`; any other value shows an inline error and disables Confirm (D-29, D-61). | `fe: BookingDialog › rejects quantity outside 1..seats left` |
| UI-59 | The total updates live as the quantity changes, computed in integer cents and shown in INR (D-57, D-58). | `fe: BookingDialog › total follows quantity` |
| UI-60 | Double-clicking Confirm, or pressing Enter twice, sends exactly one booking request. | `fe: BookingDialog › duplicate submit sends one request` |
| UI-61 | A booking error is shown by its code: `INSUFFICIENT_SEATS` and `EVENT_ALREADY_STARTED` get their own messages; any other code shows the server's `message` (D-56). | `fe: BookingDialog › shows message for each error code` |
| UI-221 | `BookingDialog` is a `Dialog` titled "Book tickets" (UI-214). It shows the event's name, a field labelled "Tickets" holding `1`, and a "Confirm" button. | `fe: BookingDialog › opens at one ticket` |
| UI-222 | Buttons "Remove a ticket" and "Add a ticket" change the quantity by `1`. "Remove a ticket" is disabled at `1` and "Add a ticket" at `seats_available`, and both are disabled while the typed quantity is invalid (UI-58, D-61). | `fe: BookingDialog › stepper stays within 1..seats left` |
| UI-223 | While the quantity is invalid (UI-58), no total is shown, so a wrong or outdated amount is never on screen. | `fe: BookingDialog › no total for an invalid quantity` |
| UI-224 | Confirming sends one `POST /api/events/{event id}/book` with the body `{"tickets": n}`, `n` a number, and the stored bearer token (UI-50, D-32). | `fe: BookingDialog › posts the ticket count with the token` |
| UI-225 | The confirmation of UI-19 replaces the form with a tear-off receipt: the heading "Booking confirmed", which takes focus, then the event's name, venue and local date and time (D-41), the ticket count, the total from the server's `total_price` (D-38, D-58) and the booking `id`. | `fe: BookingDialog › shows the receipt for a booking` |
| UI-226 | After a failed booking the message (UI-61) is an alert, the typed quantity stays and "Confirm" is enabled again; submitting again clears the old message. | `fe: BookingDialog › can be resubmitted after a failure` |
| UI-227 | While a booking is in flight, closing and reopening the same `BookingDialog` cannot send a second one: "Confirm" stays disabled and no submit of the form sends a request, until the server answers (UI-60). | `fe: BookingDialog › reopening cannot book twice` |
| UI-228 | On the dashboard, the "Book" button of a bookable event (UI-16) opens `BookingDialog` for that event; closing it leaves the list as it was. | `fe: DashboardPage › Book opens the drawer for that event` |
| UI-229 | After a booking attempt (D-45) `DashboardPage` sends the last search again and updates the seat counts in the cards and the drawer, without showing the loading state or closing the drawer. | `fe: DashboardPage › refreshes seats after a booking` |
| UI-79 | `canBook(event, quantity, now)` returns `{ ok: false, reason: 'EVENT_STARTED' }` when `now >= starts_at`, whatever the seat count or quantity (D-10, D-56). | `fe-unit: canBook › started event cannot be booked` |
| UI-80 | `canBook(event, quantity, now)` returns `{ ok: false, reason: 'SOLD_OUT' }` when the event has not started and `seats_available` is `0` (D-11, D-56). | `fe-unit: canBook › sold out event cannot be booked` |

### My bookings

| ID | Requirement | Test |
|----|-------------|------|
| UI-62 | The "All" filter shows every booking, newest first (D-35). | `fe-unit: filterBookings › all keeps every booking` |
| UI-63 | The "Confirmed" filter shows bookings with status `confirmed` whose event has not started (D-10). | `fe-unit: filterBookings › confirmed is confirmed and upcoming` |
| UI-64 | The "Cancelled" filter shows bookings with status `cancelled`. | `fe-unit: filterBookings › cancelled` |
| UI-65 | The "Past" filter shows bookings whose event has started (`now >= event.starts_at`), whatever their status (D-10). | `fe-unit: filterBookings › past is started events` |
| UI-66 | Clicking Cancel opens a confirm step; no request is sent until the user confirms, and dismissing sends nothing (D-44). | `fe: BookingRow › cancel needs confirmation` |
| UI-67 | A cancelled booking shows a "VOID" mark as text on its ticket. | `fe: BookingRow › cancelled booking shows VOID` |
| UI-81 | `canCancel(booking, now)` returns `true` when the booking's status is `confirmed` and its event has not started (`now < event.starts_at`) (D-10). | `fe-unit: canCancel › confirmed and upcoming can be cancelled` |
| UI-82 | `canCancel(booking, now)` returns `false` when the booking's event has started (`now >= event.starts_at`), whatever the booking's status (D-10). | `fe-unit: canCancel › started event cannot be cancelled` |
| UI-83 | `canCancel(booking, now)` returns `false` when the booking's status is `cancelled`. | `fe-unit: canCancel › cancelled booking cannot be cancelled again` |

### My bookings page

`MyBookingsPage` shows the signed-in user's bookings (UI-30, UI-31) and the status and time filters (UI-62 to UI-65). Cancelling is not part of this slice.

| ID | Requirement | Test |
|----|-------------|------|
| UI-230 | A signed-in user who opens `/bookings` sees the `Header` and the `MyBookingsPage`; a signed-out visitor is sent to the login page (UI-08). | `fe: App › /bookings serves My Bookings to a signed-in user only` |
| UI-231 | When `MyBookingsPage` opens it sends one `GET /api/bookings/me` with the stored bearer token and lists the bookings in the order the server returns them, newest first (BKG-34, D-35). | `fe: MyBookingsPage › loads my bookings on open` |
| UI-232 | Each booking shows the event's name as a heading, the venue, the event's start and the booked time in local time (D-41), the ticket count, the server's `total_price` in INR (D-38, D-58), and its status as the text "Confirmed" or "Cancelled" (UI-78). | `fe: MyBookingsPage › formats a booking` |
| UI-233 | Buttons "All", "Confirmed", "Cancelled" and "Past", in a group labelled "Filter bookings", choose which bookings are listed (UI-62 to UI-65). "All" is chosen on open, the chosen button has `aria-pressed="true"`, choosing sends no request, and "Past" and "Confirmed" are judged at the time the bookings arrived. A filter that matches nothing says "No bookings match this filter". | `fe: MyBookingsPage › filters the list` |

### Cancelling a booking

`BookingRow` is one booking on My Bookings: its ticket (UI-232) and the cancel action (UI-33 to UI-36, UI-66, UI-67).

| ID | Requirement | Test |
|----|-------------|------|
| UI-234 | The "Cancel" button of a `BookingRow` opens a `Dialog` (UI-214) titled "Cancel booking?" that names the event and the ticket count, with the buttons "Yes, cancel" and "Keep booking". "Keep booking", "Close" and Escape dismiss it (UI-66). "Yes, cancel" closes it. | `fe: BookingRow › asks to confirm the cancel` |
| UI-235 | Confirming sends one `POST /api/bookings/{booking id}/cancel` with the stored bearer token and no body. When the server answers, success or error, `BookingRow` asks for the bookings to be reloaded (D-45). "Cancel" is disabled from confirming until an error answer arrives; after a success it stays disabled until the reloaded booking replaces it. An error is shown with `messageForError` as an alert in that row. | `fe: BookingRow › sends the cancel request` |
| UI-236 | `MyBookingsPage` lists each booking as a `BookingRow`, judging `canCancel` at the time the bookings arrived. A reload asked for by a row sends `GET /api/bookings/me` again and replaces the list without showing the loading state, keeping the chosen filter. | `fe: MyBookingsPage › reloads after a cancel` |
| UI-237 | Confirming a cancel again after a failure removes the earlier error message from the row. | `fe: BookingRow › retry clears the old error` |
| UI-238 | A reload response that arrives after the response to a later reload is ignored, so a cancelled booking does not show as confirmed again. | `fe: MyBookingsPage › ignores a late reload` |
| UI-239 | A booking of one ticket reads "1 ticket", on the row and in the confirm dialog; any other count reads "N tickets". | `fe: BookingRow › says 1 ticket` |
| UI-240 | The "VOID" mark of a cancelled booking (UI-67) is drawn in the theme's vermilion (the `vermilion` colour in `index.css`, which reserves it for this). The colour only adds emphasis: the word "VOID" and the status "Cancelled" say it without colour (UI-78). | `fe: BookingRow › VOID is vermilion` |
| UI-241 | An error from a failed cancel (UI-235) is still shown in its row after the reload it asked for has arrived. | `fe: MyBookingsPage › keeps the cancel error after reload` |

### Session

| ID | Requirement | Test |
|----|-------------|------|
| UI-68 | A `401` with code `UNAUTHORIZED` from any API call clears the token from `sessionStorage` and sends the user to login (D-55). | `fe: api client › 401 UNAUTHORIZED logs the user out` |
| UI-114 | A `401` with code `INVALID_CREDENTIALS` (a failed login) does not call the unauthorized handler, so it does not clear the session or send the user to login. | `fe-api: request › 401 INVALID_CREDENTIALS does not call the unauthorized handler` |
| UI-69 | Admin routes render only when the token's role is `admin`; a signed-in user with any other role is redirected to the dashboard at `/` (D-04). | `fe: AdminRoute › only role admin gets in` |
| UI-99 | `roleFromToken(token)` returns the token's `role` claim when it is `"admin"` or `"user"` (D-04). The browser never verifies the signature; the server enforces every rule (D-56). | `fe-unit: roleFromToken › returns admin or user` |
| UI-100 | `roleFromToken(token)` returns `null` when the payload has no `role` claim or the role is neither `"admin"` nor `"user"`. | `fe-unit: roleFromToken › missing or unknown role is null` |
| UI-101 | `roleFromToken(token)` returns `null` when the token is malformed: not three dot-separated segments, or a payload that is not base64url-encoded JSON. | `fe-unit: roleFromToken › malformed token is null` |
| UI-102 | `roleFromToken` and `isTokenExpired` decode the payload as base64url: `-` and `_` are read as `+` and `/`, and missing `=` padding is accepted. | `fe-unit: token payload › decodes base64url without padding` |
| UI-103 | `isTokenExpired(token, now)` returns `false` when the `exp` claim (seconds since the epoch) is after `now`. | `fe-unit: isTokenExpired › future exp is not expired` |
| UI-104 | `isTokenExpired(token, now)` returns `true` when the `exp` claim is at or before `now` (same rule as the server, AUTH-14). | `fe-unit: isTokenExpired › exp at or before now is expired` |
| UI-105 | `isTokenExpired(token, now)` returns `true` when the token is malformed or has no `exp` claim (fail closed). | `fe-unit: isTokenExpired › malformed or missing exp is expired` |
| UI-126 | `getToken()` returns `null` when no token is stored. | `fe-unit: session › getToken is null when nothing is stored` |
| UI-127 | `setToken(token)` stores the token in `sessionStorage` under one exported key and never writes to `localStorage` (D-55, UI-05). | `fe-unit: session › setToken stores in sessionStorage only` |
| UI-128 | `getToken()` returns the stored token while it has not expired (UI-103). | `fe-unit: session › getToken returns an unexpired token` |
| UI-129 | `getToken()` returns `null` and removes the stored token when it has expired (UI-104, D-55). | `fe-unit: session › expired token is null and removed` |
| UI-130 | `getToken()` returns `null` and removes the stored value when it is malformed (fail closed, UI-105). | `fe-unit: session › malformed token is null and removed` |
| UI-131 | `clearSession()` removes the stored token (UI-07). | `fe-unit: session › clearSession removes the token` |
| UI-132 | `getRole()` returns `roleFromToken` of the current token, and `null` when there is no valid token: none stored, expired or malformed (UI-99, UI-100). | `fe-unit: session › getRole follows the current token` |
| UI-133 | Calling `setToken` twice keeps only the last token. | `fe-unit: session › setToken replaces the previous token` |
| UI-134 | `getRole()` removes an expired or malformed stored token, as `getToken()` does (UI-129, UI-130). | `fe-unit: session › getRole removes an expired or malformed token` |
| UI-135 | `clearSession()` removes only the token key and leaves every other `sessionStorage` entry in place. | `fe-unit: session › clearSession leaves other keys alone` |
| UI-136 | With no token stored, `useSession()` reports `isAuthenticated` `false`, `role` `null` and `sessionExpired` `false`. | `fe: SessionProvider › nothing stored is signed out` |
| UI-137 | With a valid token stored at mount, `useSession()` reports `isAuthenticated` `true` and the token's role (`admin` or `user`). The role only shows or hides UI; the server stays authoritative (D-56). | `fe: SessionProvider › valid stored token is signed in with its role` |
| UI-138 | With an expired token stored at mount, `useSession()` reports not authenticated and the token is removed from `sessionStorage` (UI-129). | `fe: SessionProvider › expired stored token is signed out and removed` |
| UI-139 | `signIn(token)` stores the token with `setToken` and updates the state: authenticated, the token's role, `sessionExpired` `false` (UI-05). | `fe: SessionProvider › signIn stores the token and signs in` |
| UI-140 | `signOut()` clears the stored token and the state; `sessionExpired` stays `false`, because a logout is not an expiry (UI-07). | `fe: SessionProvider › signOut clears the session without marking it expired` |
| UI-141 | A `401` with code `UNAUTHORIZED` from `request()` while signed in clears the stored token and the state and sets `sessionExpired` to `true` (UI-09, UI-68, UI-124). | `fe: SessionProvider › 401 UNAUTHORIZED ends the session as expired` |
| UI-142 | A `401` with code `INVALID_CREDENTIALS` from `request()` leaves the session unchanged (UI-114). | `fe: SessionProvider › 401 INVALID_CREDENTIALS leaves the session alone` |
| UI-143 | `signIn` after an expiry resets `sessionExpired` to `false`. | `fe: SessionProvider › signIn after expiry clears sessionExpired` |
| UI-144 | `useSession()` called outside a `SessionProvider` throws an `Error` whose message names `SessionProvider`. | `fe: useSession › outside a SessionProvider throws` |
| UI-145 | After `SessionProvider` unmounts, a `401` with code `UNAUTHORIZED` from `request()` no longer clears the stored token; the provider puts a no-op unauthorized handler back on unmount. | `fe: SessionProvider › after unmount a 401 no longer clears the token` |
| UI-146 | `ProtectedRoute` renders its child routes when the user is signed in. | `fe: ProtectedRoute › signed-in user sees the protected page` |
| UI-147 | When the user signs out while a protected page is shown, `ProtectedRoute` sends them to login (UI-07, UI-140). | `fe: ProtectedRoute › signOut on a protected page goes to login` |
| UI-148 | When a `401` with code `UNAUTHORIZED` from `request()` ends the session while a protected page is shown, `ProtectedRoute` sends the user to login (UI-09, UI-68, UI-141). | `fe: ProtectedRoute › 401 UNAUTHORIZED on a protected page goes to login` |
| UI-149 | `AdminRoute` sends a signed-out user (no role) to `/login` and never renders the admin page (fail closed). | `fe: AdminRoute › signed-out user goes to login` |

### App shell

`Header` is the navigation bar of the app shell. UI-07 (logout) is also specified on it.

| ID | Requirement | Test |
|----|-------------|------|
| UI-179 | For a signed-in user, `Header` shows a navigation landmark named "Main" with a link "Events" to `/` and a link "My bookings" to `/bookings`, and a "Log out" button. | `fe: Header › signed-in user sees the main links and log out` |
| UI-180 | `Header` shows a link "Admin" to `/admin` only when the role is `admin`; a user with role `user` does not get it. This is UX only, the server enforces the role (UI-40, D-56). | `fe: Header › admin link only for admins` |
| UI-181 | For a signed-out user, `Header` shows no "Events", "My bookings" or "Admin" link and no "Log out" button. | `fe: Header › signed-out user gets no navigation` |
| UI-182 | The link for the current page has `aria-current="page"`; the other links do not. On `/bookings`, "Events" is not marked current. | `fe: Header › marks only the current page` |
| UI-183 | `App` serves the login page at `/login` and the register page at `/register`, both inside one session provider. | `fe: App › serves the login and register pages` |
| UI-184 | A signed-out visitor who opens `/` is sent to the login page (UI-08). | `fe: App › signed-out visitor to / lands on login` |
| UI-185 | A signed-in user who opens `/` stays there and sees the `Header`. The events list itself comes in a later slice. | `fe: App › signed-in user sees the header` |
| UI-186 | The running app serves `App` at every path, so opening a page such as `/register` directly shows that page. | `fe: main › opening /register directly shows the register page` |

### Ticket card

`EventCard` draws one event as a ticket: a date column, a middle text block and a right-hand stub. `now` is passed in; the card never reads the clock. The Book button (UI-16) is not part of this slice.

| ID | Requirement | Test |
|----|-------------|------|
| UI-187 | The date column shows the event's start date and time in the browser's local time zone, in a `<time>` element whose `dateTime` is `starts_at`. It comes from `formatEventDate` (UI-22), which gives day, short month, year and 24-hour time, e.g. `1`, `Jan`, `2027`, `01:30` (D-41, D-59). | `fe: EventCard › shows the local date and time` |
| UI-188 | The middle block shows the event name as a heading, then the venue and the category. | `fe: EventCard › shows name, venue and category` |
| UI-189 | The stub shows the ticket price as INR through `formatINR`, so the currency symbol comes from the single constant (`"1500.00"` → `"₹1,500.00"`) (D-57, D-58). | `fe: EventCard › shows the price in INR` |
| UI-190 | For an event that has not started and has from `1` to `9` seats, the stub says `"Only N left"` in text. The card has no seat bar (no `progressbar` or `meter`) (D-60). | `fe: EventCard › low stock is said in text, with no seat bar` |
| UI-191 | The stub says `"Sold out"` in text when an upcoming event has no seats, and `"Started"` once the event has started, whatever the seat count, so status is never shown by colour alone (D-10, UI-78). | `fe: EventCard › says Sold out and Started in text` |
| UI-192 | A dashed perforation with two notches separates the stub from the rest of the card. It is decoration and is hidden from screen readers. | Manual check at 375px, 768px and 1280px |
| UI-193 | For an event that has not started and has `10` or more seats, the stub says `"N seats left"` (D-60). | `fe: EventCard › shows the seat count at 10 seats or more` |

### Hero and filters

`Hero` is the banner above the events list. `EventFilters` is the search and filter form (UI-12, UI-14). It makes no request itself: it reports the chosen filters through `onSearch`, and the dashboard will call the search API with them in a later slice. The inverted-range check (UI-13) and placing both on `/` are not part of this slice.

| ID | Requirement | Test |
|----|-------------|------|
| UI-194 | `Hero` shows a level-1 heading "Find your next event" and the line "Search upcoming events and book your tickets." | `fe: Hero › shows the heading and tagline` |
| UI-195 | `EventFilters` has a search box labelled "Search events" for the event name. Typing calls nothing; submitting with Enter or the "Search" button calls `onSearch` once with `name` trimmed (D-46). | `fe: EventFilters › searches by name only on submit` |
| UI-196 | A filter left empty or holding only spaces is not included in what `onSearch` receives. | `fe: EventFilters › leaves empty filters out` |
| UI-197 | The date fields are grouped under a label that says they are UTC days (D-16, D-59). | `fe: EventFilters › says the date filters are UTC days` |
| UI-198 | Submitting `EventFilters` does not reload the page: the form's default submission is prevented. | `fe: EventFilters › does not reload the page on submit` |
| UI-199 | Every filter `onSearch` receives is trimmed, not only `name` (UI-195). | `fe: EventFilters › trims every filter` |
| UI-200 | "From" and "To" are date inputs, so they report `YYYY-MM-DD` (D-16); "Minimum price" and "Maximum price" are number inputs. | `fe: EventFilters › uses date and number inputs` |

### Dashboard search wiring

`DashboardPage` shows `Hero`, `EventFilters` and one `EventCard` per result (UI-10, UI-11). It calls the search API through `request()` with the stored token. A search runs when the form is submitted, not while typing (D-46, UI-195). Dates are sent as entered, as UTC days (D-59).

| ID | Requirement | Test |
|----|-------------|------|
| UI-201 | When `DashboardPage` opens it sends one `GET /api/events/search` with no query string and the bearer token, which returns the upcoming events (EVT-37). | `fe: DashboardPage › loads upcoming events on open` |
| UI-202 | A filter submit sends `GET /api/events/search` with the filters from `EventFilters` as URL-encoded query parameters of the same names, and the results replace the cards. "Retry" (UI-11) repeats the last search with the same filters. | `fe: DashboardPage › searches with the submitted filters` |
| UI-203 | A response to an earlier search that arrives after a later search was started is ignored. | `fe: DashboardPage › ignores a late response from an older search` |
| UI-204 | A signed-in user who opens `/` sees the `Header` and the `DashboardPage`. | `fe: App › signed-in user sees the events on /` |
| UI-205 | Submitting the same filters again sends a new search. | `fe: DashboardPage › searches again for unchanged filters` |
| UI-206 | While a later search is pending, the loading state replaces the earlier results (UI-11). | `fe: DashboardPage › shows loading during a new search` |
| UI-207 | A failed search shows `messageForError` of the failure, so a `500` never shows the server's text (UI-89). | `fe: DashboardPage › shows the fixed message for a server error` |
| UI-208 | Each card's state is judged at the time its results arrived, so an event that had started by then says "Started" (UI-191). | `fe: DashboardPage › marks a started event` |
| UI-209 | `DashboardPage` shows the `Hero` (UI-194). | `fe: DashboardPage › shows the hero` |
| UI-210 | While `EventFilters` is told a search is pending, the "Search" button is disabled and no submit of the form (a click, Enter, or a submit event fired directly on the form) calls `onSearch`. "Clear" stays enabled, so a slow search can be abandoned (UI-203). | `fe: EventFilters › blocks submit while pending` |
| UI-211 | `DashboardPage` marks `EventFilters` pending from the start of any search, the first load and "Retry" included, until the latest search succeeds or fails. | `fe: DashboardPage › disables Search while a search is pending` |
| UI-212 | When a search returns no events, "No upcoming events" appears in the same `role="status"` element that showed the loading message, so a screen reader announces it (UI-11). | `fe: DashboardPage › announces the empty result` |
| UI-213 | "No upcoming events" is shown only when the latest search succeeded with no events, never beside results or an error (UI-11). | `fe: DashboardPage › shows the empty message only for an empty result` |

### Error messages

`messageForError(failure)` turns an API failure into one sentence for the user. `401` handling is not part of it (UI-68).

| ID | Requirement | Test |
|----|-------------|------|
| UI-84 | `messageForError` returns "Not enough seats are left. Reduce the number of tickets and try again." for `INSUFFICIENT_SEATS`, whatever the server's `message` (D-56). | `fe-unit: messageForError › insufficient seats has its own message` |
| UI-85 | `messageForError` returns "This event has already started." for `EVENT_ALREADY_STARTED`, whatever the server's `message` (D-56). | `fe-unit: messageForError › event already started has its own message` |
| UI-86 | `messageForError` returns the server's `message` unchanged for any other code when that message is non-empty (e.g. `EMAIL_TAKEN`). | `fe-unit: messageForError › other codes show the server message` |
| UI-87 | `messageForError` returns "Something went wrong. Please try again." when a code without its own message comes with no `message` or an empty one. | `fe-unit: messageForError › missing message falls back to generic text` |
| UI-88 | `messageForError` returns "Can't reach the server. Check your connection and try again." for a network failure (no response at all). | `fe-unit: messageForError › network failure` |
| UI-89 | `messageForError` returns "Something went wrong on our side. Please try again in a moment." for `INTERNAL_ERROR` and never the server's text (D-62). | `fe-unit: messageForError › internal error hides server text` |

### API client

`request(path, { method, body?, token? })` in `src/api/client.ts` is the only place that calls `fetch` (UI-50). Failures are thrown as `ApiRequestError`, carrying an `ApiFailure` and the HTTP status.

| ID | Requirement | Test |
|----|-------------|------|
| UI-115 | `request` calls `fetch` once at `API_URL` + `path` with the given method. | `fe-api: request › calls fetch at API_URL + path with the method` |
| UI-116 | `request` sends `body` as JSON with `Content-Type: application/json` only when a body is given; without one it sends no body and no `Content-Type`. | `fe-api: request › JSON body and Content-Type only when there is a body` |
| UI-117 | `request` sends `Authorization: Bearer <token>` only when a token is given. | `fe-api: request › bearer token only when a token is given` |
| UI-118 | A `2xx` response with a JSON body resolves to the parsed value. | `fe-api: request › 2xx returns the parsed JSON` |
| UI-119 | A `204` response resolves to `undefined`. | `fe-api: request › 204 returns undefined` |
| UI-120 | An error response with the body `{"error": {"code", "message"}}` throws `ApiRequestError` with `failure` `{ kind: 'api', code, message }` and the response's HTTP status. | `fe-api: request › error body becomes ApiRequestError with code, message and status` |
| UI-121 | An error response whose body is not `{"error": {"code", "message"}}` throws `ApiRequestError` with `failure` `{ kind: 'api', code: 'UNKNOWN_ERROR' }`, no message, and the response's HTTP status. | `fe-api: request › unexpected error body becomes UNKNOWN_ERROR` |
| UI-122 | A `2xx` response whose body is not valid JSON throws `ApiRequestError` with `failure` `{ kind: 'api', code: 'UNKNOWN_ERROR' }`, no message, and the response's HTTP status. | `fe-api: request › 2xx with invalid JSON becomes UNKNOWN_ERROR` |
| UI-123 | When `fetch` itself rejects (no response), `request` throws `ApiRequestError` with `failure` `{ kind: 'network' }` and status `0`. | `fe-api: request › fetch rejection becomes a network failure` |
| UI-124 | A `401` with code `UNAUTHORIZED` calls the handler set with `setUnauthorizedHandler` exactly once and still throws the `ApiRequestError` (UI-09, UI-68). | `fe-api: request › 401 UNAUTHORIZED calls the handler once and throws` |
| UI-125 | Error statuses other than `401` (`403`, `404`, `405`, `409`, `422`, `500`) do not call the unauthorized handler. | `fe-api: request › other error statuses do not call the unauthorized handler` |

### Money

`src/domain/money.ts` turns the API's 2-decimal price strings into integer cents, multiplies in cents and formats cents as INR (D-38, D-57, D-58).

| ID | Requirement | Test |
|----|-------------|------|
| UI-90 | `toCents(price)` turns a 2-decimal price string into integer cents: `"1500.00"` → `150000`, `"0.10"` → `10`, `"0.01"` → `1`, `"0.00"` → `0`, `"99999999.99"` → `9999999999` (D-38, D-57). | `fe-unit: toCents › converts a 2-decimal string to cents` |
| UI-91 | `toCents(price)` throws for any string that is not digits, a dot and exactly two decimals (`"10"`, `"10.5"`, `"1,500.00"`, `""`, `"abc"`, `"-1.00"`) (D-38). | `fe-unit: toCents › rejects a malformed price` |
| UI-92 | `totalCents(unitCents, tickets)` returns `unitCents × tickets` as an integer (e.g. `1999 × 3 = 5997`) (D-57). | `fe-unit: totalCents › multiplies in integer cents` |
| UI-93 | `totalCents(unitCents, tickets)` throws when `tickets` is not a whole number of at least `1`. | `fe-unit: totalCents › rejects a ticket count that is not a whole number ≥ 1` |
| UI-94 | `formatINR(cents)` shows the INR symbol and always two decimals: `150000` → `"₹1,500.00"`, `5` → `"₹0.05"`, `0` → `"₹0.00"` (D-58). | `fe-unit: formatINR › symbol and two decimals` |
| UI-95 | `formatINR(cents)` uses Indian digit grouping: `123456700` → `"₹12,34,567.00"`, `9999999999` → `"₹9,99,99,999.99"` (D-58). | `fe-unit: formatINR › Indian grouping` |

### Admin actions

| ID | Requirement | Test |
|----|-------------|------|
| UI-70 | Submitting a valid create-event form creates the event and it appears in the admin list. | `fe: AdminEvents › create adds event to list` |
| UI-71 | Saving the edit-event form updates the event and the admin list shows the new values (D-22). | `fe: AdminEvents › edit shows new values` |
| UI-72 | Adding seats shows the event's new `seats_available` from the response (D-27). | `fe: AdminEvents › add seats shows new count` |
| UI-73 | Confirming delete removes the event from the admin list (D-44, D-49). | `fe: AdminEvents › delete removes event` |
| UI-74 | When delete returns `409 EVENT_HAS_BOOKINGS`, the UI says the event has bookings and cannot be deleted, and the event stays in the list (D-26). | `fe: AdminEvents › delete blocked by bookings shows message` |

### Admin events page

`AdminEventsPage` is served at `/admin` and lists the events an admin will manage. It calls the API through `request()` with the stored token. Admins see the same upcoming events as users (D-12). Create, edit, add seats and delete are not part of this slice.

| ID | Requirement | Test |
|----|-------------|------|
| UI-242 | `App` serves the `Header` and `AdminEventsPage` at `/admin` to an admin. A user with role `user` is sent to `/` and a signed-out visitor to `/login` (UI-69, UI-149). | `fe: App › serves /admin to admins only` |
| UI-243 | When `AdminEventsPage` opens it sends one `GET /api/events` with the bearer token (EVT-20, EVT-26). | `fe: AdminEventsPage › loads upcoming events with the token` |
| UI-244 | The events are shown in a table named "Events" with the column headers "Code", "Name", "Venue", "Category", "Starts", "Price" and "Seats", one row per event in the server's order. "Starts" is the local date and time (D-41, D-59), "Price" is in INR (D-57, D-58) and "Seats" is `seats_available`. | `fe: AdminEventsPage › lists events in a table` |
| UI-245 | `AdminEventsPage` shows "Loading events…" in a `role="status"` element while the request is pending, and "No upcoming events" in that same element when there are none. Neither state shows a table. | `fe: AdminEventsPage › shows loading and empty states` |
| UI-246 | A failed request shows `messageForError` of the failure in a `role="alert"` element, with a "Retry" button that sends the request again. | `fe: AdminEventsPage › shows the error and retries` |

### Admin create and edit event

Both forms are one `EventForm` in a `Dialog` on `AdminEventsPage`; the edit form of UI-43 is not a separate page. The backend has no `GET /api/events/{id}` (D-42 is not implemented), so the edit form is filled from the listed event. These rows add detail to UI-41, UI-42, UI-43, UI-46, UI-70 and UI-71.

| ID | Requirement | Test |
|----|-------------|------|
| UI-247 | A "Create event" button opens a `Dialog` titled "Create event" with empty labelled fields "Code", "Name", "Venue", "Category", "Starts", "Price" and "Seats"; "Category" suggests `concert`, `conference`, `sports` and `theatre` but accepts any text (D-17). Each row has a button named "Edit {event name}" that opens a `Dialog` titled "Edit event" filled with that event's values, without a "Seats" field (D-23). | `fe: AdminEventsPage › opens the create and edit forms` |
| UI-248 | "Code", "Name", "Venue" and "Category" are required after trimming and at most 20, 200, 200 and 50 characters (code points) after trimming (EVT-06, EVT-14, D-17, D-54). | `fe-unit: eventFieldErrors › text limits` |
| UI-249 | "Price" is required, digits with at most two decimals, from `0` to `99999999.99`; "Seats" is required, a whole number from `0` to `100000`; "Starts" is required (EVT-11, EVT-12, EVT-13, D-20, D-21, D-51). Whether the start is in the future is left to the server (D-56). | `fe-unit: eventFieldErrors › price, seats and start` |
| UI-250 | "Starts" is a date and time input in the browser's local time zone. It is sent as the same instant in UTC, ISO 8601 ending in `Z`, and the edit form shows the event's `starts_at` as local time (D-41, D-59, EVT-09). | `fe-unit: startsAt › converts between local input and UTC` |
| UI-251 | A valid create sends one `POST /api/events` with the bearer token and the trimmed `event_code`, `name`, `venue`, `category`, `starts_at`, `ticket_price` as a 2-decimal string and `seats_available` as a number. A valid edit sends one `PUT /api/events/{id}` with the same fields except `seats_available` (D-22, D-23, D-38). Invalid input sends nothing and marks each wrong field with a message. | `fe: AdminEventsPage › sends create and edit requests` |
| UI-252 | After a successful create or edit the `Dialog` closes and the page sends `GET /api/events` again; the table stays on screen while it reloads, and shows the server's values (D-45). | `fe: AdminEventsPage › reloads the list after saving` |
| UI-253 | A failed create or edit keeps the `Dialog` open with what was typed and shows `messageForError` of the failure in a `role="alert"` element; `EVENT_CODE_TAKEN` is shown on the "Code" field instead (UI-42). | `fe: AdminEventsPage › keeps the form on a failed save` |
| UI-254 | A save that succeeds after its `Dialog` was closed still reloads the list, and does not close a form opened since. | `fe: AdminEventsPage › a late save leaves a newer form open` |

### Admin add seats and delete

Both start from buttons on the event's row and use a `Dialog`. These rows add detail to UI-44, UI-45, UI-46, UI-72, UI-73 and UI-74.

| ID | Requirement | Test |
|----|-------------|------|
| UI-255 | "Seats to add" accepts a whole number from `1` to `10000`; anything else, empty included, is marked with a message and sends nothing (EVT-71, EVT-74, D-27). | `fe-unit: seatsToAddError › accepts 1 to 10000` |
| UI-256 | A button named "Add seats to {event name}" opens a `Dialog` titled "Add seats" whose "Add seats" button sends one `POST /api/events/{id}/add-seats` with the bearer token and `{"seats": n}`, `n` a number. A button named "Delete {event name}" opens a `Dialog` titled "Delete event" that names the event; only its "Delete" button sends `DELETE /api/events/{id}`, and closing it sends nothing (D-44). | `fe: AdminEventsPage › sends add seats and delete requests` |
| UI-257 | After a success the `Dialog` closes and the list is loaded again (D-45). Before that reload answers, the row already shows the `seats_available` of the add-seats response, and a deleted event's row is already gone. A late success does not close a `Dialog` opened since. | `fe: AdminEventsPage › updates the list after add seats and delete` |
| UI-258 | A failed add-seats or delete keeps its `Dialog` open with `messageForError` of the failure in a `role="alert"` element, and loads the list again, as a failed cancel does (UI-35, D-45). For `EVENT_HAS_BOOKINGS` that is the server's "The event has bookings and cannot be deleted." | `fe: AdminEventsPage › shows a failed add seats or delete` |
| UI-259 | While an add-seats or delete request for an event is in flight, its submit button is disabled, also after the `Dialog` is closed and opened again, so seats are not added twice (UI-46, UI-227). | `fe: AdminEventsPage › sends one request while one is in flight` |
| UI-260 | Closing an "Add seats" or "Delete event" `Dialog` clears its failure message, so opening it again does not show an old one. | `fe: AdminEventsPage › closing a dialog clears its failure message` |

### Accessibility

| ID | Requirement | Test |
|----|-------------|------|
| UI-75 | While a dialog is open, Tab and Shift+Tab keep focus inside it. | `fe: Dialog › traps focus` |
| UI-76 | Pressing Escape closes a dialog without taking its action. | `fe: Dialog › Escape closes without action` |
| UI-77 | When a dialog closes, focus returns to the element that opened it. | `fe: Dialog › focus returns to opener` |
| UI-78 | Every status (ticket state, booking status) has a text label, so it is never shown by colour alone. | `fe: StatusBadge › always renders a text label` |
| UI-214 | An open `Dialog` is a modal dialog (`role="dialog"`, `aria-modal="true"`) named by its visible title, and it shows its content and a "Close" button that closes it. A closed `Dialog` renders nothing. The booking drawer is built on it. | `fe: Dialog › is a named modal with a Close button` |
| UI-215 | When a `Dialog` opens, focus moves to its first focusable element (UI-75). | `fe: Dialog › focus moves inside on open` |
| UI-216 | While a `Dialog` is open, the rest of the page is `inert`, so it cannot be clicked, focused or read by a screen reader; the dialog itself is not. Closing it removes `inert` again. | `fe: Dialog › makes the background inert while open` |
| UI-217 | Inside an open `Dialog`, Tab and Shift+Tab move in the normal order; they wrap only from the last and the first element (UI-75). | `fe: Dialog › tabs in normal order between the edges` |
| UI-218 | A closed `Dialog` no longer reacts to keys: pressing Escape does not call `onClose`. | `fe: Dialog › ignores Escape once closed` |
| UI-219 | Closing a `Dialog` removes only the `inert` it added: an element that was already `inert` stays `inert` (UI-216). | `fe: Dialog › leaves existing inert alone` |
| UI-220 | Clicking the backdrop, outside the dialog box, does not close a `Dialog`, so a stray click cannot throw away what was typed. It closes by "Close" or Escape (UI-76, UI-214). | `fe: Dialog › backdrop click keeps it open` |

### Headings, keyboard focus and `/login` when signed in

Landmarks (UI-179), field labels (UI-52) and dialog focus (UI-75 to UI-77) are covered above. Overflow at `375px` stays the manual check of UI-51.

| ID | Requirement | Test |
|----|-------------|------|
| UI-261 | `MyBookingsPage` shows a level-1 heading "My bookings" in its loading, empty, error and list states. | `fe: MyBookingsPage › has a level-1 heading in every state` |
| UI-262 | `AdminEventsPage` shows a level-1 heading "Manage events" in its loading, empty, error and list states. | `fe: AdminEventsPage › has a level-1 heading in every state` |
| UI-263 | On `/`, `/bookings` and `/admin`, the first Tab stop is a "Skip to content" link that points at the page's `main`, which can take focus. It is visually hidden until it has focus. | `fe: App › skip link is the first tab stop and targets main` |
| UI-264 | A signed-in user who opens `/login` is sent to `/` and does not see the login form. | `fe: App › signed-in user on /login is sent to /` |
| UI-265 | After an event is deleted, its row and the button that opened the dialog are gone, so focus moves to the "Manage events" heading instead of being lost. | `fe: AdminEventsPage › focus moves to the heading after a delete` |
| UI-266 | After "Yes, cancel", focus moves to that booking's heading instead of being lost with the disabled or removed "Cancel" button. | `fe: BookingRow › focus moves to the booking heading after confirming a cancel` |
| UI-267 | The redirect of UI-264 replaces the history entry, so Back does not return to `/login` and bounce forward again. | `fe: App › the /login redirect replaces the history entry` |
| UI-268 | The focus move of UI-265 happens only when focus was lost: if the user has moved to another control before the delete is answered, focus stays there. | `fe: AdminEventsPage › a late delete does not steal focus` |
| UI-269 | When the reload after a cancel takes the booking out of the shown list (the "Confirmed" filter), focus moves to the "My bookings" heading instead of being lost with the removed booking. | `fe: MyBookingsPage › focus moves to the page heading when the cancelled booking leaves the list` |
| UI-270 | An unknown URL shows a "Page not found" heading and a "Go to the home page" link to `/`, signed in or not (D-71). | `fe: App › unknown URL shows Page not found` |

## 14. Process and deliverables (checked by review, not by code)

| ID | Requirement | Check |
|----|-------------|------|
| DEL-01 | Commit history reflects TDD steps with AI co-author trailers on AI-assisted commits. | `git log` review |
| DEL-02 | README documents project overview, setup/run instructions, responsive screenshots, and "My AI Usage". | README review |
| DEL-03 | Test report covering backend and frontend test results and coverage exists in the repo. | Test report verification |
| DEL-04 | Unedited AI session transcripts (with sensitive secrets/personal data redacted) are stored and indexed in `prompts/SESSIONS.md`. | `prompts/` and `SESSIONS.md` review |
