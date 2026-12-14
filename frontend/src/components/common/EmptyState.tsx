import type { LucideIcon } from "lucide-react";

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-[#DCD9D0] bg-white/70 px-5 py-8 text-center">
      <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5E3DC] bg-[#F6F4EF] text-[#777C75]">
        <Icon className="h-4 w-4" />
      </div>
      <div className="mt-2.5 text-sm font-medium text-[#202923]">{title}</div>
      <p className="mt-1 max-w-sm text-xs text-[#777C75]">{description}</p>
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
