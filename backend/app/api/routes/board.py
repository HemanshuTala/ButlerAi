"""Aggregated board endpoint."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import BoardResponseOut
from app.services import room_service

router = APIRouter(tags=["board"])


@router.get("/board", response_model=BoardResponseOut)
def read_board(db: Session = Depends(get_db)) -> BoardResponseOut:
    return room_service.get_board(db)
