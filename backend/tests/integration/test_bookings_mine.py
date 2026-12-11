from datetime import datetime, timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock


@pytest.fixture
def create_event(client, admin_headers, clock: FixedClock):
    def create(code: str, name: str, days: int) -> dict:
        response = client.post(
            "/api/events",
            headers=admin_headers,
            json={
                "event_code": code,
                "name": name,
                "venue": "City Arena",
                "category": "concert",
                "starts_at": (clock.now() + timedelta(days=days)).isoformat(),
                "ticket_price": "19.99",
                "seats_available": 100,
            },
        )
        assert response.status_code == 201
        return response.json()

    return create


@pytest.fixture
def rock(create_event) -> dict:
    return create_event("ROCK-01", "Rock Night", days=10)


@pytest.fixture
def jazz(create_event) -> dict:
    return create_event("JAZZ-01", "Jazz Evening", days=20)


def book(client, headers, event_id: str, tickets: int = 1) -> dict:
    body = {"tickets": tickets}
    response = client.post(f"/api/events/{event_id}/book", headers=headers, json=body)
    assert response.status_code == 201
    return response.json()


def my_bookings(client, headers):
    return client.get("/api/bookings/me", headers=headers)


def ids(response) -> list[str]:
    assert response.status_code == 200
    return [booking["id"] for booking in response.json()]


def test_BKG_30_my_bookings_lists_own_bookings(client, user_headers, rock, jazz):
    first = book(client, user_headers, rock["id"])
    second = book(client, user_headers, jazz["id"])

    assert sorted(ids(my_bookings(client, user_headers))) == sorted([first["id"], second["id"]])


def test_BKG_31_my_bookings_excludes_other_users_bookings(
    client, user_headers, admin_headers, rock
):
    book(client, admin_headers, rock["id"])  # D-28: admins can book too
    mine = book(client, user_headers, rock["id"])

    assert ids(my_bookings(client, user_headers)) == [mine["id"]]


def test_BKG_32_my_bookings_items_include_event_summary(client, user_headers, rock):
    book(client, user_headers, rock["id"])

    response = my_bookings(client, user_headers)

    assert response.status_code == 200
    [booking] = response.json()
    assert booking["event"]["name"] == "Rock Night"
    starts_at = datetime.fromisoformat(booking["event"]["starts_at"])
    assert starts_at == datetime.fromisoformat(rock["starts_at"])


def test_BKG_33_cancelled_bookings_in_my_bookings(
    client, user_headers, rock, db: Session, clock: FixedClock
):
    kept = book(client, user_headers, rock["id"])
    cancelled = book(client, user_headers, rock["id"])
    # There is no cancel endpoint yet, so mark the booking cancelled directly.
    db.execute(
        text("UPDATE bookings SET status = 'cancelled', cancelled_at = :now WHERE id = :id"),
        {"now": clock.now(), "id": cancelled["id"]},
    )

    response = my_bookings(client, user_headers)

    assert response.status_code == 200
    statuses = {booking["id"]: booking["status"] for booking in response.json()}
    assert statuses == {kept["id"]: "confirmed", cancelled["id"]: "cancelled"}


def test_BKG_34_my_bookings_newest_first(client, user_headers, rock, jazz, clock: FixedClock):
    oldest = book(client, user_headers, rock["id"])
    clock.advance(timedelta(minutes=10))
    middle = book(client, user_headers, jazz["id"])
    clock.advance(timedelta(minutes=10))  # all within the 60-minute token lifetime
    newest = book(client, user_headers, rock["id"])

    assert ids(my_bookings(client, user_headers)) == [newest["id"], middle["id"], oldest["id"]]


def test_BKG_36_my_bookings_requires_authentication(client, user_headers, rock):
    book(client, user_headers, rock["id"])

    response = my_bookings(client, {})

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    assert len(ids(my_bookings(client, user_headers))) == 1
