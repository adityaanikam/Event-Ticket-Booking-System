"""API-03: money leaves the API as an exact 2-decimal string (D-38), whatever the client sent."""

from datetime import timedelta

import pytest

PRICES = [
    pytest.param("10", "10.00", id="whole_number"),
    pytest.param("10.5", "10.50", id="one_decimal"),
]


def listed_price(client, headers, event_id: str) -> str:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return {event["id"]: event["ticket_price"] for event in response.json()}[event_id]


@pytest.mark.parametrize(("sent", "expected"), PRICES)
def test_API_03_money_is_serialised_exactly_on_create(
    client, admin_headers, clock, sent, expected
):
    body = {
        "event_code": "ROCK-01",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": (clock.now() + timedelta(days=10)).isoformat(),
        "ticket_price": sent,
        "seats_available": 100,
    }

    created = client.post("/api/events", headers=admin_headers, json=body)

    assert created.status_code == 201
    assert created.json()["ticket_price"] == expected
    assert listed_price(client, admin_headers, created.json()["id"]) == expected


@pytest.mark.parametrize(("sent", "expected"), PRICES)
def test_API_03_money_is_serialised_exactly_on_update(
    client, admin_headers, create_event, clock, sent, expected
):
    event = create_event()
    body = {
        "event_code": "ROCK-01",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": event["starts_at"],
        "ticket_price": sent,
    }

    updated = client.put(f"/api/events/{event['id']}", headers=admin_headers, json=body)

    assert updated.status_code == 200
    assert updated.json()["ticket_price"] == expected
    assert listed_price(client, admin_headers, event["id"]) == expected
