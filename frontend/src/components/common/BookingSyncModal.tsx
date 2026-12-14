import { useState } from "react";
import { RefreshCw, X } from "lucide-react";
import { useInvalidateOperations } from "../../hooks/useHousekeepingQueries";
import { api } from "../../services/api";
import type { BookingEventResult } from "../../types";

const SAMPLE_JSONL = `{"event_id":"e1","type":"checkout","room":"101","occurred_at":"2027-01-10T10:00:00Z"}
{"event_id":"e1","type":"checkout","room":"101","occurred_at":"2027-01-10T10:00:00Z"}
{"event_id":"e2","type":"checkin","room":"102","occurred_at":"2027-01-10T14:00:00Z"}
{"event_id":"e3","type":"checkout","room":"102","occurred_at":"2027-01-10T09:00:00Z"}`;

interface BookingSyncModalProps {
  open: boolean;
  onClose: () => void;
}

export function BookingSyncModal({ open, onClose }: BookingSyncModalProps) {
  const invalidate = useInvalidateOperations();
  const [rawText, setRawText] = useState(SAMPLE_JSONL);
  const [submitting, setSubmitting] = useState(false);
  const [results, setResults] = useState<BookingEventResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await api.ingestBookingEvents(rawText);
      setResults(res);
      await invalidate(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to ingest booking events.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#202923]/35 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pms-sync-title"
    >
      <div className="fixed inset-0" onClick={onClose} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-xl rounded-t-xl border border-[#E5E3DC] bg-white shadow-xl sm:rounded-xl">
        <div className="flex items-center justify-between border-b border-[#E5E3DC] px-5 py-4">
          <div>
            <h2 id="pms-sync-title" className="font-heading text-sm font-semibold text-[#202923]">
              PMS Booking Event Sync
            </h2>
            <p className="text-xs text-[#777C75]">
              Idempotent &amp; out-of-order safe ingestion (JSON or JSONL)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md p-1.5 text-[#777C75] hover:bg-[#EFEEE8] hover:text-[#202923]"
            aria-label="Close booking sync"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 p-5">
          <textarea
            value={rawText}
            onChange={(e) => setRawText(e.target.value)}
            rows={5}
            className="w-full rounded-md border border-[#E5E3DC] bg-[#F6F4EF] p-3 font-mono text-xs text-[#202923] focus:border-[#637B65] focus:outline-none"
            required
          />
          {error && (
            <div className="rounded-md border border-[#E9C9C5] bg-[#FDF6F5] px-3 py-2 text-xs text-[#8E3B36]">
              {error}
            </div>
          )}
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 rounded-md border border-[#E5E3DC] bg-white px-3.5 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8]"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex h-9 items-center gap-1.5 rounded-md bg-[#202923] px-3.5 text-xs font-medium text-white hover:bg-[#313D35] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${submitting ? "animate-spin" : ""}`} />
              {submitting ? "Ingesting..." : "Ingest events"}
            </button>
          </div>

          {results && (
            <div className="max-h-48 space-y-1.5 overflow-y-auto pt-2">
              {results.map((r, idx) => (
                <div
                  key={`${r.event_id}-${idx}`}
                  className="rounded-md border border-[#E5E3DC] bg-[#F6F4EF] px-3 py-2 text-xs text-[#202923]"
                >
                  <span className="font-semibold">{r.event_id}</span> · Room {r.room_number} ·{" "}
                  <span
                    className={`font-medium ${
                      r.processing_status === "applied"
                        ? "text-[#637B65]"
                        : r.processing_status === "duplicate_ignored"
                        ? "text-[#777C75]"
                        : "text-[#C47C5B]"
                    }`}
                  >
                    {r.processing_status}
                  </span>
                  <div className="mt-0.5 text-[11px] text-[#777C75]">{r.detail}</div>
                </div>
              ))}
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
