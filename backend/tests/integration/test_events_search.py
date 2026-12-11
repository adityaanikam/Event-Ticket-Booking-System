from datetime import timedelta

import pytest

from app.clock import FixedClock


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    """Creates an event through the API, starting `days` after the clock's now."""

    def create(
        code: str, name: str, days: int, venue: str = "City Arena", category: str = "concert"
    ) -> None:
        response = client.post(
            "/api/events",
            headers=admin_headers,
            json={
                "event_code": code,
                "name": name,
                "venue": venue,
                "category": category,
                "starts_at": (clock.now() + timedelta(days=days)).isoformat(),
                "ticket_price": "10.00",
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
