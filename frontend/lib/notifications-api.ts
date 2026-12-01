import { apiRequest } from "@/lib/api";

export type NotificationItem = {
  id: number;
  type: string;
  title: string;
  message: string;
  data?: Record<string, unknown> | null;
  entity_type?: string | null;
  entity_id?: number | null;
  href?: string | null;
  is_read: boolean;
  read_at?: string | null;
  created_at?: string | null;
};

export type NotificationsListResponse = {
  data: NotificationItem[];
  unread_count?: number;
  current_page?: number;
  last_page?: number;
  total?: number;
};

export async function fetchNotifications(perPage = 10): Promise<NotificationsListResponse> {
  const response = await apiRequest<NotificationsListResponse>(`notifications?per_page=${perPage}`);
  return {
    data: Array.isArray(response?.data) ? response.data : [],
    unread_count: typeof response?.unread_count === "number" ? response.unread_count : 0,
    current_page: response?.current_page,
    last_page: response?.last_page,
    total: response?.total,
  };
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const response = await apiRequest<{ data?: { unread_count?: number } }>("notifications/unread-count");
  return typeof response?.data?.unread_count === "number" ? response.data.unread_count : 0;
}

export async function markNotificationAsRead(notificationId: number): Promise<void> {
  await apiRequest(`notifications/${notificationId}/read`, { method: "PATCH" });
}

export async function markAllNotificationsAsRead(): Promise<void> {
  await apiRequest("notifications/read-all", { method: "POST" });
}
