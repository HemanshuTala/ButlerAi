import { useMemo, useState } from "react";
import { AlertTriangle, Check, Edit3, Sparkles, X, XCircle } from "lucide-react";
import { formatDateTime } from "../../lib/format";
import type { AIExtractedItem, GuestRequest, RoomSummary, SupportedAIAction } from "../../types";
import { ConfirmDialog } from "../common/ConfirmDialog";

interface ReviewActionState extends AIExtractedItem {
  decision: "approve" | "reject";
}

interface GuestRequestReviewCardProps {
  request: GuestRequest;
  rooms: RoomSummary[];
  busy: boolean;
  onApprove: (payload: {
    requestId: number;
    roomNumber?: string;
    requests: AIExtractedItem[];
  }) => Promise<void>;
  onReject: (requestId: number, reason: string) => Promise<void>;
}

const ACTION_LABELS: { value: SupportedAIAction; label: string }[] = [
  { value: "deliver_towels", label: "Deliver extra towels" },
  { value: "deliver_item", label: "Deliver item" },
  { value: "skip_cleaning", label: "Skip housekeeping today" },
  { value: "extra_cleaning", label: "Extra cleaning" },
  { value: "maintenance_note", label: "Maintenance note" },
  { value: "room_note", label: "Room note" },
];

function formatProviderName(provider: string | null): string {
  if (!provider) return "";
  const map: Record<string, string> = {
    groq: "Groq AI",
    openai: "OpenAI",
    gemini: "Gemini AI",
    unavailable: "AI unavailable",
    error: "AI error",
  };
  return map[provider] || provider;
}

export function GuestRequestReviewCard({
  request,
  rooms,
  busy,
  onApprove,
  onReject,
}: GuestRequestReviewCardProps) {
  const initialActions: ReviewActionState[] = (request.parsed_result?.requests || []).map(
    (item) => ({ ...item, decision: "approve" })
  );

  const [actions, setActions] = useState<ReviewActionState[]>(initialActions);
  const [editingIdx, setEditingIdx] = useState<number | null>(null);
  const [manualRoom, setManualRoom] = useState<string>(
    request.room_number || request.hint_room_number || ""
  );
  const [manualType, setManualType] = useState<SupportedAIAction>("deliver_item");
  const [manualDetails, setManualDetails] = useState<string>("");
  const [confirmOpen, setConfirmOpen] = useState(false);

  const sortedRooms = useMemo(
    () => [...rooms].sort((a, b) => a.room_number.localeCompare(b.room_number)),
    [rooms]
  );

  const isFailed =
    request.llm_provider === "unavailable" || request.llm_provider === "error";
  const isReviewNeeded = request.processing_status === "needs_review";
  const isActionableQueue =
    request.processing_status === "awaiting_approval" || isReviewNeeded;

  const approvedItems: AIExtractedItem[] = actions
    .filter((a) => a.decision === "approve")
    .map(({ decision: _decision, ...rest }) => rest);

  const hasActionsList = actions.length > 0;
  const resolvedRoom = manualRoom || request.room_number || request.hint_room_number || "";
  const confidencePct =
    typeof request.parsed_result?.confidence === "number"
      ? Math.round(request.parsed_result.confidence * 100)
      : null;

  function toggleDecision(index: number, decision: "approve" | "reject") {
    setActions((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, decision } : item))
    );
  }

  function updateActionField(index: number, patch: Partial<AIExtractedItem>) {
    setActions((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  function handleAddManualAction() {
    if (!manualDetails.trim()) return;
    setActions((prev) => [
      ...prev,
      {
        type: manualType,
        quantity: manualType === "deliver_towels" ? 2 : null,
        details: manualDetails.trim(),
        priority: "normal",
        decision: "approve",
      },
    ]);
    setManualDetails("");
  }

  async function handleConfirmApproval() {
    if (approvedItems.length === 0) {
      await onReject(request.id, "All extracted actions rejected by staff.");
      setConfirmOpen(false);
      return;
    }
    await onApprove({
      requestId: request.id,
      roomNumber: resolvedRoom || undefined,
      requests: approvedItems,
    });
    setConfirmOpen(false);
  }

  const statusBadge = (() => {
    if (request.processing_status === "approved") {
      return {
        label: "Staff approved",
        cls: "border-[#D6E0D7] bg-[#EFF4EF] text-[#455A47]",
      };
    }
    if (request.processing_status === "rejected") {
      return {
        label: "Staff rejected",
        cls: "border-[#E5E3DC] bg-[#EFEEE8] text-[#777C75]",
      };
    }
    if (isFailed) {
      return {
        label: "Processing failed · Manual review",
        cls: "border-[#E9C9C5] bg-[#FDF6F5] text-[#8E3B36]",
      };
    }
    if (isReviewNeeded) {
      return {
        label: "Unclear request · Manual review",
        cls: "border-[#ECD5CA] bg-[#FBF4F0] text-[#9E593B]",
      };
    }
    return {
      label: "AI interpreted · Pending confirmation",
      cls: "border-[#D6E0D7] bg-[#EFF4EF] text-[#455A47]",
    };
  })();

  return (
    <div className="rounded-lg border border-[#E5E3DC] bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-sm font-semibold text-[#202923] tabular-nums">
            {resolvedRoom ? `Room ${resolvedRoom}` : "Room unspecified"}
          </span>
          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${statusBadge.cls}`}>
            {statusBadge.label}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[#777C75] tabular-nums">
          {request.llm_provider && (
            <span className="inline-flex items-center gap-1">
              <Sparkles className="h-3 w-3" />
              {formatProviderName(request.llm_provider)}
              {confidencePct !== null ? ` · ${confidencePct}% confidence` : ""}
            </span>
          )}
          <span>Received {formatDateTime(request.created_at)}</span>
        </div>
      </div>

      {/* Original Guest Message */}
      <div className="mt-3 rounded-md border border-[#EFEEE8] bg-[#F6F4EF] px-3 py-2.5">
        <div className="text-[10px] font-semibold tracking-wider text-[#777C75] uppercase">
          Original guest message
        </div>
        <p className="mt-1 text-sm text-[#202923]">"{request.original_message}"</p>
      </div>

      {request.review_reason && (
        <div className="mt-2.5 flex items-start gap-2 rounded-md border border-[#ECD5CA] bg-[#FBF4F0] px-3 py-2 text-xs text-[#9E593B]">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{request.review_reason}</span>
        </div>
      )}

      {/* Historical approved/rejected summary */}
      {!isActionableQueue && actions.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {actions.map((item, idx) => (
            <span
              key={idx}
              className="rounded border border-[#E5E3DC] bg-[#F6F4EF] px-2 py-0.5 text-[11px] text-[#202923]"
            >
              {idx + 1}. {item.quantity ? `${item.quantity}x ` : ""}
              {item.details}
            </span>
          ))}
        </div>
      )}

      {isActionableQueue && (
        <div className="mt-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-semibold tracking-wider text-[#777C75] uppercase">
              AI Interpretation &amp; Extracted Actions
            </div>
            <div className="flex items-center gap-2">
              <label className="text-[11px] text-[#777C75]" htmlFor={`room-sel-${request.id}`}>
                Target room:
              </label>
              <select
                id={`room-sel-${request.id}`}
                value={resolvedRoom}
                onChange={(e) => setManualRoom(e.target.value)}
                className="ui-select h-8 rounded border border-[#E5E3DC] bg-white px-2 text-xs font-medium text-[#202923]"
              >
                <option value="">Select room...</option>
                {sortedRooms.map((r) => (
                  <option key={r.id} value={r.room_number}>
                    Room {r.room_number} ({r.status})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasActionsList ? (
            <div className="space-y-2">
              {actions.map((item, idx) => {
                const isEditing = editingIdx === idx;
                const rejected = item.decision === "reject";

                return (
                  <div
                    key={idx}
                    className={`rounded-md border p-3 transition-colors ${
                      rejected
                        ? "border-[#E5E3DC] bg-[#F6F4EF] opacity-70"
                        : "border-[#D8E0D8] bg-[#FAFBF9]"
                    }`}
                  >
                    {isEditing ? (
                      <div className="space-y-2">
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          <select
                            value={item.type}
                            onChange={(e) =>
                              updateActionField(idx, {
                                type: e.target.value as SupportedAIAction,
                              })
                            }
                            className="ui-select h-8 rounded border border-[#E5E3DC] bg-white px-2 text-xs sm:col-span-2"
                          >
                            {ACTION_LABELS.map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            value={item.quantity ?? ""}
                            placeholder="Qty (optional)"
                            onChange={(e) =>
                              updateActionField(idx, {
                                quantity: e.target.value ? Number(e.target.value) : null,
                              })
                            }
                            className="h-8 rounded border border-[#E5E3DC] bg-white px-2 text-xs"
                          />
                        </div>
                        <input
                          type="text"
                          value={item.details}
                          onChange={(e) => updateActionField(idx, { details: e.target.value })}
                          className="h-8 w-full rounded border border-[#E5E3DC] bg-white px-2.5 text-xs"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingIdx(null)}
                            className="rounded bg-[#637B65] px-2.5 py-1 text-xs font-medium text-white"
                          >
                            Done editing
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIdx(null)}
                            className="rounded border border-[#E5E3DC] bg-white px-2.5 py-1 text-xs font-medium text-[#777C75]"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2 text-xs font-medium text-[#202923]">
                            <span className="text-[#777C75] tabular-nums">{idx + 1}.</span>
                            <span className={rejected ? "line-through" : ""}>
                              {item.quantity ? `${item.quantity}x ` : ""}
                              {item.details}
                            </span>
                          </div>
                          <div className="mt-0.5 text-[11px] text-[#777C75]">
                            Type: {item.type.replace(/_/g, " ")} ·{" "}
                            {rejected ? "Excluded from confirmation" : "Included for confirmation"}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => toggleDecision(idx, "approve")}
                            className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium ${
                              !rejected
                                ? "border-[#637B65] bg-[#EFF4EF] text-[#455A47]"
                                : "border-[#E5E3DC] bg-white text-[#777C75] hover:text-[#202923]"
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            Approve
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleDecision(idx, "reject")}
                            className={`inline-flex h-7 items-center gap-1 rounded border px-2 text-[11px] font-medium ${
                              rejected
                                ? "border-[#C47C5B] bg-[#FBF4F0] text-[#9E593B]"
                                : "border-[#E5E3DC] bg-white text-[#777C75] hover:text-[#202923]"
                            }`}
                          >
                            <X className="h-3 w-3" />
                            Reject
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingIdx(idx)}
                            className="inline-flex h-7 items-center gap-1 rounded border border-[#E5E3DC] bg-white px-2 text-[11px] font-medium text-[#777C75] hover:text-[#202923]"
                            aria-label={`Edit action ${idx + 1}`}
                          >
                            <Edit3 className="h-3 w-3" />
                            Edit
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="rounded-md border border-dashed border-[#E5E3DC] bg-[#F6F4EF] p-3 text-xs text-[#777C75]">
              No actions were automatically extracted. Add a manual housekeeping action below to resolve this request.
            </div>
          )}

          {/* Manual action builder */}
          <div className="rounded-md border border-[#EFEEE8] bg-[#F6F4EF] p-3">
            <div className="mb-2 text-[11px] font-medium text-[#777C75]">
              Add manual action (optional)
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select
                value={manualType}
                onChange={(e) => setManualType(e.target.value as SupportedAIAction)}
                className="ui-select h-8 rounded border border-[#E5E3DC] bg-white px-2.5 text-xs text-[#202923]"
              >
                {ACTION_LABELS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={manualDetails}
                onChange={(e) => setManualDetails(e.target.value)}
                placeholder="Describe task or housekeeping note..."
                className="h-8 flex-1 rounded border border-[#E5E3DC] bg-white px-2.5 text-xs text-[#202923]"
              />
              <button
                type="button"
                onClick={handleAddManualAction}
                disabled={!manualDetails.trim()}
                className="h-8 rounded border border-[#E5E3DC] bg-white px-3 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8] disabled:opacity-50"
              >
                Add action
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEEE8] pt-3">
            <span className="text-[11px] text-[#777C75]">
              {approvedItems.length} of {actions.length} action
              {actions.length === 1 ? "" : "s"} selected for execution
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => onReject(request.id, "Dismissed during staff review.")}
                className="inline-flex h-8 items-center gap-1 rounded-md border border-[#E5E3DC] bg-white px-3 text-xs font-medium text-[#777C75] hover:text-[#202923] disabled:opacity-50"
              >
                <XCircle className="h-3.5 w-3.5" />
                Reject request
              </button>
              <button
                type="button"
                disabled={busy || (!resolvedRoom && approvedItems.length > 0)}
                onClick={() => setConfirmOpen(true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-md bg-[#637B65] px-3.5 text-xs font-medium text-white hover:bg-[#526854] disabled:opacity-50"
              >
                <Check className="h-3.5 w-3.5" />
                {approvedItems.length > 0
                  ? `Confirm ${approvedItems.length} action${approvedItems.length > 1 ? "s" : ""}`
                  : "Reject all"}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmOpen}
        title={
          approvedItems.length > 0
            ? `Apply ${approvedItems.length} action${approvedItems.length > 1 ? "s" : ""} to Room ${resolvedRoom}?`
            : "Reject this guest request?"
        }
        description={
          approvedItems.length > 0
            ? "Staff confirmation will create the selected tasks and/or housekeeping instructions on the room."
            : "No actions were selected; this will mark the request rejected while preserving the original message."
        }
        confirmLabel={approvedItems.length > 0 ? "Apply to room" : "Confirm reject"}
        tone={approvedItems.length > 0 ? "primary" : "attention"}
        busy={busy}
        onConfirm={handleConfirmApproval}
        onCancel={() => setConfirmOpen(false)}
      />
    </div>
  );
}
