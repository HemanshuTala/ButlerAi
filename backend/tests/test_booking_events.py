"""Tests for idempotent and out-of-order booking event ingestion."""

from __future__ import annotations


def test_sample_messy_booking_events(client):
    jsonl = "\n".join(
        [
            '{"event_id":"e1","type":"checkout","room":"101","occurred_at":"2027-01-10T10:00:00Z"}',
            '{"event_id":"e1","type":"checkout","room":"101","occurred_at":"2027-01-10T10:00:00Z"}',
            '{"event_id":"e2","type":"checkin","room":"102","occurred_at":"2027-01-10T14:00:00Z"}',
            '{"event_id":"e3","type":"checkout","room":"102","occurred_at":"2027-01-10T09:00:00Z"}',
        ]
    )

    resp = client.post(
        "/api/v1/booking-events",
        content=jsonl,
        headers={"Content-Type": "text/plain"},
    )
    assert resp.status_code == 200
    statuses = [item["processing_status"] for item in resp.json()]
    assert statuses == ["applied", "duplicate_ignored", "applied", "ignored_stale"]

    rooms = client.get("/api/v1/rooms").json()
    r101 = next(r for r in rooms if r["room_number"] == "101")
    r102 = next(r for r in rooms if r["room_number"] == "102")

    assert r101["status"] == "dirty"
    assert r101["active_task_count"] == 1

    assert r102["status"] == "occupied"
    assert r102["active_task_count"] == 0
