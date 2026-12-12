"""Reads straight from the tables, for checking state the API cannot show.

A started event, for example, no longer appears in GET /api/events.
"""

from sqlalchemy import text
from sqlalchemy.orm import Session


def stored_seats(db: Session, event_id: str) -> int:
    query = text("SELECT seats_available FROM events WHERE id = :id")
    return db.execute(query, {"id": event_id}).scalar_one()
