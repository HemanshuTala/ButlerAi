"""Cleaning task API endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.schemas import TaskAssignIn, TaskCreateIn, TaskOut
from app.services import task_service

router = APIRouter(prefix="/tasks", tags=["tasks"])


@router.get("", response_model=list[TaskOut])
def list_tasks(
    status: str | None = Query(default=None),
    staff_id: int | None = Query(default=None),
    room_number: str | None = Query(default=None),
    db: Session = Depends(get_db),
) -> list[TaskOut]:
    return task_service.list_tasks(db, status=status, staff_id=staff_id, room_number=room_number)


@router.post("", response_model=TaskOut, status_code=201)
def create_task(payload: TaskCreateIn, db: Session = Depends(get_db)) -> TaskOut:
    return task_service.create_task(db, payload)


@router.patch("/{task_id}/assign", response_model=TaskOut)
def assign_task(task_id: int, payload: TaskAssignIn, db: Session = Depends(get_db)) -> TaskOut:
    return task_service.assign_task(db, task_id, payload.staff_id)


@router.post("/{task_id}/start", response_model=TaskOut)
def start_task(task_id: int, db: Session = Depends(get_db)) -> TaskOut:
    return task_service.start_task(db, task_id)


@router.post("/{task_id}/complete", response_model=TaskOut)
def complete_task(task_id: int, db: Session = Depends(get_db)) -> TaskOut:
    return task_service.complete_task(db, task_id)


@router.post("/{task_id}/cancel", response_model=TaskOut)
def cancel_task(task_id: int, db: Session = Depends(get_db)) -> TaskOut:
    return task_service.cancel_task(db, task_id)
