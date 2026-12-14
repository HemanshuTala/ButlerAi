import type {
  AIExtractedItem,
  BoardResponse,
  BookingEventResult,
  CleaningTask,
  GuestRequest,
  RoomDetail,
  StaffMember,
} from "../types";

const API_ORIGIN = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/+$/, "");
const API_BASE = `${API_ORIGIN}/api/v1`;

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = {
    ...((options.headers as Record<string, string>) || {}),
  };
  if (options.body && typeof options.body === "string" && !headers["Content-Type"]) {
    headers["Content-Type"] = "application/json";
  }

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!res.ok) {
    const detail =
      data && typeof data === "object" && "detail" in data
        ? (data as { detail: unknown }).detail
        : `Request failed (${res.status})`;
    throw new Error(typeof detail === "string" ? detail : JSON.stringify(detail));
  }
  return data as T;
}

export const api = {
  getHealth: async (): Promise<{ status: string }> => {
    const res = await fetch(`${API_ORIGIN}/health`);
    if (!res.ok) throw new Error("Backend offline");
    return res.json();
  },
  getBoard: () => request<BoardResponse>("/board"),
  getRoomDetail: (roomId: number) => request<RoomDetail>(`/rooms/${roomId}`),
  checkoutRoom: (roomId: number) =>
    request<RoomDetail>(`/rooms/${roomId}/checkout`, { method: "POST" }),
  checkinRoom: (roomId: number, guestName = "Walk-in Guest") =>
    request<RoomDetail>(`/rooms/${roomId}/checkin`, {
      method: "POST",
      body: JSON.stringify({ guest_name: guestName }),
    }),
  updateRoomFlags: (
    roomId: number,
    patch: {
      arriving_today?: boolean;
      skip_cleaning_today?: boolean;
      housekeeping_note?: string | null;
    }
  ) =>
    request<RoomDetail>(`/rooms/${roomId}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),

  getTasks: (params?: { status?: string; staff_id?: number; room_number?: string }) => {
    const search = new URLSearchParams();
    if (params?.status) search.set("status", params.status);
    if (params?.staff_id !== undefined) search.set("staff_id", String(params.staff_id));
    if (params?.room_number) search.set("room_number", params.room_number);
    const qs = search.toString();
    return request<CleaningTask[]>(`/tasks${qs ? `?${qs}` : ""}`);
  },
  createTask: (payload: {
    room_id: number;
    title: string;
    task_type?: string;
    priority?: "high" | "normal" | "low";
    assigned_to?: number | null;
    notes?: string | null;
  }) =>
    request<CleaningTask>("/tasks", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  assignTask: (taskId: number, staffId: number | null) =>
    request<CleaningTask>(`/tasks/${taskId}/assign`, {
      method: "PATCH",
      body: JSON.stringify({ staff_id: staffId }),
    }),
  startTask: (taskId: number) =>
    request<CleaningTask>(`/tasks/${taskId}/start`, { method: "POST" }),
  completeTask: (taskId: number) =>
    request<CleaningTask>(`/tasks/${taskId}/complete`, { method: "POST" }),
  cancelTask: (taskId: number) =>
    request<CleaningTask>(`/tasks/${taskId}/cancel`, { method: "POST" }),

  getStaff: () => request<StaffMember[]>("/staff"),
  updateStaffStatus: (staffId: number, isActive: boolean) =>
    request<StaffMember>(`/staff/${staffId}`, {
      method: "PATCH",
      body: JSON.stringify({ is_active: isActive }),
    }),

  getGuestRequests: (roomNumber?: string) => {
    const qs = roomNumber ? `?room_number=${encodeURIComponent(roomNumber)}` : "";
    return request<GuestRequest[]>(`/guest-requests${qs}`);
  },
  submitGuestRequest: (message: string, roomNumber?: string | null) =>
    request<GuestRequest>("/guest-requests", {
      method: "POST",
      body: JSON.stringify({ message, room_number: roomNumber || null }),
    }),
  approveGuestRequest: (
    requestId: number,
    payload: { room_number?: string; requests?: AIExtractedItem[] } = {}
  ) =>
    request<GuestRequest>(`/guest-requests/${requestId}/approve`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  rejectGuestRequest: (requestId: number, reason?: string) =>
    request<GuestRequest>(`/guest-requests/${requestId}/reject`, {
      method: "POST",
      body: JSON.stringify({ reason: reason || null }),
    }),

  ingestBookingEvents: (rawText: string) =>
    request<BookingEventResult[]>("/booking-events", {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: rawText,
    }),
};
