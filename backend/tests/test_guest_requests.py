"""Tests for the AI guest request pipeline, deterministic validation, and staff approval."""

from __future__ import annotations

from app.integrations.llm.client import LLMIntegrationError


def test_valid_guest_request_awaits_approval_then_creates_task_and_note(client):
    def fake_extractor(message, hint_room, valid_rooms, settings):
        return (
            "groq",
            {
                "room_number": "105",
                "requests": [
                    {
                        "type": "deliver_towels",
                        "quantity": 2,
                        "details": "Deliver extra towels",
                        "priority": "normal",
                    },
                    {
                        "type": "skip_cleaning",
                        "quantity": None,
                        "details": "Skip housekeeping today",
                        "priority": "normal",
                    },
                ],
                "requires_review": False,
                "confidence": 0.96,
                "reason": None,
            },
        )

    client.app.state.llm_extractor = fake_extractor
    submit_resp = client.post(
        "/api/v1/guest-requests",
        json={"message": "Room 105: Can I have extra towels, and please skip cleaning today."},
    )
    assert submit_resp.status_code == 201
    req_data = submit_resp.json()
    assert req_data["processing_status"] == "awaiting_approval"
    assert req_data["room_number"] == "105"

    # Room 105 should NOT have skip_cleaning_today executed yet before staff approval
    rooms = client.get("/api/v1/rooms").json()
    r105 = next(r for r in rooms if r["room_number"] == "105")
    assert r105["skip_cleaning_today"] is False

    # Staff approves extracted requests
    approve_resp = client.post(f"/api/v1/guest-requests/{req_data['id']}/approve", json={})
    assert approve_resp.status_code == 200
    assert approve_resp.json()["processing_status"] == "approved"

    r105_detail = client.get(f"/api/v1/rooms/{r105['id']}").json()
    assert r105_detail["skip_cleaning_today"] is True
    assert any("towels" in t["title"].lower() for t in r105_detail["tasks"])
    assert "skip cleaning" in (r105_detail["housekeeping_note"] or "").lower()


def test_invalid_ai_output_and_ambiguous_request_and_llm_failure(client):
    # 1. Invalid AI response shape -> preserved in needs_review
    client.app.state.llm_extractor = lambda *_: ("groq", {"room_number": "101", "requests": [{"type": "unknown_op", "details": "??"}]})
    bad_ai = client.post("/api/v1/guest-requests", json={"message": "Do something weird in 101"})
    assert bad_ai.status_code == 201
    assert bad_ai.json()["processing_status"] == "needs_review"
    assert bad_ai.json()["original_message"] == "Do something weird in 101"

    # 2. Ambiguous request without room -> needs_review
    client.app.state.llm_extractor = lambda *_: (
        "groq",
        {
            "room_number": None,
            "requests": [{"type": "deliver_item", "quantity": 1, "details": "Help needed", "priority": "normal"}],
            "requires_review": True,
            "confidence": 0.4,
            "reason": "Missing room number",
        },
    )
    ambiguous = client.post("/api/v1/guest-requests", json={"message": "Can someone bring that thing?"})
    assert ambiguous.status_code == 201
    assert ambiguous.json()["processing_status"] == "needs_review"

    # 3. LLM failure -> original request preserved in needs_review
    def failing_llm(*_):
        raise LLMIntegrationError("Groq timeout")

    client.app.state.llm_extractor = failing_llm
    failed = client.post("/api/v1/guest-requests", json={"message": "Need extra pillows in 108"})
    assert failed.status_code == 201
    assert failed.json()["processing_status"] == "needs_review"
    assert "timeout" in failed.json()["review_reason"].lower()

    review_queue = client.get("/api/v1/guest-requests/review").json()
    assert len(review_queue) == 3
