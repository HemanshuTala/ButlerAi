import { ArrowUpRight, BellOff, Clock, MessageSquareText, User } from "lucide-react";
import type { RoomSummary } from "../../types";
import { RoomStatusBadge } from "../common/StatusBadge";

interface RoomCardProps {
  room: RoomSummary;
  selected?: boolean;
  onSelect: (roomId: number) => void;
}

export function RoomCard({ room, selected = false, onSelect }: RoomCardProps) {
  const showTags =
    room.arriving_today ||
    room.skip_cleaning_today ||
    room.assigned_cleaner_name ||
    room.status === "dirty" ||
    room.pending_request_count > 0;

  const timeLabel =
    room.status === "occupied"
      ? `Checkout ${room.expected_checkout}`
      : `Checked out ${room.expected_checkout}`;

  return (
    <button
      type="button"
      onClick={() => onSelect(room.id)}
      className={`group w-full rounded-lg border bg-white p-3.5 text-left transition-colors ${
        selected
          ? "border-[#637B65] ring-1 ring-[#637B65]/30"
          : "border-[#E5E3DC] hover:border-[#D3D0C7]"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-heading text-base font-semibold tracking-tight text-[#202923] tabular-nums">
              {room.room_number}
            </span>
            <span className="text-xs text-[#777C75]">{room.room_type}</span>
          </div>
          <div className="mt-0.5 text-[11px] text-[#777C75]">Floor {room.floor}</div>
        </div>
        <RoomStatusBadge status={room.status} />
      </div>

      {showTags && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          {room.arriving_today && (
            <span className="inline-flex items-center gap-1 rounded border border-[#ECD5CA] bg-[#FBF4F0] px-1.5 py-0.5 text-[11px] font-medium text-[#9E593B]">
              <ArrowUpRight className="h-3 w-3" />
              Arrival today
            </span>
          )}
          {room.skip_cleaning_today && (
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E3DC] bg-[#EFEEE8] px-1.5 py-0.5 text-[11px] font-medium text-[#202923]">
              <BellOff className="h-3 w-3 text-[#777C75]" />
              Skip cleaning
            </span>
          )}
          {room.pending_request_count > 0 && (
            <span className="inline-flex items-center gap-1 rounded border border-[#ECD5CA] bg-[#FBF4F0] px-1.5 py-0.5 text-[11px] font-medium text-[#C47C5B]">
              <MessageSquareText className="h-3 w-3" />
              {room.pending_request_count} request{room.pending_request_count > 1 ? "s" : ""}
            </span>
          )}
          {room.assigned_cleaner_name ? (
            <span className="inline-flex items-center gap-1 rounded border border-[#E5E3DC] bg-[#F6F4EF] px-1.5 py-0.5 text-[11px] font-medium text-[#202923]">
              <User className="h-3 w-3 text-[#777C75]" />
              {room.assigned_cleaner_name}
            </span>
          ) : room.status === "dirty" ? (
            <span className="inline-flex items-center rounded border border-[#ECD5CA] bg-[#FBF4F0] px-1.5 py-0.5 text-[11px] font-medium text-[#9E593B]">
              Unassigned
            </span>
          ) : null}
        </div>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EFEEE8] pt-2.5 text-xs">
        {room.current_task ? (
          <span className="truncate font-medium text-[#202923]">
            {room.current_task.status === "in_progress" ? "In progress: " : ""}
            {room.current_task.title}
          </span>
        ) : room.status === "occupied" && room.current_guest_name ? (
          <span className="truncate text-[#202923]">{room.current_guest_name}</span>
        ) : (
          <span className="text-[#777C75]">
            {room.status === "ready" ? "Inspected & ready" : "No active task"}
          </span>
        )}

        {room.expected_checkout && (
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-[#777C75] tabular-nums">
            <Clock className="h-3 w-3" />
            {timeLabel}
          </span>
        )}
      </div>
    </button>
  );
}
