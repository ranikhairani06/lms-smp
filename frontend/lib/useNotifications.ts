"use client";

import { useCallback, useEffect, useState, type RefObject } from "react";
import { ApiError } from "@/lib/api";
import {
  fetchNotifications,
  fetchUnreadNotificationCount,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  type NotificationItem,
} from "@/lib/notifications-api";

export function useNotifications(containerRef: RefObject<HTMLElement | null>, perPage = 10) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetchNotifications(perPage);
      setItems(res.data);
      if (typeof res.unread_count === "number") {
        setUnreadCount(res.unread_count);
      }
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Notifikasi belum dapat dimuat.");
    } finally {
      setLoading(false);
    }
  }, [perPage]);

  useEffect(() => {
    let active = true;
    void fetchUnreadNotificationCount()
      .then((count) => {
        if (active) setUnreadCount(count);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (
        containerRef.current &&
        event.target instanceof Node &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [containerRef, open]);

  const toggleOpen = useCallback(() => {
    setOpen((prev) => {
      const next = !prev;
      if (next) void loadNotifications();
      return next;
    });
  }, [loadNotifications]);

  const markRead = useCallback(async (notification: NotificationItem) => {
    if (notification.is_read) return;
    setItems((prev) => prev.map((item) => (item.id === notification.id ? { ...item, is_read: true } : item)));
    setUnreadCount((prev) => Math.max(0, prev - 1));
    try {
      await markNotificationAsRead(notification.id);
    } catch {
      void loadNotifications();
    }
  }, [loadNotifications]);

  const markAllRead = useCallback(async () => {
    if (unreadCount === 0) return;
    setItems((prev) => prev.map((item) => ({ ...item, is_read: true })));
    setUnreadCount(0);
    try {
      await markAllNotificationsAsRead();
    } catch {
      void loadNotifications();
    }
  }, [loadNotifications, unreadCount]);

  return {
    open,
    setOpen,
    toggleOpen,
    items,
    unreadCount,
    loading,
    error,
    reload: loadNotifications,
    markRead,
    markAllRead,
  };
}
