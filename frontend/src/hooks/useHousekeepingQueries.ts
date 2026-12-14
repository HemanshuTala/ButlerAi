import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "../services/api";
import type { AIExtractedItem } from "../types";

export const queryKeys = {
  health: ["health"] as const,
  board: ["board"] as const,
  room: (roomId: number | null) => ["room", roomId] as const,
  tasks: ["tasks"] as const,
  staff: ["staff"] as const,
  guestRequests: ["guest-requests"] as const,
};

export function useHealthQuery() {
  return useQuery({
    queryKey: queryKeys.health,
    queryFn: api.getHealth,
    refetchInterval: 30_000,
    retry: 1,
  });
}

export function useBoardQuery() {
  return useQuery({
    queryKey: queryKeys.board,
    queryFn: api.getBoard,
    refetchInterval: 20_000,
  });
}

export function useRoomDetailQuery(roomId: number | null) {
  return useQuery({
    queryKey: queryKeys.room(roomId),
    queryFn: () => api.getRoomDetail(roomId!),
    enabled: roomId !== null,
  });
}

export function useTasksQuery(roomNumber?: string) {
  return useQuery({
    queryKey: [...queryKeys.tasks, roomNumber || "all"],
    queryFn: () => api.getTasks(roomNumber ? { room_number: roomNumber } : undefined),
  });
}

export function useGuestRequestsQuery(roomNumber?: string) {
  return useQuery({
    queryKey: [...queryKeys.guestRequests, roomNumber || "all"],
    queryFn: () => api.getGuestRequests(roomNumber),
  });
}

export function useStaffQuery() {
  return useQuery({
    queryKey: queryKeys.staff,
    queryFn: api.getStaff,
  });
}

export function useInvalidateOperations() {
  const queryClient = useQueryClient();
  return async (roomId?: number | null) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.board }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tasks }),
      queryClient.invalidateQueries({ queryKey: queryKeys.staff }),
      queryClient.invalidateQueries({ queryKey: queryKeys.guestRequests }),
      roomId
        ? queryClient.invalidateQueries({ queryKey: queryKeys.room(roomId) })
        : queryClient.invalidateQueries({ queryKey: ["room"] }),
    ]);
  };
}

export function useCheckoutMutation() {
  const invalidate = useInvalidateOperations();
  return useMutation({
    mutationFn: (roomId: number) => api.checkoutRoom(roomId),
    onSuccess: async (_, roomId) => {
      await invalidate(roomId);
    },
  });
}

export function useUpdateRoomFlagsMutation() {
  const invalidate = useInvalidateOperations();
  return useMutation({
    mutationFn: ({
      roomId,
      patch,
    }: {
      roomId: number;
      patch: {
        arriving_today?: boolean;
        skip_cleaning_today?: boolean;
        housekeeping_note?: string | null;
      };
    }) => api.updateRoomFlags(roomId, patch),
    onSuccess: async (_, vars) => {
      await invalidate(vars.roomId);
    },
  });
}

export function useTaskLifecycleMutations() {
  const invalidate = useInvalidateOperations();

  const createTask = useMutation({
    mutationFn: api.createTask,
    onSuccess: async (task) => {
      await invalidate(task.room_id);
    },
  });

  const assignTask = useMutation({
    mutationFn: ({ taskId, staffId }: { taskId: number; staffId: number | null }) =>
      api.assignTask(taskId, staffId),
    onSuccess: async (task) => {
      await invalidate(task.room_id);
    },
  });

  const startTask = useMutation({
    mutationFn: (taskId: number) => api.startTask(taskId),
    onSuccess: async (task) => {
      await invalidate(task.room_id);
    },
  });

  const completeTask = useMutation({
    mutationFn: (taskId: number) => api.completeTask(taskId),
    onSuccess: async (task) => {
      await invalidate(task.room_id);
    },
  });

  const cancelTask = useMutation({
    mutationFn: (taskId: number) => api.cancelTask(taskId),
    onSuccess: async (task) => {
      await invalidate(task.room_id);
    },
  });

  return { createTask, assignTask, startTask, completeTask, cancelTask };
}

export function useGuestRequestMutations() {
  const invalidate = useInvalidateOperations();

  const submit = useMutation({
    mutationFn: ({ message, roomNumber }: { message: string; roomNumber?: string | null }) =>
      api.submitGuestRequest(message, roomNumber),
    onSuccess: async () => {
      await invalidate(null);
    },
  });

  const approve = useMutation({
    mutationFn: ({
      requestId,
      roomNumber,
      requests,
    }: {
      requestId: number;
      roomNumber?: string;
      requests?: AIExtractedItem[];
    }) => api.approveGuestRequest(requestId, { room_number: roomNumber, requests }),
    onSuccess: async () => {
      await invalidate(null);
    },
  });

  const reject = useMutation({
    mutationFn: ({ requestId, reason }: { requestId: number; reason?: string }) =>
      api.rejectGuestRequest(requestId, reason),
    onSuccess: async () => {
      await invalidate(null);
    },
  });

  return { submit, approve, reject };
}

export function useStaffStatusMutation() {
  const invalidate = useInvalidateOperations();
  return useMutation({
    mutationFn: ({ staffId, isActive }: { staffId: number; isActive: boolean }) =>
      api.updateStaffStatus(staffId, isActive),
    onSuccess: async () => {
      await invalidate(null);
    },
  });
}
