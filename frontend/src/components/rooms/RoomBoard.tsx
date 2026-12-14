import { useMemo, useState } from "react";
import { ArrowUpDown, BedDouble, Search } from "lucide-react";
import type { BoardResponse, RoomStatus, RoomSummary } from "../../types";
import { EmptyState } from "../common/EmptyState";
import { RoomCard } from "./RoomCard";

interface RoomBoardProps {
  board: BoardResponse;
  selectedRoomId: number | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onSelectRoom: (roomId: number) => void;
}

const COLUMNS: { status: RoomStatus; title: string; dot: string }[] = [
  { status: "occupied", title: "Occupied", dot: "bg-[#777C75]" },
  { status: "dirty", title: "Dirty", dot: "bg-[#C47C5B]" },
  { status: "ready", title: "Ready", dot: "bg-[#637B65]" },
];

export function RoomBoard({
  board,
  selectedRoomId,
  searchQuery,
  onSearchChange,
  onSelectRoom,
}: RoomBoardProps) {
  const [statusFilter, setStatusFilter] = useState<RoomStatus | "all">("all");
  const [mobileTab, setMobileTab] = useState<RoomStatus | "all">("dirty");
  const [floorFilter, setFloorFilter] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"priority" | "room_number">("priority");

  const floors = useMemo(
    () => Array.from(new Set(board.rooms.map((r) => r.floor))).sort((a, b) => a - b),
    [board.rooms]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const sortRooms = (list: RoomSummary[], status: RoomStatus) => {
    const copy = [...list];
    if (sortBy === "room_number") {
      return copy.sort((a, b) => a.room_number.localeCompare(b.room_number));
    }
    return copy.sort((a, b) => {
      if (a.arriving_today !== b.arriving_today) return a.arriving_today ? -1 : 1;
      if (status === "dirty") {
        const aUnassigned = a.assigned_cleaner_id === null;
        const bUnassigned = b.assigned_cleaner_id === null;
        if (aUnassigned !== bUnassigned) return aUnassigned ? -1 : 1;
      }
      return a.room_number.localeCompare(b.room_number);
    });
  };

  const getFilteredRooms = (status: RoomStatus) => {
    const filtered = board.grouped[status].filter((room) => {
      if (floorFilter !== "all" && String(room.floor) !== floorFilter) return false;
      if (!normalizedQuery) return true;
      return (
        room.room_number.toLowerCase().includes(normalizedQuery) ||
        room.room_type.toLowerCase().includes(normalizedQuery) ||
        (room.assigned_cleaner_name || "").toLowerCase().includes(normalizedQuery) ||
        (room.current_guest_name || "").toLowerCase().includes(normalizedQuery)
      );
    });
    return sortRooms(filtered, status);
  };

  const visibleDesktopColumns =
    statusFilter === "all"
      ? COLUMNS
      : COLUMNS.filter((col) => col.status === statusFilter);

  const summaryItems = [
    { label: "Total rooms", value: board.counts.total_rooms, tone: "text-[#202923]" },
    { label: "Occupied", value: board.counts.occupied_rooms, tone: "text-[#202923]" },
    { label: "Dirty", value: board.counts.dirty_rooms, tone: "text-[#C47C5B]" },
    { label: "Ready", value: board.counts.ready_rooms, tone: "text-[#637B65]" },
    {
      label: "Pending tasks",
      value: board.counts.pending_tasks + board.counts.in_progress_tasks,
      tone: "text-[#202923]",
    },
  ];

  const hasActiveFilters =
    Boolean(normalizedQuery) || floorFilter !== "all" || statusFilter !== "all";

  return (
    <div className="space-y-4">
      {/* Compact Mobile Summary Bar (<640px) */}
      <div className="flex items-center justify-between gap-2 overflow-x-auto rounded-lg border border-[#E5E3DC] bg-white px-3 py-2 text-xs tabular-nums sm:hidden">
        <span>
          <strong className="font-semibold text-[#202923]">{board.counts.total_rooms}</strong>{" "}
          <span className="text-[#777C75]">rooms</span>
        </span>
        <span className="text-[#E5E3DC]">|</span>
        <span>
          <strong className="font-semibold text-[#C47C5B]">{board.counts.dirty_rooms}</strong>{" "}
          <span className="text-[#777C75]">dirty</span>
        </span>
        <span className="text-[#E5E3DC]">|</span>
        <span>
          <strong className="font-semibold text-[#637B65]">{board.counts.ready_rooms}</strong>{" "}
          <span className="text-[#777C75]">ready</span>
        </span>
        <span className="text-[#E5E3DC]">|</span>
        <span>
          <strong className="font-semibold text-[#202923]">
            {board.counts.pending_tasks + board.counts.in_progress_tasks}
          </strong>{" "}
          <span className="text-[#777C75]">tasks</span>
        </span>
      </div>

      {/* Compact Desktop Operational Summary Strip (>=640px) */}
      <div className="hidden grid-cols-5 divide-x divide-[#E5E3DC] overflow-hidden rounded-lg border border-[#E5E3DC] bg-white sm:grid">
        {summaryItems.map((item) => (
          <div key={item.label} className="px-3.5 py-2.5">
            <div className="text-[11px] font-medium text-[#777C75]">{item.label}</div>
            <div
              className={`mt-0.5 font-heading text-lg font-semibold tabular-nums ${item.tone}`}
            >
              {item.value}
            </div>
          </div>
        ))}
      </div>

      {/* Controls: Mobile search + status tabs, Desktop status/floor/sort */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Mobile search */}
        <div className="relative md:hidden">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#777C75]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search room number, guest, cleaner..."
            className="h-9 w-full rounded-md border border-[#E5E3DC] bg-white pr-3 pl-8 text-xs text-[#202923] placeholder:text-[#777C75] focus:border-[#637B65] focus:outline-none"
          />
        </div>

        {/* Mobile status tabs */}
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto md:hidden">
          {(["dirty", "occupied", "ready", "all"] as const).map((tab) => {
            const count =
              tab === "all"
                ? board.counts.total_rooms
                : tab === "occupied"
                ? board.counts.occupied_rooms
                : tab === "dirty"
                ? board.counts.dirty_rooms
                : board.counts.ready_rooms;
            return (
              <button
                key={tab}
                type="button"
                onClick={() => setMobileTab(tab)}
                className={`shrink-0 rounded-md border px-2.5 py-1.5 text-xs font-medium capitalize tabular-nums ${
                  mobileTab === tab
                    ? "border-[#202923] bg-[#202923] text-white"
                    : "border-[#E5E3DC] bg-white text-[#777C75]"
                }`}
              >
                {tab} ({count})
              </button>
            );
          })}
        </div>

        {/* Desktop status filter segmented control */}
        <div className="hidden items-center gap-1 rounded-md border border-[#E5E3DC] bg-white p-0.5 md:inline-flex">
          {(["all", "occupied", "dirty", "ready"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded px-2.5 py-1 text-xs font-medium capitalize ${
                statusFilter === status
                  ? "bg-[#EFEEE8] text-[#202923]"
                  : "text-[#777C75] hover:text-[#202923]"
              }`}
            >
              {status}
            </button>
          ))}
        </div>

        {/* Floor filter + Sort */}
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter by floor"
            value={floorFilter}
            onChange={(e) => setFloorFilter(e.target.value)}
            className="ui-select h-8 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923] focus:border-[#637B65] focus:outline-none"
          >
            <option value="all">All floors</option>
            {floors.map((f) => (
              <option key={f} value={String(f)}>
                Floor {f}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() =>
              setSortBy((prev) => (prev === "priority" ? "room_number" : "priority"))
            }
            className="inline-flex h-8 items-center gap-1.5 rounded-md border border-[#E5E3DC] bg-white px-2.5 text-xs font-medium text-[#202923] hover:bg-[#EFEEE8]"
          >
            <ArrowUpDown className="h-3.5 w-3.5 text-[#777C75]" />
            <span>
              Sort: {sortBy === "priority" ? "Arrival priority" : "Room number"}
            </span>
          </button>

          {hasActiveFilters && (
            <button
              type="button"
              onClick={() => {
                onSearchChange("");
                setFloorFilter("all");
                setStatusFilter("all");
                setMobileTab("all");
              }}
              className="h-8 rounded-md px-2 text-xs font-medium text-[#637B65] hover:underline"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      {/* Board Columns (Desktop) / Status Tabs (Mobile) */}
      <div
        className={`grid grid-cols-1 gap-4 ${
          visibleDesktopColumns.length === 1
            ? "md:grid-cols-1"
            : visibleDesktopColumns.length === 2
            ? "md:grid-cols-2"
            : "md:grid-cols-3"
        } md:items-start`}
      >
        {COLUMNS.map((col) => {
          const items = getFilteredRooms(col.status);
          const hiddenDesktop = statusFilter !== "all" && statusFilter !== col.status;
          const hiddenMobile = mobileTab !== "all" && mobileTab !== col.status;

          return (
            <section
              key={col.status}
              className={`rounded-lg border border-[#E5E3DC] bg-[#EFEEE8]/75 p-3 ${
                hiddenMobile ? "hidden" : "block"
              } ${hiddenDesktop ? "md:hidden" : "md:block"}`}
            >
              <div className="mb-2.5 flex items-center justify-between px-0.5">
                <div className="flex items-center gap-2">
                  <span className={`h-2 w-2 rounded-full ${col.dot}`} />
                  <h2 className="font-heading text-xs font-semibold tracking-wide text-[#202923] uppercase">
                    {col.title}
                  </h2>
                </div>
                <span className="rounded border border-[#E5E3DC] bg-white px-2 py-0.5 text-[11px] font-medium text-[#777C75] tabular-nums">
                  {items.length}
                </span>
              </div>

              {items.length === 0 ? (
                <EmptyState
                  icon={BedDouble}
                  title={`No ${col.status} rooms`}
                  description={
                    hasActiveFilters
                      ? "Try adjusting your floor or search filter."
                      : `Rooms in ${col.status} status will appear here.`
                  }
                />
              ) : (
                <div className="space-y-2">
                  {items.map((room) => (
                    <RoomCard
                      key={room.id}
                      room={room}
                      selected={selectedRoomId === room.id}
                      onSelect={onSelectRoom}
                    />
                  ))}
                </div>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
