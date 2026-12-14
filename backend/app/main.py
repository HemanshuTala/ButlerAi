"""FastAPI application entrypoint for Butler Housekeeping."""

from __future__ import annotations

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import APIRouter, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import ValidationError
from sqlalchemy.orm import sessionmaker

from app.api.routes import board, events, requests, rooms, staff, tasks
from app.core.config import Settings, get_settings
from app.core.exceptions import ConflictError, DomainError, NotFoundError, ValidationDomainError
from app.db.seed import seed_database
from app.db.session import SessionLocal
from app.db.session import get_db as default_get_db


def create_app(
    settings: Settings | None = None,
    session_factory: sessionmaker | None = None,
    auto_seed: bool = True,
) -> FastAPI:
    resolved_settings = settings or get_settings()
    active_session_factory = session_factory or SessionLocal

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if auto_seed:
            with active_session_factory() as db:
                seed_database(db)
        yield

    app = FastAPI(
        title=resolved_settings.app_name,
        version="1.0.0",
        description="Hotel housekeeping operations platform with structured AI guest request triage and idempotent booking sync.",
        lifespan=lifespan,
    )
    app.state.settings = resolved_settings

    if session_factory is not None:
        def _override_get_db():
            db = active_session_factory()
            try:
                yield db
            finally:
                db.close()

        app.dependency_overrides[default_get_db] = _override_get_db

    app.add_middleware(
        CORSMiddleware,
        allow_origins=resolved_settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.exception_handler(NotFoundError)
    async def not_found_handler(_: Request, exc: NotFoundError) -> JSONResponse:
        return JSONResponse(status_code=404, content={"detail": str(exc)})

    @app.exception_handler(ConflictError)
    async def conflict_handler(_: Request, exc: ConflictError) -> JSONResponse:
        return JSONResponse(status_code=409, content={"detail": str(exc)})

    @app.exception_handler(ValidationDomainError)
    async def validation_domain_handler(_: Request, exc: ValidationDomainError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": str(exc)})

    @app.exception_handler(DomainError)
    async def domain_handler(_: Request, exc: DomainError) -> JSONResponse:
        return JSONResponse(status_code=400, content={"detail": str(exc)})

    @app.exception_handler(ValidationError)
    async def pydantic_validation_handler(_: Request, exc: ValidationError) -> JSONResponse:
        return JSONResponse(status_code=422, content={"detail": exc.errors()})

    @app.get("/health", tags=["health"])
    def health() -> dict[str, str]:
        return {"status": "ok"}

    api_v1 = APIRouter(prefix="/api/v1")
    api_v1.include_router(board.router)
    api_v1.include_router(rooms.router)
    api_v1.include_router(tasks.router)
    api_v1.include_router(staff.router)
    api_v1.include_router(requests.router)
    api_v1.include_router(events.router)
    app.include_router(api_v1)

    # Optionally serve built React frontend if present (useful for single-service deployment)
    frontend_dist = Path(__file__).resolve().parents[2].parent / "frontend" / "dist"
    if frontend_dist.exists():
        assets_dir = frontend_dist / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/", include_in_schema=False)
        def serve_spa_root() -> FileResponse:
            return FileResponse(str(frontend_dist / "index.html"))

    return app


app = create_app()
