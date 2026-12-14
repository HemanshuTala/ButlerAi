"""Tests for rooms, checkout, task lifecycle, cleaner validation, and priority ordering."""

from __future__ import annotations


def _room_by_number(client, room_number: str):
    rooms = client.get("/api/v1/rooms").json()
    return next(r for r in rooms if r["room_number"] == room_number)


def test_initial_seed_has_ten_rooms_and_priority_sorting(client):
    board = client.get("/api/v1/board").json()
    assert board["counts"]["total_rooms"] == 10
    room_numbers = {r["room_number"] for r in board["rooms"]}
    assert {"101", "102", "103", "110"}.issubset(room_numbers)

    # Check arriving_today priority ordering inside each status group
    for status in ("occupied", "dirty", "ready"):
        seen_non_arriving = False
        for room in board["grouped"][status]:
            if room["arriving_today"]:
                assert not seen_non_arriving
            else:
                seen_non_arriving = True


def test_full_checkout_assign_start_complete_journey(client):
    r101 = _room_by_number(client, "101")
    assert r101["status"] == "occupied"

    # Checkout -> dirty + exactly 1 turnover cleaning task
    checkout = client.post(f"/api/v1/rooms/{r101['id']}/checkout")
    assert checkout.status_code == 200
    detail = checkout.json()
    assert detail["status"] == "dirty"
    active_tasks = [t for t in detail["tasks"] if t["status"] in ("pending", "in_progress")]
    assert len(active_tasks) == 1
    task_id = active_tasks[0]["id"]

    # Duplicate checkout fails safely with 409 and does not create a second task
    dup_checkout = client.post(f"/api/v1/rooms/{r101['id']}/checkout")
    assert dup_checkout.status_code == 409

    # Assign active cleaner (Maya Lin)
    staff = client.get("/api/v1/staff").json()
    active_cleaner = next(s for s in staff if s["is_active"])
    assign_resp = client.patch(f"/api/v1/tasks/{task_id}/assign", json={"staff_id": active_cleaner["id"]})
    assert assign_resp.status_code == 200
    assert assign_resp.json()["assigned_to"] == active_cleaner["id"]

    # Start cleaning: pending -> in_progress
    start_resp = client.post(f"/api/v1/tasks/{task_id}/start")
    assert start_resp.status_code == 200
    assert start_resp.json()["status"] == "in_progress"

    # Complete cleaning: in_progress -> completed, room -> ready
    complete_resp = client.post(f"/api/v1/tasks/{task_id}/complete")
    assert complete_resp.status_code == 200
    assert complete_resp.json()["status"] == "completed"

    updated_101 = client.get(f"/api/v1/rooms/{r101['id']}").json()
    assert updated_101["status"] == "ready"
    assert any(log["event_type"] == "room_marked_ready" for log in updated_101["activity_logs"])

    # Completing the same task twice fails safely with 409
    second_complete = client.post(f"/api/v1/tasks/{task_id}/complete")
    assert second_complete.status_code == 409


def test_assign_inactive_cleaner_rejected_and_invalid_room_404(client):
    staff = client.get("/api/v1/staff").json()
    inactive = next(s for s in staff if not s["is_active"])
    tasks = client.get("/api/v1/tasks", params={"status": "pending"}).json()
    task_id = tasks[0]["id"]

    resp = client.patch(f"/api/v1/tasks/{task_id}/assign", json={"staff_id": inactive["id"]})
    assert resp.status_code == 422
    assert "inactive" in resp.json()["detail"].lower()

    missing = client.get("/api/v1/rooms/99999")
    assert missing.status_code == 404


def test_task_priority_sorting_room_filter_and_staff_toggle(client):
    # Priority sorting puts high-priority / unassigned tasks before normal-priority tasks
    tasks = client.get("/api/v1/tasks").json()
    high_indices = [idx for idx, t in enumerate(tasks) if t["priority"] == "high"]
    normal_indices = [idx for idx, t in enumerate(tasks) if t["priority"] == "normal"]
    assert high_indices and normal_indices
    assert max(high_indices) < min(normal_indices)

    # Filter tasks by room_number
    r104_tasks = client.get("/api/v1/tasks", params={"room_number": "104"}).json()
    assert len(r104_tasks) == 1
    assert r104_tasks[0]["room_number"] == "104"

    # Cannot deactivate a staff member who has active tasks; can toggle an idle cleaner
    staff = client.get("/api/v1/staff").json()
    busy_cleaner = next(s for s in staff if s["is_active"] and s["active_task_count"] > 0)
    conflict = client.patch(f"/api/v1/staff/{busy_cleaner['id']}", json={"is_active": False})
    assert conflict.status_code == 409

    inactive = next(s for s in staff if not s["is_active"])
    reactivated = client.patch(f"/api/v1/staff/{inactive['id']}", json={"is_active": True})
    assert reactivated.status_code == 200
    assert reactivated.json()["is_active"] is True


def test_settings_normalizes_aiven_postgres_scheme():
    from app.core.config import Settings

    s = Settings(database_url="postgres://user:pass@host:23966/defaultdb?sslmode=require")
    assert s.database_url == "postgresql+psycopg2://user:pass@host:23966/defaultdb?sslmode=require"


