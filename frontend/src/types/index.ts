export type RoomStatus = "occupied" | "dirty" | "ready";
export type TaskStatus = "pending" | "in_progress" | "completed" | "cancelled";
export type TaskPriority = "high" | "normal" | "low";
export type NavTab = "board" | "overview" | "tasks" | "requests" | "team";

export type SupportedAIAction =
  | "deliver_towels"
  | "deliver_item"
  | "skip_cleaning"
  | "extra_cleaning"
  | "maintenance_note"
  | "room_note";

export interface StaffMember {
  id: number;
  name: string;
  role: string;
  is_active: boolean;
  active_task_count: number;
}

export interface ActivityLog {
  id: number;
  room_id: number;
  event_type: string;
  description: string;
  actor: string;
  created_at: string;
}

export interface CleaningTask {
  id: number;
  room_id: number;
  room_number: string;
  assigned_to: number | null;
  assigned_to_name: string | null;
  task_type: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  notes: string | null;
  source: string;
  created_at: string;
  started_at: string | null;
  completed_at: string | null;
}

export interface AIExtractedItem {
  type: SupportedAIAction;
  quantity: number | null;
  details: string;
  priority: TaskPriority;
}

export interface AIParsedPayload {
  room_number: string | null;
  requests: AIExtractedItem[];
  requires_review: boolean;
  confidence: number;
  reason?: string | null;
}

export interface GuestRequest {
  id: number;
  room_id: number | null;
  room_number: string | null;
  hint_room_number: string | null;
  original_message: string;
  parsed_result: AIParsedPayload | null;
  processing_status: "awaiting_approval" | "needs_review" | "approved" | "rejected";
  review_reason: string | null;
  llm_provider: string | null;
  created_at: string;
  reviewed_at: string | null;
}

export interface RoomSummary {
  id: number;
  room_number: string;
  floor: number;
  room_type: string;
  status: RoomStatus;
  current_guest_name: string | null;
  expected_checkout: string | null;
  arriving_today: boolean;
  skip_cleaning_today: boolean;
  housekeeping_note: string | null;
  assigned_cleaner_id: number | null;
  assigned_cleaner_name: string | null;
  current_task: CleaningTask | null;
  active_task_count: number;
  pending_request_count: number;
  last_booking_event_at: string | null;
  updated_at: string;
}

export interface RoomDetail extends RoomSummary {
  tasks: CleaningTask[];
  guest_requests: GuestRequest[];
  activity_logs: ActivityLog[];
}

export interface BoardCounts {
  total_rooms: number;
  occupied_rooms: number;
  dirty_rooms: number;
  ready_rooms: number;
  pending_tasks: number;
  in_progress_tasks: number;
  arriving_today_rooms: number;
  review_queue_count: number;
}

export interface BoardResponse {
  hotel_name: string;
  shift_label: string;
  counts: BoardCounts;
  grouped: Record<RoomStatus, RoomSummary[]>;
  rooms: RoomSummary[];
  staff: StaffMember[];
  recent_activity: ActivityLog[];
}

export interface BookingEventResult {
  event_id: string;
  room_number: string;
  type: "checkin" | "checkout";
  occurred_at: string;
  processing_status: "applied" | "duplicate_ignored" | "ignored_stale";
  detail: string;
}
