"""Automatic initial seed data (10 rooms 101-110 and housekeeping staff)."""

from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import CleaningTask, Room, RoomActivityLog, Staff, utc_now


INITIAL_STAFF = [
    ("Maya Lin", "Senior Attendant", True),
    ("Carlos Vega", "Room Attendant", True),
    ("Priya Nair", "Room Attendant", True),
    ("Liam O'Connor", "Floor Supervisor", True),
    ("Samira Patel", "On Leave", False),
]

# 10 rooms: 101-105 (Floor 1) and 106-110 (Floor 2)
# (room_number, floor, room_type, status, guest_name, expected_checkout, arriving_today, cleaner_name)
INITIAL_ROOMS = [
    ("101", 1, "Standard King", "occupied", "Elena Rostova", "11:00 AM", False, "Maya Lin"),
    ("102", 1, "Standard Queen", "dirty", None, "10:00 AM", True, "Carlos Vega"),
    ("103", 1, "Deluxe King", "ready", None, None, True, "Priya Nair"),
    ("104", 1, "Standard King", "dirty", None, "09:30 AM", True, None),
    ("105", 1, "Deluxe Twin", "occupied", "Marcus Vance", "Tomorrow", False, "Maya Lin"),
    ("106", 2, "Junior Suite", "dirty", None, "10:30 AM", False, "Liam O'Connor"),
    ("107", 2, "Deluxe King", "ready", None, None, False, "Priya Nair"),
    ("108", 2, "Executive Suite", "occupied", "Claire Bennett", "12:00 PM", False, "Carlos Vega"),
    ("109", 2, "Standard Queen", "ready", None, None, True, None),
    ("110", 2, "Deluxe Queen", "occupied", "Daniel Park", "Tomorrow", False, "Liam O'Connor"),
]


def seed_database(db: Session) -> None:
    """Idempotently seed staff and 10 rooms if the rooms table is empty."""
    room_count = db.scalar(select(func.count()).select_from(Room)) or 0
    if room_count > 0:
        return

    now = utc_now()
    staff_by_name: dict[str, Staff] = {}

    existing_staff = db.scalars(select(Staff)).all()
    if existing_staff:
        for member in existing_staff:
            staff_by_name[member.name] = member
    else:
        for name, role, is_active in INITIAL_STAFF:
            member = Staff(name=name, role=role, is_active=is_active, created_at=now)
            db.add(member)
            staff_by_name[name] = member
        db.flush()

    for (
        room_number,
        floor,
        room_type,
        status,
        guest_name,
        expected_checkout,
        arriving_today,
        cleaner_name,
    ) in INITIAL_ROOMS:
        room = Room(
            room_number=room_number,
            floor=floor,
            room_type=room_type,
            status=status,
            current_guest_name=guest_name,
            expected_checkout=expected_checkout,
            arriving_today=arriving_today,
            skip_cleaning_today=False,
            housekeeping_note="Guest prefers hypoallergenic pillows." if room_number == "105" else None,
            created_at=now,
            updated_at=now,
        )
        db.add(room)
        db.flush()

        db.add(
            RoomActivityLog(
                room_id=room.id,
                event_type="room_initialized",
                description=f"Room {room_number} initialized as {status}.",
                actor="System",
                created_at=now,
            )
        )

        if status == "dirty":
            assignee = staff_by_name.get(cleaner_name) if cleaner_name else None
            priority = "high" if arriving_today else "normal"
            db.add(
                CleaningTask(
                    room_id=room.id,
                    assigned_to=assignee.id if assignee else None,
                    task_type="turnover",
                    title="Turnover cleaning",
                    status="pending",
                    priority=priority,
                    notes="Priority turnaround — guest arriving today" if arriving_today else "Standard checkout turnover",
                    source="seed",
                    created_at=now,
                )
            )
            db.add(
                RoomActivityLog(
                    room_id=room.id,
                    event_type="task_created",
                    description="Turnover cleaning task queued.",
                    actor="System",
                    created_at=now,
                )
            )

    db.commit()
