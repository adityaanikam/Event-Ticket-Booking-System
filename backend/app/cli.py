"""Admin commands. Usage: `python -m app.cli seed-admin` (reads ADMIN_EMAIL and ADMIN_PASSWORD)."""

import argparse
import os
import sys
from collections.abc import Callable, Sequence

from sqlalchemy.orm import Session

from app.config import get_settings
from app.db import make_engine, make_session_factory
from app.services.admin_seed import seed_admin

SessionFactory = Callable[[], Session]


def main(argv: Sequence[str] | None = None, session_factory: SessionFactory | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m app.cli")
    parser.add_argument("command", choices=["seed-admin"])
    parser.parse_args(argv)

    # Credentials come from the environment, never the command line, so they stay out of
    # shell history and process listings.
    email = os.environ.get("ADMIN_EMAIL", "").strip()
    password = os.environ.get("ADMIN_PASSWORD", "")
    missing = [name for name, value in (("ADMIN_EMAIL", email), ("ADMIN_PASSWORD", password))
               if not value.strip()]
    if missing:
        sys.stderr.write(f"seed-admin: set {' and '.join(missing)} (non-blank).\n")
        return 1

    settings = get_settings()
    factory = session_factory or make_session_factory(make_engine(settings.database_url))
    with factory() as session:
        seed_admin(session, email=email, password=password, bcrypt_rounds=settings.bcrypt_rounds)
    sys.stderr.write(f"seed-admin: {email} is an admin.\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
