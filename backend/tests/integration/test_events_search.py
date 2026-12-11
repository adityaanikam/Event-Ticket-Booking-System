from datetime import timedelta

import pytest

from app.clock import FixedClock


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    """Creates an event through the API, starting `days` after the clock's now."""

    def create(code: str, name: str, days: int) -> None:
        response = client.post(
            "/api/events",
            headers=admin_headers,
            json={
                "event_code": code,
                "name": name,
                "venue": "City Arena",
                "category": "concert",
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
