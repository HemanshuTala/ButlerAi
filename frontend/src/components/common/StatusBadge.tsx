import type { RoomStatus, TaskPriority, TaskStatus } from "../../types";

export function RoomStatusBadge({ status }: { status: RoomStatus }) {
  const config: Record<RoomStatus, { label: string; badge: string; dot: string }> = {
    occupied: {
      label: "Occupied",
      badge: "border-[#E5E3DC] bg-[#EFEEE8] text-[#202923]",
      dot: "bg-[#777C75]",
    },
    dirty: {
      label: "Dirty",
      badge: "border-[#ECD5CA] bg-[#FBF4F0] text-[#9E593B]",
      dot: "bg-[#C47C5B]",
    },
    ready: {
      label: "Ready",
      badge: "border-[#D6E0D7] bg-[#EFF4EF] text-[#455A47]",
      dot: "bg-[#637B65]",
    },
  };
  const item = config[status];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-medium ${item.badge}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${item.dot}`} />
      {item.label}
    </span>
  );
}

export function TaskStatusBadge({ status }: { status: TaskStatus }) {
  const config: Record<TaskStatus, { label: string; style: string }> = {
    pending: {
      label: "Pending",
      style: "border-[#E5E3DC] bg-[#EFEEE8] text-[#4B534C]",
    },
    in_progress: {
      label: "In progress",
      style: "border-[#ECD5CA] bg-[#FBF4F0] text-[#9E593B]",
    },
    completed: {
      label: "Completed",
      style: "border-[#D6E0D7] bg-[#EFF4EF] text-[#455A47]",
    },
    cancelled: {
      label: "Cancelled",
      style: "border-[#E5E3DC] bg-white text-[#777C75]",
    },
  };

  const item = config[status];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${item.style}`}
    >
      {item.label}
    </span>
  );
}

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  if (priority === "high") {
    return (
      <span className="inline-flex items-center rounded-md border border-[#ECD5CA] bg-[#FBF4F0] px-2 py-0.5 text-[11px] font-medium text-[#9E593B]">
        High
      </span>
    );
  }
  if (priority === "low") {
    return (
      <span className="inline-flex items-center rounded-md border border-[#E5E3DC] bg-[#F6F4EF] px-2 py-0.5 text-[11px] font-medium text-[#777C75]">
        Low
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-md border border-[#E5E3DC] bg-white px-2 py-0.5 text-[11px] font-medium text-[#777C75]">
      Normal
    </span>
  );
}
