"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "@/lib/api";
import { Solar } from "@/app/siswa/_components/icon";
import styles from "./AcademicPeriodSelector.module.css";

const STORAGE_KEY = "lms.selectedSemesterId";
type Semester = { id: number; name: string; semester_number?: number; is_active?: boolean };
type Year = { id: number; name: string; is_active?: boolean; semesters?: Semester[] };
type PeriodResponse = { data?: { academic_years?: Year[]; active_academic_year_id?: number; active_semester?: Semester | null; active_year?: Year; academic_years_list?: Year[] } };

export default function AcademicPeriodSelector({ role }: { role: "teacher" | "student" }) {
  const [years, setYears] = useState<Year[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let mounted = true;
    void apiRequest<PeriodResponse>(`${role}/academic-years`).then((response) => {
      if (!mounted) return;
      const data = response?.data ?? {};
      const list = data.academic_years ?? data.academic_years_list ?? [];
      const currentYear = data.active_year ?? list.find((year) => year.is_active);
      const activeSemester = data.active_semester ?? currentYear?.semesters?.find((semester) => semester.is_active);
      setYears(list);
      if (activeSemester) window.localStorage.setItem("lms.activeSemesterId", String(activeSemester.id));
      const stored = Number(window.localStorage.getItem(STORAGE_KEY));
      const storedExists = list.some((year) => year.semesters?.some((semester) => semester.id === stored));
      const resolvedId = storedExists ? stored : activeSemester?.id ?? null;
      setSelectedId(resolvedId);
      if (resolvedId) window.localStorage.setItem(STORAGE_KEY, String(resolvedId));
      else window.localStorage.removeItem(STORAGE_KEY);
    }).catch(() => undefined).finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [role]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const periods = useMemo(() => years.flatMap((year) => (year.semesters ?? []).map((semester) => ({ year, semester }))), [years]);
  const selected = periods.find((period) => period.semester.id === selectedId);
  const label = selected ? `${selected.year.name} • ${selected.semester.name.startsWith("Semester") ? selected.semester.name : `Semester ${selected.semester.name}`}` : loading ? "Memuat periode..." : "Pilih semester";
  const isReadOnly = Boolean(selected && !selected.semester.is_active);

  function choose(id: number) {
    setSelectedId(id);
    window.localStorage.setItem(STORAGE_KEY, String(id));
    setOpen(false);
    window.location.reload();
  }

  return <div className={styles.root} ref={rootRef}>
    <button className={styles.trigger} type="button" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
      <Solar name="calendar" size={18} className={styles.calendarIcon} />
      <span className={styles.label}>{label}</span>
      {isReadOnly && <span className={styles.readOnly}>Hanya lihat</span>}
      <Solar name="alt-arrow-down" size={16} className={styles.chevronIcon} />
    </button>
    {open && <div className={styles.menu} role="listbox" aria-label="Pilih semester">
      {periods.length === 0 && <span className={styles.empty}>Semester belum tersedia.</span>}
      {periods.map(({ year, semester }) => {
        const current = selectedId === semester.id;
        return <button key={semester.id} type="button" role="option" aria-selected={current} className={styles.option} onClick={() => choose(semester.id)}>
          <span><strong>{year.name} • {semester.name.startsWith("Semester") ? semester.name : `Semester ${semester.name}`}</strong><small>{semester.is_active ? "Semester aktif" : "Sebelumnya · Hanya lihat"}</small></span>
          {current && <Solar name="check-circle" size={18} className={styles.checkIcon} />}
        </button>;
      })}
    </div>}
  </div>;
}
