import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { CheckCircle2, ClipboardCheck, Play, Plus, XCircle } from "lucide-react";
import { ConfirmDialog } from "../components/common/ConfirmDialog";
import { EmptyState } from "../components/common/EmptyState";
import { PriorityBadge, TaskStatusBadge } from "../components/common/StatusBadge";
import { useToast } from "../components/common/ToastProvider";
import { RoomDrawer } from "../components/rooms/RoomDrawer";
import {
  useBoardQuery,
  useStaffQuery,
  useTaskLifecycleMutations,
  useTasksQuery,
} from "../hooks/useHousekeepingQueries";
import { formatDateTime, formatTaskType } from "../lib/format";
import type { CleaningTask, TaskPriority, TaskStatus } from "../types";

export function CleaningTasksPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const roomFilter = searchParams.get("room") || "";

  const { data: tasks, isLoading, isError, error, refetch } = useTasksQuery(
    roomFilter || undefined
  );
  const { data: board } = useBoardQuery();
  const { data: staff } = useStaffQuery();
  const { createTask, assignTask, startTask, completeTask, cancelTask } =
    useTaskLifecycleMutations();

  const [statusFilter, setStatusFilter] = useState<TaskStatus | "active" | "all">("active");
  const [cleanerFilter, setCleanerFilter] = useState<string>("all");
  const [confirmTask, setConfirmTask] = useState<CleaningTask | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CleaningTask | null>(null);
  const [drawerRoomId, setDrawerRoomId] = useState<number | null>(null);

  const [showNewForm, setShowNewForm] = useState(false);
  const [newRoomId, setNewRoomId] = useState("");
  const [newTitle, setNewTitle] = useState("");
  const [newType, setNewType] = useState("deliver_item");
  const [newPriority, setNewPriority] = useState<TaskPriority>("normal");
  const [newCleanerId, setNewCleanerId] = useState("");

  const activeStaff = (staff || []).filter((s) => s.is_active);
  const sortedRooms = useMemo(
    () => [...(board?.rooms || [])].sort((a, b) => a.room_number.localeCompare(b.room_number)),
    [board?.rooms]
  );

  const filteredTasks = (tasks || []).filter((task) => {
    if (statusFilter === "active") {
      if (task.status !== "pending" && task.status !== "in_progress") return false;
    } else if (statusFilter !== "all" && task.status !== statusFilter) {
      return false;
    }
    if (cleanerFilter === "unassigned") return task.assigned_to === null;
    if (cleanerFilter !== "all") return String(task.assigned_to) === cleanerFilter;
    return true;
  });

  const isMutating =
    createTask.isPending ||
    assignTask.isPending ||
    startTask.isPending ||
    completeTask.isPending ||
    cancelTask.isPending;

  async function handleAssign(taskId: number, staffId: number | null) {
    try {
      await assignTask.mutateAsync({ taskId, staffId });
      notify(staffId ? "Cleaner assigned." : "Cleaner unassigned.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not assign cleaner", "error");
    }
  }

  async function handleStart(taskId: number) {
    try {
      await startTask.mutateAsync(taskId);
      notify("Task moved to In progress.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not start task", "error");
    }
  }

  async function handleComplete(task: CleaningTask) {
    try {
      await completeTask.mutateAsync(task.id);
      notify(
        task.task_type === "turnover"
          ? `Task #${task.id} completed — Room ${task.room_number} marked Ready.`
          : `Task #${task.id} completed.`
      );
      setConfirmTask(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not complete task", "error");
    }
  }

  async function handleCancel(task: CleaningTask) {
    try {
      await cancelTask.mutateAsync(task.id);
      notify(`Task #${task.id} cancelled.`);
      setCancelTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not cancel task", "error");
    }
  }

  async function handleCreateTask(e: React.FormEvent) {
    e.preventDefault();
    if (!newRoomId || !newTitle.trim()) return;
    try {
      await createTask.mutateAsync({
        room_id: Number(newRoomId),
        title: newTitle.trim(),
        task_type: newType,
        priority: newPriority,
        assigned_to: newCleanerId ? Number(newCleanerId) : null,
      });
      setNewTitle("");
      setShowNewForm(false);
      notify("Task created.");
    } catch (err) {
      notify(err instanceof Error ? err.message : "Could not create task", "error");
    }
  }

  return (
    <div className="space-y-4">
      {roomFilter && (
        <div className="flex items-center justify-between rounded-md border border-[#E5E3DC] bg-white px-3.5 py-2 text-xs">
          <span className="text-[#202923]">
            Filtered for <strong>Room {roomFilter}</strong>
          </span>
          <button
            type="button"
            onClick={() => setSearchParams({})}
            className="font-medium text-[#637B65] hover:underline"
          >
            Show all rooms
          </button>
        </div>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-sm font-semibold text-[#202923]">
            Cleaning &amp; Room Tasks
          </h2>
          <p className="text-xs text-[#777C75]">
            Lifecycle: Pending → In progress → Completed
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter tasks by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
            className="ui-select h-8 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923]"
          >
            <option value="active">Active (Pending &amp; In progress)</option>
            <option value="pending">Pending</option>
            <option value="in_progress">In progress</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="all">All tasks</option>
          </select>

          <select
            aria-label="Filter tasks by cleaner"
            value={cleanerFilter}
            onChange={(e) => setCleanerFilter(e.target.value)}
            className="ui-select h-8 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923]"
          >
            <option value="all">All cleaners</option>
            <option value="unassigned">Unassigned</option>
            {activeStaff.map((member) => (
              <option key={member.id} value={String(member.id)}>
                {member.name} ({member.active_task_count})
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            className="inline-flex h-8 items-center gap-1 rounded-md bg-[#202923] px-3 text-xs font-medium text-white hover:bg-[#313D35]"
          >
            <Plus className="h-3.5 w-3.5" />
            New task
          </button>
        </div>
      </div>

      {showNewForm && (
        <form
          onSubmit={handleCreateTask}
          className="grid grid-cols-1 gap-2.5 rounded-lg border border-[#E5E3DC] bg-white p-4 sm:grid-cols-6 sm:items-end"
        >
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#777C75]">Room</label>
            <select
              required
              value={newRoomId}
              onChange={(e) => setNewRoomId(e.target.value)}
              className="ui-select h-8 w-full rounded border border-[#E5E3DC] bg-white px-2 text-xs"
            >
              <option value="">Select room...</option>
              {sortedRooms.map((r) => (
                <option key={r.id} value={String(r.id)}>
                  Room {r.room_number}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[#777C75]">Task title</label>
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="e.g. Deliver baby crib"
              className="h-8 w-full rounded border border-[#E5E3DC] bg-white px-2.5 text-xs"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#777C75]">Type</label>
            <select
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="ui-select h-8 w-full rounded border border-[#E5E3DC] bg-white px-2 text-xs"
            >
              <option value="deliver_item">Delivery</option>
              <option value="extra_cleaning">Extra cleaning</option>
              <option value="maintenance">Maintenance</option>
              <option value="turnover">Turnover</option>
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#777C75]">Cleaner</label>
            <select
              value={newCleanerId}
              onChange={(e) => setNewCleanerId(e.target.value)}
              className="ui-select h-8 w-full rounded border border-[#E5E3DC] bg-white px-2 text-xs"
            >
              <option value="">Unassigned</option>
              {activeStaff.map((s) => (
                <option key={s.id} value={String(s.id)}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-end gap-2">
            <div className="flex-1">
              <label className="mb-1 block text-[11px] font-medium text-[#777C75]">Priority</label>
              <select
                aria-label="Priority"
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskPriority)}
                className="ui-select h-8 w-full rounded border border-[#E5E3DC] bg-white px-2 text-xs"
              >
                <option value="normal">Normal</option>
                <option value="high">High</option>
                <option value="low">Low</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={createTask.isPending}
              className="h-8 rounded bg-[#637B65] px-3 text-xs font-medium text-white hover:bg-[#526854]"
            >
              Create
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="space-y-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-14 animate-pulse rounded-lg bg-[#EFEEE8]" />
          ))}
        </div>
      ) : isError ? (
        <div className="rounded-lg border border-[#E9C9C5] bg-[#FDF6F5] p-4 text-xs text-[#8E3B36]">
          <div>{error instanceof Error ? error.message : "Failed to load tasks."}</div>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-2 rounded border border-[#E5E3DC] bg-white px-2.5 py-1 text-xs font-medium text-[#202923]"
          >
            Retry
          </button>
        </div>
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="No cleaning tasks match"
          description="Try switching status or cleaner filters, or create a new room task."
        />
      ) : (
        <>
          {/* Desktop structured table */}
          <div className="hidden overflow-hidden rounded-lg border border-[#E5E3DC] bg-white md:block">
            <table className="w-full border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E5E3DC] bg-[#EFEEE8]/60 text-[11px] font-semibold tracking-wider text-[#777C75] uppercase">
                  <th className="px-4 py-2.5">Task ID</th>
                  <th className="px-4 py-2.5">Room</th>
                  <th className="px-4 py-2.5">Task</th>
                  <th className="px-4 py-2.5">Assigned cleaner</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Created</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEEE8]">
                {filteredTasks.map((task) => {
                  const isActive = task.status === "pending" || task.status === "in_progress";
                  const unassignedHigh = isActive && !task.assigned_to && task.priority === "high";
                  const typeLabel = formatTaskType(task.task_type);
                  const showSubType =
                    task.title.toLowerCase() !== `${typeLabel.toLowerCase()} cleaning` &&
                    task.title.toLowerCase() !== typeLabel.toLowerCase();

                  return (
                    <tr key={task.id} className="hover:bg-[#F6F4EF]/50">
                      <td className="px-4 py-3 font-medium text-[#777C75] tabular-nums">
                        #{task.id}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          onClick={() => setDrawerRoomId(task.room_id)}
                          className="font-semibold text-[#202923] tabular-nums hover:text-[#637B65] hover:underline"
                        >
                          Room {task.room_number}
                        </button>
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#202923]">{task.title}</div>
                        {showSubType && (
                          <div className="text-[11px] text-[#777C75]">{typeLabel}</div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Assign cleaner for task ${task.id}`}
                          value={task.assigned_to ?? ""}
                          disabled={!isActive || isMutating}
                          onChange={(e) =>
                            handleAssign(
                              task.id,
                              e.target.value ? Number(e.target.value) : null
                            )
                          }
                          className={`ui-select h-8 rounded border px-2 text-xs disabled:opacity-60 ${
                            unassignedHigh
                              ? "border-[#ECD5CA] bg-[#FBF4F0] font-medium text-[#9E593B]"
                              : "border-[#E5E3DC] bg-white text-[#202923]"
                          }`}
                        >
                          <option value="">Unassigned</option>
                          {activeStaff.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <PriorityBadge priority={task.priority} />
                      </td>
                      <td className="px-4 py-3">
                        <TaskStatusBadge status={task.status} />
                      </td>
                      <td className="px-4 py-3 text-[#777C75] tabular-nums">
                        {formatDateTime(task.created_at)}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {isActive && (
                          <div className="inline-flex items-center gap-1.5">
                            {task.status === "pending" && (
                              <button
                                type="button"
                                disabled={isMutating}
                                onClick={() => handleStart(task.id)}
                                className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8]"
                              >
                                <Play className="h-3 w-3" />
                                Start
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => setConfirmTask(task)}
                              className="inline-flex h-7 items-center gap-1 rounded bg-[#637B65] px-2.5 text-xs font-medium text-white hover:bg-[#526854]"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Complete
                            </button>
                            <button
                              type="button"
                              disabled={isMutating}
                              onClick={() => setCancelTarget(task)}
                              className="inline-flex h-7 items-center rounded border border-[#E5E3DC] bg-white px-2 text-[#777C75] hover:text-[#9E593B]"
                              aria-label={`Cancel task ${task.id}`}
                              title="Cancel task"
                            >
                              <XCircle className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Task Cards */}
          <div className="space-y-2.5 md:hidden">
            {filteredTasks.map((task) => {
              const isActive = task.status === "pending" || task.status === "in_progress";
              const unassignedHigh = isActive && !task.assigned_to && task.priority === "high";
              return (
                <div
                  key={task.id}
                  className="rounded-lg border border-[#E5E3DC] bg-white p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDrawerRoomId(task.room_id)}
                          className="font-heading text-sm font-semibold text-[#202923] tabular-nums hover:underline"
                        >
                          Room {task.room_number}
                        </button>
                        <span className="text-[11px] text-[#777C75] tabular-nums">
                          #{task.id}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs font-medium text-[#202923]">{task.title}</div>
                      <div className="mt-0.5 text-[11px] text-[#777C75]">
                        {formatTaskType(task.task_type)} · {formatDateTime(task.created_at)}
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <TaskStatusBadge status={task.status} />
                      <PriorityBadge priority={task.priority} />
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEEE8] pt-2.5">
                    <select
                      aria-label={`Assign cleaner for task ${task.id}`}
                      value={task.assigned_to ?? ""}
                      disabled={!isActive || isMutating}
                      onChange={(e) =>
                        handleAssign(task.id, e.target.value ? Number(e.target.value) : null)
                      }
                      className={`ui-select h-9 rounded border px-2.5 text-xs ${
                        unassignedHigh
                          ? "border-[#ECD5CA] bg-[#FBF4F0] font-medium text-[#9E593B]"
                          : "border-[#E5E3DC] bg-white text-[#202923]"
                      }`}
                    >
                      <option value="">Unassigned</option>
                      {activeStaff.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name}
                        </option>
                      ))}
                    </select>

                    {isActive && (
                      <div className="flex items-center gap-2">
                        {task.status === "pending" && (
                          <button
                            type="button"
                            disabled={isMutating}
                            onClick={() => handleStart(task.id)}
                            className="inline-flex h-9 items-center gap-1 rounded border border-[#E5E3DC] bg-white px-3 text-xs font-medium text-[#202923]"
                          >
                            <Play className="h-3.5 w-3.5" />
                            Start
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isMutating}
                          onClick={() => setConfirmTask(task)}
                          className="inline-flex h-9 items-center gap-1 rounded bg-[#637B65] px-3 text-xs font-medium text-white"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Complete
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}

      <RoomDrawer
        roomId={drawerRoomId}
        staff={board?.staff || []}
        onClose={() => setDrawerRoomId(null)}
      />

      <ConfirmDialog
        open={confirmTask !== null}
        title={
          confirmTask
            ? `Complete task #${confirmTask.id} for Room ${confirmTask.room_number}?`
            : ""
        }
        description={
          confirmTask?.task_type === "turnover"
            ? "Completing this turnover cleaning task will mark the room Ready."
            : "This marks the task as completed and logs it to the room activity timeline."
        }
        confirmLabel="Complete task"
        tone="primary"
        busy={completeTask.isPending}
        onConfirm={() => {
          if (confirmTask) handleComplete(confirmTask);
        }}
        onCancel={() => setConfirmTask(null)}
      />

      <ConfirmDialog
        open={cancelTarget !== null}
        title={
          cancelTarget
            ? `Cancel task #${cancelTarget.id} for Room ${cancelTarget.room_number}?`
            : ""
        }
        description="Cancelling removes this task from the active queue while preserving the room's current status."
        confirmLabel="Cancel task"
        tone="attention"
        busy={cancelTask.isPending}
        onConfirm={() => {
          if (cancelTarget) handleCancel(cancelTarget);
        }}
        onCancel={() => setCancelTarget(null)}
      />
    </div>
  );
}
