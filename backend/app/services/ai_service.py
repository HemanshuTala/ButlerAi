"""AI validation pipeline: LLM JSON -> Pydantic schema -> deterministic domain checks."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from pydantic import ValidationError

from app.core.config import Settings
from app.integrations.llm.client import LLMExtractorFn, LLMIntegrationError, extract_guest_request
from app.models import Room
from app.schemas import AIExtractionResult


@dataclass
class ValidatedGuestPlan:
    status: str  # "awaiting_approval" | "needs_review"
    room: Room | None
    parsed_result: dict[str, Any] | None
    review_reason: str | None
    llm_provider: str


def run_ai_request_pipeline(
    *,
    message: str,
    hint_room_number: str | None,
    rooms_by_number: dict[str, Room],
    settings: Settings,
    llm_extractor: LLMExtractorFn = extract_guest_request,
) -> ValidatedGuestPlan:
    valid_room_numbers = sorted(rooms_by_number.keys())

    try:
        provider, raw_payload = llm_extractor(message, hint_room_number, valid_room_numbers, settings)
    except LLMIntegrationError as exc:
        return ValidatedGuestPlan(
            status="needs_review",
            room=rooms_by_number.get(hint_room_number) if hint_room_number else None,
            parsed_result=None,
            review_reason=str(exc),
            llm_provider="unavailable",
        )
    except Exception as exc:
        return ValidatedGuestPlan(
            status="needs_review",
            room=rooms_by_number.get(hint_room_number) if hint_room_number else None,
            parsed_result=None,
            review_reason=f"Unexpected AI pipeline error: {exc}",
            llm_provider="error",
        )

    try:
        validated = AIExtractionResult.model_validate(raw_payload)
    except ValidationError as exc:
        return ValidatedGuestPlan(
            status="needs_review",
            room=rooms_by_number.get(hint_room_number) if hint_room_number else None,
            parsed_result=raw_payload if isinstance(raw_payload, dict) else None,
            review_reason=f"AI output failed schema validation: {exc.errors()[0]['msg']}",
            llm_provider=provider,
        )

    parsed_dict = validated.model_dump()

    # Deterministic check 1: room resolution without guessing
    llm_room = validated.room_number.strip() if validated.room_number else None
    if hint_room_number and llm_room and hint_room_number != llm_room:
        return ValidatedGuestPlan(
            status="needs_review",
            room=None,
            parsed_result=parsed_dict,
            review_reason=f"Room mismatch: selected {hint_room_number}, message referenced {llm_room}.",
            llm_provider=provider,
        )

    resolved_number = llm_room or hint_room_number
    if not resolved_number or resolved_number not in rooms_by_number:
        return ValidatedGuestPlan(
            status="needs_review",
            room=None,
            parsed_result=parsed_dict,
            review_reason="Room number is missing or does not match a hotel room.",
            llm_provider=provider,
        )

    room = rooms_by_number[resolved_number]
    parsed_dict["room_number"] = room.room_number

    # Deterministic check 2: LLM flagged uncertainty or low confidence
    if validated.requires_review or validated.confidence < 0.70:
        return ValidatedGuestPlan(
            status="needs_review",
            room=room,
            parsed_result=parsed_dict,
            review_reason=validated.reason or "AI confidence too low; staff review required.",
            llm_provider=provider,
        )

    # Deterministic check 3: at least one valid actionable request
    if not validated.requests:
        return ValidatedGuestPlan(
            status="needs_review",
            room=room,
            parsed_result=parsed_dict,
            review_reason="No actionable housekeeping requests could be extracted.",
            llm_provider=provider,
        )

    # Deterministic check 4: room-state conflict check (e.g. skip_cleaning on vacant dirty/ready room)
    if any(item.type == "skip_cleaning" for item in validated.requests) and room.status != "occupied":
        return ValidatedGuestPlan(
            status="needs_review",
            room=room,
            parsed_result=parsed_dict,
            review_reason=f"Guest asked to skip cleaning, but Room {room.room_number} is currently {room.status}.",
            llm_provider=provider,
        )

    return ValidatedGuestPlan(
        status="awaiting_approval",
        room=room,
        parsed_result=parsed_dict,
        review_reason=None,
        llm_provider=provider,
    )
