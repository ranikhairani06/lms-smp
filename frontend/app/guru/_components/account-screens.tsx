"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { type AuthUser, initials } from "@/lib/auth-types";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { Action, Badge, Button, Card, Dialog, Empty, Heading, Notice, Period, Stats, Table } from "./ui";
import { exportCsv, exportXlsx, mean, subjectUrl } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourses, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { courseAllIds, courseClassNames, displayDate, downloadTeacherSchedulesExport, fieldErrorMessage, formatSemesterName, submissionClassName, unwrapData, type TeacherActivitiesResponse, type TeacherActivityItem, type TeacherCourse, type TeacherGradeReport, type TeacherNotification, type TeacherSchedule, type TeacherSection, type TeacherSubmission } from "./teacher-api";

type ExportComponentOption = {
  key: string;
  label: string;
  assessmentIds: number[];
  isFinal?: boolean;
};

export function ResultsExport() {
  const courses = useTeacherCourses();
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const [subjectId, setSubjectId] = useState("");
  const [groups, setGroups] = useState<string[] | null>(null);
  const [selectedComponentKeys, setSelectedComponentKeys] = useState<string[] | null>(null);
  const [courseDetailsMap, setCourseDetailsMap] = useState<Record<number, TeacherCourse>>({});
  const [downloaded, setDownloaded] = useState("");
  const [exportingExcel, setExportingExcel] = useState(false);
  const [exportError, setExportError] = useState("");
  useAutoDismiss(downloaded, () => setDownloaded(""));
  const availableSubjects = (courses.data || []).map(course => ({
    id: String(course.id),
    courseId: course.id,
    course,
    name: course.name,
    code: course.teaching_assignment?.subject?.code || "—",
  }));
  const subject = availableSubjects.find(item => item.id === subjectId) || availableSubjects[0];
  const selectedCourseIds = subject ? courseAllIds(subject.course) : [];
  const selectedCourseIdSet = new Set(selectedCourseIds);
  const selectedCourseIdsKey = [...selectedCourseIds].sort((a, b) => a - b).join(",");

  useEffect(() => {
    const ids = selectedCourseIdsKey ? selectedCourseIdsKey.split(",").map(Number).filter(Boolean) : [];
    if (!ids.length) return;
    let active = true;
    void Promise.all(
      ids.map(async id => unwrapData<TeacherCourse>(await apiRequest<unknown>(`teacher/courses/${id}`))),
    ).then(results => {
      if (!active) return;
      setCourseDetailsMap(prev => {
        const next = { ...prev };
        results.forEach(item => {
          if (item?.id) next[item.id] = item;
        });
        return next;
      });
    }).catch(() => undefined);
    return () => { active = false; };
  }, [selectedCourseIdsKey]);

  const reportRows = (gradeReport.data?.submissions || []).filter(item => !selectedCourseIdSet.size || (item.course_id !== null && selectedCourseIdSet.has(item.course_id)));
  const normalizeGroup = (name?: string | null) => name?.replace(/^Kelas\s+/i, "").trim() || "";
  const availableGroups = [...new Set([
    ...courseClassNames(subject?.course),
    ...reportRows.map(item => normalizeGroup(item.class_room_name)),
    ...(gradeReport.data?.recap_by_class || []).map(recap => normalizeGroup(recap.class_room_name)),
  ].filter(group => Boolean(group) && group !== "Tanpa Rombel"))];
  const selectedGroups = groups ?? availableGroups;

  const availableComponents: ExportComponentOption[] = (() => {
    const grouped = new Map<string, ExportComponentOption>();
    const seenAssessmentIds = new Set<number>();
    const addAssessment = (id: number, title: string, assessmentType?: string | null) => {
      if (seenAssessmentIds.has(id)) return;
      seenAssessmentIds.add(id);
      const cleanTitle = title.trim() || `Asesmen #${id}`;
      const groupKey = `${cleanTitle.toLowerCase()}::${assessmentType || ""}`;
      const existing = grouped.get(groupKey);
      if (existing) {
        existing.assessmentIds.push(id);
      } else {
        grouped.set(groupKey, {
          key: `comp:${grouped.size + 1}:${id}`,
          label: cleanTitle,
          assessmentIds: [id],
        });
      }
    };

    selectedCourseIds.forEach(id => {
      const detail = courseDetailsMap[id] ?? (subject?.course.id === id ? subject.course : undefined);
      ((detail?.sections || []) as TeacherSection[]).forEach(section => {
        (section.assessments || []).forEach(assessment => {
          addAssessment(assessment.id, assessment.title, assessment.assessment_type);
        });
      });
    });

    reportRows.forEach(row => {
      if (typeof row.assessment_id === "number" && row.assessment_title) {
        addAssessment(row.assessment_id, row.assessment_title, row.assessment_type);
      }
    });

    const list = [...grouped.values()];
    if (list.length > 0) {
      list.push({ key: "akhir", label: "Nilai Akhir", assessmentIds: [], isFinal: true });
    }
    return list;
  })();

  const selectedComponents = selectedComponentKeys === null
    ? availableComponents
    : availableComponents.filter(component => selectedComponentKeys.includes(component.key));
  const selectedAssessmentComponents = selectedComponents.filter(component => !component.isFinal);

  const studentRows = new Map<string, { id: string; name: string; group: string; classRoomId: number | null; scores: TeacherGradeReport["submissions"] }>();
  reportRows
    .filter(item => {
      const rowGroup = normalizeGroup(item.class_room_name);
      if (availableGroups.length === 0 && groups === null) return true;
      return selectedGroups.includes(rowGroup);
    })
    .forEach(item => {
      const group = normalizeGroup(item.class_room_name) || "—";
      const key = `${item.student_id}:${group}`;
      const row = studentRows.get(key) || { id: item.nisn || "—", name: item.student_name || "—", group, classRoomId: item.class_room_id, scores: [] };
      row.scores.push(item);
      studentRows.set(key, row);
    });

  const rows = [...studentRows.values()];
  const assessmentScoreFor = (row: typeof rows[number], component: ExportComponentOption): number | null => {
    const match = row.scores.find(item => !item.is_draft_grade && item.assessment_id !== null && component.assessmentIds.includes(item.assessment_id) && typeof item.score === "number");
    return match ? (match.score as number) : null;
  };
  const cellValue = (row: typeof rows[number], component: ExportComponentOption): string => {
    if (component.isFinal) {
      const targetComponents = selectedAssessmentComponents.length > 0
        ? selectedAssessmentComponents
        : availableComponents.filter(item => !item.isFinal);
      const numericScores = targetComponents
        .map(item => assessmentScoreFor(row, item))
        .filter((score): score is number => score !== null);
      return numericScores.length ? mean(numericScores).toFixed(1) : "—";
    }
    const score = assessmentScoreFor(row, component);
    if (score === null) return "—";
    return Number.isInteger(score) ? String(score) : score.toFixed(1);
  };

  const courseError = courses.error || gradeReport.error;
  const exportHeaders = ["No", "NISN", "Nama Siswa", "Kelas", ...selectedComponents.map(component => component.label)];
  const exportRows = rows.map((row, index) => [
    index + 1,
    row.id,
    row.name,
    row.group,
    ...selectedComponents.map(component => cellValue(row, component)),
  ]);
  const exportFileBase = `rekap_nilai_${(subject?.name || subject?.id || "hasil").toLowerCase().replace(/[^a-z0-9]+/g, "_")}_${selectedGroups.join("-") || "semua"}`;

  function handleExportExcel() {
    setExportingExcel(true);
    setExportError("");
    setDownloaded("");
    try {
      exportXlsx(exportFileBase, [exportHeaders, ...exportRows], "Hasil Pembelajaran");
      setDownloaded("Berkas Excel (.xlsx) berhasil diunduh sesuai pratinjau.");
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "Rekap nilai Excel belum dapat diunduh.");
    } finally {
      setExportingExcel(false);
    }
  }

  return <>
    <Heading hero title="Ekspor Hasil Pembelajaran" description="Unduh rekap nilai dalam format Excel (.xlsx) atau CSV sesuai pratinjau." action={<Period academicYear={courses.academicYear} semester={courses.semester} />} />
    <div className="tg-export-columns">
      <Card title="Konfigurasi Ekspor">
        <div className="tg-stack">
          <label className="tg-field">
            <span className="tg-label">Mata Pelajaran</span>
            <select value={subject?.id || ""} onChange={event => { setSubjectId(event.target.value); setGroups(null); setSelectedComponentKeys(null); setDownloaded(""); setExportError(""); }}>
              {availableSubjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <fieldset className="tg-stack">
            <div className="tg-between">
              <legend className="tg-label">Rombongan Belajar / Kelas</legend>
              {availableGroups.length > 1 && (
                <Button type="button" tone="ghost" onClick={() => { setGroups(selectedGroups.length === availableGroups.length ? [] : availableGroups); setDownloaded(""); setExportError(""); }}>
                  {selectedGroups.length === availableGroups.length ? "Hapus Semua" : "Pilih Semua"}
                </Button>
              )}
            </div>
            {availableGroups.length > 0 ? availableGroups.map(group => (
              <label className="tg-check-row" key={group}>
                <input
                  type="checkbox"
                  checked={selectedGroups.includes(group)}
                  onChange={event => {
                    setGroups(event.target.checked ? [...new Set([...selectedGroups, group])] : selectedGroups.filter(value => value !== group));
                    setDownloaded("");
                    setExportError("");
                  }}
                />
                <span>Kelas {group}</span>
              </label>
            )) : <p className="tg-small">Belum ada rombongan belajar terdaftar.</p>}
          </fieldset>
          <fieldset className="tg-stack">
            <div className="tg-between">
              <legend className="tg-label">Komponen Nilai (Tugas &amp; Asesmen)</legend>
              {availableComponents.length > 1 && (
                <Button type="button" tone="ghost" onClick={() => { setSelectedComponentKeys(selectedComponents.length === availableComponents.length ? [] : availableComponents.map(item => item.key)); setDownloaded(""); }}>
                  {selectedComponents.length === availableComponents.length ? "Hapus Semua" : "Pilih Semua"}
                </Button>
              )}
            </div>
            {availableComponents.length > 0 ? availableComponents.map(component => (
              <label className="tg-inline" key={component.key}>
                <input
                  type="checkbox"
                  checked={selectedComponents.some(item => item.key === component.key)}
                  onChange={event => {
                    const currentKeys = selectedComponents.map(item => item.key);
                    setSelectedComponentKeys(event.target.checked ? [...new Set([...currentKeys, component.key])] : currentKeys.filter(key => key !== component.key));
                    setDownloaded("");
                  }}
                />
                <span>{component.label}</span>
              </label>
            )) : <p className="tg-small">Belum ada tugas atau asesmen pada mata pelajaran ini.</p>}
          </fieldset>
          <Notice tone="warning">Format berkas: Excel (.xlsx) atau CSV sesuai pratinjau</Notice>
          <p className="tg-small">{rows.length} siswa · {selectedComponents.length} komponen nilai</p>
          <Button disabled={exportingExcel || !rows.length || !selectedComponents.length} onClick={handleExportExcel}>
            <Solar name="download-minimalistic" />
            {exportingExcel ? "Mengunduh Excel..." : "Unduh Excel (.xlsx)"}
          </Button>
          <Button tone="outline" disabled={!rows.length || !selectedComponents.length} onClick={() => { exportCsv(exportFileBase, [exportHeaders, ...exportRows]); setDownloaded("Berkas rekap nilai CSV berhasil dibuat sesuai pratinjau."); }}>
            <Solar name="download-minimalistic" />
            Unduh CSV
          </Button>
          {exportError && <div role="alert"><Notice tone="error">{exportError}</Notice></div>}
          {downloaded && <div role="status"><Notice tone="success">{downloaded}</Notice></div>}
        </div>
      </Card>
      <Card title="Pratinjau" action={<span className="tg-small">{rows.length} siswa</span>}>
        <Table headers={exportHeaders}>
          {rows.map((row, index) => (
            <tr key={`${row.id}-${row.group}`}>
              <td>{index + 1}</td>
              <td>{row.id}</td>
              <td><strong>{row.name}</strong></td>
              <td>{row.group}</td>
              {selectedComponents.map(component => (
                <td key={component.key} className={component.isFinal ? "tg-score" : undefined}>{cellValue(row, component)}</td>
              ))}
            </tr>
          ))}
        </Table>
        {!rows.length && <Empty text={courseError || (courses.loading || gradeReport.loading ? "Memuat hasil belajar..." : "Pilih rombongan belajar untuk menampilkan nilai.")} isError={Boolean(courseError)} reset={courseError ? () => { void courses.reload(); void gradeReport.reload(); } : undefined} />}
        <div className="tg-divider"><Notice>Data pratinjau bersumber dari laporan nilai sistem ({gradeReport.data?.summary.total_submissions ?? 0} pengumpulan tercatat).</Notice></div>
      </Card>
    </div>
  </>;
}export function Notifications() {
  const router = useRouter();
  const [items, setItems] = useState<TeacherNotification[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | "all" | null>(null);

  const loadNotifications = async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<unknown>("notifications");
      const list = unwrapData<TeacherNotification[]>(response);
      setItems(Array.isArray(list) ? list : []);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        router.replace("/login?role=teacher&reason=session-expired");
      }
      setError(cause instanceof ApiError ? cause.message : "Notifikasi belum dapat dimuat. Silakan coba lagi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void Promise.resolve().then(() => loadNotifications());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const isRead = (item: TeacherNotification) => Boolean(item.read_at || item.is_read);
  const unreadCount = items.filter(item => !isRead(item)).length;

  const markRead = async (id: number) => {
    setBusyId(id);
    try {
      await apiRequest(`notifications/${id}/read`, { method: "PATCH" });
      setItems(current => current.map(item => item.id === id ? { ...item, read_at: new Date().toISOString(), is_read: true } : item));
      window.dispatchEvent(new Event("teacher-notifications-updated"));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Status baca belum dapat diperbarui. Silakan coba lagi.");
    } finally {
      setBusyId(null);
    }
  };

  const markAllRead = async () => {
    setBusyId("all");
    try {
      await apiRequest("notifications/read-all", { method: "POST" });
      const nowIso = new Date().toISOString();
      setItems(current => current.map(item => ({ ...item, read_at: item.read_at || nowIso, is_read: true })));
      window.dispatchEvent(new Event("teacher-notifications-updated"));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Semua notifikasi belum dapat ditandai sudah dibaca.");
    } finally {
      setBusyId(null);
    }
  };

  const removeNotification = async (id: number) => {
    setBusyId(id);
    try {
      await apiRequest(`notifications/${id}`, { method: "DELETE" });
      setItems(current => current.filter(item => item.id !== id));
      window.dispatchEvent(new Event("teacher-notifications-updated"));
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : "Notifikasi belum dapat dihapus. Silakan coba lagi.");
    } finally {
      setBusyId(null);
    }
  };

  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  const normalizedItems = items.map(item => {
    const date = item.created_at ? new Date(item.created_at) : undefined;
    const dateKey = date && !Number.isNaN(date.getTime()) ? date.toDateString() : "—";
    const day = dateKey === now.toDateString() ? "Hari Ini" : dateKey === yesterday.toDateString() ? "Kemarin" : date ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(date) : "—";
    return {
      ...item,
      read: isRead(item),
      description: item.message || item.body || "",
      time: displayDate(item.created_at),
      day,
      href: item.href || (typeof item.data?.href === "string" ? item.data.href : undefined),
    };
  });
  const days = [...new Set(normalizedItems.map(item => item.day))];

  return <>
    <Heading
      hero
      title="Pusat Notifikasi Guru"
      description="Pantau pengumpulan tugas, status asesmen, dan pembaruan kelas."
      action={<Button tone="outline" disabled={!items.length || unreadCount === 0 || busyId === "all"} onClick={() => void markAllRead()}>{busyId === "all" ? "Memproses..." : "Tandai Semua Sudah Dibaca"}</Button>}
    />
    <Stats items={[
      { label: "Total Notifikasi", value: `${items.length} Notifikasi`, note: "Dari server LMS", icon: "document-add" },
      { label: "Belum Dibaca", value: unreadCount, note: "Notifikasi pembelajaran", warning: true },
    ]} />
    {error && <Notice tone="error">{error}</Notice>}
    <Card>
      {days.map((day, dayIndex) => {
        const dayItems = normalizedItems.filter(item => item.day === day);
        return <div key={day} className={dayIndex ? "tg-divider" : ""}>
          <div className="tg-between"><h2>{day}</h2><Badge>{dayItems.length} Notifikasi</Badge></div>
          <div className="tg-stack tg-divider">
            {dayItems.map(item => (
              <div className={`tg-subcard ${item.read ? "" : "tg-soft"}`} key={item.id}>
                <div className="tg-between" style={{ gap: "var(--space-sm)", flexWrap: "wrap" }}>
                  <div className="tg-row">
                    <span className="tg-icon-tile"><Solar name={item.read ? "check-circle" : "bell"} /></span>
                    <div>
                      <div className="tg-inline"><h3>{item.title}</h3><Badge tone={item.read ? "muted" : "warning"}>{item.read ? "Dibaca" : "Baru"}</Badge></div>
                      {item.description && <p className="tg-small">{item.description}</p>}
                      <small>{item.time}</small>
                    </div>
                  </div>
                  <div className="tg-inline">
                    {!item.read && <Button tone="outline" disabled={busyId === item.id} onClick={() => void markRead(item.id)}>Tandai Dibaca</Button>}
                    {item.href && <Link className="tg-button tg-button-outline" href={item.href} onClick={() => { if (!item.read) void markRead(item.id); }}>Buka</Link>}
                    <Button tone="ghost" disabled={busyId === item.id} onClick={() => void removeNotification(item.id)}>Hapus</Button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>;
      })}
      {!normalizedItems.length && <Empty text={error || (loading ? "Memuat notifikasi..." : "Belum ada notifikasi.")} isError={Boolean(error)} reset={error ? () => void loadNotifications() : undefined} />}
    </Card>
  </>;
}
const SCHEDULE_DAYS: Array<{ value: number; label: string }> = [
  { value: 1, label: "Senin" },
  { value: 2, label: "Selasa" },
  { value: 3, label: "Rabu" },
  { value: 4, label: "Kamis" },
  { value: 5, label: "Jumat" },
  { value: 6, label: "Sabtu" },
];

export function TeacherProfile({ user }: { user: AuthUser }) {
  const router = useRouter(); const [profile, setProfile] = useState(user); const [profileError, setProfileError] = useState("");
  const courses = useTeacherCourses(); const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const schedulesRes = useTeacherResource<TeacherSchedule[]>("schedules");
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [editingSchedule, setEditingSchedule] = useState<TeacherSchedule | null>(null);
  const [scheduleCourseKey, setScheduleCourseKey] = useState("");
  const [scheduleDay, setScheduleDay] = useState("1");
  const [scheduleStart, setScheduleStart] = useState("07:30");
  const [scheduleEnd, setScheduleEnd] = useState("09:00");
  const [scheduleRoom, setScheduleRoom] = useState("");
  const [scheduleNotes, setScheduleNotes] = useState("");
  const [scheduleFormError, setScheduleFormError] = useState("");
  const [scheduleNotice, setScheduleNotice] = useState("");
  const [exportingSchedule, setExportingSchedule] = useState(false);
  useAutoDismiss(scheduleNotice, () => setScheduleNotice(""));
  const createSchedule = useTeacherMutation("POST", "schedules", async () => {
    setScheduleOpen(false);
    setEditingSchedule(null);
    setScheduleNotice("Jadwal mengajar berhasil ditambahkan.");
    await schedulesRes.reload();
  });
  const updateSchedule = useTeacherMutation("PUT", "schedules/0", async () => {
    setScheduleOpen(false);
    setEditingSchedule(null);
    setScheduleNotice("Jadwal mengajar berhasil diperbarui.");
    await schedulesRes.reload();
  });
  const deleteSchedule = useTeacherMutation("DELETE", "schedules/0", async () => {
    setScheduleNotice("Jadwal mengajar berhasil dihapus.");
    await schedulesRes.reload();
  });
  useEffect(() => {
    let active = true;
    void apiRequest<{ user: AuthUser }>("me").then(result => { if (active && result?.user) { setProfile(result.user); setProfileError(""); } }).catch(async cause => {
      if (!active) return;
      if (cause instanceof ApiError && cause.status === 401) {
        await apiRequest("auth/logout", { method: "POST" }).catch(() => undefined);
        router.replace("/login?role=teacher&reason=session-expired");
        return;
      }
      setProfileError(cause instanceof ApiError ? cause.message : "Data profil belum dapat dimuat. Silakan coba lagi.");
    });
    return () => { active = false; };
  }, [router]);
  const fields = [["Nama Lengkap & Gelar", profile.name], ["NIP", profile.teacher?.employee_no || profile.username], ["Email Sekolah", profile.email || "—"], ["Nomor Telepon / WhatsApp", profile.teacher?.phone || "—"]];
  const assignmentRows = (courses.data || []).map(course => {
    const courseIdSet = new Set(courseAllIds(course));
    const groups = [...new Set([
      ...courseClassNames(course),
      ...(submissions.data || []).filter(item => {
        const cid = item.course?.id || item.assessment?.section?.course?.id || item.assessment?.course?.id;
        return typeof cid === "number" && courseIdSet.has(cid);
      }).map(submissionClassName).filter(Boolean),
    ])];
    return { id: course.id, subjectId: String(course.id), name: course.name, code: course.teaching_assignment?.subject?.code || "—", groups, students: course.students_count, sessions: null as number | null };
  });
  const scheduleCourseOptions = (courses.data || []).flatMap(course => {
    if (Array.isArray(course.course_classes) && course.course_classes.length > 0) {
      return course.course_classes.map(item => ({
        key: `${item.course_id}:${item.class_room_id ?? ""}`,
        courseId: item.course_id,
        classRoomId: item.class_room_id ?? null,
        label: `${course.name}${item.class_room_name ? ` — Kelas ${item.class_room_name}` : ""}`,
      }));
    }
    return [{
      key: `${course.id}:${course.class_room_id ?? course.class_room?.id ?? ""}`,
      courseId: course.id,
      classRoomId: course.class_room_id ?? course.class_room?.id ?? null,
      label: `${course.name}${course.class_room?.name ? ` — Kelas ${course.class_room.name}` : ""}`,
    }];
  });
  const openCreateSchedule = () => {
    setEditingSchedule(null);
    setScheduleCourseKey(scheduleCourseOptions[0]?.key || "");
    setScheduleDay("1");
    setScheduleStart("07:30");
    setScheduleEnd("09:00");
    setScheduleRoom("");
    setScheduleNotes("");
    setScheduleFormError("");
    setScheduleOpen(true);
  };
  const openEditSchedule = (item: TeacherSchedule) => {
    setEditingSchedule(item);
    const matchedOption = scheduleCourseOptions.find(opt => opt.courseId === item.course_id && (!item.class_room_id || opt.classRoomId === item.class_room_id))
      || scheduleCourseOptions.find(opt => opt.courseId === item.course_id)
      || scheduleCourseOptions[0];
    setScheduleCourseKey(matchedOption?.key || "");
    setScheduleDay(String(item.day_of_week || 1));
    setScheduleStart((item.start_time || "07:30").slice(0, 5));
    setScheduleEnd((item.end_time || "09:00").slice(0, 5));
    setScheduleRoom(item.room_name || "");
    setScheduleNotes(item.notes || "");
    setScheduleFormError("");
    setScheduleOpen(true);
  };
  async function handleExportSchedules() {
    setExportingSchedule(true);
    setScheduleFormError("");
    try {
      await downloadTeacherSchedulesExport();
      setScheduleNotice("Jadwal mengajar Excel berhasil diunduh.");
    } catch (cause) {
      setScheduleFormError(cause instanceof Error ? cause.message : "Jadwal mengajar belum dapat diunduh.");
    } finally {
      setExportingSchedule(false);
    }
  }
  const academicYearName = courses.academicYear?.name || (courses.data || [])[0]?.academic_year?.name || "—";
  const loadError = profileError || courses.error || submissions.error || schedulesRes.error;
  const schedules = schedulesRes.data || [];
  return <><Heading title="Profil Guru & Pengaturan Akun" description="Informasi data pendidik, penugasan mengajar, dan keamanan akun." />{loadError && <Notice tone="error">{loadError}</Notice>}<Card><div className="tg-between"><div className="tg-row"><span className="tg-avatar tg-profile-avatar">{initials(profile.name)}</span><div><h2>{profile.name}</h2><div className="tg-inline"><Badge>NIP: {profile.teacher?.employee_no || profile.username}</Badge></div></div></div><Action href="/guru/aktivitas" secondary><Solar name="history" />Riwayat Aktivitas</Action></div></Card><Card title="Informasi Data Pribadi" description="Identitas akun pendidik yang terdaftar di sekolah" action={<Badge>Hanya Lihat</Badge>}><div className="tg-form-grid">{fields.map(([label, value]) => <div className="tg-field" key={label}><span className="tg-small">{label}</span><div className="tg-readonly">{value}</div></div>)}</div><div className="tg-divider"><Notice>Hubungi operator sekolah jika terdapat kesalahan pada identitas akun Anda.</Notice></div></Card><Card title="Penugasan & Beban Mengajar" description={`Alokasi mata pelajaran dan rombongan belajar ${formatSemesterName(courses.semester)} TA ${academicYearName}`} action={<Period academicYear={courses.academicYear} semester={courses.semester} />}><Table headers={["Mata Pelajaran", "Kode Mapel", "Rombongan Belajar", "Jumlah Siswa"]}>{assignmentRows.map(item => <tr key={item.id}><td><Link href={subjectUrl(item.subjectId)}><strong>{item.name}</strong></Link></td><td><Badge>{item.code}</Badge></td><td>{item.groups.join(", ") || "—"}</td><td>{item.students ?? "—"} Siswa</td></tr>)}</Table><div className="tg-divider"><Notice tone="success"><h3>Total Beban Mengajar</h3>{assignmentRows.length} Mata Pelajaran</Notice></div></Card>
  <Card title="Jadwal Mengajar" description="Kelola jadwal tatap muka per mata pelajaran dan rombongan belajar" action={<div className="tg-inline"><Button type="button" tone="outline" disabled={exportingSchedule} onClick={() => void handleExportSchedules()}><Solar name="download-minimalistic" />{exportingSchedule ? "Mengunduh..." : "Unduh Jadwal Excel"}</Button><Button type="button" disabled={!scheduleCourseOptions.length} onClick={openCreateSchedule}>+ Tambah Jadwal</Button></div>}>
    {(scheduleNotice || scheduleFormError || createSchedule.error || updateSchedule.error || deleteSchedule.error) && (
      <Notice tone={scheduleFormError || createSchedule.error || updateSchedule.error || deleteSchedule.error ? "error" : "success"}>
        {scheduleFormError || fieldErrorMessage(createSchedule.fieldErrors) || createSchedule.error || fieldErrorMessage(updateSchedule.fieldErrors) || updateSchedule.error || deleteSchedule.error || scheduleNotice}
      </Notice>
    )}
    <Table headers={["Hari", "Jam", "Mata Pelajaran", "Rombel", "Ruangan", "Aksi"]} label="Jadwal mengajar guru">
      {schedules.map(item => (
        <tr key={item.id}>
          <td><Badge>{item.day_name || SCHEDULE_DAYS.find(d => d.value === item.day_of_week)?.label || `Hari ${item.day_of_week}`}</Badge></td>
          <td><strong>{item.start_time?.slice(0, 5)} – {item.end_time?.slice(0, 5)}</strong></td>
          <td><strong>{item.subject_name || item.course_name || "—"}</strong>{item.notes && <small style={{ display: "block" }}>{item.notes}</small>}</td>
          <td>{item.class_room_name || "—"}</td>
          <td>{item.room_name || "—"}</td>
          <td><div className="tg-inline"><Button type="button" tone="ghost" onClick={() => openEditSchedule(item)}>Edit</Button><Button type="button" tone="ghost" disabled={deleteSchedule.loading} onClick={() => void deleteSchedule.run(undefined, `schedules/${item.id}`)}>Hapus</Button></div></td>
        </tr>
      ))}
    </Table>
    {!schedules.length && <Empty text={schedulesRes.loading ? "Memuat jadwal mengajar..." : "Belum ada jadwal mengajar tercatat."} />}
  </Card>
  <Card title="Keamanan Akun" description="Pengelolaan kredensial akun guru"><Notice><h3>Jaga Kerahasiaan Kata Sandi</h3>Gunakan kata sandi yang kuat. Hubungi operator sekolah jika membutuhkan pemulihan akun.</Notice><div className="tg-divider"><Action href="/password-update" secondary>Ubah Kata Sandi</Action></div></Card>
  {scheduleOpen && (
    <Dialog title={editingSchedule ? "Edit Jadwal Mengajar" : "Tambah Jadwal Mengajar"} onClose={() => { setScheduleOpen(false); setEditingSchedule(null); }}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        setScheduleFormError("");
        const selectedOption = scheduleCourseOptions.find(opt => opt.key === scheduleCourseKey);
        if (!selectedOption) { setScheduleFormError("Pilih mata pelajaran dan rombel terlebih dahulu."); return; }
        const start = scheduleStart.slice(0, 5);
        const end = scheduleEnd.slice(0, 5);
        if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) { setScheduleFormError("Format jam harus HH:MM."); return; }
        if (end <= start) { setScheduleFormError("Jam selesai harus setelah jam mulai."); return; }
        const payload = {
          course_id: selectedOption.courseId,
          ...(selectedOption.classRoomId ? { class_room_id: selectedOption.classRoomId } : {}),
          day_of_week: Number(scheduleDay),
          start_time: start,
          end_time: end,
          room_name: scheduleRoom.trim() || null,
          notes: scheduleNotes.trim() || null,
        };
        if (editingSchedule) {
          void updateSchedule.run(payload, `schedules/${editingSchedule.id}`);
        } else {
          void createSchedule.run(payload, "schedules");
        }
      }}>
        <label className="tg-field"><span>Mata Pelajaran &amp; Rombel *</span><select required value={scheduleCourseKey} onChange={event => setScheduleCourseKey(event.target.value)}>{scheduleCourseOptions.map(opt => <option key={opt.key} value={opt.key}>{opt.label}</option>)}</select></label>
        <div className="tg-form-grid">
          <label className="tg-field"><span>Hari *</span><select value={scheduleDay} onChange={event => setScheduleDay(event.target.value)}>{SCHEDULE_DAYS.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</select></label>
          <label className="tg-field"><span>Ruangan (Opsional)</span><input value={scheduleRoom} onChange={event => setScheduleRoom(event.target.value)} placeholder="Contoh: R. 7A / Lab TIK" /></label>
        </div>
        <div className="tg-form-grid">
          <label className="tg-field"><span>Jam Mulai *</span><input required type="time" value={scheduleStart} onChange={event => setScheduleStart(event.target.value)} /></label>
          <label className="tg-field"><span>Jam Selesai *</span><input required type="time" value={scheduleEnd} onChange={event => setScheduleEnd(event.target.value)} /></label>
        </div>
        <label className="tg-field"><span>Catatan (Opsional)</span><input value={scheduleNotes} onChange={event => setScheduleNotes(event.target.value)} placeholder="Contoh: Praktikum laboratorium" /></label>
        {(scheduleFormError || createSchedule.error || updateSchedule.error || Object.keys(createSchedule.fieldErrors).length > 0 || Object.keys(updateSchedule.fieldErrors).length > 0) && (
          <Notice tone="error">{scheduleFormError || fieldErrorMessage(createSchedule.fieldErrors) || createSchedule.error || fieldErrorMessage(updateSchedule.fieldErrors) || updateSchedule.error}</Notice>
        )}
        <div className="tg-actions">
          <Button type="button" tone="outline" onClick={() => { setScheduleOpen(false); setEditingSchedule(null); }}>Batal</Button>
          <Button type="submit" disabled={createSchedule.loading || updateSchedule.loading}>{createSchedule.loading || updateSchedule.loading ? "Menyimpan..." : "Simpan Jadwal"}</Button>
        </div>
      </form>
    </Dialog>
  )}
  </>;
}

const ACTIVITY_MODULES: Array<{ value: string; label: string }> = [
  { value: "", label: "Semua Modul" },
  { value: "learning", label: "Pembelajaran" },
  { value: "assessment", label: "Asesmen & Nilai" },
  { value: "exam", label: "Ujian" },
  { value: "report", label: "Laporan & Ekspor" },
  { value: "auth", label: "Autentikasi" },
];

export function TeacherActivities() {
  const router = useRouter();
  const [items, setItems] = useState<TeacherActivityItem[]>([]);
  const [meta, setMeta] = useState<{ current_page: number; last_page: number; per_page: number; total: number } | null>(null);
  const [moduleFilter, setModuleFilter] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    const query = new URLSearchParams();
    query.set("per_page", "25");
    query.set("page", String(page));
    if (moduleFilter) query.set("module", moduleFilter);
    if (dateFrom) query.set("date_from", dateFrom);
    if (dateTo) query.set("date_to", dateTo);
    void Promise.resolve().then(async () => {
      setLoading(true);
      setError("");
      try {
        const res = await apiRequest<TeacherActivitiesResponse>(`teacher/activities?${query.toString()}`);
        if (!active) return;
        setItems(Array.isArray(res?.data) ? res.data : []);
        setMeta(res?.meta ?? null);
      } catch (cause) {
        if (!active) return;
        if (cause instanceof ApiError && cause.status === 401) {
          router.replace("/login?role=teacher&reason=session-expired");
          return;
        }
        setError(cause instanceof ApiError ? cause.message : "Riwayat aktivitas belum dapat dimuat.");
      } finally {
        if (active) setLoading(false);
      }
    });
    return () => { active = false; };
  }, [dateFrom, dateTo, moduleFilter, page, router]);

  return <>
    <Heading hero title="Riwayat Aktivitas Guru" description="Catatan log aktivitas pengajaran, asesmen, penilaian, dan ekspor data." action={<Action href="/guru/profil" secondary>← Kembali ke Profil</Action>} />
    <Card>
      <div className="tg-toolbar">
        <select aria-label="Filter modul aktivitas" value={moduleFilter} onChange={event => { setModuleFilter(event.target.value); setPage(1); }}>
          {ACTIVITY_MODULES.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <label className="tg-inline tg-small"><span>Dari:</span><input aria-label="Tanggal mulai" type="date" value={dateFrom} onChange={event => { setDateFrom(event.target.value); setPage(1); }} /></label>
        <label className="tg-inline tg-small"><span>Sampai:</span><input aria-label="Tanggal selesai" type="date" value={dateTo} onChange={event => { setDateTo(event.target.value); setPage(1); }} /></label>
        {(moduleFilter || dateFrom || dateTo) && <Button type="button" tone="ghost" onClick={() => { setModuleFilter(""); setDateFrom(""); setDateTo(""); setPage(1); }}>Reset Filter</Button>}
      </div>
    </Card>
    <Card title="Log Aktivitas" action={<span className="tg-small">{meta?.total ?? items.length} aktivitas</span>}>
      <Table headers={["Waktu", "Modul", "Aktivitas", "Status"]} label="Riwayat aktivitas guru">
        {items.map(item => (
          <tr key={item.id}>
            <td><small>{displayDate(item.occurred_at)}</small></td>
            <td><Badge>{item.module_label || item.module}</Badge></td>
            <td><strong>{item.description || item.event}</strong>{item.entity_type && <small style={{ display: "block" }}>{item.entity_type}{item.entity_id ? ` #${item.entity_id}` : ""}</small>}</td>
            <td><Badge tone={item.status === "success" ? "success" : "warning"}>{item.status_label || item.status || "—"}</Badge></td>
          </tr>
        ))}
      </Table>
      {!items.length && <Empty text={error || (loading ? "Memuat riwayat aktivitas..." : "Belum ada aktivitas tercatat.")} isError={Boolean(error)} />}
      <div className="tg-table-foot">
        <span>Halaman <strong>{meta?.current_page ?? page}</strong> dari <strong>{meta?.last_page ?? 1}</strong></span>
        <div className="tg-pages" aria-label="Pagination aktivitas">
          <button type="button" disabled={page <= 1 || loading} onClick={() => setPage(p => Math.max(1, p - 1))}>←</button>
          <span aria-current="page">{meta?.current_page ?? page}</span>
          <button type="button" disabled={page >= (meta?.last_page ?? 1) || loading} onClick={() => setPage(p => p + 1)}>→</button>
        </div>
      </div>
    </Card>
  </>;
}
