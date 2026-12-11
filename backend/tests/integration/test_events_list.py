from datetime import timedelta

import pytest

from app.clock import FixedClock


@pytest.fixture
def events_at(client, admin_headers, clock: FixedClock):
    """Creates one event per (code, offset from the clock's now) through the API."""

    def create(**offsets: timedelta) -> None:
        for code, offset in offsets.items():
            response = client.post(
                "/api/events",
                headers=admin_headers,
                json={
                    "event_code": code,
                    "name": f"Event {code}",
                    "venue": "City Arena",
                    "category": "concert",
                    "starts_at": (clock.now() + offset).isoformat(),
                    "ticket_price": "10.00",
                    "seats_available": 50,
                },
            )
            assert response.status_code == 201

    return create


def listed_codes(client, headers) -> list[str]:
    response = client.get("/api/events", headers=headers)
    assert response.status_code == 200
    return [event["event_code"] for event in response.json()]


def test_EVT_20_list_contains_future_events(client, user_headers, events_at):
    events_at(LATER=timedelta(days=1))

    assert listed_codes(client, user_headers) == ["LATER"]


def test_EVT_21_list_excludes_started_events(client, user_headers, events_at, clock):
    events_at(STARTED=timedelta(minutes=10), LATER=timedelta(days=1))

    clock.advance(timedelta(minutes=30))  # stays within the 60-minute token lifetime

    assert listed_codes(client, user_headers) == ["LATER"]


def test_EVT_22_event_starting_exactly_now_is_excluded(client, user_headers, events_at, clock):
    events_at(NOW=timedelta(minutes=30), LATER=timedelta(days=1))

    clock.advance(timedelta(minutes=30))  # stays within the 60-minute token lifetime

    assert listed_codes(client, user_headers) == ["LATER"]


def test_EVT_23_list_is_ordered_by_start_time(client, user_headers, events_at):
    events_at(THIRD=timedelta(days=3), FIRST=timedelta(hours=1), SECOND=timedelta(days=1))

    assert listed_codes(client, user_headers) == ["FIRST", "SECOND", "THIRD"]
