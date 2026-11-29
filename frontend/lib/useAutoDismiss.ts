"use client";

import { useEffect, useRef } from "react";

export const NOTIFICATION_AUTO_DISMISS_MS = 3000;

export function useAutoDismiss(
  active: unknown,
  onDismiss: () => void,
  delayMs = NOTIFICATION_AUTO_DISMISS_MS,
) {
  const dismissRef = useRef(onDismiss);

  useEffect(() => {
    dismissRef.current = onDismiss;
  }, [onDismiss]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      dismissRef.current();
    }, delayMs);
    return () => window.clearTimeout(timer);
  }, [active, delayMs]);
}
