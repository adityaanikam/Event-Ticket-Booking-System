from datetime import datetime, timedelta

import pytest
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.clock import FixedClock


@pytest.fixture
def rock(create_event) -> dict:
    return create_event(event_code="ROCK-01", name="Rock Night", ticket_price="19.99")


@pytest.fixture
def jazz(create_event) -> dict:
    return create_event(
        timedelta(days=20), event_code="JAZZ-01", name="Jazz Evening", ticket_price="19.99"
    )


def my_bookings(client, headers):
    return client.get("/api/bookings/me", headers=headers)


def ids(response) -> list[str]:
    assert response.status_code == 200
    return [booking["id"] for booking in response.json()]


def test_BKG_30_my_bookings_lists_own_bookings(client, book_tickets, user_headers, rock, jazz):
    first = book_tickets(rock["id"], user_headers)
    second = book_tickets(jazz["id"], user_headers)

    assert sorted(ids(my_bookings(client, user_headers))) == sorted([first["id"], second["id"]])


def test_BKG_31_my_bookings_excludes_other_users_bookings(
    client, book_tickets, user_headers, admin_headers, rock
):
    book_tickets(rock["id"], admin_headers)  # D-28: admins can book too
    mine = book_tickets(rock["id"], user_headers)

    assert ids(my_bookings(client, user_headers)) == [mine["id"]]


def test_BKG_32_my_bookings_items_include_event_summary(client, book_tickets, user_headers, rock):
    book_tickets(rock["id"], user_headers)

    response = my_bookings(client, user_headers)

    assert response.status_code == 200
    [booking] = response.json()
    assert booking["event"]["name"] == "Rock Night"
    starts_at = datetime.fromisoformat(booking["event"]["starts_at"])
    assert starts_at == datetime.fromisoformat(rock["starts_at"])


def test_BKG_33_cancelled_bookings_in_my_bookings(
    client, book_tickets, user_headers, rock, db: Session, clock: FixedClock
):
    kept = book_tickets(rock["id"], user_headers)
    cancelled = book_tickets(rock["id"], user_headers)
    # There is no cancel endpoint yet, so mark the booking cancelled directly.
    db.execute(
        text("UPDATE bookings SET status = 'cancelled', cancelled_at = :now WHERE id = :id"),
        {"now": clock.now(), "id": cancelled["id"]},
    )

    response = my_bookings(client, user_headers)

    assert response.status_code == 200
    statuses = {booking["id"]: booking["status"] for booking in response.json()}
    assert statuses == {kept["id"]: "confirmed", cancelled["id"]: "cancelled"}


def test_BKG_34_my_bookings_newest_first(
    client, book_tickets, user_headers, rock, jazz, clock: FixedClock
):
    oldest = book_tickets(rock["id"], user_headers)
    clock.advance(timedelta(minutes=10))
    middle = book_tickets(jazz["id"], user_headers)
    clock.advance(timedelta(minutes=10))  # all within the 60-minute token lifetime
    newest = book_tickets(rock["id"], user_headers)

    assert ids(my_bookings(client, user_headers)) == [newest["id"], middle["id"], oldest["id"]]


def test_BKG_36_my_bookings_requires_authentication(client, book_tickets, user_headers, rock):
    book_tickets(rock["id"], user_headers)

    response = my_bookings(client, {})

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "UNAUTHORIZED"
    assert len(ids(my_bookings(client, user_headers))) == 1


def test_BKG_33_booking_cancelled_through_the_api_is_listed_as_cancelled(
    client, book_tickets, user_headers, rock
):
    booking = book_tickets(rock["id"], user_headers)
    cancelled = client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers)
    assert cancelled.status_code == 200

    response = my_bookings(client, user_headers)

    assert response.status_code == 200
    assert [(item["id"], item["status"]) for item in response.json()] == [
        (booking["id"], "cancelled")
    ]


def test_BKG_35_no_bookings_returns_empty_list(
    client, admin_headers, user_headers, rock, book_tickets
):
    book_tickets(rock["id"], admin_headers)  # someone else's booking (admins may book: D-28)

    response = my_bookings(client, user_headers)

    assert (response.status_code, response.json()) == (200, [])
