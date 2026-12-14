import { useState } from "react";
import { RoomBoard } from "../components/rooms/RoomBoard";
import { RoomDrawer } from "../components/rooms/RoomDrawer";
import { useBoardQuery } from "../hooks/useHousekeepingQueries";

interface HousekeepingPageProps {
  searchQuery: string;
  onSearchChange: (value: string) => void;
}

export function HousekeepingPage({
  searchQuery,
  onSearchChange,
}: HousekeepingPageProps) {
  const [selectedRoomId, setSelectedRoomId] = useState<number | null>(null);
  const { data: board, isLoading, isError, error, refetch } = useBoardQuery();

  if (isLoading && !board) {
    return (
      <div className="space-y-4">
        <div className="h-16 animate-pulse rounded-lg bg-[#EFEEE8]" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {[0, 1, 2].map((idx) => (
            <div key={idx} className="h-80 animate-pulse rounded-lg bg-[#EFEEE8]" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !board) {
    return (
      <div className="rounded-lg border border-[#E9C9C5] bg-[#FDF6F5] p-5 text-sm text-[#8E3B36]">
        <div>{error instanceof Error ? error.message : "Could not load housekeeping board."}</div>
        <button
          type="button"
          onClick={() => refetch()}
          className="mt-3 rounded-md border border-[#E5E3DC] bg-white px-3 py-1.5 text-xs font-medium text-[#202923]"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <>
      <RoomBoard
        board={board}
        selectedRoomId={selectedRoomId}
        searchQuery={searchQuery}
        onSearchChange={onSearchChange}
        onSelectRoom={setSelectedRoomId}
      />

      <RoomDrawer
        roomId={selectedRoomId}
        staff={board.staff}
        onClose={() => setSelectedRoomId(null)}
      />
    </>
  );
}
