"""Idempotent and out-of-order booking event ingestion service."""

from __future__ import annotations

import json
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import DomainError, NotFoundError
from app.models import BookingEvent, CleaningTask, Room, RoomActivityLog, utc_now
from app.schemas import BookingEventIn, BookingEventOut


def _as_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def parse_booking_events_body(raw_body: bytes) -> list[BookingEventIn]:
    text = raw_body.decode("utf-8").strip()
    if not text:
        raise DomainError("Request body is empty.")

    try:
        loaded = json.loads(text)
    except json.JSONDecodeError:
        loaded = None

    if loaded is not None:
        items = loaded if isinstance(loaded, list) else [loaded]
        return [BookingEventIn.model_validate(item) for item in items]

    events: list[BookingEventIn] = []
    for line_no, line in enumerate(text.splitlines(), start=1):
        stripped = line.strip()
        if not stripped:
            continue
        try:
            obj = json.loads(stripped)
        except json.JSONDecodeError as exc:
            raise DomainError(f"Invalid JSON on line {line_no}: {exc}") from exc
        events.append(BookingEventIn.model_validate(obj))
    if not events:
        raise DomainError("No booking events found in payload.")
    return events


def process_booking_event(db: Session, event: BookingEventIn) -> BookingEventOut:
    occurred_utc = _as_utc(event.occurred_at)

    existing = db.scalar(
        select(BookingEvent).where(BookingEvent.event_id == event.event_id)
    )
    if existing is not None:
        return BookingEventOut(
            event_id=event.event_id,
            room_number=event.room,
            type=event.type,
            occurred_at=occurred_utc,
            processing_status="duplicate_ignored",
            detail=f"Duplicate event '{event.event_id}' ignored (idempotent).",
        )

    room = db.scalar(
        select(Room).where(Room.room_number == event.room).with_for_update()
    )
    if room is None:
        raise NotFoundError(f"Room {event.room} was not found for booking event '{event.event_id}'.")

    now = utc_now()
    if room.last_booking_event_at is not None:
        last_utc = _as_utc(room.last_booking_event_at)
        if occurred_utc < last_utc:
            db.add(
                BookingEvent(
                    event_id=event.event_id,
                    room_id=room.id,
                    room_number=room.room_number,
                    event_type=event.type,
                    occurred_at=occurred_utc,
                    received_at=now,
                    processing_status="ignored_stale",
                )
            )
            db.add(
                RoomActivityLog(
                    room_id=room.id,
                    event_type="booking_event_ignored_stale",
                    description=(
                        f"Ignored stale {event.type} event '{event.event_id}' "
                        f"({occurred_utc.isoformat()}) older than {last_utc.isoformat()}."
                    ),
                    actor="Booking Sync",
                    created_at=now,
                )
            )
            db.commit()
            return BookingEventOut(
                event_id=event.event_id,
                room_number=room.room_number,
                type=event.type,
                occurred_at=occurred_utc,
                processing_status="ignored_stale",
                detail=(
                    f"Event '{event.event_id}' ({occurred_utc.isoformat()}) is older than "
                    f"current room state timestamp ({last_utc.isoformat()}); preserved in log without overwriting state."
                ),
            )

    # Apply event
    db.add(
        BookingEvent(
            event_id=event.event_id,
            room_id=room.id,
            room_number=room.room_number,
            event_type=event.type,
            occurred_at=occurred_utc,
            received_at=now,
            processing_status="applied",
        )
    )
    room.last_booking_event_at = occurred_utc
    room.updated_at = now

    if event.type == "checkout":
        room.status = "dirty"
        room.current_guest_name = None
        room.expected_checkout = None
        room.skip_cleaning_today = False

        active_turnover = db.scalar(
            select(CleaningTask).where(
                CleaningTask.room_id == room.id,
                CleaningTask.task_type == "turnover",
                CleaningTask.status.in_(["pending", "in_progress"]),
            )
        )
        if active_turnover is None:
            db.add(
                CleaningTask(
                    room_id=room.id,
                    task_type="turnover",
                    title="Turnover cleaning",
                    status="pending",
                    priority="high" if room.arriving_today else "normal",
                    notes=f"Created from booking checkout event {event.event_id}",
                    source="booking_event",
                    source_event_id=event.event_id,
                    created_at=now,
                )
            )
        db.add(
            RoomActivityLog(
                room_id=room.id,
                event_type="booking_checkout",
                description=f"Booking checkout event '{event.event_id}' marked room dirty.",
                actor="Booking Sync",
                created_at=now,
            )
        )
    else:  # checkin
        room.status = "occupied"
        room.current_guest_name = "Checked-in Guest"
        room.expected_checkout = "Tomorrow · 11:00 AM"
        room.arriving_today = False
        room.skip_cleaning_today = False

        # Close any pre-checkin turnover tasks so occupied room doesn't retain stale turnover work
        stale_turnovers = db.scalars(
            select(CleaningTask).where(
                CleaningTask.room_id == room.id,
                CleaningTask.task_type == "turnover",
                CleaningTask.status.in_(["pending", "in_progress"]),
            )
        ).all()
        for task in stale_turnovers:
            task.status = "cancelled"

        db.add(
            RoomActivityLog(
                room_id=room.id,
                event_type="booking_checkin",
                description=f"Booking check-in event '{event.event_id}' marked room occupied.",
                actor="Booking Sync",
                created_at=now,
            )
        )

    db.commit()
    return BookingEventOut(
        event_id=event.event_id,
        room_number=room.room_number,
        type=event.type,
        occurred_at=occurred_utc,
        processing_status="applied",
        detail=f"Applied {event.type} event '{event.event_id}' to Room {room.room_number}.",
    )
