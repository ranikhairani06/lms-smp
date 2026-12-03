"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import {
  getActiveSemesterId,
  getSelectedSemesterId,
  SEMESTER_CHANGE_EVENT,
  setSelectedSemester,
} from "@/lib/semester";
import { Solar } from "@/app/siswa/_components/icon";
import styles from "./AcademicPeriodSelector.module.css";

export type AcademicPeriodRole = "admin" | "teacher" | "student" | "parent";

type Semester = {
  id: number;
  name: string;
  semester_number?: number;
  is_active?: boolean;
};

type Year = {
  id: number;
  name: string;
  is_active?: boolean;
  semesters?: Semester[];
};

type PeriodResponse = {
  data?: {
    academic_years?: Year[];
    active_academic_year_id?: number;
    active_semester?: Semester | null;
    active_year?: Year;
    academic_years_list?: Year[];
  };
};

function formatSemesterLabel(yearName: string, semesterName: string): string {
  const normalized = semesterName.trim().startsWith("Semester")
    ? semesterName.trim()
    : `Semester ${semesterName.trim()}`;
  return `${yearName} • ${normalized}`;
}

function resolvePeriodEndpoint(role: AcademicPeriodRole, endpoint?: string): string {
  if (endpoint) return endpoint;
  if (role === "admin") return "admin/academic-periods";
  return `${role}/academic-years`;
}

export default function AcademicPeriodSelector({
  role,
  endpoint,
}: {
  role: AcademicPeriodRole;
  endpoint?: string;
}) {
  const [years, setYears] = useState<Year[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);
  const resolvedEndpoint = resolvePeriodEndpoint(role, endpoint);

  const loadPeriods = useCallback(async (forceActive = false) => {
    try {
      const response = await apiRequest<PeriodResponse>(resolvedEndpoint);
      const data = response?.data ?? {};
      const list = data.academic_years ?? data.academic_years_list ?? [];
      const currentYear = data.active_year ?? list.find((year) => year.is_active);
      const activeSemester = data.active_semester
        ?? currentYear?.semesters?.find((semester) => semester.is_active)
        ?? list.flatMap((year) => year.semesters ?? []).find((semester) => semester.is_active)
        ?? null;

      setYears(list);
      const resolvedActiveId = activeSemester?.id ?? null;
      const prevActiveId = getActiveSemesterId();
      setActiveId(resolvedActiveId);

      const stored = getSelectedSemesterId();
      const storedExists = stored !== null && list.some((year) => year.semesters?.some((semester) => semester.id === stored));
      const activeChanged = prevActiveId !== null && resolvedActiveId !== null && prevActiveId !== resolvedActiveId;
      const resolvedId = (forceActive || activeChanged || !storedExists) ? resolvedActiveId : stored;
      setSelectedId(resolvedId);
      setSelectedSemester(resolvedId, resolvedActiveId);
    } catch {
      // Pertahankan tampilan tetap stabil jika periode akademik sementara gagal dimuat.
    } finally {
      setLoading(false);
    }
  }, [resolvedEndpoint]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => (active ? loadPeriods(false) : undefined));
    const onSemesterEvent = (event: Event) => {
      const detail = (event as CustomEvent<{ source?: string }>).detail;
      if (active && detail?.source === "active-change") {
        void loadPeriods(true);
      }
    };
    window.addEventListener(SEMESTER_CHANGE_EVENT, onSemesterEvent);
    return () => {
      active = false;
      window.removeEventListener(SEMESTER_CHANGE_EVENT, onSemesterEvent);
    };
  }, [loadPeriods]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const periods = useMemo(
    () => years.flatMap((year) => (year.semesters ?? []).map((semester) => ({ year, semester }))),
    [years],
  );

  const selected = periods.find((period) => period.semester.id === selectedId);
  const label = selected
    ? formatSemesterLabel(selected.year.name, selected.semester.name)
    : loading
      ? "Memuat periode..."
      : "Pilih semester";

  const isViewingPrevious = Boolean(selected && !selected.semester.is_active);
  const badgeText = isViewingPrevious
    ? role === "admin"
      ? "Filter"
      : "Hanya lihat"
    : null;

  function optionSubtitle(isActive?: boolean): string {
    if (isActive) return "Semester aktif";
    if (role === "admin") return "Semester sebelumnya · Filter data";
    return "Sebelumnya · Hanya lihat";
  }

  function choose(id: number) {
    setOpen(false);
    if (id === selectedId) return;
    setSelectedId(id);
    setSelectedSemester(id, activeId);
    window.location.reload();
  }

  return (
    <div className={styles.root} ref={rootRef}>
      <button
        className={styles.trigger}
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Pilih semester: ${label}`}
        onClick={() => setOpen((value) => !value)}
      >
        <Solar name="calendar" size={18} className={styles.calendarIcon} />
        <span className={styles.label}>{label}</span>
        {badgeText && (
          <span className={role === "admin" ? styles.filterBadge : styles.readOnly}>
            {badgeText}
          </span>
        )}
        <Solar name="alt-arrow-down" size={16} className={styles.chevronIcon} />
      </button>

      {open && (
        <div className={styles.menu} role="listbox" aria-label="Pilih semester">
          {periods.length === 0 && <span className={styles.empty}>Semester belum tersedia.</span>}
          {periods.map(({ year, semester }) => {
            const current = selectedId === semester.id;
            return (
              <button
                key={semester.id}
                type="button"
                role="option"
                aria-selected={current}
                className={styles.option}
                onClick={() => choose(semester.id)}
              >
                <span>
                  <strong>{formatSemesterLabel(year.name, semester.name)}</strong>
                  <small>{optionSubtitle(semester.is_active)}</small>
                </span>
                {current && <Solar name="check-circle" size={18} className={styles.checkIcon} />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
