"use client";

import { useEffect, useState } from "react";

export const SELECTED_SEMESTER_STORAGE_KEY = "lms.selectedSemesterId";
export const ACTIVE_SEMESTER_STORAGE_KEY = "lms.activeSemesterId";
export const SELECTED_SEMESTER_COOKIE = "lms_selected_semester_id";
export const SEMESTER_CHANGE_EVENT = "lms:semester-change";

function parseNumericId(raw: string | null | undefined): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) return null;
  const parsed = Number(raw.trim());
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function getSelectedSemesterId(): number | null {
  if (typeof window === "undefined") return null;
  return parseNumericId(window.localStorage.getItem(SELECTED_SEMESTER_STORAGE_KEY));
}

export function getActiveSemesterId(): number | null {
  if (typeof window === "undefined") return null;
  return parseNumericId(window.localStorage.getItem(ACTIVE_SEMESTER_STORAGE_KEY));
}

export function setSelectedSemesterCookie(semesterId: number | null): void {
  if (typeof document === "undefined") return;
  const secure = typeof window !== "undefined" && window.location.protocol === "https:" ? "; Secure" : "";
  if (semesterId === null) {
    document.cookie = `${SELECTED_SEMESTER_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax${secure}`;
    return;
  }
  document.cookie = `${SELECTED_SEMESTER_COOKIE}=${semesterId}; Path=/; Max-Age=2592000; SameSite=Lax${secure}`;
}

export function setSelectedSemester(semesterId: number | null, activeSemesterId?: number | null): void {
  if (typeof window === "undefined") return;
  const prevSelected = getSelectedSemesterId();
  const prevActive = getActiveSemesterId();
  if (activeSemesterId !== undefined) {
    if (activeSemesterId === null) {
      window.localStorage.removeItem(ACTIVE_SEMESTER_STORAGE_KEY);
    } else {
      window.localStorage.setItem(ACTIVE_SEMESTER_STORAGE_KEY, String(activeSemesterId));
    }
  }
  if (semesterId === null) {
    window.localStorage.removeItem(SELECTED_SEMESTER_STORAGE_KEY);
  } else {
    window.localStorage.setItem(SELECTED_SEMESTER_STORAGE_KEY, String(semesterId));
  }
  setSelectedSemesterCookie(semesterId);
  const nextActive = activeSemesterId !== undefined ? activeSemesterId : prevActive;
  if (prevSelected !== semesterId || prevActive !== nextActive) {
    window.dispatchEvent(new CustomEvent(SEMESTER_CHANGE_EVENT, {
      detail: { semesterId, activeSemesterId: nextActive, source: "selection" },
    }));
  }
}

export function notifyActiveSemesterChanged(activeSemesterId: number | null): void {
  if (typeof window === "undefined") return;
  if (activeSemesterId === null) {
    window.localStorage.removeItem(ACTIVE_SEMESTER_STORAGE_KEY);
  } else {
    window.localStorage.setItem(ACTIVE_SEMESTER_STORAGE_KEY, String(activeSemesterId));
  }
  window.dispatchEvent(new CustomEvent(SEMESTER_CHANGE_EVENT, {
    detail: { semesterId: getSelectedSemesterId(), activeSemesterId, source: "active-change" },
  }));
}

export function clearSelectedSemester(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(SELECTED_SEMESTER_STORAGE_KEY);
  window.localStorage.removeItem(ACTIVE_SEMESTER_STORAGE_KEY);
  setSelectedSemesterCookie(null);
}

export function isViewingInactiveSemester(): boolean {
  const selected = getSelectedSemesterId();
  const active = getActiveSemesterId();
  return selected !== null && active !== null && selected !== active;
}

export function useSemesterState() {
  const [state, setState] = useState<{
    selectedSemesterId: number | null;
    activeSemesterId: number | null;
  }>(() => ({
    selectedSemesterId: getSelectedSemesterId(),
    activeSemesterId: getActiveSemesterId(),
  }));

  useEffect(() => {
    const sync = () => {
      setState({
        selectedSemesterId: getSelectedSemesterId(),
        activeSemesterId: getActiveSemesterId(),
      });
    };
    sync();
    window.addEventListener(SEMESTER_CHANGE_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SEMESTER_CHANGE_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const isReadOnly = state.selectedSemesterId !== null
    && state.activeSemesterId !== null
    && state.selectedSemesterId !== state.activeSemesterId;

  return {
    selectedSemesterId: state.selectedSemesterId,
    activeSemesterId: state.activeSemesterId,
    isReadOnly,
  };
}
