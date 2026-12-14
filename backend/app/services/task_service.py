"""Cleaning task lifecycle services (pending -> in_progress -> completed / cancelled)."""

from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.exceptions import ConflictError, NotFoundError, ValidationDomainError
from app.models import CleaningTask, Room, RoomActivityLog, Staff, utc_now
from app.schemas import TaskCreateIn, TaskOut
from app.services.room_service import task_to_schema


def _load_task(db: Session, task_id: int) -> CleaningTask:
    task = db.scalar(
        select(CleaningTask)
        .where(CleaningTask.id == task_id)
        .options(joinedload(CleaningTask.room), joinedload(CleaningTask.assignee))
    )
    if task is None:
        raise NotFoundError(f"Cleaning task {task_id} was not found.")
    return task


def list_tasks(
    db: Session,
    *,
    status: str | None = None,
    staff_id: int | None = None,
    room_number: str | None = None,
) -> list[TaskOut]:
    stmt = (
        select(CleaningTask)
        .join(CleaningTask.room)
        .options(joinedload(CleaningTask.room), joinedload(CleaningTask.assignee))
    )
    if status:
        stmt = stmt.where(CleaningTask.status == status)
    if staff_id is not None:
        stmt = stmt.where(CleaningTask.assigned_to == staff_id)
    if room_number:
        stmt = stmt.where(Room.room_number == room_number.strip())
    tasks = db.scalars(stmt).all()

    status_rank = {"in_progress": 0, "pending": 1, "completed": 2, "cancelled": 3}
    priority_rank = {"high": 0, "normal": 1, "low": 2}
    tasks_sorted = sorted(
        tasks,
        key=lambda t: (
            status_rank.get(t.status, 9),
            priority_rank.get(t.priority, 9),
            0 if (t.status in ("pending", "in_progress") and t.assigned_to is None) else 1,
            -t.id,
        ),
    )
    return [task_to_schema(t) for t in tasks_sorted]


def create_task(db: Session, payload: TaskCreateIn, actor: str = "Housekeeping Lead") -> TaskOut:
    room = db.scalar(select(Room).where(Room.id == payload.room_id))
    if room is None:
        raise NotFoundError(f"Room with id {payload.room_id} was not found.")

    if payload.assigned_to is not None:
        staff = db.scalar(select(Staff).where(Staff.id == payload.assigned_to))
        if staff is None:
            raise NotFoundError(f"Staff member {payload.assigned_to} was not found.")
        if not staff.is_active:
            raise ValidationDomainError(f"Cannot assign task to inactive staff member '{staff.name}'.")

    if payload.task_type == "turnover":
        existing = db.scalar(
            select(CleaningTask).where(
                CleaningTask.room_id == room.id,
                CleaningTask.task_type == "turnover",
                CleaningTask.status.in_(["pending", "in_progress"]),
            )
        )
        if existing is not None:
            raise ConflictError(f"Room {room.room_number} already has an active turnover cleaning task.")

    now = utc_now()
    task = CleaningTask(
        room_id=room.id,
        assigned_to=payload.assigned_to,
        task_type=payload.task_type,
        title=payload.title,
        status="pending",
        priority=payload.priority,
        notes=payload.notes,
        source="staff",
        created_at=now,
    )
    db.add(task)
    db.add(
        RoomActivityLog(
            room_id=room.id,
            event_type="task_created",
            description=f"Task created: {payload.title}.",
            actor=actor,
            created_at=now,
        )
    )
    db.commit()
    return task_to_schema(_load_task(db, task.id))


def assign_task(
    db: Session,
    task_id: int,
    staff_id: int | None,
    actor: str = "Housekeeping Lead",
) -> TaskOut:
    task = _load_task(db, task_id)
    if task.status in ("completed", "cancelled"):
        raise ConflictError(f"Cannot reassign task {task_id} because it is already {task.status}.")

    staff: Staff | None = None
    if staff_id is not None:
        staff = db.scalar(select(Staff).where(Staff.id == staff_id))
        if staff is None:
            raise NotFoundError(f"Staff member {staff_id} was not found.")
        if not staff.is_active:
            raise ValidationDomainError(f"Cannot assign task to inactive cleaner '{staff.name}'.")

    now = utc_now()
    task.assigned_to = staff.id if staff else None
    description = f"Assigned '{task.title}' to {staff.name}." if staff else f"Unassigned '{task.title}'."

    db.add(
        RoomActivityLog(
            room_id=task.room_id,
            event_type="task_assigned",
            description=description,
            actor=actor,
            created_at=now,
        )
    )
    db.commit()
    return task_to_schema(_load_task(db, task.id))


def start_task(db: Session, task_id: int, actor: str | None = None) -> TaskOut:
    task = _load_task(db, task_id)
    if task.status != "pending":
        raise ConflictError(f"Task {task_id} cannot be started from status '{task.status}'.")

    now = utc_now()
    task.status = "in_progress"
    task.started_at = now
    actor_name = actor or (task.assignee.name if task.assignee else "Housekeeping")

    db.add(
        RoomActivityLog(
            room_id=task.room_id,
            event_type="cleaning_started",
            description=f"Started: {task.title}.",
            actor=actor_name,
            created_at=now,
        )
    )
    db.commit()
    return task_to_schema(_load_task(db, task.id))


def complete_task(db: Session, task_id: int, actor: str | None = None) -> TaskOut:
    task = db.scalar(
        select(CleaningTask)
        .where(CleaningTask.id == task_id)
        .with_for_update()
    )
    if task is None:
        raise NotFoundError(f"Cleaning task {task_id} was not found.")

    if task.status == "completed":
        raise ConflictError(f"Task {task_id} is already completed.")
    if task.status == "cancelled":
        raise ConflictError(f"Task {task_id} was cancelled and cannot be completed.")

    room = db.scalar(select(Room).where(Room.id == task.room_id).with_for_update())
    if room is None:
        raise NotFoundError(f"Room for task {task_id} was not found.")

    if task.task_type == "turnover" and room.status != "dirty":
        raise ConflictError(
            f"Room {room.room_number} is '{room.status}', not 'dirty' — turnover cleaning cannot be completed."
        )

    now = utc_now()
    if task.started_at is None:
        task.started_at = now
    task.status = "completed"
    task.completed_at = now

    assignee_name = None
    if task.assigned_to:
        staff = db.scalar(select(Staff).where(Staff.id == task.assigned_to))
        assignee_name = staff.name if staff else None
    actor_name = actor or assignee_name or "Housekeeping"

    db.add(
        RoomActivityLog(
            room_id=room.id,
            event_type="task_completed",
            description=f"Completed: {task.title}.",
            actor=actor_name,
            created_at=now,
        )
    )

    if task.task_type == "turnover":
        remaining_turnovers = db.scalars(
            select(CleaningTask).where(
                CleaningTask.room_id == room.id,
                CleaningTask.task_type == "turnover",
                CleaningTask.status.in_(["pending", "in_progress"]),
                CleaningTask.id != task.id,
            )
        ).all()
        if not remaining_turnovers and room.status == "dirty":
            room.status = "ready"
            room.skip_cleaning_today = False
            room.updated_at = now
            db.add(
                RoomActivityLog(
                    room_id=room.id,
                    event_type="room_marked_ready",
                    description=f"Room {room.room_number} marked ready after cleaning completion.",
                    actor="System",
                    created_at=now,
                )
            )

    db.commit()
    return task_to_schema(_load_task(db, task.id))


def cancel_task(db: Session, task_id: int, actor: str = "Housekeeping Lead") -> TaskOut:
    task = _load_task(db, task_id)
    if task.status in ("completed", "cancelled"):
        raise ConflictError(f"Task {task_id} is already {task.status}.")

    now = utc_now()
    task.status = "cancelled"
    db.add(
        RoomActivityLog(
            room_id=task.room_id,
            event_type="task_cancelled",
            description=f"Cancelled task: {task.title}.",
            actor=actor,
            created_at=now,
        )
    )
    db.commit()
    return task_to_schema(_load_task(db, task.id))
