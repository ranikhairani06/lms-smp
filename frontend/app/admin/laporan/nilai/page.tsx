"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import AdminIcon from "@/app/admin/_components/AdminIcons";
import { AvatarInitials, Button, InfoBanner, PageHeading, Pagination, Panel, ProgressBar, ScoreChip, StatCard, StatusBadge } from "@/app/admin/_components";
import { adminStyles as s } from "@/app/admin/_components/AdminUI";
import { useAdminResource } from "@/app/admin/_components/useAdminApi";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { EmptyState, ErrorState, LoadingState } from "@/components/lms/state";
import styles from "./page.module.css";

type Submission = { submission_id: number; student_id: number; student_name?: string | null; nisn?: string | null; class_room_id?: number | null; class_room_name?: string | null; grade_level?: number | null; academic_year_id?: number | null; semester_id?: number | null; subject_id?: number | null; subject_name?: string | null; teacher_name?: string | null; teacher_employee_no?: string | null; assessment_id?: number | null; assessment_title?: string | null; assessment_type?: string | null; submitted_at?: string | null; score?: number | null; kktp?: number | null; kktp_status?: string | null };
type CourseSummary = {
  course_id: number;
  course_name?: string | null;
  subject_id?: number | null;
  subject_name?: string | null;
  class_room_id?: number | null;
  class_room_name?: string | null;
  grade_level?: number | null;
  academic_year_id?: number | null;
  academic_year_name?: string | null;
  teacher_id?: number | null;
  teacher_name?: string | null;
  teacher_employee_no?: string | null;
  modules_count?: number | null;
  assessments_count?: number | null;
  active_assessments_count?: number | null;
  students_count?: number | null;
  average_progress_percent?: number | null;
};
type Report = {
  summary?: { total_submissions?: number; graded_count?: number; passed_count?: number; failed_count?: number };
  submissions?: Submission[];
  course_summaries?: CourseSummary[];
};
type AcademicYear = { id: number; name: string; start_year: number; is_active: boolean; is_deleted?: boolean };
type Semester = { id: number; academic_year_id: number; semester_number: number; name: string; start_date?: string | null; end_date?: string | null; is_active: boolean; is_deleted?: boolean; academic_year?: { id: number; name: string; start_year: number }; academicYear?: { id: number; name: string; start_year: number } };
type ClassRoom = { id: number; name: string; grade_level?: number; academic_year_id?: number | null };
type Subject = { id: number; name: string; code?: string };
type TeachingAssignment = {
  id: number;
  teacher_id?: number | null;
  subject_id?: number | null;
  academic_year_id?: number | null;
  grade_level?: number | null;
  class_room_id?: number | null;
  class_room_ids?: number[];
  is_deleted?: boolean;
  subject?: { id: number; name: string; code?: string } | null;
};

const text = (value?: string | number | null) => value === null || value === undefined || value === "" ? "—" : String(value);
const formatNumber = (value?: number | null) => typeof value === "number" ? value.toFixed(1) : "—";
const normalizeLabel = (value?: string | null) => (value ?? "").trim().toLowerCase();
const inferGradeLevel = (gradeLevel?: number | null, className?: string | null) => {
  if (gradeLevel != null) return String(gradeLevel);
  const match = (className ?? "").trim().match(/^([789])\b|^([789])[a-z]/i);
  return match?.[1] || match?.[2] || "";
};

export default function LaporanNilaiPage() {
  const router = useRouter();
  const years = useAdminResource<AcademicYear[]>("academic-years");
  const semesters = useAdminResource<Semester[]>("semesters");
  const classes = useAdminResource<ClassRoom[]>("classes");
  const subjectsResource = useAdminResource<Subject[]>("subjects");
  const assignmentsResource = useAdminResource<TeachingAssignment[]>("teaching-assignments");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  useAutoDismiss(exportError, () => setExportError(null));
  const [year, setYear] = useState("all");
  const [level, setLevel] = useState("all");
  const [rombel, setRombel] = useState("all");
  const [subject, setSubject] = useState("all");
  const [page, setPage] = useState(1);
  const [summaryPage, setSummaryPage] = useState(1);
  const [applied, setApplied] = useState({ year: "all", level: "all", rombel: "all", subject: "all" });

  const buildReportQueryString = (yearFilter: string) => {
    const params = new URLSearchParams();
    if (yearFilter !== "all") {
      const [yearId, semesterId] = yearFilter.split(":");
      if (yearId && yearId !== "all") params.set("academic_year_id", yearId);
      if (semesterId && semesterId !== "all") params.set("semester_id", semesterId);
    }
    return params.toString();
  };

  const buildExportQueryString = (filters: { year: string; level: string; rombel: string; subject: string }) => {
    const params = new URLSearchParams(buildReportQueryString(filters.year));
    if (filters.level !== "all") params.set("grade_level", filters.level);
    if (filters.rombel !== "all") params.set("class_room_id", filters.rombel);
    if (filters.subject !== "all") params.set("subject_id", filters.subject);
    return params.toString();
  };

  const loadReport = async (yearFilter = applied.year) => {
    setLoading(true); setError(null);
    try {
      const query = buildReportQueryString(yearFilter);
      const response = await apiRequest<{ data: Report }>(`admin/grades/report${query ? `?${query}` : ""}`);
      setReport(response.data);
    }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login?role=admin&reason=session-expired");
      setError(cause instanceof ApiError ? cause.message : "Laporan nilai belum dapat dimuat. Silakan coba lagi.");
      if (cause instanceof ApiError && cause.status === 404) setReport(null);
    } finally { setLoading(false); }
  };
  useEffect(() => { void Promise.resolve().then(() => loadReport()); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const activeYears = useMemo(() => (years.data ?? []).filter((item) => !item.is_deleted), [years.data]);
  const activeSemesters = useMemo(
    () => (semesters.data ?? []).filter((semester) => !semester.is_deleted && activeYears.some((item) => item.id === semester.academic_year_id)),
    [semesters.data, activeYears],
  );
  const allRows = useMemo(() => report?.submissions ?? [], [report]);
  const allSubjectsMap = useMemo(() => {
    const map = new Map<number, Subject>();
    for (const item of subjectsResource.data ?? []) {
      map.set(item.id, item);
    }
    return map;
  }, [subjectsResource.data]);

  const getAvailableClasses = (yearFilter: string, levelFilter: string) => {
    const [yearId] = yearFilter === "all" ? ["all"] : yearFilter.split(":");
    return (classes.data ?? []).filter((item) => {
      const yearMatch = yearId === "all" || item.academic_year_id == null || String(item.academic_year_id) === yearId;
      const levelMatch = levelFilter === "all" || String(item.grade_level ?? "") === levelFilter;
      return yearMatch && levelMatch;
    });
  };

  const getAvailableSubjects = (yearFilter: string, levelFilter: string, rombelFilter: string) => {
    const [yearId] = yearFilter === "all" ? ["all"] : yearFilter.split(":");
    if (yearId === "all" && levelFilter === "all" && rombelFilter === "all") {
      return [...allSubjectsMap.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
    }

    const matched = new Map<number, Subject>();
    const addSubject = (subjectId?: number | null, fallbackName?: string | null, fallbackSubject?: Subject | null) => {
      if (subjectId == null) return;
      const existing = allSubjectsMap.get(subjectId);
      if (existing) {
        matched.set(subjectId, existing);
      } else if (fallbackSubject) {
        matched.set(subjectId, fallbackSubject);
      } else if (fallbackName) {
        matched.set(subjectId, { id: subjectId, name: fallbackName });
      }
    };

    for (const ta of assignmentsResource.data ?? []) {
      if (ta.is_deleted) continue;
      const yearMatch = yearId === "all" || String(ta.academic_year_id ?? "") === yearId;
      const levelMatch = levelFilter === "all" || String(ta.grade_level ?? "") === levelFilter;
      const classIds = ta.class_room_ids?.length
        ? ta.class_room_ids
        : ta.class_room_id != null
          ? [ta.class_room_id]
          : [];
      const rombelMatch = rombelFilter === "all" || classIds.some((id) => String(id) === rombelFilter);
      if (yearMatch && levelMatch && rombelMatch) {
        addSubject(ta.subject_id, ta.subject?.name, ta.subject ?? null);
      }
    }

    for (const cs of report?.course_summaries ?? []) {
      const yearMatch = yearId === "all" || String(cs.academic_year_id ?? "") === yearId;
      const levelMatch = levelFilter === "all" || String(cs.grade_level ?? "") === levelFilter;
      const rombelMatch = rombelFilter === "all" || String(cs.class_room_id ?? "") === rombelFilter;
      if (yearMatch && levelMatch && rombelMatch) {
        addSubject(cs.subject_id, cs.subject_name);
      }
    }

    for (const row of allRows) {
      const yearMatch = yearId === "all" || String(row.academic_year_id ?? "") === yearId;
      const levelMatch = levelFilter === "all" || String(row.grade_level ?? "") === levelFilter;
      const rombelMatch = rombelFilter === "all" || String(row.class_room_id ?? "") === rombelFilter;
      if (yearMatch && levelMatch && rombelMatch) {
        addSubject(row.subject_id, row.subject_name);
      }
    }

    return [...matched.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
  };

  const availableClasses = useMemo(
    () => getAvailableClasses(year, level),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [classes.data, year, level],
  );

  const availableSubjects = useMemo(
    () => getAvailableSubjects(year, level, rombel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allSubjectsMap, assignmentsResource.data, report?.course_summaries, allRows, year, level, rombel],
  );

  const appliedAvailableSubjects = useMemo(
    () => getAvailableSubjects(applied.year, applied.level, applied.rombel),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allSubjectsMap, assignmentsResource.data, report?.course_summaries, allRows, applied],
  );

  const handleYearChange = (nextYear: string) => {
    setYear(nextYear);
    const nextClasses = getAvailableClasses(nextYear, level);
    const nextRombel = rombel !== "all" && !nextClasses.some((c) => String(c.id) === rombel) ? "all" : rombel;
    if (nextRombel !== rombel) setRombel(nextRombel);
    const nextSubjects = getAvailableSubjects(nextYear, level, nextRombel);
    if (subject !== "all" && !nextSubjects.some((item) => String(item.id) === subject)) {
      setSubject("all");
    }
  };

  const handleLevelChange = (nextLevel: string) => {
    setLevel(nextLevel);
    const nextClasses = getAvailableClasses(year, nextLevel);
    const nextRombel = rombel !== "all" && !nextClasses.some((c) => String(c.id) === rombel) ? "all" : rombel;
    if (nextRombel !== rombel) setRombel(nextRombel);
    const nextSubjects = getAvailableSubjects(year, nextLevel, nextRombel);
    if (subject !== "all" && !nextSubjects.some((item) => String(item.id) === subject)) {
      setSubject("all");
    }
  };

  const handleRombelChange = (nextRombel: string) => {
    setRombel(nextRombel);
    const nextSubjects = getAvailableSubjects(year, level, nextRombel);
    if (subject !== "all" && !nextSubjects.some((item) => String(item.id) === subject)) {
      setSubject("all");
    }
  };

  const allClassesById = useMemo(() => {
    const map = new Map<string, ClassRoom>();
    for (const item of classes.data ?? []) {
      map.set(String(item.id), item);
    }
    return map;
  }, [classes.data]);

  const filtered = useMemo(() => {
    const [yearId, semesterId] = applied.year === "all" ? ["all", "all"] : applied.year.split(":");
    const selectedClass = applied.rombel === "all" ? null : allClassesById.get(applied.rombel) ?? null;
    const selectedClassName = normalizeLabel(selectedClass?.name);
    const selectedSubject = applied.subject === "all" ? null : allSubjectsMap.get(Number(applied.subject)) ?? null;
    const selectedSubjectName = normalizeLabel(selectedSubject?.name);

    return allRows.filter((row) => {
      const yearMatch = yearId === "all" || row.academic_year_id == null || String(row.academic_year_id) === yearId;
      const semesterMatch = !semesterId || semesterId === "all" || row.semester_id == null || String(row.semester_id) === semesterId;
      const rowClass = row.class_room_id != null ? allClassesById.get(String(row.class_room_id)) : undefined;
      const resolvedLevel = inferGradeLevel(row.grade_level ?? rowClass?.grade_level, row.class_room_name ?? rowClass?.name);
      const levelMatch = applied.level === "all" || resolvedLevel === "" || resolvedLevel === applied.level;
      const classMatch = applied.rombel === "all"
        || String(row.class_room_id ?? "") === applied.rombel
        || (selectedClassName !== "" && normalizeLabel(row.class_room_name) === selectedClassName);
      const subjectMatch = applied.subject === "all"
        || String(row.subject_id ?? "") === applied.subject
        || (selectedSubjectName !== "" && normalizeLabel(row.subject_name) === selectedSubjectName);
      return yearMatch && semesterMatch && levelMatch && classMatch && subjectMatch;
    });
  }, [allRows, applied, allClassesById, allSubjectsMap]);
  const pageSize = 10;
  const isSubjectLedgerMode = applied.subject !== "all";
  const assessmentColumns = useMemo(() => {
    if (!isSubjectLedgerMode) return [];
    const map = new Map<string, { key: string; title: string; order: number }>();
    for (const row of filtered) {
      const key = row.assessment_id !== null && row.assessment_id !== undefined
        ? `id:${row.assessment_id}`
        : `title:${(row.assessment_title || "Asesmen").trim().toLowerCase()}`;
      if (!map.has(key)) {
        map.set(key, {
          key,
          title: row.assessment_title?.trim() || "Asesmen",
          order: typeof row.assessment_id === "number" ? row.assessment_id : map.size + 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => a.order - b.order);
  }, [filtered, isSubjectLedgerMode]);

  const studentLedgerRows = useMemo(() => {
    const grouped = new Map<string, {
      rowKey: string;
      studentId: number;
      studentName: string;
      nisn: string;
      className: string;
      subjectName: string;
      scoresByKey: Record<string, number | null>;
      allScores: number[];
      assessmentKeys: Set<string>;
      kktpStatuses: string[];
    }>();
    for (const row of filtered) {
      const groupKey = isSubjectLedgerMode
        ? `student:${row.student_id}`
        : `student:${row.student_id}:subject:${row.subject_id ?? (row.subject_name || "—").trim().toLowerCase()}`;
      const existing = grouped.get(groupKey) ?? {
        rowKey: groupKey,
        studentId: row.student_id,
        studentName: row.student_name || "—",
        nisn: row.nisn || "—",
        className: row.class_room_name || "—",
        subjectName: row.subject_name || "—",
        scoresByKey: {},
        allScores: [],
        assessmentKeys: new Set<string>(),
        kktpStatuses: [],
      };
      const assessmentKey = row.assessment_id !== null && row.assessment_id !== undefined
        ? `id:${row.assessment_id}`
        : `title:${(row.assessment_title || "Asesmen").trim().toLowerCase()}`;
      existing.assessmentKeys.add(assessmentKey);
      if (typeof row.score === "number") {
        existing.scoresByKey[assessmentKey] = row.score;
        existing.allScores.push(row.score);
      } else if (!(assessmentKey in existing.scoresByKey)) {
        existing.scoresByKey[assessmentKey] = null;
      }
      if (row.kktp_status) existing.kktpStatuses.push(row.kktp_status);
      grouped.set(groupKey, existing);
    }
    return [...grouped.values()]
      .map((entry) => {
        const numericScores = isSubjectLedgerMode
          ? assessmentColumns
            .map((col) => entry.scoresByKey[col.key])
            .filter((val): val is number => typeof val === "number")
          : entry.allScores;
        const finalScore = numericScores.length
          ? numericScores.reduce((sum, n) => sum + n, 0) / numericScores.length
          : null;
        const kktpResult = entry.kktpStatuses.includes("belum_tuntas")
          ? "Belum Tuntas"
          : entry.kktpStatuses.includes("tuntas")
            ? "Tuntas"
            : finalScore !== null
              ? "Tidak Ada KKTP"
              : "Belum Dinilai";
        return {
          ...entry,
          assessmentsCount: entry.assessmentKeys.size,
          finalScore,
          kktpResult,
        };
      })
      .sort((a, b) =>
        a.className.localeCompare(b.className, "id")
        || a.studentName.localeCompare(b.studentName, "id")
        || a.subjectName.localeCompare(b.subjectName, "id"));
  }, [assessmentColumns, filtered, isSubjectLedgerMode]);

  const pageCount = Math.max(1, Math.ceil(studentLedgerRows.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const currentStudentRows = studentLedgerRows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const distinctAssessmentsCount = useMemo(() => {
    const ids = new Set<string>();
    for (const row of filtered) {
      if (row.assessment_id !== null && row.assessment_id !== undefined) ids.add(`id:${row.assessment_id}`);
      else if (row.assessment_title) ids.add(`title:${row.assessment_title}`);
    }
    return ids.size;
  }, [filtered]);
  const filteredCourseSummaries = useMemo(() => {
    const [yearId] = applied.year === "all" ? ["all"] : applied.year.split(":");
    const selectedClass = applied.rombel === "all" ? null : allClassesById.get(applied.rombel) ?? null;
    const selectedClassName = normalizeLabel(selectedClass?.name);
    const selectedSubject = applied.subject === "all" ? null : allSubjectsMap.get(Number(applied.subject)) ?? null;
    const selectedSubjectName = normalizeLabel(selectedSubject?.name);

    return (report?.course_summaries ?? []).filter((item) => {
      const yearMatch = yearId === "all" || item.academic_year_id == null || String(item.academic_year_id) === yearId;
      const itemClass = item.class_room_id != null ? allClassesById.get(String(item.class_room_id)) : undefined;
      const resolvedLevel = inferGradeLevel(item.grade_level ?? itemClass?.grade_level, item.class_room_name ?? itemClass?.name);
      const levelMatch = applied.level === "all" || resolvedLevel === "" || resolvedLevel === applied.level;
      const classMatch = applied.rombel === "all"
        || String(item.class_room_id ?? "") === applied.rombel
        || (selectedClassName !== "" && normalizeLabel(item.class_room_name) === selectedClassName);
      const subjectMatch = applied.subject === "all"
        || String(item.subject_id ?? "") === applied.subject
        || (selectedSubjectName !== "" && normalizeLabel(item.subject_name) === selectedSubjectName);
      return yearMatch && levelMatch && classMatch && subjectMatch;
    });
  }, [report?.course_summaries, applied, allClassesById, allSubjectsMap]);

  const subjectRows = useMemo(() => {
    type SubjectRowAgg = {
      key: string;
      subject: string;
      className: string;
      teacher: string;
      teacherEmployeeNo: string | null;
      modulesCount: number | null;
      activeAssessmentsCount: number | null;
      averageProgressPercent: number | null;
      values: number[];
      passed: number;
      failed: number;
    };
    const grouped = new Map<string, SubjectRowAgg>();
    const nameKeyToMapKey = new Map<string, string>();

    for (const summary of filteredCourseSummaries) {
      const idKey = `${summary.subject_id ?? ""}:${summary.class_room_id ?? ""}`;
      const mapKey = summary.subject_id != null && summary.class_room_id != null
        ? idKey
        : `course:${summary.course_id}`;
      const subjectLabel = summary.subject_name || "—";
      const classLabel = summary.class_room_name || "—";
      const normalizedNameKey = `${subjectLabel.trim().toLowerCase()}|${classLabel.trim().toLowerCase()}`;
      nameKeyToMapKey.set(normalizedNameKey, mapKey);
      grouped.set(mapKey, {
        key: mapKey,
        subject: subjectLabel,
        className: classLabel,
        teacher: summary.teacher_name || "—",
        teacherEmployeeNo: summary.teacher_employee_no ?? null,
        modulesCount: typeof summary.modules_count === "number" ? summary.modules_count : null,
        activeAssessmentsCount: typeof summary.active_assessments_count === "number" ? summary.active_assessments_count : null,
        averageProgressPercent: typeof summary.average_progress_percent === "number" ? summary.average_progress_percent : null,
        values: [],
        passed: 0,
        failed: 0,
      });
    }

    for (const row of filtered) {
      const subjectLabel = row.subject_name || "—";
      const classLabel = row.class_room_name || "—";
      const normalizedNameKey = `${subjectLabel.trim().toLowerCase()}|${classLabel.trim().toLowerCase()}`;
      const idKey = `${row.subject_id ?? ""}:${row.class_room_id ?? ""}`;
      const resolvedKey = grouped.has(idKey)
        ? idKey
        : nameKeyToMapKey.get(normalizedNameKey) ?? idKey;
      const item = grouped.get(resolvedKey) ?? {
        key: resolvedKey,
        subject: subjectLabel,
        className: classLabel,
        teacher: row.teacher_name || "—",
        teacherEmployeeNo: row.teacher_employee_no ?? null,
        modulesCount: null,
        activeAssessmentsCount: null,
        averageProgressPercent: null,
        values: [],
        passed: 0,
        failed: 0,
      };
      if (!item.teacherEmployeeNo && row.teacher_employee_no) {
        item.teacherEmployeeNo = row.teacher_employee_no;
      }
      if (typeof row.score === "number") item.values.push(row.score);
      if (row.kktp_status === "tuntas") item.passed += 1;
      if (row.kktp_status === "belum_tuntas") item.failed += 1;
      grouped.set(resolvedKey, item);
    }

    return [...grouped.values()].map((item) => ({
      ...item,
      average: item.values.length ? item.values.reduce((sum, n) => sum + n, 0) / item.values.length : null,
    }));
  }, [filtered, filteredCourseSummaries]);

  const summaryPageCount = Math.max(1, Math.ceil(subjectRows.length / pageSize));
  const currentSummaryPage = Math.min(summaryPage, summaryPageCount);
  const currentSubjectRows = subjectRows.slice((currentSummaryPage - 1) * pageSize, currentSummaryPage * pageSize);

  const queryString = () => buildExportQueryString(applied);
  const exportReport = async () => {
    setExportError(null);
    try {
      const query = queryString();
      const response = await fetch(`/api/admin/grades/export${query ? `?${query}` : ""}`, { credentials: "same-origin", cache: "no-store" });
      if (response.status === 401) { router.replace("/login?role=admin&reason=session-expired"); return; }
      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        const body = contentType.includes("json") ? await response.json().catch(() => null) : null;
        setExportError(response.status === 403 ? "Anda tidak memiliki izin untuk melakukan tindakan ini." : response.status === 404 ? "Data yang diminta tidak ditemukan." : response.status >= 500 ? "Server sedang mengalami gangguan. Silakan coba lagi." : body?.message || "Ekspor laporan gagal. Silakan coba lagi.");
        if (response.status === 404) await loadReport();
        return;
      }
      const blob = await response.blob();
      const disposition = response.headers.get("content-disposition") || "";
      const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      const filename = match?.[1] ? decodeURIComponent(match[1]) : "laporan-nilai.xlsx";
      const url = URL.createObjectURL(blob); const link = document.createElement("a"); link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
    } catch { setExportError("Tidak dapat terhubung ke server. Silakan coba lagi."); }
  };
  const applyFilters = () => {
    const next = { year, level, rombel, subject };
    const yearChanged = next.year !== applied.year;
    setApplied(next);
    setPage(1);
    setSummaryPage(1);
    if (yearChanged) {
      void loadReport(next.year);
    }
  };
  const resetFilters = () => {
    const next = { year: "all", level: "all", rombel: "all", subject: "all" };
    const yearChanged = applied.year !== "all";
    setYear("all");
    setLevel("all");
    setRombel("all");
    setSubject("all");
    setApplied(next);
    setPage(1);
    setSummaryPage(1);
    if (yearChanged) {
      void loadReport("all");
    }
  };
  const dataLoading = loading || years.loading || semesters.loading || classes.loading || subjectsResource.loading || assignmentsResource.loading;
  const dataError = error || years.error || semesters.error || classes.error || subjectsResource.error;

  return <>
    <PageHeading className={styles.pageHeader} breadcrumbs={["LMS", "Laporan", "Laporan Nilai"]} title="Laporan Nilai & Ketercapaian Hasil Belajar" description="Rekapitulasi nilai formatif, UTS, UAS, dan hasil belajar. Data terhubung otomatis dengan data kelas dan siswa." variant="card" actions={<Button className={styles.exportButton} icon="table-linear" onClick={() => void exportReport()}>Ekspor Laporan (XLSX)</Button>} />
    {exportError && <InfoBanner tone="danger">{exportError}</InfoBanner>}
    <Panel className={styles.filterPanel}><div className={styles.filterGrid}>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="calendar-linear" size={13} /> Tahun Ajaran</span><span className={styles.selectWrap}><select value={year} onChange={(event) => handleYearChange(event.target.value)}><option value="all">Semua Tahun Ajaran</option>{activeSemesters.map((semester) => { const yearName = semester.academic_year?.name || semester.academicYear?.name || activeYears.find((item) => item.id === semester.academic_year_id)?.name || "—"; return <option key={semester.id} value={`${semester.academic_year_id}:${semester.id}`}>{yearName} – {semester.name}</option>; })}</select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="buildings-2-linear" size={13} /> Tingkat</span><span className={styles.selectWrap}><select value={level} onChange={(event) => handleLevelChange(event.target.value)}><option value="all">Semua Tingkat</option>{[7, 8, 9].map((value) => <option key={value} value={value}>Kelas {value === 7 ? "VII" : value === 8 ? "VIII" : "IX"}</option>)}</select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="users-group-rounded-linear" size={13} /> Rombongan Belajar</span><span className={styles.selectWrap}><select value={rombel} onChange={(event) => handleRombelChange(event.target.value)}><option value="all">Semua Rombel</option>{availableClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="widget-2-linear" size={13} /> Mata Pelajaran</span><span className={styles.selectWrap}><select value={subject} onChange={(event) => setSubject(event.target.value)}><option value="all">Semua Mapel</option>{availableSubjects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <div className={styles.filterActions}><Button className={styles.applyFilterButton} icon="slider-horizontal-linear" onClick={applyFilters}>Terapkan Filter</Button><Button className={styles.resetButton} variant="ghost" icon="refresh-linear" onClick={resetFilters}>Reset</Button></div>
    </div></Panel>
    {dataLoading ? <LoadingState title="Memuat laporan nilai..." /> : dataError ? <ErrorState title={dataError} action={<Button variant="outline" onClick={() => { void loadReport(); void years.reload(); void semesters.reload(); void classes.reload(); void subjectsResource.reload(); void assignmentsResource.reload(); }}>Coba Lagi</Button>} /> : <>
      <div className={`${s.reportStats} ${styles.reportStatsTwo}`}>
        <StatCard variant="report" label="Total Mata Pelajaran" value={`${appliedAvailableSubjects.length} Mata Pelajaran`} valueFullWidth icon="book-2-linear" tone="primary" hideEmptyDetail />
        <StatCard variant="report" label="Asesmen Tercatat" value={String(distinctAssessmentsCount)} footer="Sesuai filter aktif" footerTone="warning" icon="clipboard-check-linear" tone="warning" />
      </div>
      <Panel className={styles.reportPanel}><div className={styles.panelTitle}><h2>Hasil Penilaian Siswa (Pratinjau Ledger Nilai)</h2></div><div className={styles.tableWrap}>
        {studentLedgerRows.length === 0 ? (
          <EmptyState title="Belum ada hasil penilaian" description="Tidak ada pengumpulan nilai untuk filter yang dipilih." />
        ) : isSubjectLedgerMode ? (
          <table className={`${s.dataTable} ${styles.ledgerTable}`}>
            <thead>
              <tr>
                <th><span className={styles.sortHeading}>Nama Siswa <AdminIcon name="sort-linear" size={12} /></span></th>
                <th><span className={styles.sortHeading}>NISN <AdminIcon name="sort-linear" size={12} /></span></th>
                <th>Kelas</th>
                {assessmentColumns.map((col) => (
                  <th key={col.key} className={styles.numericHeading}>{col.title}</th>
                ))}
                <th className={styles.numericHeading}>Nilai Akhir</th>
              </tr>
            </thead>
            <tbody>
              {currentStudentRows.map((studentRow) => (
                <tr key={studentRow.rowKey}>
                  <td>
                    <div className={styles.studentIdentity}>
                      <AvatarInitials initials={(studentRow.studentName || "—").split(/\s+/).slice(0, 2).map((part) => part[0]).join("")} tone="primary" />
                      <span><strong>{text(studentRow.studentName)}</strong><small>NISN: {text(studentRow.nisn)}</small></span>
                    </div>
                  </td>
                  <td>{text(studentRow.nisn)}</td>
                  <td>{text(studentRow.className)}</td>
                  {assessmentColumns.map((col) => (
                    <td key={col.key} className={styles.numericCell}>{formatNumber(studentRow.scoresByKey[col.key])}</td>
                  ))}
                  <td className={styles.numericCell}><strong>{formatNumber(studentRow.finalScore)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className={`${s.dataTable} ${styles.ledgerTable}`}>
            <thead>
              <tr>
                <th><span className={styles.sortHeading}>Nama Siswa <AdminIcon name="sort-linear" size={12} /></span></th>
                <th><span className={styles.sortHeading}>NISN <AdminIcon name="sort-linear" size={12} /></span></th>
                <th>Kelas</th>
                <th>Mata Pelajaran</th>
                <th className={styles.numericHeading}>Asesmen</th>
                <th className={styles.numericHeading}>Nilai Akhir</th>
                <th>Status KKTP</th>
              </tr>
            </thead>
            <tbody>
              {currentStudentRows.map((studentRow) => (
                <tr key={studentRow.rowKey}>
                  <td>
                    <div className={styles.studentIdentity}>
                      <AvatarInitials initials={(studentRow.studentName || "—").split(/\s+/).slice(0, 2).map((part) => part[0]).join("")} tone="primary" />
                      <span><strong>{text(studentRow.studentName)}</strong><small>NISN: {text(studentRow.nisn)}</small></span>
                    </div>
                  </td>
                  <td>{text(studentRow.nisn)}</td>
                  <td>{text(studentRow.className)}</td>
                  <td>{text(studentRow.subjectName)}</td>
                  <td className={styles.numericCell}>{studentRow.assessmentsCount} Asesmen</td>
                  <td className={styles.numericCell}><strong>{formatNumber(studentRow.finalScore)}</strong></td>
                  <td>
                    <StatusBadge
                      className={styles.statusPill}
                      tone={studentRow.kktpResult === "Tuntas" ? "success" : studentRow.kktpResult === "Belum Tuntas" ? "danger" : "neutral"}
                    >
                      {studentRow.kktpResult}
                    </StatusBadge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>{studentLedgerRows.length > 0 && <Pagination className={styles.pagination} controlsClassName={styles.pageControls} currentPageClassName={styles.currentPage} current={currentPage} total={pageCount} variant="directory" onChange={setPage} label={`Menampilkan ${currentStudentRows.length} dari ${studentLedgerRows.length} ${isSubjectLedgerMode ? "siswa" : "baris nilai"}`} emphasizeLabelNumbers />}</Panel>
      <Panel className={styles.reportPanel}><div className={styles.panelTitle}><h2>Ringkasan Pembelajaran per Mata Pelajaran</h2></div><div className={styles.tableWrap}>
        {subjectRows.length === 0 ? <EmptyState title="Belum ada ringkasan pembelajaran" description="Data ringkasan akan tampil setelah ada pembelajaran atau pengumpulan nilai." /> : <table className={`${s.dataTable} ${styles.subjectTable}`}><colgroup><col /><col /><col /><col /><col /><col /></colgroup>
          <thead><tr><th>Mata Pelajaran / Rombel</th><th>Guru Pengampu</th><th>Modul</th><th>Asesmen Aktif</th><th>Rata-rata Progres</th><th className={styles.numericHeading}>Rata-rata Nilai</th></tr></thead>
          <tbody>{currentSubjectRows.map((row) => <tr key={row.key}>
            <td><span className={styles.subjectIdentity}><strong>{row.subject}</strong><small>{row.className}</small></span></td>
            <td><div className={styles.teacherIdentity}><AvatarInitials initials={row.teacher.split(/\s+/).slice(0, 2).map((part) => part[0]).join("")} tone="primary" /><span><strong>{row.teacher}</strong><small>{row.teacherEmployeeNo ? `NIP: ${row.teacherEmployeeNo}` : "—"}</small></span></div></td>
            <td className={styles.moduleCell}>{typeof row.modulesCount === "number" ? `${row.modulesCount} Modul` : "—"}</td>
            <td><StatusBadge className={styles.assessmentPill} tone={typeof row.activeAssessmentsCount === "number" && row.activeAssessmentsCount > 0 ? "info" : "neutral"}>{typeof row.activeAssessmentsCount === "number" ? `${row.activeAssessmentsCount} Aktif` : "—"}</StatusBadge></td>
            <td><div className={styles.progressCell}>{typeof row.averageProgressPercent === "number" ? <><ProgressBar value={Math.max(0, Math.min(100, row.averageProgressPercent))} tone={row.averageProgressPercent < 50 ? "warning" : "primary"} /><span>{row.averageProgressPercent.toFixed(1)}%</span></> : <span>—</span>}</div></td>
            <td className={styles.numericCell}>{row.average === null ? "—" : row.average < 75 ? <ScoreChip>{row.average.toFixed(1)}</ScoreChip> : <strong>{row.average.toFixed(1)}</strong>}</td>
          </tr>)}</tbody>
        </table>}
      </div><Pagination className={styles.pagination} controlsClassName={styles.pageControls} currentPageClassName={styles.currentPage} current={currentSummaryPage} total={summaryPageCount} variant="directory" onChange={setSummaryPage} label={`Menampilkan ${currentSubjectRows.length} dari ${subjectRows.length} ringkasan`} emphasizeLabelNumbers /></Panel>
    </>}
  </>;
}
