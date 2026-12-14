import { useMemo, useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { UserCheck, UserPlus, UserX, Users } from "lucide-react";
import { z } from "zod";
import { EmptyState } from "../components/common/EmptyState";
import { useToast } from "../components/common/ToastProvider";
import { RoomDrawer } from "../components/rooms/RoomDrawer";
import {
  useBoardQuery,
  useStaffQuery,
  useStaffStatusMutation,
  useTaskLifecycleMutations,
  useTasksQuery,
} from "../hooks/useHousekeepingQueries";

const assignRoomSchema = z.object({
  staffId: z.string().min(1, "Select a cleaner."),
  roomId: z.string().min(1, "Select a room."),
});

type AssignRoomFormValues = z.infer<typeof assignRoomSchema>;

const SHIFT_CAPACITY_ROOMS = 4;

export function TeamPage() {
  const { notify } = useToast();
  const { data: staff, isLoading, isError, error, refetch } = useStaffQuery();
  const { data: board } = useBoardQuery();
  const { data: tasks } = useTasksQuery();
  const { assignTask, createTask } = useTaskLifecycleMutations();
  const staffStatusMutation = useStaffStatusMutation();
  const [drawerRoomId, setDrawerRoomId] = useState<number | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AssignRoomFormValues>({
    resolver: zodResolver(assignRoomSchema),
    defaultValues: { staffId: "", roomId: "" },
  });

  const activeStaff = (staff || []).filter((s) => s.is_active);
  const inactiveStaff = (staff || []).filter((s) => !s.is_active);
  const rooms = board?.rooms || [];
  const activeTasks = (tasks || []).filter(
    (t) => t.status === "pending" || t.status === "in_progress"
  );

  // Group Dirty/Unassigned rooms first, then remaining rooms numerically
  const orderedRoomsForAssignment = useMemo(() => {
    const rank = (r: (typeof rooms)[number]) => {
      if (r.status === "dirty" && !r.assigned_cleaner_id) return 0;
      if (r.status === "dirty") return 1;
      if (r.status === "occupied") return 2;
      return 3;
    };
    return [...rooms].sort((a, b) => {
      const diff = rank(a) - rank(b);
      return diff !== 0 ? diff : a.room_number.localeCompare(b.room_number);
    });
  }, [rooms]);

  async function onAssignRoom(values: AssignRoomFormValues) {
    const staffId = Number(values.staffId);
    const roomId = Number(values.roomId);
    const room = rooms.find((r) => r.id === roomId);
    const cleaner = activeStaff.find((s) => s.id === staffId);
    if (!room || !cleaner) return;

    try {
      const existingTask = activeTasks.find((t) => t.room_id === room.id);
      if (existingTask) {
        await assignTask.mutateAsync({ taskId: existingTask.id, staffId });
        notify(`Assigned ${cleaner.name} to Room ${room.room_number}.`);
      } else {
        await createTask.mutateAsync({
          room_id: room.id,
          assigned_to: staffId,
          task_type: room.status === "dirty" ? "turnover" : "extra_cleaning",
          title: room.status === "dirty" ? "Turnover cleaning" : "Room refresh check",
          priority: room.arriving_today ? "high" : "normal",
        });
        notify(`Created and assigned Room ${room.room_number} task to ${cleaner.name}.`);
      }
      reset();
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not assign cleaner", "error");
    }
  }

  async function handleToggleStatus(staffId: number, nextActive: boolean, name: string) {
    try {
      await staffStatusMutation.mutateAsync({ staffId, isActive: nextActive });
      notify(nextActive ? `${name} marked Active.` : `${name} set to On leave.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not update status", "error");
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <h2 className="font-heading text-sm font-semibold text-[#202923]">
            Housekeeping Team &amp; Workload
          </h2>
          <p className="text-xs text-[#777C75]">
            Monitor active attendants, shift capacity ({SHIFT_CAPACITY_ROOMS} rooms target), and assign rooms.
          </p>
        </div>

        <form
          onSubmit={handleSubmit(onAssignRoom)}
          className="flex flex-col gap-2 rounded-lg border border-[#E5E3DC] bg-white p-3 sm:flex-row sm:items-end"
        >
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#777C75]">
              Cleaner
            </label>
            <select
              {...register("staffId")}
              className="ui-select h-8 w-full rounded border border-[#E5E3DC] bg-white px-2.5 text-xs text-[#202923] sm:w-40"
            >
              <option value="">Select cleaner...</option>
              {activeStaff.map((member) => (
                <option key={member.id} value={String(member.id)}>
                  {member.name} ({member.active_task_count}/{SHIFT_CAPACITY_ROOMS})
                </option>
              ))}
            </select>
            {errors.staffId && (
              <span className="text-[10px] text-[#C47C5B]">{errors.staffId.message}</span>
            )}
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#777C75]">
              Room
            </label>
            <select
              {...register("roomId")}
              className="ui-select h-8 w-full rounded border border-[#E5E3DC] bg-white px-2.5 text-xs text-[#202923] sm:w-52"
            >
              <option value="">Select room...</option>
              {orderedRoomsForAssignment.map((room) => (
                <option key={room.id} value={String(room.id)}>
                  Room {room.room_number} · {room.status}
                  {room.status === "dirty" && !room.assigned_cleaner_id ? " (unassigned)" : ""}
                </option>
              ))}
            </select>
            {errors.roomId && (
              <span className="text-[10px] text-[#C47C5B]">{errors.roomId.message}</span>
            )}
          </div>

          <button
            type="submit"
            disabled={assignTask.isPending || createTask.isPending}
            className="inline-flex h-8 items-center justify-center gap-1.5 rounded bg-[#637B65] px-3 text-xs font-medium text-white hover:bg-[#526854] disabled:opacity-50"
          >
            <UserPlus className="h-3.5 w-3.5" />
            Assign room
          </button>
        </form>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-36 animate-pulse rounded-lg bg-[#EFEEE8]" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-[#E9C9C5] bg-[#FDF6F5] p-4 text-xs text-[#8E3B36]">
          <div>{error instanceof Error ? error.message : "Failed to load team."}</div>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-2 rounded border border-[#E5E3DC] bg-white px-2.5 py-1 text-xs font-medium text-[#202923]"
          >
            Retry
          </button>
        </div>
      ) : !staff || staff.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No housekeeping staff found"
          description="Active attendants will appear here for room assignments."
        />
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {activeStaff.map((member) => {
              const memberTasks = activeTasks.filter((t) => t.assigned_to === member.id);
              const workloadPct = Math.min(
                100,
                Math.round((member.active_task_count / SHIFT_CAPACITY_ROOMS) * 100)
              );

              return (
                <div
                  key={member.id}
                  className="rounded-lg border border-[#E5E3DC] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="font-heading text-sm font-semibold text-[#202923]">
                        {member.name}
                      </div>
                      <div className="text-xs text-[#777C75]">{member.role}</div>
                    </div>
                    <span className="inline-flex items-center gap-1 rounded border border-[#D6E0D7] bg-[#EFF4EF] px-2 py-0.5 text-[11px] font-medium text-[#455A47]">
                      <UserCheck className="h-3 w-3" />
                      Active
                    </span>
                  </div>

                  <div className="mt-3.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-[#777C75]">Shift workload</span>
                      <span className="font-medium text-[#202923] tabular-nums">
                        {member.active_task_count} / {SHIFT_CAPACITY_ROOMS} tasks
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#EFEEE8]">
                      <div
                        className={`h-full rounded-full ${
                          member.active_task_count >= 3 ? "bg-[#C47C5B]" : "bg-[#637B65]"
                        }`}
                        style={{ width: `${workloadPct}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 border-t border-[#EFEEE8] pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {memberTasks.length === 0 ? (
                        <span className="text-xs text-[#777C75]">No active rooms</span>
                      ) : (
                        memberTasks.map((task) => (
                          <button
                            key={task.id}
                            type="button"
                            onClick={() => setDrawerRoomId(task.room_id)}
                            className="rounded border border-[#E5E3DC] bg-[#F6F4EF] px-2 py-0.5 text-[11px] font-medium text-[#202923] tabular-nums hover:border-[#637B65]"
                          >
                            Room {task.room_number}
                          </button>
                        ))
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={staffStatusMutation.isPending}
                      onClick={() => handleToggleStatus(member.id, false, member.name)}
                      className="shrink-0 text-[11px] font-medium text-[#777C75] hover:text-[#202923]"
                    >
                      Set on leave
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {inactiveStaff.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold tracking-wider text-[#777C75] uppercase">
                On Leave / Inactive ({inactiveStaff.length})
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {inactiveStaff.map((member) => (
                  <div
                    key={member.id}
                    className="flex items-center justify-between rounded-lg border border-[#E5E3DC] bg-white/80 px-4 py-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-[#202923]">{member.name}</div>
                      <div className="text-[11px] text-[#777C75]">{member.role}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded border border-[#E5E3DC] bg-[#EFEEE8] px-2 py-0.5 text-[11px] text-[#777C75]">
                        <UserX className="h-3 w-3" />
                        Inactive
                      </span>
                      <button
                        type="button"
                        disabled={staffStatusMutation.isPending}
                        onClick={() => handleToggleStatus(member.id, true, member.name)}
                        className="rounded border border-[#E5E3DC] bg-white px-2.5 py-1 text-[11px] font-medium text-[#202923] hover:bg-[#EFEEE8]"
                      >
                        Activate
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <RoomDrawer
        roomId={drawerRoomId}
        staff={staff || []}
        onClose={() => setDrawerRoomId(null)}
      />
    </div>
  );
}
