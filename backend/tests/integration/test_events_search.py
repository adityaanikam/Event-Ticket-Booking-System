from datetime import timedelta

import pytest

from app.clock import FixedClock


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    """Creates an event through the API, at `starts_at` or `days` after the clock's now."""

    def create(
        code: str,
        name: str = "Some Event",
        days: int = 1,
        venue: str = "City Arena",
        category: str = "concert",
        starts_at: str | None = None,
        ticket_price: str = "10.00",
    ) -> None:
        response = client.post(
            "/api/events",
            headers=admin_headers,
            json={
                "event_code": code,
                "name": name,
                "venue": venue,
                "category": category,
                "starts_at": starts_at or (clock.now() + timedelta(days=days)).isoformat(),
                "ticket_price": ticket_price,
                "seats_available": 50,
            },
        )
        assert response.status_code == 201

    return create


def search(client, headers, **filters):
    return client.get("/api/events/search", params=filters, headers=headers)


def test_EVT_30_search_by_partial_name_ignores_case(client, user_headers, create_event):
    create_event("ROCK", "Rock Night", days=1)
    create_event("JAZZ", "Jazz Evening", days=2)
    create_event("INDIE", "Indie ROCKS Live", days=3)

    response = search(client, user_headers, name="rOcK")

    assert response.status_code == 200
    assert [event["event_code"] for event in response.json()] == ["ROCK", "INDIE"]


def found_codes(response) -> list[str]:
    assert response.status_code == 200
    return [event["event_code"] for event in response.json()]


def test_EVT_31_search_by_venue(client, user_headers, create_event):
    create_event("ARENA", "Rock Night", days=1, venue="City Arena")
    create_event("PARK", "Jazz Evening", days=2, venue="Riverside Park")
    create_event("NORTH", "Indie Live", days=3, venue="North ARENA Hall")

    response = search(client, user_headers, venue="arena")

    assert found_codes(response) == ["ARENA", "NORTH"]


def test_EVT_32_search_by_category(client, user_headers, create_event):
    create_event("GIG", "Rock Night", days=1, category="concert")
    create_event("MATCH", "Cup Final", days=2, category="sports")
    create_event("DERBY", "City Derby", days=3, category="sports")

    response = search(client, user_headers, category="Sports")

    assert found_codes(response) == ["MATCH", "DERBY"]


def test_EVT_33_search_by_date_range_includes_boundaries(client, user_headers, create_event):
    # D-16: [date_from 00:00 UTC, date_to + 1 day 00:00 UTC). The test clock's now is 2026-06-01.
    create_event("BEFORE", starts_at="2026-06-09T23:59:00Z")
    create_event("FIRST", starts_at="2026-06-10T00:00:00Z")
    create_event("LAST", starts_at="2026-06-12T23:59:00Z")
    create_event("OFFSET", starts_at="2026-06-13T04:30:00+05:30")  # 2026-06-12T23:00Z
    create_event("AFTER", starts_at="2026-06-13T00:00:00Z")

    response = search(client, user_headers, date_from="2026-06-10", date_to="2026-06-12")

    assert found_codes(response) == ["FIRST", "OFFSET", "LAST"]


def test_EVT_34_search_by_price_range_includes_boundaries(client, user_headers, create_event):
    create_event("CHEAP", days=1, ticket_price="9.99")
    create_event("MIN", days=2, ticket_price="10.00")
    create_event("MID", days=3, ticket_price="25.00")
    create_event("MAX", days=4, ticket_price="50.00")
    create_event("PRICEY", days=5, ticket_price="50.01")

    response = search(client, user_headers, min_price="10.00", max_price="50.00")

    assert found_codes(response) == ["MIN", "MID", "MAX"]


@pytest.mark.parametrize(
    "filters",
    [
        pytest.param({"min_price": "50.01", "max_price": "50.00"}, id="min_above_max"),
        pytest.param({"date_from": "2026-06-13", "date_to": "2026-06-12"}, id="from_after_to"),
    ],
)
def test_EVT_39_inverted_range_is_rejected(client, user_headers, create_event, filters):
    create_event("GIG", starts_at="2026-06-12T20:00:00Z", ticket_price="50.00")

    response = search(client, user_headers, **filters)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert found_codes(client.get("/api/events", headers=user_headers)) == ["GIG"]


def test_EVT_36_filters_combine_with_and(client, user_headers, create_event):
    create_event("MATCH", name="Rock Night", category="concert", ticket_price="20.00", days=1)
    create_event("WRONG_CAT", name="Rock Talk", category="lecture", ticket_price="20.00", days=2)
    create_event("TOO_DEAR", name="Rock Gala", category="concert", ticket_price="99.00", days=3)
    create_event("WRONG_NAME", name="Jazz Night", category="concert", ticket_price="20.00", days=4)

    response = search(client, user_headers, name="rock", category="concert", max_price="50.00")

    assert found_codes(response) == ["MATCH"]


def test_EVT_42_no_match_returns_empty_list(client, user_headers, create_event):
    create_event("ROCK", name="Rock Night")

    response = search(client, user_headers, name="opera")

    assert response.status_code == 200
    assert response.json() == []


@pytest.mark.parametrize("field", ["name", "venue", "category"])
def test_EVT_43_sql_in_text_filters_is_plain_text(client, user_headers, create_event, field):
    injection = "'; drop table events; --"
    create_event("PLAIN", name="Rock Night", days=1)
    create_event("SQL", name=injection, venue=injection, category=injection, days=2)

    response = search(client, user_headers, **{field: injection})

    assert found_codes(response) == ["SQL"]
    assert found_codes(client.get("/api/events", headers=user_headers)) == ["PLAIN", "SQL"]


@pytest.mark.parametrize("field", ["name", "venue"])
@pytest.mark.parametrize(
    ("term", "expected"),
    [
        pytest.param("0%", ["PERCENT"], id="percent"),
        pytest.param("k_F", ["UNDERSCORE"], id="underscore"),
    ],
)
def test_EVT_41_like_wildcards_are_matched_literally(
    client, user_headers, create_event, field, term, expected
):
    # As wildcards, "0%" would also match "1000 Rock" and "k_F" would also match "RockXFest".
    for days, (code, text) in enumerate(
        [
            ("PERCENT", "100% Rock"),
            ("DIGITS", "1000 Rock"),
            ("UNDERSCORE", "Rock_Fest"),
            ("LETTER", "RockXFest"),
        ],
        start=1,
    ):
        create_event(code, days=days, **{field: text})

    response = search(client, user_headers, **{field: term})

    assert found_codes(response) == expected


@pytest.mark.parametrize(
    ("bound", "expected"),
    [
        pytest.param({"date_from": "2026-06-03"}, ["SECOND", "THIRD"], id="date_from"),
        pytest.param({"date_to": "2026-06-03"}, ["FIRST", "SECOND"], id="date_to"),
        pytest.param({"min_price": "20.00"}, ["SECOND", "THIRD"], id="min_price"),
        pytest.param({"max_price": "20.00"}, ["FIRST", "SECOND"], id="max_price"),
    ],
)
def test_EVT_35_open_ended_ranges_work(client, user_headers, create_event, bound, expected):
    # The test clock's now is 2026-06-01 12:00 UTC, so these start on 2, 3 and 4 June.
    create_event("FIRST", days=1, ticket_price="10.00")
    create_event("SECOND", days=2, ticket_price="20.00")
    create_event("THIRD", days=3, ticket_price="30.00")

    response = search(client, user_headers, **bound)

    assert found_codes(response) == expected


def test_EVT_37_search_without_filters_equals_list(client, user_headers, create_event):
    create_event("LATER", days=3)
    create_event("SOONER", days=1)

    response = search(client, user_headers)

    assert response.status_code == 200
    assert response.json() == client.get("/api/events", headers=user_headers).json()
    assert found_codes(response) == ["SOONER", "LATER"]


def test_EVT_38_search_excludes_started_events(client, user_headers, create_event, clock):
    create_event("STARTED", starts_at=(clock.now() + timedelta(minutes=10)).isoformat())
    create_event("LATER", days=1)
    clock.advance(timedelta(minutes=30))  # within the 60-minute token lifetime

    assert found_codes(search(client, user_headers)) == ["LATER"]
    assert found_codes(search(client, user_headers, name="some event")) == ["LATER"]


@pytest.mark.parametrize(
    "filters",
    [
        pytest.param({"date_from": "2026-02-30"}, id="impossible_date"),
        pytest.param({"date_to": "tomorrow"}, id="date_not_iso"),
        pytest.param({"min_price": "abc"}, id="price_not_numeric"),
        pytest.param({"max_price": "ten"}, id="price_in_words"),
        pytest.param({"colour": "red"}, id="disallowed_query_field"),
        pytest.param({"name": "gig", "colour": "red"}, id="disallowed_field_beside_valid_filter"),
    ],
)
def test_EVT_40_malformed_filter_is_rejected(client, user_headers, create_event, filters):
    create_event("GIG", days=1)

    response = search(client, user_headers, **filters)

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"
    assert found_codes(client.get("/api/events", headers=user_headers)) == ["GIG"]


@pytest.mark.parametrize("field", ["name", "venue", "category"])
@pytest.mark.parametrize("blank", ["", "   "], ids=["empty", "spaces"])
def test_EVT_44_blank_text_filter_is_ignored(client, user_headers, create_event, field, blank):
    create_event("GIG", "Rock Night", days=1)
    create_event("MATCH", "Cup Final", days=2, category="sports")

    response = search(client, user_headers, **{field: blank})

    assert found_codes(response) == ["GIG", "MATCH"]


@pytest.mark.parametrize(
    ("field", "term"),
    [("name", "  rock  "), ("venue", "  arena  "), ("category", "  concert  ")],
    ids=["name", "venue", "category"],
)
def test_EVT_44_text_filter_is_trimmed(client, user_headers, create_event, field, term):
    create_event("GIG", "Rock Night", days=1)
    create_event("MATCH", "Cup Final", days=2, venue="Riverside Park", category="sports")

    response = search(client, user_headers, **{field: term})

    assert found_codes(response) == ["GIG"]


@pytest.mark.parametrize("field", ["name", "venue", "category"])
def test_EVT_46_nul_character_in_a_text_filter_is_rejected(
    client_showing_500s, user_headers, field
):
    response = search(client_showing_500s, user_headers, **{field: "ab\u0000cd"})

    assert response.status_code == 422
    assert response.json()["error"]["code"] == "VALIDATION_ERROR"


def test_EVT_45_date_to_on_the_last_calendar_day_returns_events(
    client_showing_500s, user_headers, create_event
):
    create_event("ROCK", "Rock Night", days=1)

    response = search(client_showing_500s, user_headers, date_to="9999-12-31")

    assert found_codes(response) == ["ROCK"]
