"""Booking event ingestion endpoint (JSON / JSON array / JSONL)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import BookingEventOut
from app.services.booking_event_service import parse_booking_events_body, process_booking_event

router = APIRouter(prefix="/booking-events", tags=["booking-events"])


@router.post("", response_model=list[BookingEventOut])
async def ingest_booking_events(
    request: Request,
    db: Session = Depends(get_db),
) -> list[BookingEventOut]:
    raw_body = await request.body()
    events = parse_booking_events_body(raw_body)
    return [process_booking_event(db, event) for event in events]
