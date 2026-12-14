"""Room, board summary, checkout/checkin, and staff workload services."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError, NotFoundError
from app.models import CleaningTask, GuestRequest, Room, RoomActivityLog, Staff, utc_now
from app.schemas import (
    ActivityLogOut,
    BoardCountsOut,
    BoardResponseOut,
    CheckinIn,
    GuestRequestOut,
    RoomDetailOut,
    RoomPriorityPatchIn,
    RoomSummaryOut,
    StaffOut,
    TaskOut,
)


def task_to_schema(task: CleaningTask) -> TaskOut:
    return TaskOut(
        id=task.id,
        room_id=task.room_id,
        room_number=task.room.room_number,
        assigned_to=task.assigned_to,
        assigned_to_name=task.assignee.name if task.assignee else None,
        task_type=task.task_type,
        title=task.title,
        status=task.status,
        priority=task.priority,
        notes=task.notes,
        source=task.source,
        created_at=task.created_at,
        started_at=task.started_at,
        completed_at=task.completed_at,
    )


def request_to_schema(req: GuestRequest) -> GuestRequestOut:
    return GuestRequestOut(
        id=req.id,
        room_id=req.room_id,
        room_number=req.room.room_number if req.room else None,
        hint_room_number=req.hint_room_number,
        original_message=req.original_message,
        parsed_result=req.parsed_result,
        processing_status=req.processing_status,
        review_reason=req.review_reason,
        llm_provider=req.llm_provider,
        created_at=req.created_at,
        reviewed_at=req.reviewed_at,
    )


def _room_to_summary(room: Room) -> RoomSummaryOut:
    active_tasks = [t for t in room.tasks if t.status in ("pending", "in_progress")]
    # Prioritize turnover/in_progress task as the displayed current task
    active_tasks_sorted = sorted(
        active_tasks,
        key=lambda t: (0 if t.status == "in_progress" else 1, 0 if t.task_type == "turnover" else 1, t.id),
    )
    current_task = active_tasks_sorted[0] if active_tasks_sorted else None
    pending_reqs = sum(
        1 for r in room.guest_requests if r.processing_status in ("awaiting_approval", "needs_review")
    )

    return RoomSummaryOut(
        id=room.id,
        room_number=room.room_number,
        floor=room.floor,
        room_type=room.room_type,
        status=room.status,
        current_guest_name=room.current_guest_name,
        expected_checkout=room.expected_checkout,
        arriving_today=room.arriving_today,
        skip_cleaning_today=room.skip_cleaning_today,
        housekeeping_note=room.housekeeping_note,
        assigned_cleaner_id=current_task.assigned_to if current_task else None,
        assigned_cleaner_name=current_task.assignee.name if (current_task and current_task.assignee) else None,
        current_task=task_to_schema(current_task) if current_task else None,
        active_task_count=len(active_tasks),
        pending_request_count=pending_reqs,
        last_booking_event_at=room.last_booking_event_at,
        updated_at=room.updated_at,
    )


def get_staff_list(db: Session) -> list[StaffOut]:
    staff_members = db.scalars(select(Staff).order_by(Staff.is_active.desc(), Staff.name.asc())).all()
    active_counts_rows = db.execute(
        select(CleaningTask.assigned_to, func.count(CleaningTask.id))
        .where(CleaningTask.status.in_(["pending", "in_progress"]), CleaningTask.assigned_to.is_not(None))
        .group_by(CleaningTask.assigned_to)
    ).all()
    counts_map = {staff_id: count for staff_id, count in active_counts_rows}

    return [
        StaffOut(
            id=member.id,
            name=member.name,
            role=member.role,
            is_active=member.is_active,
            active_task_count=counts_map.get(member.id, 0),
        )
        for member in staff_members
    ]


def update_staff_status(db: Session, staff_id: int, is_active: bool) -> StaffOut:
    member = db.scalar(select(Staff).where(Staff.id == staff_id))
    if member is None:
        raise NotFoundError(f"Staff member {staff_id} was not found.")

    active_count = (
        db.scalar(
            select(func.count())
            .select_from(CleaningTask)
            .where(
                CleaningTask.assigned_to == staff_id,
                CleaningTask.status.in_(["pending", "in_progress"]),
            )
        )
        or 0
    )
    if not is_active and active_count > 0:
        raise ConflictError(
            f"Cannot mark {member.name} inactive while {active_count} active task(s) remain assigned."
        )

    member.is_active = is_active
    db.commit()
    db.refresh(member)
    return StaffOut(
        id=member.id,
        name=member.name,
        role=member.role,
        is_active=member.is_active,
        active_task_count=active_count,
    )


def get_all_rooms(db: Session) -> list[RoomSummaryOut]:
    rooms = db.scalars(
        select(Room)
        .options(
            joinedload(Room.tasks).joinedload(CleaningTask.assignee),
            joinedload(Room.tasks).joinedload(CleaningTask.room),
            joinedload(Room.guest_requests),
        )
        .order_by(Room.arriving_today.desc(), Room.room_number.asc())
    ).unique().all()
    return [_room_to_summary(room) for room in rooms]


def get_board(db: Session) -> BoardResponseOut:
    rooms = get_all_rooms(db)
    grouped: dict[str, list[RoomSummaryOut]] = {
        "occupied": [],
        "dirty": [],
        "ready": [],
    }
    for room in rooms:
        grouped[room.status].append(room)

    pending_tasks = db.scalar(
        select(func.count()).select_from(CleaningTask).where(CleaningTask.status == "pending")
    ) or 0
    in_progress_tasks = db.scalar(
        select(func.count()).select_from(CleaningTask).where(CleaningTask.status == "in_progress")
    ) or 0
    review_queue_count = db.scalar(
        select(func.count())
        .select_from(GuestRequest)
        .where(GuestRequest.processing_status.in_(["awaiting_approval", "needs_review"]))
    ) or 0

    recent_logs = db.scalars(
        select(RoomActivityLog).order_by(RoomActivityLog.id.desc()).limit(25)
    ).all()

    counts = BoardCountsOut(
        total_rooms=len(rooms),
        occupied_rooms=len(grouped["occupied"]),
        dirty_rooms=len(grouped["dirty"]),
        ready_rooms=len(grouped["ready"]),
        pending_tasks=pending_tasks,
        in_progress_tasks=in_progress_tasks,
        arriving_today_rooms=sum(1 for r in rooms if r.arriving_today),
        review_queue_count=review_queue_count,
    )

    return BoardResponseOut(
        counts=counts,
        grouped=grouped,  # type: ignore[arg-type]
        rooms=rooms,
        staff=get_staff_list(db),
        recent_activity=[ActivityLogOut.model_validate(log) for log in recent_logs],
    )


def get_room_detail(db: Session, room_id: int) -> RoomDetailOut:
    room = db.scalar(
        select(Room)
        .where(Room.id == room_id)
        .options(
            joinedload(Room.tasks).joinedload(CleaningTask.assignee),
            joinedload(Room.tasks).joinedload(CleaningTask.room),
            joinedload(Room.guest_requests).joinedload(GuestRequest.room),
            joinedload(Room.activity_logs),
        )
    )
    if room is None:
        raise NotFoundError(f"Room with id {room_id} was not found.")

    summary = _room_to_summary(room)
    return RoomDetailOut(
        **summary.model_dump(),
        tasks=[task_to_schema(t) for t in room.tasks],
        guest_requests=[request_to_schema(r) for r in room.guest_requests],
        activity_logs=[ActivityLogOut.model_validate(log) for log in room.activity_logs[:30]],
    )


def checkout_room(db: Session, room_id: int, actor: str = "Front Desk") -> RoomDetailOut:
    room = db.scalar(select(Room).where(Room.id == room_id).with_for_update())
    if room is None:
        raise NotFoundError(f"Room with id {room_id} was not found.")

    if room.status == "dirty":
        raise ConflictError(f"Room {room.room_number} is already dirty and awaiting cleaning.")
    if room.status == "ready":
        raise ConflictError(f"Room {room.room_number} is already ready (vacant).")

    now = utc_now()
    departing_guest = room.current_guest_name or "Guest"
    room.status = "dirty"
    room.current_guest_name = None
    room.expected_checkout = None
    room.skip_cleaning_today = False
    room.updated_at = now

    db.add(
        RoomActivityLog(
            room_id=room.id,
            event_type="guest_checked_out",
            description=f"{departing_guest} checked out; room marked dirty.",
            actor=actor,
            created_at=now,
        )
    )

    existing_active_turnover = db.scalar(
        select(CleaningTask).where(
            CleaningTask.room_id == room.id,
            CleaningTask.task_type == "turnover",
            CleaningTask.status.in_(["pending", "in_progress"]),
        )
    )
    if existing_active_turnover is None:
        priority = "high" if room.arriving_today else "normal"
        db.add(
            CleaningTask(
                room_id=room.id,
                task_type="turnover",
                title="Turnover cleaning",
                status="pending",
                priority=priority,
                notes="Priority turnaround — guest arriving today" if room.arriving_today else "Created on guest checkout",
                source="checkout",
                created_at=now,
            )
        )
        db.add(
            RoomActivityLog(
                room_id=room.id,
                event_type="task_created",
                description="Turnover cleaning task created.",
                actor="System",
                created_at=now,
            )
        )

    db.commit()
    return get_room_detail(db, room_id)


def checkin_room(db: Session, room_id: int, payload: CheckinIn, actor: str = "Front Desk") -> RoomDetailOut:
    room = db.scalar(select(Room).where(Room.id == room_id).with_for_update())
    if room is None:
        raise NotFoundError(f"Room with id {room_id} was not found.")

    if room.status == "dirty":
        raise ConflictError(f"Room {room.room_number} is dirty — complete cleaning before check-in.")
    if room.status == "occupied":
        raise ConflictError(f"Room {room.room_number} is already occupied.")

    now = utc_now()
    guest_name = (payload.guest_name or "Walk-in Guest").strip() or "Walk-in Guest"
    room.status = "occupied"
    room.current_guest_name = guest_name
    room.expected_checkout = payload.expected_checkout or "Tomorrow · 11:00 AM"
    room.arriving_today = False
    room.skip_cleaning_today = False
    room.updated_at = now

    db.add(
        RoomActivityLog(
            room_id=room.id,
            event_type="guest_checked_in",
            description=f"{guest_name} checked into Room {room.room_number}.",
            actor=actor,
            created_at=now,
        )
    )
    db.commit()
    return get_room_detail(db, room_id)


def update_room_flags(
    db: Session,
    room_id: int,
    payload: RoomPriorityPatchIn,
    actor: str = "Housekeeping Lead",
) -> RoomDetailOut:
    room = db.scalar(select(Room).where(Room.id == room_id))
    if room is None:
        raise NotFoundError(f"Room with id {room_id} was not found.")

    now = utc_now()
    changes: list[str] = []
    if payload.arriving_today is not None and payload.arriving_today != room.arriving_today:
        room.arriving_today = payload.arriving_today
        changes.append("arriving today priority enabled" if payload.arriving_today else "arriving today priority cleared")
        # Keep active turnover task priority aligned with arrival priority
        active_turnovers = db.scalars(
            select(CleaningTask).where(
                CleaningTask.room_id == room.id,
                CleaningTask.task_type == "turnover",
                CleaningTask.status.in_(["pending", "in_progress"]),
            )
        ).all()
        for task in active_turnovers:
            task.priority = "high" if payload.arriving_today else "normal"

    if payload.skip_cleaning_today is not None and payload.skip_cleaning_today != room.skip_cleaning_today:
        room.skip_cleaning_today = payload.skip_cleaning_today
        changes.append("skip cleaning today enabled" if payload.skip_cleaning_today else "skip cleaning today cleared")

    if "housekeeping_note" in payload.model_fields_set:
        room.housekeeping_note = payload.housekeeping_note.strip() if payload.housekeeping_note else None
        changes.append("housekeeping note updated")

    if changes:
        room.updated_at = now
        db.add(
            RoomActivityLog(
                room_id=room.id,
                event_type="room_updated",
                description="; ".join(changes).capitalize() + ".",
                actor=actor,
                created_at=now,
            )
        )
        db.commit()

    return get_room_detail(db, room_id)
