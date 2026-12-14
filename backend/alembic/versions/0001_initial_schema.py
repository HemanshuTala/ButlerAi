"""Initial housekeeping schema (6 core tables).

Revision ID: 0001_initial_schema
Revises:
Create Date: 2026-12-13
"""

from __future__ import annotations

from alembic import op
import sqlalchemy as sa

revision = "0001_initial_schema"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "rooms",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_number", sa.String(16), nullable=False),
        sa.Column("floor", sa.Integer(), nullable=False),
        sa.Column("room_type", sa.String(64), nullable=False),
        sa.Column("status", sa.String(24), nullable=False, server_default="ready"),
        sa.Column("current_guest_name", sa.String(120), nullable=True),
        sa.Column("expected_checkout", sa.String(32), nullable=True),
        sa.Column("arriving_today", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("skip_cleaning_today", sa.Boolean(), nullable=False, server_default=sa.text("false")),
        sa.Column("housekeeping_note", sa.Text(), nullable=True),
        sa.Column("last_booking_event_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("room_number", name="uq_rooms_room_number"),
    )
    op.create_index("ix_rooms_room_number", "rooms", ["room_number"])
    op.create_index("ix_rooms_status", "rooms", ["status"])

    op.create_table(
        "staff",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("name", sa.String(80), nullable=False),
        sa.Column("role", sa.String(48), nullable=False, server_default="Room Attendant"),
        sa.Column("is_active", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("name", name="uq_staff_name"),
    )

    op.create_table(
        "cleaning_tasks",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("assigned_to", sa.Integer(), sa.ForeignKey("staff.id", ondelete="SET NULL"), nullable=True),
        sa.Column("task_type", sa.String(32), nullable=False, server_default="turnover"),
        sa.Column("title", sa.String(160), nullable=False),
        sa.Column("status", sa.String(24), nullable=False, server_default="pending"),
        sa.Column("priority", sa.String(16), nullable=False, server_default="normal"),
        sa.Column("notes", sa.Text(), nullable=True),
        sa.Column("source", sa.String(32), nullable=False, server_default="staff"),
        sa.Column("source_event_id", sa.String(128), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.UniqueConstraint("source_event_id", name="uq_cleaning_tasks_source_event_id"),
    )
    op.create_index("ix_cleaning_tasks_room_id", "cleaning_tasks", ["room_id"])
    op.create_index("ix_cleaning_tasks_assigned_to", "cleaning_tasks", ["assigned_to"])
    op.create_index("ix_cleaning_tasks_status", "cleaning_tasks", ["status"])

    op.create_table(
        "guest_requests",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("hint_room_number", sa.String(16), nullable=True),
        sa.Column("original_message", sa.Text(), nullable=False),
        sa.Column("parsed_result", sa.JSON(), nullable=True),
        sa.Column("processing_status", sa.String(32), nullable=False, server_default="needs_review"),
        sa.Column("review_reason", sa.Text(), nullable=True),
        sa.Column("llm_provider", sa.String(32), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("reviewed_at", sa.DateTime(timezone=True), nullable=True),
    )
    op.create_index("ix_guest_requests_room_id", "guest_requests", ["room_id"])
    op.create_index("ix_guest_requests_processing_status", "guest_requests", ["processing_status"])

    op.create_table(
        "booking_events",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("event_id", sa.String(128), nullable=False),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="SET NULL"), nullable=True),
        sa.Column("room_number", sa.String(16), nullable=False),
        sa.Column("event_type", sa.String(24), nullable=False),
        sa.Column("occurred_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("processing_status", sa.String(32), nullable=False),
        sa.UniqueConstraint("event_id", name="uq_booking_events_event_id"),
    )
    op.create_index("ix_booking_events_event_id", "booking_events", ["event_id"])

    op.create_table(
        "room_activity_logs",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("room_id", sa.Integer(), sa.ForeignKey("rooms.id", ondelete="CASCADE"), nullable=False),
        sa.Column("event_type", sa.String(48), nullable=False),
        sa.Column("description", sa.Text(), nullable=False),
        sa.Column("actor", sa.String(80), nullable=False, server_default="System"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
    )
    op.create_index("ix_room_activity_logs_room_id", "room_activity_logs", ["room_id"])


def downgrade() -> None:
    op.drop_table("room_activity_logs")
    op.drop_table("booking_events")
    op.drop_table("guest_requests")
    op.drop_table("cleaning_tasks")
    op.drop_table("staff")
    op.drop_table("rooms")
