import { useState } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  LogOut,
  Play,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import {
  useCheckoutMutation,
  useRoomDetailQuery,
  useTaskLifecycleMutations,
  useUpdateRoomFlagsMutation,
} from "../../hooks/useHousekeepingQueries";
import { formatTime } from "../../lib/format";
import type { StaffMember } from "../../types";
import { ConfirmDialog } from "../common/ConfirmDialog";
import { RoomStatusBadge, TaskStatusBadge } from "../common/StatusBadge";
import { useToast } from "../common/ToastProvider";

interface RoomDrawerProps {
  roomId: number | null;
  staff: StaffMember[];
  onClose: () => void;
}

export function RoomDrawer({ roomId, staff, onClose }: RoomDrawerProps) {
  const { notify } = useToast();
  const { data: room, isLoading, isError, error, refetch } = useRoomDetailQuery(roomId);
  const checkoutMutation = useCheckoutMutation();
  const flagsMutation = useUpdateRoomFlagsMutation();
  const { assignTask, startTask, completeTask } = useTaskLifecycleMutations();

  const [confirmType, setConfirmType] = useState<"checkout" | "mark_cleaned" | null>(null);
  const [noteDraft, setNoteDraft] = useState<string>("");
  const [editingNote, setEditingNote] = useState(false);

  if (roomId === null) return null;

  const activeStaff = staff.filter((member) => member.is_active);
  const activeTurnoverTask = room?.tasks.find(
    (t) => t.task_type === "turnover" && (t.status === "pending" || t.status === "in_progress")
  );

  const isBusy =
    checkoutMutation.isPending ||
    flagsMutation.isPending ||
    assignTask.isPending ||
    startTask.isPending ||
    completeTask.isPending;

  async function handleConfirmCheckout() {
    if (!room) return;
    try {
      await checkoutMutation.mutateAsync(room.id);
      notify(`Room ${room.room_number} checked out and cleaning task created.`);
      setConfirmType(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Checkout failed", "error");
    }
  }

  async function handleConfirmMarkCleaned() {
    if (!room || !activeTurnoverTask) return;
    try {
      await completeTask.mutateAsync(activeTurnoverTask.id);
      notify(`Room ${room.room_number} marked ready for next guest.`);
      setConfirmType(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not complete cleaning", "error");
    }
  }

  async function handleStartCleaning() {
    if (!activeTurnoverTask) return;
    try {
      await startTask.mutateAsync(activeTurnoverTask.id);
      notify("Cleaning started.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not start cleaning", "error");
    }
  }

  async function handleAssignCleaner(staffId: number | null) {
    if (!activeTurnoverTask) return;
    try {
      await assignTask.mutateAsync({ taskId: activeTurnoverTask.id, staffId });
      const cleanerName = staff.find((s) => s.id === staffId)?.name;
      notify(cleanerName ? `Assigned to ${cleanerName}.` : "Cleaner unassigned.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Assignment failed", "error");
    }
  }

  async function handleSaveNote(e: React.FormEvent) {
    e.preventDefault();
    if (!room) return;
    try {
      await flagsMutation.mutateAsync({
        roomId: room.id,
        patch: { housekeeping_note: noteDraft.trim() || null },
      });
      setEditingNote(false);
      notify("Housekeeping note updated.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not save note", "error");
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-[#202923]/30">
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />

      <aside
        className="relative z-10 flex h-full w-full max-w-lg flex-col border-l border-[#E5E3DC] bg-[#F6F4EF] shadow-xl"
        role="dialog"
        aria-modal="true"
        aria-label="Room details"
      >
        {/* Header */}
        <div className="flex items-start justify-between border-b border-[#E5E3DC] bg-white px-5 py-4">
          {room ? (
            <div>
              <div className="flex items-center gap-2.5">
                <h2 className="font-heading text-lg font-semibold text-[#202923] tabular-nums">
                  Room {room.room_number}
                </h2>
                <RoomStatusBadge status={room.status} />
              </div>
              <p className="mt-0.5 text-xs text-[#777C75]">
                {room.room_type} · Floor {room.floor}
              </p>
            </div>
          ) : (
            <div className="h-10 w-40 animate-pulse rounded bg-[#EFEEE8]" />
          )}

          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#777C75] hover:bg-[#EFEEE8] hover:text-[#202923]"
            aria-label="Close room drawer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {isLoading ? (
            <div className="space-y-3">
              {[0, 1, 2].map((idx) => (
                <div key={idx} className="h-24 animate-pulse rounded-lg bg-[#EFEEE8]" />
              ))}
            </div>
          ) : isError || !room ? (
            <div className="rounded-lg border border-[#E9C9C5] bg-[#FDF6F5] p-4 text-xs text-[#8E3B36]">
              <div>{error instanceof Error ? error.message : "Failed to load room details."}</div>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-2 rounded border border-[#E5E3DC] bg-white px-2.5 py-1 text-xs font-medium text-[#202923]"
              >
                Retry
              </button>
            </div>
          ) : (
            <>
              {/* State-conditional Operations */}
              <section className="rounded-lg border border-[#E5E3DC] bg-white p-4">
                <div className="text-[11px] font-semibold tracking-wider text-[#777C75] uppercase">
                  Room Operations
                </div>

                {room.status === "occupied" && (
                  <div className="mt-3 space-y-3">
                    <div className="grid grid-cols-2 gap-3 rounded-md border border-[#EFEEE8] bg-[#F6F4EF] p-3 text-xs">
                      <div>
                        <div className="text-[#777C75]">Current guest</div>
                        <div className="mt-0.5 font-medium text-[#202923]">
                          {room.current_guest_name || "Occupied"}
                        </div>
                      </div>
                      <div>
                        <div className="text-[#777C75]">Expected checkout</div>
                        <div className="mt-0.5 font-medium text-[#202923] tabular-nums">
                          {room.expected_checkout || "Not scheduled"}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => setConfirmType("checkout")}
                      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#C47C5B] px-4 text-sm font-medium text-white hover:bg-[#B26B4B] disabled:opacity-50"
                    >
                      <LogOut className="h-4 w-4" />
                      Check out guest
                    </button>
                  </div>
                )}

                {room.status === "dirty" && (
                  <div className="mt-3 space-y-3">
                    <div className="rounded-md border border-[#ECD5CA] bg-[#FBF4F0] p-3 text-xs text-[#9E593B]">
                      <div className="font-medium">
                        {activeTurnoverTask
                          ? `Turnover task: ${activeTurnoverTask.status.replace("_", " ")}`
                          : "Room is dirty and awaiting a turnover cleaning task."}
                      </div>
                      {room.expected_checkout && (
                        <div className="mt-0.5">Checked out: {room.expected_checkout}</div>
                      )}
                    </div>

                    {activeTurnoverTask ? (
                      <div className="flex flex-col gap-2 sm:flex-row">
                        {activeTurnoverTask.status === "pending" && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={handleStartCleaning}
                            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-[#202923] bg-white px-4 text-sm font-medium text-[#202923] hover:bg-[#EFEEE8] disabled:opacity-50 sm:flex-1"
                          >
                            <Play className="h-4 w-4" />
                            Start cleaning
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmType("mark_cleaned")}
                          className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#637B65] px-4 text-sm font-medium text-white hover:bg-[#526854] disabled:opacity-50 sm:flex-1"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Mark cleaned
                        </button>
                      </div>
                    ) : null}
                  </div>
                )}

                {room.status === "ready" && (
                  <div className="mt-3 rounded-md border border-[#D6E0D7] bg-[#EFF4EF] p-3.5 text-xs text-[#455A47]">
                    <div className="flex items-center gap-2 font-medium">
                      <ShieldCheck className="h-4 w-4" />
                      <span>Room is clean and ready for check-in</span>
                    </div>
                    <div className="mt-1.5 text-[11px] text-[#526854]">
                      {room.arriving_today
                        ? "Guest arrival expected today — prioritized for front desk."
                        : "Inspected and available in inventory."}
                    </div>
                  </div>
                )}

                {/* Priority flag */}
                <div className="mt-3 flex flex-wrap gap-2 border-t border-[#EFEEE8] pt-3">
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-[#E5E3DC] bg-[#F6F4EF] px-2.5 py-1.5 text-xs font-medium text-[#202923]">
                    <input
                      type="checkbox"
                      checked={room.arriving_today}
                      disabled={isBusy}
                      onChange={(e) =>
                        flagsMutation.mutate(
                          {
                            roomId: room.id,
                            patch: { arriving_today: e.target.checked },
                          },
                          {
                            onSuccess: () =>
                              notify(
                                e.target.checked
                                  ? "Marked as arrival priority today."
                                  : "Arrival priority cleared."
                              ),
                          }
                        )
                      }
                      className="h-3.5 w-3.5 accent-[#637B65]"
                    />
                    {room.status === "occupied"
                      ? "Same-day turnaround (arrival today)"
                      : "Arrival priority today"}
                  </label>
                </div>
              </section>

              {/* Cleaner Assignment (for dirty rooms with active turnover task) */}
              {room.status === "dirty" && activeTurnoverTask && (
                <section className="rounded-lg border border-[#E5E3DC] bg-white p-4">
                  <div className="flex items-center justify-between">
                    <h3 className="font-heading text-xs font-semibold tracking-wider text-[#777C75] uppercase">
                      Assign Cleaner
                    </h3>
                    <span className="text-[11px] text-[#777C75]">
                      {activeTurnoverTask.assigned_to_name ? "Active shift count shown" : "Unassigned"}
                    </span>
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleAssignCleaner(null)}
                      className={`rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                        activeTurnoverTask.assigned_to === null
                          ? "border-[#202923] bg-[#202923] text-white"
                          : "border-[#E5E3DC] bg-[#F6F4EF] text-[#202923] hover:bg-[#EFEEE8]"
                      }`}
                    >
                      Unassigned
                    </button>
                    {activeStaff.map((member) => {
                      const active = activeTurnoverTask.assigned_to === member.id;
                      return (
                        <button
                          key={member.id}
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleAssignCleaner(member.id)}
                          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                            active
                              ? "border-[#637B65] bg-[#637B65] text-white"
                              : "border-[#E5E3DC] bg-[#F6F4EF] text-[#202923] hover:bg-[#EFEEE8]"
                          }`}
                        >
                          <User className="h-3 w-3" />
                          {member.name} ({member.active_task_count})
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Current & Recent Tasks */}
              <section className="rounded-lg border border-[#E5E3DC] bg-white p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-xs font-semibold tracking-wider text-[#777C75] uppercase">
                    Cleaning &amp; Delivery Tasks
                  </h3>
                  <Link
                    to={`/tasks?room=${encodeURIComponent(room.room_number)}`}
                    onClick={onClose}
                    className="text-xs font-medium text-[#637B65] hover:underline"
                  >
                    Open tasks view
                  </Link>
                </div>
                <div className="mt-2.5 space-y-2">
                  {room.tasks.length === 0 ? (
                    <div className="rounded-md border border-dashed border-[#E5E3DC] py-3 text-center text-xs text-[#777C75]">
                      No tasks for this room.
                    </div>
                  ) : (
                    room.tasks.slice(0, 5).map((task) => (
                      <div
                        key={task.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-[#EFEEE8] bg-[#F6F4EF] px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-xs font-medium text-[#202923]">
                            {task.title}
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#777C75]">
                            {task.assigned_to_name || "Unassigned"} · {formatTime(task.created_at)}
                          </div>
                        </div>
                        <TaskStatusBadge status={task.status} />
                      </div>
                    ))
                  )}
                </div>
              </section>

              {/* Guest Requests & Housekeeping Note */}
              <section className="rounded-lg border border-[#E5E3DC] bg-white p-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-heading text-xs font-semibold tracking-wider text-[#777C75] uppercase">
                    Guest Requests &amp; Notes
                  </h3>
                  <Link
                    to={`/requests?room=${encodeURIComponent(room.room_number)}`}
                    onClick={onClose}
                    className="text-xs font-medium text-[#637B65] hover:underline"
                  >
                    Review requests
                  </Link>
                </div>

                {room.housekeeping_note && !editingNote && (
                  <div className="mt-2.5 rounded-md border border-[#ECD5CA] bg-[#FBF4F0] p-2.5 text-xs whitespace-pre-line text-[#202923]">
                    {room.housekeeping_note}
                  </div>
                )}

                {editingNote ? (
                  <form onSubmit={handleSaveNote} className="mt-2.5 space-y-2">
                    <textarea
                      rows={2}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Housekeeping instruction..."
                      className="w-full rounded-md border border-[#E5E3DC] p-2 text-xs text-[#202923] focus:border-[#637B65] focus:outline-none"
                    />
                    <div className="flex gap-2">
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="rounded-md bg-[#637B65] px-3 py-1.5 text-xs font-medium text-white"
                      >
                        Save note
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingNote(false)}
                        className="rounded-md border border-[#E5E3DC] px-3 py-1.5 text-xs text-[#777C75]"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setNoteDraft(room.housekeeping_note || "");
                      setEditingNote(true);
                    }}
                    className="mt-2 text-xs font-medium text-[#777C75] hover:text-[#202923]"
                  >
                    {room.housekeeping_note ? "Edit housekeeping note" : "+ Add housekeeping note"}
                  </button>
                )}

                {room.guest_requests.length > 0 && (
                  <div className="mt-3 space-y-1.5 border-t border-[#EFEEE8] pt-2.5">
                    {room.guest_requests.slice(0, 4).map((req) => (
                      <div
                        key={req.id}
                        className="rounded-md border border-[#EFEEE8] bg-[#F6F4EF] px-2.5 py-2 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] text-[#777C75]">
                          <span>{req.processing_status.replace("_", " ")}</span>
                          <span>{formatTime(req.created_at)}</span>
                        </div>
                        <div className="mt-0.5 text-[#202923]">"{req.original_message}"</div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Room Activity Timeline */}
              <section className="rounded-lg border border-[#E5E3DC] bg-white p-4">
                <h3 className="font-heading text-xs font-semibold tracking-wider text-[#777C75] uppercase">
                  Room Activity Timeline
                </h3>
                <div className="mt-3 space-y-2.5">
                  {room.activity_logs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2.5 text-xs">
                      <Clock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#777C75]" />
                      <div className="min-w-0">
                        <div className="text-[#202923]">{log.description}</div>
                        <div className="text-[11px] text-[#777C75] tabular-nums">
                          {log.actor} · {formatTime(log.created_at)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </aside>

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        open={confirmType === "checkout"}
        title={`Check out guest from Room ${room?.room_number ?? ""}?`}
        description="This marks the room Dirty and automatically creates a turnover cleaning task for housekeeping."
        confirmLabel="Confirm check-out"
        tone="attention"
        busy={checkoutMutation.isPending}
        onConfirm={handleConfirmCheckout}
        onCancel={() => setConfirmType(null)}
      />

      <ConfirmDialog
        open={confirmType === "mark_cleaned"}
        title={`Mark Room ${room?.room_number ?? ""} as cleaned?`}
        description="Completing the turnover cleaning task will mark the room Ready for the next guest."
        confirmLabel="Mark room ready"
        tone="primary"
        busy={completeTask.isPending}
        onConfirm={handleConfirmMarkCleaned}
        onCancel={() => setConfirmType(null)}
      />
    </div>
  );
}
