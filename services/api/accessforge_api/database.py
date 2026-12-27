"""SQLAlchemy lifetime and request-session boundaries; no implicit schema writes."""

from collections.abc import Iterator

from fastapi import Request
from pydantic import SecretStr
from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import DeclarativeBase, Session

from .config import Settings

CONNECT_TIMEOUT_S = 5
# Room for a busy database, yet below the 15 s after which the web pages give up.
STATEMENT_TIMEOUT_MS = 10_000


class Base(DeclarativeBase):
    pass


def make_engine(settings: Settings, *, database_url: SecretStr | None = None) -> Engine:
    return create_engine(
        (database_url or settings.database_url).get_secret_value(),
        pool_pre_ping=True,
        hide_parameters=True,
        connect_args={
            "connect_timeout": CONNECT_TIMEOUT_S,
            "options": f"-c statement_timeout={STATEMENT_TIMEOUT_MS}",
        },
    )


def get_session(request: Request) -> Iterator[Session]:
    with Session(request.app.state.engine) as session:
        yield session
