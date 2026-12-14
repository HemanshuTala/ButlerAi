import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, MessageSquareText, Send, Sparkles } from "lucide-react";
import { z } from "zod";
import { EmptyState } from "../components/common/EmptyState";
import { useToast } from "../components/common/ToastProvider";
import { GuestRequestReviewCard } from "../components/requests/GuestRequestReviewCard";
import {
  useBoardQuery,
  useGuestRequestMutations,
  useGuestRequestsQuery,
} from "../hooks/useHousekeepingQueries";

const guestRequestSchema = z.object({
  roomNumber: z.string().optional(),
  message: z
    .string()
    .trim()
    .min(3, "Enter a guest message (at least 3 characters).")
    .max(1200, "Message must be under 1,200 characters."),
});

type GuestRequestFormValues = z.infer<typeof guestRequestSchema>;

export function GuestRequestsPage() {
  const { notify } = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const roomFilter = searchParams.get("room") || "";

  const { data: board } = useBoardQuery();
  const {
    data: requests,
    isLoading,
    isError,
    error,
    refetch,
  } = useGuestRequestsQuery(roomFilter || undefined);
  const { submit, approve, reject } = useGuestRequestMutations();

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<GuestRequestFormValues>({
    resolver: zodResolver(guestRequestSchema),
    defaultValues: { roomNumber: roomFilter, message: "" },
  });

  const watchedRoom = watch("roomNumber") || "";
  const watchedMsg = watch("message") || "";

  const sortedRooms = useMemo(
    () => [...(board?.rooms || [])].sort((a, b) => a.room_number.localeCompare(b.room_number)),
    [board?.rooms]
  );

  // Detect obvious room mismatch before submitting
  const mentionedRoomMatch = watchedMsg.match(/\broom\s*(\d{3})\b/i);
  const mismatchWarning =
    watchedRoom &&
    mentionedRoomMatch &&
    mentionedRoomMatch[1] !== watchedRoom
      ? `Selected Room ${watchedRoom}, while message mentions Room ${mentionedRoomMatch[1]}. AI will route this to manual review.`
      : null;

  const pendingQueue = (requests || []).filter(
    (r) => r.processing_status === "awaiting_approval" || r.processing_status === "needs_review"
  );
  const completedHistory = (requests || []).filter(
    (r) => r.processing_status === "approved" || r.processing_status === "rejected"
  );

  async function onSubmit(values: GuestRequestFormValues) {
    try {
      const res = await submit.mutateAsync({
        message: values.message,
        roomNumber: values.roomNumber || null,
      });
      reset({ roomNumber: roomFilter, message: "" });
      if (res.processing_status === "awaiting_approval") {
        notify("AI interpreted the request — awaiting staff confirmation.");
      } else {
        notify("Message preserved in manual review queue.");
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : "Failed to submit guest request", "error");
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

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Intake Form */}
        <div className="lg:col-span-5">
          <div className="rounded-lg border border-[#E5E3DC] bg-white p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#637B65]" />
              <h2 className="font-heading text-sm font-semibold text-[#202923]">
                New Guest Request
              </h2>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#777C75]">
              AI extracts structured actions for review. Nothing is applied to a room until a staff
              member confirms it, and original messages are always preserved.
            </p>

            <form onSubmit={handleSubmit(onSubmit)} className="mt-4 space-y-3">
              <div>
                <label
                  htmlFor="guest-room"
                  className="mb-1 block text-xs font-medium text-[#202923]"
                >
                  Room (optional)
                </label>
                <select
                  id="guest-room"
                  {...register("roomNumber")}
                  className="ui-select h-9 w-full rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs text-[#202923] focus:border-[#637B65] focus:outline-none"
                >
                  <option value="">Detect from guest message</option>
                  {sortedRooms.map((room) => (
                    <option key={room.id} value={room.room_number}>
                      Room {room.room_number} ({room.status})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="guest-message"
                  className="mb-1 block text-xs font-medium text-[#202923]"
                >
                  Guest message
                </label>
                <textarea
                  id="guest-message"
                  rows={4}
                  {...register("message")}
                  placeholder="e.g. Room 105: Can I have extra towels, and please skip cleaning today."
                  className="w-full rounded-md border border-[#E5E3DC] bg-white p-3 text-sm text-[#202923] placeholder:text-[#777C75] focus:border-[#637B65] focus:outline-none"
                />
                {errors.message && (
                  <p className="mt-1 text-xs text-[#C47C5B]">{errors.message.message}</p>
                )}
              </div>

              {mismatchWarning && (
                <div className="flex items-start gap-2 rounded-md border border-[#ECD5CA] bg-[#FBF4F0] px-3 py-2 text-xs text-[#9E593B]">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>{mismatchWarning}</span>
                </div>
              )}

              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setValue("roomNumber", "105");
                    setValue(
                      "message",
                      "Can I have extra towels, and please skip cleaning today."
                    );
                  }}
                  className="rounded border border-[#E5E3DC] bg-[#F6F4EF] px-2 py-1 text-[11px] font-medium text-[#202923] hover:bg-[#EFEEE8]"
                >
                  Example: towels + skip cleaning (105)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setValue("roomNumber", "");
                    setValue("message", "Can someone bring that thing to my room?");
                  }}
                  className="rounded border border-[#E5E3DC] bg-[#F6F4EF] px-2 py-1 text-[11px] font-medium text-[#202923] hover:bg-[#EFEEE8]"
                >
                  Example: unclear room
                </button>
              </div>

              <button
                type="submit"
                disabled={submit.isPending}
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-[#202923] px-4 text-xs font-medium text-white hover:bg-[#313D35] disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                {submit.isPending ? "Interpreting message..." : "Interpret guest request"}
              </button>
            </form>
          </div>
        </div>

        {/* Review Queue + History */}
        <div className="space-y-4 lg:col-span-7">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-heading text-sm font-semibold text-[#202923]">
                Staff Review Queue ({pendingQueue.length})
              </h2>
              <p className="text-xs text-[#777C75]">
                Independently approve, reject, or edit each extracted instruction.
              </p>
            </div>
          </div>

          {isLoading ? (
            <div className="space-y-3">
              {[0, 1].map((idx) => (
                <div key={idx} className="h-44 animate-pulse rounded-lg bg-[#EFEEE8]" />
              ))}
            </div>
          ) : isError ? (
            <div className="rounded-lg border border-[#E9C9C5] bg-[#FDF6F5] p-4 text-xs text-[#8E3B36]">
              <div>{error instanceof Error ? error.message : "Failed to load guest requests."}</div>
              <button
                type="button"
                onClick={() => refetch()}
                className="mt-2 rounded border border-[#E5E3DC] bg-white px-2.5 py-1 text-xs font-medium text-[#202923]"
              >
                Retry
              </button>
            </div>
          ) : pendingQueue.length === 0 ? (
            <EmptyState
              icon={MessageSquareText}
              title="No requests awaiting review"
              description="Submitted guest requests and AI interpretations will appear here for staff confirmation."
            />
          ) : (
            <div className="space-y-3">
              {pendingQueue.map((req) => (
                <GuestRequestReviewCard
                  key={req.id}
                  request={req}
                  rooms={sortedRooms}
                  busy={approve.isPending || reject.isPending}
                  onApprove={async (payload) => {
                    try {
                      await approve.mutateAsync(payload);
                      notify("Approved actions applied to room.");
                    } catch (err) {
                      notify(err instanceof Error ? err.message : "Approval failed", "error");
                    }
                  }}
                  onReject={async (requestId, reason) => {
                    try {
                      await reject.mutateAsync({ requestId, reason });
                      notify("Request marked rejected.");
                    } catch (err) {
                      notify(err instanceof Error ? err.message : "Reject failed", "error");
                    }
                  }}
                />
              ))}
            </div>
          )}

          {completedHistory.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-[11px] font-semibold tracking-wider text-[#777C75] uppercase">
                Reviewed History ({completedHistory.length})
              </h3>
              {completedHistory.slice(0, 8).map((req) => (
                <GuestRequestReviewCard
                  key={req.id}
                  request={req}
                  rooms={sortedRooms}
                  busy={false}
                  onApprove={async () => {}}
                  onReject={async () => {}}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
