"""Housekeeping staff endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import StaffOut, StaffStatusPatchIn
from app.services import room_service

router = APIRouter(prefix="/staff", tags=["staff"])


@router.get("", response_model=list[StaffOut])
def list_staff(db: Session = Depends(get_db)) -> list[StaffOut]:
    return room_service.get_staff_list(db)


@router.patch("/{staff_id}", response_model=StaffOut)
def update_staff(
    staff_id: int,
    payload: StaffStatusPatchIn,
    db: Session = Depends(get_db),
) -> StaffOut:
    return room_service.update_staff_status(db, staff_id, payload.is_active)
