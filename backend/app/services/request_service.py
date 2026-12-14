"""Guest request intake, staff approval, and manual review resolution services."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import Settings
from app.core.exceptions import ConflictError, NotFoundError, ValidationDomainError
from app.integrations.llm.client import LLMExtractorFn, extract_guest_request
from app.models import CleaningTask, GuestRequest, Room, RoomActivityLog, utc_now
from app.schemas import (
    AIExtractedItem,
    GuestRequestApproveIn,
    GuestRequestOut,
    GuestRequestRejectIn,
    GuestRequestSubmitIn,
)
from app.services.ai_service import run_ai_request_pipeline
from app.services.room_service import request_to_schema


def _load_request(db: Session, request_id: int) -> GuestRequest:
    req = db.scalar(
        select(GuestRequest)
        .where(GuestRequest.id == request_id)
        .options(joinedload(GuestRequest.room))
    )
    if req is None:
        raise NotFoundError(f"Guest request {request_id} was not found.")
    return req


def list_guest_requests(
    db: Session,
    *,
    review_only: bool = False,
    room_number: str | None = None,
) -> list[GuestRequestOut]:
    stmt = select(GuestRequest).options(joinedload(GuestRequest.room)).order_by(GuestRequest.id.desc())
    if review_only:
        stmt = stmt.where(GuestRequest.processing_status.in_(["awaiting_approval", "needs_review"]))
    if room_number:
        cleaned = room_number.strip()
        stmt = stmt.join(GuestRequest.room, isouter=True).where(
            (Room.room_number == cleaned) | (GuestRequest.hint_room_number == cleaned)
        )
    rows = db.scalars(stmt.limit(60)).all()
    return [request_to_schema(r) for r in rows]


def submit_guest_request(
    db: Session,
    payload: GuestRequestSubmitIn,
    settings: Settings,
    *,
    llm_extractor: LLMExtractorFn = extract_guest_request,
) -> GuestRequestOut:
    rooms = db.scalars(select(Room)).all()
    rooms_by_number = {r.room_number: r for r in rooms}
    now = utc_now()

    # Always store original message first so it is never lost
    hint_room = rooms_by_number.get(payload.room_number) if payload.room_number else None
    guest_req = GuestRequest(
        room_id=hint_room.id if hint_room else None,
        hint_room_number=payload.room_number,
        original_message=payload.message,
        processing_status="needs_review",
        created_at=now,
    )
    db.add(guest_req)
    db.flush()

    plan = run_ai_request_pipeline(
        message=payload.message,
        hint_room_number=payload.room_number,
        rooms_by_number=rooms_by_number,
        settings=settings,
        llm_extractor=llm_extractor,
    )

    guest_req.room_id = plan.room.id if plan.room else None
    guest_req.parsed_result = plan.parsed_result
    guest_req.processing_status = plan.status
    guest_req.review_reason = plan.review_reason
    guest_req.llm_provider = plan.llm_provider

    if plan.room:
        db.add(
            RoomActivityLog(
                room_id=plan.room.id,
                event_type="guest_request_received",
                description=f"Guest request received ({plan.status.replace('_', ' ')}): \"{payload.message[:90]}\"",
                actor="Guest",
                created_at=now,
            )
        )

    db.commit()
    return request_to_schema(_load_request(db, guest_req.id))


def approve_guest_request(
    db: Session,
    request_id: int,
    payload: GuestRequestApproveIn,
) -> GuestRequestOut:
    guest_req = _load_request(db, request_id)
    if guest_req.processing_status in ("approved", "rejected"):
        raise ConflictError(f"Guest request {request_id} has already been {guest_req.processing_status}.")

    target_room_number = (
        payload.room_number.strip()
        if payload.room_number
        else (guest_req.room.room_number if guest_req.room else guest_req.hint_room_number)
    )
    if not target_room_number:
        raise ValidationDomainError("Select a room number before approving this guest request.")

    room = db.scalar(select(Room).where(Room.room_number == target_room_number).with_for_update())
    if room is None:
        raise NotFoundError(f"Room {target_room_number} was not found.")

    items: list[AIExtractedItem] = []
    if payload.requests is not None:
        items = payload.requests
    elif guest_req.parsed_result and isinstance(guest_req.parsed_result.get("requests"), list):
        items = [AIExtractedItem.model_validate(item) for item in guest_req.parsed_result["requests"]]

    if not items:
        raise ValidationDomainError("Provide at least one housekeeping action to approve this request.")

    now = utc_now()
    applied_summaries: list[str] = []

    for item in items:
        if item.type in ("deliver_towels", "deliver_item", "extra_cleaning"):
            qty_prefix = f"{item.quantity}x " if item.quantity else ""
            title = item.details if not qty_prefix or str(item.quantity) in item.details else f"{qty_prefix}{item.details}"
            db.add(
                CleaningTask(
                    room_id=room.id,
                    task_type=item.type,
                    title=title[:160],
                    status="pending",
                    priority=item.priority,
                    notes=f"Guest request: \"{guest_req.original_message}\"",
                    source="guest_ai",
                    created_at=now,
                )
            )
            applied_summaries.append(f"task '{title}'")
        elif item.type == "skip_cleaning":
            room.skip_cleaning_today = True
            note_text = f"DND / Skip cleaning today: {item.details}"
            room.housekeeping_note = (
                f"{room.housekeeping_note}\n{note_text}".strip()
                if room.housekeeping_note
                else note_text
            )
            applied_summaries.append("skip cleaning note")
        else:  # maintenance_note or room_note
            note_text = f"[{item.type.replace('_', ' ')}] {item.details}"
            room.housekeeping_note = (
                f"{room.housekeeping_note}\n{note_text}".strip()
                if room.housekeeping_note
                else note_text
            )
            applied_summaries.append("housekeeping note")

    room.updated_at = now
    guest_req.room_id = room.id
    guest_req.processing_status = "approved"
    guest_req.review_reason = None
    guest_req.reviewed_at = now
    guest_req.parsed_result = {
        "room_number": room.room_number,
        "requests": [i.model_dump() for i in items],
        "requires_review": False,
        "confidence": (guest_req.parsed_result or {}).get("confidence", 1.0),
    }

    db.add(
        RoomActivityLog(
            room_id=room.id,
            event_type="guest_request_approved",
            description=f"Approved guest request -> created {', '.join(applied_summaries)}.",
            actor=payload.actor,
            created_at=now,
        )
    )
    db.commit()
    return request_to_schema(_load_request(db, guest_req.id))


def reject_guest_request(
    db: Session,
    request_id: int,
    payload: GuestRequestRejectIn,
) -> GuestRequestOut:
    guest_req = _load_request(db, request_id)
    if guest_req.processing_status in ("approved", "rejected"):
        raise ConflictError(f"Guest request {request_id} has already been {guest_req.processing_status}.")

    now = utc_now()
    guest_req.processing_status = "rejected"
    guest_req.reviewed_at = now
    if payload.reason:
        guest_req.review_reason = payload.reason.strip()

    if guest_req.room_id:
        db.add(
            RoomActivityLog(
                room_id=guest_req.room_id,
                event_type="guest_request_rejected",
                description=f"Dismissed guest request: {payload.reason or 'No action needed.'}",
                actor=payload.actor,
                created_at=now,
            )
        )
    db.commit()
    return request_to_schema(_load_request(db, guest_req.id))
