import type { ReactNode } from "react";
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  BedDouble,
  Bell,
  ClipboardCheck,
  MessageSquareText,
  RefreshCw,
  Search,
  Users,
} from "lucide-react";
import { useBoardQuery, useHealthQuery } from "../hooks/useHousekeepingQueries";

interface AppLayoutProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onOpenSync: () => void;
  children: ReactNode;
}

const NAV_ITEMS = [
  { to: "/", label: "Housekeeping", mobileLabel: "Rooms", icon: BedDouble },
  { to: "/requests", label: "Guest Requests", mobileLabel: "Requests", icon: MessageSquareText },
  { to: "/tasks", label: "Cleaning Tasks", mobileLabel: "Tasks", icon: ClipboardCheck },
  { to: "/team", label: "Team", mobileLabel: "Team", icon: Users },
];

export function AppLayout({
  searchQuery,
  onSearchChange,
  onOpenSync,
  children,
}: AppLayoutProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { data: board, isFetching, isError } = useBoardQuery();
  const { isError: healthError } = useHealthQuery();

  const todayLabel = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
  }).format(new Date());

  const currentItem =
    NAV_ITEMS.find((item) => item.to === location.pathname) || NAV_ITEMS[0];

  const pendingReviews = board?.counts.review_queue_count ?? 0;
  const activeTasks =
    (board?.counts.pending_tasks ?? 0) + (board?.counts.in_progress_tasks ?? 0);

  const isOffline = isError || healthError;

  return (
    <div className="min-h-dvh bg-[#F6F4EF] text-[#202923] lg:flex">
      {/* Desktop compact left sidebar */}
      <aside className="hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-56 lg:shrink-0 lg:flex-col lg:justify-between lg:border-r lg:border-[#E5E3DC] lg:bg-[#FFFFFF]">
        <div>
          {/* Product Identity */}
          <div className="border-b border-[#E5E3DC] px-4 py-4">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-[#637B65] font-heading text-xs font-bold text-white">
                B
              </div>
              <div>
                <div className="font-heading text-sm font-semibold tracking-tight text-[#202923]">
                  Butler AI
                </div>
                <div className="text-[11px] text-[#777C75]">The Alder Hotel</div>
              </div>
            </div>
          </div>

          {/* Primary Navigation (4 items) */}
          <nav className="space-y-0.5 p-2.5" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const badge =
                item.to === "/requests" && pendingReviews > 0
                  ? pendingReviews
                  : item.to === "/tasks" && activeTasks > 0
                  ? activeTasks
                  : null;

              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === "/"}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-md px-2.5 py-2 text-[13px] font-medium ${
                      isActive
                        ? "bg-[#EFEEE8] text-[#202923]"
                        : "text-[#777C75] hover:bg-[#F6F4EF] hover:text-[#202923]"
                    }`
                  }
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span>{item.label}</span>
                  </span>
                  {badge !== null && (
                    <span
                      className={`rounded px-1.5 py-0.5 text-[11px] font-medium tabular-nums ${
                        item.to === "/requests"
                          ? "bg-[#FBF4F0] text-[#C47C5B]"
                          : "bg-[#E5E3DC]/80 text-[#202923]"
                      }`}
                    >
                      {badge}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="space-y-2 border-t border-[#E5E3DC] p-3">
          <button
            type="button"
            onClick={onOpenSync}
            className="flex w-full items-center justify-between rounded-md border border-[#E5E3DC] bg-[#F6F4EF] px-2.5 py-1.5 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8]"
          >
            <span className="flex items-center gap-2">
              <RefreshCw className="h-3.5 w-3.5 text-[#777C75]" />
              PMS Event Sync
            </span>
          </button>
          <div className="flex items-center gap-2 px-1 pt-1">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-[#202923] text-[10px] font-semibold text-white">
              HL
            </div>
            <div className="min-w-0">
              <div className="truncate text-xs font-medium text-[#202923]">Housekeeping Lead</div>
              <div className="text-[11px] text-[#777C75]">Morning Shift</div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Consistent Top Header */}
        <header className="sticky top-0 z-30 border-b border-[#E5E3DC] bg-[#F6F4EF]/95 backdrop-blur-sm">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <div className="min-w-0">
              <div className="flex items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#637B65] font-heading text-xs font-bold text-white lg:hidden">
                  B
                </span>
                <h1 className="truncate font-heading text-base font-semibold tracking-tight text-[#202923] sm:text-lg">
                  {currentItem.label}
                </h1>
                <span className="hidden rounded border border-[#E5E3DC] bg-white px-2 py-0.5 text-[11px] font-medium text-[#777C75] sm:inline-block">
                  The Alder Hotel
                </span>
              </div>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#777C75]">
                <span>{todayLabel}</span>
                <span className="hidden sm:inline">·</span>
                <span>Morning Shift (07:00 – 15:00)</span>
                <span className="hidden sm:inline">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      isOffline
                        ? "bg-[#C47C5B]"
                        : isFetching
                        ? "bg-[#777C75]"
                        : "bg-[#637B65]"
                    }`}
                  />
                  <span>{isOffline ? "Offline" : isFetching ? "Syncing" : "Live"}</span>
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {location.pathname === "/" && (
                <div className="relative hidden md:block">
                  <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#777C75]" />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => onSearchChange(e.target.value)}
                    placeholder="Room, guest, cleaner..."
                    className="h-8 w-48 rounded-md border border-[#E5E3DC] bg-white pr-2.5 pl-8 text-xs text-[#202923] placeholder:text-[#777C75] focus:border-[#637B65] focus:outline-none lg:w-56"
                  />
                </div>
              )}

              <button
                type="button"
                onClick={onOpenSync}
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8] lg:hidden"
                aria-label="PMS Event Sync"
              >
                <RefreshCw className="h-3.5 w-3.5 text-[#777C75]" />
              </button>

              <button
                type="button"
                onClick={() => navigate("/requests")}
                className="relative inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8]"
                aria-label="Guest request notifications"
              >
                <Bell className="h-3.5 w-3.5 text-[#777C75]" />
                {pendingReviews > 0 && (
                  <span className="rounded bg-[#C47C5B] px-1.5 py-0.2 text-[10px] font-semibold text-white tabular-nums">
                    {pendingReviews}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-4 sm:px-6 sm:py-5">
          {children}
        </main>
      </div>

      {/* Dedicated Mobile Bottom Navigation */}
      <nav
        className="fixed right-0 bottom-0 left-0 z-30 grid grid-cols-4 border-t border-[#E5E3DC] bg-white lg:hidden"
        aria-label="Mobile Navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const badge =
            item.to === "/requests" && pendingReviews > 0
              ? pendingReviews
              : item.to === "/tasks" && activeTasks > 0
              ? activeTasks
              : null;

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              className={({ isActive }) =>
                `relative flex min-h-14 flex-col items-center justify-center gap-0.5 px-1 text-[11px] font-medium ${
                  isActive ? "text-[#202923]" : "text-[#777C75]"
                }`
              }
            >
              {({ isActive }) => (
                <>
                  {isActive && (
                    <span className="absolute top-0 left-1/2 h-0.5 w-10 -translate-x-1/2 rounded-full bg-[#637B65]" />
                  )}
                  <div className="relative">
                    <Icon className={`h-4 w-4 ${isActive ? "text-[#637B65]" : ""}`} />
                    {badge !== null && (
                      <span className="absolute -top-1.5 -right-2.5 rounded-full bg-[#C47C5B] px-1 text-[9px] font-semibold text-white tabular-nums">
                        {badge}
                      </span>
                    )}
                  </div>
                  <span>{item.mobileLabel}</span>
                </>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
