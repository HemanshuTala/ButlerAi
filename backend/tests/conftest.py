"""Pytest fixtures providing an isolated SQLite database per test."""

from __future__ import annotations

from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

from app.core.config import Settings
from app.db.seed import seed_database
from app.db.session import Base, build_engine
from app.main import create_app


@pytest.fixture()
def client(tmp_path: Path) -> TestClient:
    db_path = tmp_path / "test_butler.db"
    db_url = f"sqlite:///{db_path}"
    engine = build_engine(db_url)
    Base.metadata.create_all(bind=engine)
    TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)

    with TestingSessionLocal() as db:
        seed_database(db)

    settings = Settings(
        database_url=db_url,
        llm_provider="groq",
        groq_api_key="",
        openai_api_key="",
        gemini_api_key="",
    )
    app = create_app(settings=settings, session_factory=TestingSessionLocal, auto_seed=False)
    with TestClient(app) as test_client:
        yield test_client
    engine.dispose()
