"""Pydantic v2 schemas for API requests, responses, and structured AI extraction."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

RoomStatusLiteral = Literal["occupied", "dirty", "ready"]
TaskStatusLiteral = Literal["pending", "in_progress", "completed", "cancelled"]
TaskPriorityLiteral = Literal["high", "normal", "low"]
BookingEventTypeLiteral = Literal["checkin", "checkout"]
SupportedAIActionLiteral = Literal[
    "deliver_towels",
    "deliver_item",
    "skip_cleaning",
    "extra_cleaning",
    "maintenance_note",
    "room_note",
]


class StaffOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    role: str
    is_active: bool
    active_task_count: int = 0


class ActivityLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    room_id: int
    event_type: str
    description: str
    actor: str
    created_at: datetime


class TaskOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    room_id: int
    room_number: str
    assigned_to: int | None = None
    assigned_to_name: str | None = None
    task_type: str
    title: str
    status: TaskStatusLiteral
    priority: TaskPriorityLiteral
    notes: str | None = None
    source: str
    created_at: datetime
    started_at: datetime | None = None
    completed_at: datetime | None = None


class GuestRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    room_id: int | None = None
    room_number: str | None = None
    hint_room_number: str | None = None
    original_message: str
    parsed_result: dict[str, Any] | None = None
    processing_status: Literal["awaiting_approval", "needs_review", "approved", "rejected"]
    review_reason: str | None = None
    llm_provider: str | None = None
    created_at: datetime
    reviewed_at: datetime | None = None


class RoomSummaryOut(BaseModel):
    id: int
    room_number: str
    floor: int
    room_type: str
    status: RoomStatusLiteral
    current_guest_name: str | None = None
    expected_checkout: str | None = None
    arriving_today: bool
    skip_cleaning_today: bool
    housekeeping_note: str | None = None
    assigned_cleaner_id: int | None = None
    assigned_cleaner_name: str | None = None
    current_task: TaskOut | None = None
    active_task_count: int = 0
    pending_request_count: int = 0
    last_booking_event_at: datetime | None = None
    updated_at: datetime


class RoomDetailOut(RoomSummaryOut):
    tasks: list[TaskOut] = Field(default_factory=list)
    guest_requests: list[GuestRequestOut] = Field(default_factory=list)
    activity_logs: list[ActivityLogOut] = Field(default_factory=list)


class BoardCountsOut(BaseModel):
    total_rooms: int
    occupied_rooms: int
    dirty_rooms: int
    ready_rooms: int
    pending_tasks: int
    in_progress_tasks: int
    arriving_today_rooms: int
    review_queue_count: int


class BoardResponseOut(BaseModel):
    hotel_name: str = "The Alder Hotel · Butler Housekeeping"
    shift_label: str = "Morning Shift · 07:00 – 15:00"
    counts: BoardCountsOut
    grouped: dict[RoomStatusLiteral, list[RoomSummaryOut]]
    rooms: list[RoomSummaryOut]
    staff: list[StaffOut]
    recent_activity: list[ActivityLogOut]


class CheckinIn(BaseModel):
    guest_name: str | None = Field(default="Walk-in Guest", max_length=120)
    expected_checkout: str | None = Field(default="Tomorrow · 11:00 AM", max_length=32)


class RoomPriorityPatchIn(BaseModel):
    arriving_today: bool | None = None
    skip_cleaning_today: bool | None = None
    housekeeping_note: str | None = Field(default=None, max_length=500)


class TaskCreateIn(BaseModel):
    room_id: int
    task_type: str = Field(default="turnover", max_length=32)
    title: str = Field(..., min_length=1, max_length=160)
    priority: TaskPriorityLiteral = "normal"
    assigned_to: int | None = None
    notes: str | None = Field(default=None, max_length=500)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Task title cannot be blank.")
        return cleaned


class TaskAssignIn(BaseModel):
    staff_id: int | None = None


class GuestRequestSubmitIn(BaseModel):
    message: str = Field(..., min_length=1, max_length=1200)
    room_number: str | None = Field(default=None, max_length=16)

    @field_validator("message")
    @classmethod
    def strip_message(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Guest message cannot be blank.")
        return cleaned

    @field_validator("room_number")
    @classmethod
    def normalize_room(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        return cleaned or None


class AIExtractedItem(BaseModel):
    type: SupportedAIActionLiteral
    quantity: int | None = Field(default=None, ge=1, le=20)
    details: str = Field(..., min_length=1, max_length=200)
    priority: TaskPriorityLiteral = "normal"


class AIExtractionResult(BaseModel):
    room_number: str | None = None
    requests: list[AIExtractedItem] = Field(default_factory=list)
    requires_review: bool = False
    confidence: float = Field(default=0.0, ge=0.0, le=1.0)
    reason: str | None = None


class GuestRequestApproveIn(BaseModel):
    room_number: str | None = Field(default=None, max_length=16)
    requests: list[AIExtractedItem] | None = None
    actor: str = Field(default="Front Desk", max_length=80)


class GuestRequestRejectIn(BaseModel):
    reason: str | None = Field(default=None, max_length=300)
    actor: str = Field(default="Front Desk", max_length=80)


class StaffStatusPatchIn(BaseModel):
    is_active: bool


class BookingEventIn(BaseModel):
    event_id: str = Field(..., min_length=1, max_length=128)
    type: BookingEventTypeLiteral
    room: str = Field(..., min_length=1, max_length=16)
    occurred_at: datetime

    @field_validator("event_id", "room")
    @classmethod
    def strip_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned


class BookingEventOut(BaseModel):
    event_id: str
    room_number: str
    type: BookingEventTypeLiteral
    occurred_at: datetime
    processing_status: Literal["applied", "duplicate_ignored", "ignored_stale"]
    detail: str
