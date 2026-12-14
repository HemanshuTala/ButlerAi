"""Room API endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Body, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import CheckinIn, RoomDetailOut, RoomPriorityPatchIn, RoomSummaryOut
from app.services import room_service

router = APIRouter(prefix="/rooms", tags=["rooms"])


@router.get("", response_model=list[RoomSummaryOut])
def list_rooms(db: Session = Depends(get_db)) -> list[RoomSummaryOut]:
    return room_service.get_all_rooms(db)


@router.get("/{room_id}", response_model=RoomDetailOut)
def get_room(room_id: int, db: Session = Depends(get_db)) -> RoomDetailOut:
    return room_service.get_room_detail(db, room_id)


@router.patch("/{room_id}", response_model=RoomDetailOut)
def update_room_flags(
    room_id: int,
    payload: RoomPriorityPatchIn,
    db: Session = Depends(get_db),
) -> RoomDetailOut:
    return room_service.update_room_flags(db, room_id, payload)


@router.post("/{room_id}/checkout", response_model=RoomDetailOut)
def checkout(room_id: int, db: Session = Depends(get_db)) -> RoomDetailOut:
    return room_service.checkout_room(db, room_id)


@router.post("/{room_id}/checkin", response_model=RoomDetailOut)
def checkin(
    room_id: int,
    payload: CheckinIn = Body(default_factory=CheckinIn),
    db: Session = Depends(get_db),
) -> RoomDetailOut:
    return room_service.checkin_room(db, room_id, payload)
