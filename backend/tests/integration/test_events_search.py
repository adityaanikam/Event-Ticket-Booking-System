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
