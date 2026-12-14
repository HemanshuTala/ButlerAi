"""AI guest request intake, approval, and manual review queue endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Body, Depends, Query, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.integrations.llm.client import extract_guest_request
from app.schemas import (
    GuestRequestApproveIn,
    GuestRequestOut,
    GuestRequestRejectIn,
    GuestRequestSubmitIn,
)
from app.services import request_service

router = APIRouter(prefix="/guest-requests", tags=["guest-requests"])


@router.get("", response_model=list[GuestRequestOut])
def list_all_requests(
    room_number: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[GuestRequestOut]:
    return request_service.list_guest_requests(db, review_only=False, room_number=room_number)


@router.get("/review", response_model=list[GuestRequestOut])
def list_review_queue(db: Session = Depends(get_db)) -> list[GuestRequestOut]:
    return request_service.list_guest_requests(db, review_only=True)


@router.post("", response_model=GuestRequestOut, status_code=201)
def submit_request(
    payload: GuestRequestSubmitIn,
    request: Request,
    db: Session = Depends(get_db),
) -> GuestRequestOut:
    settings = request.app.state.settings
    llm_extractor = getattr(request.app.state, "llm_extractor", extract_guest_request)
    return request_service.submit_guest_request(
        db,
        payload,
        settings,
        llm_extractor=llm_extractor,
    )


@router.post("/{request_id}/approve", response_model=GuestRequestOut)
def approve_request(
    request_id: int,
    payload: GuestRequestApproveIn = Body(default_factory=GuestRequestApproveIn),
    db: Session = Depends(get_db),
) -> GuestRequestOut:
    return request_service.approve_guest_request(db, request_id, payload)


@router.post("/{request_id}/reject", response_model=GuestRequestOut)
def reject_request(
    request_id: int,
    payload: GuestRequestRejectIn = Body(default_factory=GuestRequestRejectIn),
    db: Session = Depends(get_db),
) -> GuestRequestOut:
    return request_service.reject_guest_request(db, request_id, payload)
