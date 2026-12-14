import type { ReactNode } from "react";
import { AlertTriangle, X } from "lucide-react";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  tone?: "primary" | "attention" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  children?: ReactNode;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  tone = "primary",
  busy = false,
  onConfirm,
  onCancel,
  children,
}: ConfirmDialogProps) {
  if (!open) return null;

  const confirmClasses =
    tone === "attention"
      ? "bg-[#C47C5B] text-white hover:bg-[#B26B4B]"
      : tone === "danger"
      ? "bg-[#9E3F3B] text-white hover:bg-[#87332F]"
      : "bg-[#637B65] text-white hover:bg-[#526854]";

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[#202923]/35 p-0 sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
    >
      <div className="fixed inset-0" onClick={busy ? undefined : onCancel} aria-hidden="true" />
      <div className="relative z-10 w-full max-w-md rounded-t-xl border border-[#E5E3DC] bg-white p-5 shadow-xl sm:rounded-xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                tone === "attention" || tone === "danger"
                  ? "bg-[#F9EFEA] text-[#C47C5B]"
                  : "bg-[#EFF3EF] text-[#637B65]"
              }`}
            >
              <AlertTriangle className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="confirm-dialog-title"
                className="font-heading text-base font-semibold text-[#202923]"
              >
                {title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#777C75]">{description}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="rounded-md p-1 text-[#777C75] hover:bg-[#EFEEE8] hover:text-[#202923]"
            aria-label="Close confirmation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {children && <div className="mt-3">{children}</div>}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="h-10 rounded-lg border border-[#E5E3DC] bg-white px-4 text-sm font-medium text-[#202923] hover:bg-[#EFEEE8] disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className={`h-10 rounded-lg px-4 text-sm font-medium disabled:opacity-50 ${confirmClasses}`}
          >
            {busy ? "Processing..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
