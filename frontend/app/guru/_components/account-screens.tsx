"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { type AuthUser, initials } from "@/lib/auth-types";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { Action, Badge, Button, Card, Empty, Heading, Notice, Period, Stats, Table } from "./ui";
import { exportCsv, mean, subjectUrl } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourses, useTeacherResource } from "./useTeacherApi";
import { courseAllIds, courseClassNames, displayDate, downloadTeacherGradesExport, formatSemesterName, submissionClassName, unwrapData, type TeacherGradeReport, type TeacherNotification, type TeacherSubmission } from "./teacher-api";

export function ResultsExport() {
  const courses = useTeacherCourses(); const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const [subjectId, setSubjectId] = useState(""); const [groups, setGroups] = useState<string[] | null>(null); const [components, setComponents] = useState(["Tugas", "Kuis", "UTS", "UAS", "Akhir"]); const [downloaded, setDownloaded] = useState(""); const [exportingExcel, setExportingExcel] = useState(false); const [exportError, setExportError] = useState("");
  useAutoDismiss(downloaded, () => setDownloaded(""));
  const availableSubjects = (courses.data || []).map(course => ({
    id: String(course.id),
    courseId: course.id,
    course,
    name: course.name,
    code: course.teaching_assignment?.subject?.code || "—",
  }));
  const subject = availableSubjects.find(item => item.id === subjectId) || availableSubjects[0];
  const selectedCourseIds = new Set(subject ? courseAllIds(subject.course) : []);
  const reportRows = (gradeReport.data?.submissions || []).filter(item => !selectedCourseIds.size || (item.course_id !== null && selectedCourseIds.has(item.course_id)));
  const normalizeGroup = (name?: string | null) => name?.replace(/^Kelas\s+/i, "").trim() || "";
  const availableGroups = [...new Set(reportRows.map(item => normalizeGroup(item.class_room_name)).filter(group => Boolean(group) && group !== "Tanpa Rombel"))];
  const selectedGroups = groups ?? availableGroups;
  const studentRows = new Map<string, { id: string; name: string; group: string; classRoomId: number | null; scores: TeacherGradeReport["submissions"] }>();
  reportRows.filter(item => !selectedGroups.length || selectedGroups.includes(normalizeGroup(item.class_room_name))).forEach(item => {
    const group = normalizeGroup(item.class_room_name) || "—"; const key = `${item.student_id}:${group}`;
    const row = studentRows.get(key) || { id: item.nisn || "—", name: item.student_name || "—", group, classRoomId: item.class_room_id, scores: [] };
    row.scores.push(item); studentRows.set(key, row);
  });
  const rows = [...studentRows.values()].map(row => {
    const averageFor = (types: string[]) => { const values = row.scores.filter(item => item.assessment_type && types.includes(item.assessment_type) && typeof item.score === "number").map(item => item.score as number); return values.length ? mean(values).toFixed(1) : "—"; };
    const allScores = row.scores.filter(item => typeof item.score === "number").map(item => item.score as number);
    return { ...row, values: { Tugas: averageFor(["daily_exam"]), Kuis: averageFor(["practice"]), UTS: averageFor(["midterm"]), UAS: averageFor(["final"]), Akhir: allScores.length ? mean(allScores).toFixed(1) : "—" } };
  });
  const value = (row: typeof rows[number], component: string) => row.values[component as keyof typeof row.values];
  const courseError = courses.error || gradeReport.error;
  const selectedClassRoomId = selectedGroups.length === 1
    ? gradeReport.data?.recap_by_class.find(recap => normalizeGroup(recap.class_room_name) === selectedGroups[0])?.class_room_id ?? undefined
    : undefined;
  const selectedSingleCourseId = selectedCourseIds.size === 1
    ? [...selectedCourseIds][0]
    : selectedGroups.length === 1
      ? (Array.isArray(subject?.course.course_classes)
        ? subject.course.course_classes.find(item => normalizeGroup(item?.class_room_name) === selectedGroups[0])?.course_id
        : undefined)
      : undefined;
  async function handleExportExcel() {
    setExportingExcel(true); setExportError(""); setDownloaded("");
    try {
      await downloadTeacherGradesExport({ course_id: selectedSingleCourseId, class_room_id: selectedClassRoomId }, `rekap_nilai_${subject?.id || "hasil"}.xlsx`);
      setDownloaded("Berkas Excel (.xlsx) rekap nilai berhasil diunduh dari server.");
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "Rekap nilai Excel belum dapat diunduh.");
    } finally {
      setExportingExcel(false);
    }
  }
  return <><Heading hero title="Ekspor Hasil Pembelajaran" description="Unduh rekap nilai dalam format Excel (.xlsx) dari server atau CSV." action={<Period academicYear={courses.academicYear} semester={courses.semester} />} /><div className="tg-export-columns"><Card title="Konfigurasi Ekspor"><div className="tg-stack"><label className="tg-field"><span className="tg-label">Mata Pelajaran</span><select value={subject?.id || ""} onChange={event => { setSubjectId(event.target.value); setGroups(null); setDownloaded(""); setExportError(""); }}>{availableSubjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><fieldset className="tg-stack"><legend className="tg-label">Rombongan Belajar / Kelas</legend>{availableGroups.map(group => <label className="tg-check-row" key={group}><input type="checkbox" checked={selectedGroups.includes(group)} onChange={event => { setGroups(event.target.checked ? [...selectedGroups, group] : selectedGroups.filter(value => value !== group)); setDownloaded(""); setExportError(""); }} /><span>Kelas {group}</span></label>)}</fieldset><fieldset className="tg-stack"><legend className="tg-label">Komponen Nilai</legend>{["Tugas", "Kuis", "UTS", "UAS", "Akhir"].map(component => <label className="tg-inline" key={component}><input type="checkbox" checked={components.includes(component)} onChange={event => { setComponents(event.target.checked ? [...components, component] : components.filter(value => value !== component)); setDownloaded(""); }} />{component === "Akhir" ? "Nilai Akhir Rapor" : component}</label>)}</fieldset><Notice tone="warning">Format berkas: Excel (.xlsx) dari server atau CSV</Notice><p className="tg-small">{rows.length} siswa · {components.length} komponen nilai</p><Button disabled={exportingExcel} onClick={() => void handleExportExcel()}><Solar name="download-minimalistic" />{exportingExcel ? "Mengunduh Excel..." : "Unduh Excel (.xlsx)"}</Button><Button tone="outline" disabled={!rows.length || !components.length} onClick={() => { exportCsv(`Nilai_${subject?.id || "hasil"}_${selectedGroups.join("-")}`, [["No", "NISN", "Nama Siswa", "Kelas", ...components], ...rows.map((row, index) => [index + 1, row.id, row.name, row.group, ...components.map(component => value(row, component))])]); setDownloaded("Berkas rekap nilai CSV berhasil dibuat."); }}><Solar name="download-minimalistic" />Unduh CSV</Button>{exportError && <div role="alert"><Notice tone="error">{exportError}</Notice></div>}{downloaded && <div role="status"><Notice tone="success">{downloaded}</Notice></div>}</div></Card><Card title="Pratinjau" action={<span className="tg-small">{rows.length} siswa</span>}><Table headers={["No", "NISN", "Nama Siswa", "Kelas", ...components]}>{rows.map((row, index) => <tr key={`${row.id}-${row.group}`}><td>{index + 1}</td><td>{row.id}</td><td><strong>{row.name}</strong></td><td>{row.group}</td>{components.map(component => <td key={component} className={component === "Akhir" ? "tg-score" : undefined}>{value(row, component)}</td>)}</tr>)}</Table>{!rows.length && <Empty text={courseError || (courses.loading || gradeReport.loading ? "Memuat hasil belajar..." : "Pilih kelas untuk menampilkan nilai.")} isError={Boolean(courseError)} reset={courseError ? () => { void courses.reload(); void gradeReport.reload(); } : undefined} />}<div className="tg-divider"><Notice>Data pratinjau bersumber dari laporan nilai sistem ({gradeReport.data?.summary.total_submissions ?? 0} pengumpulan tercatat).</Notice></div></Card></div></>;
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
export function TeacherProfile({ user }: { user: AuthUser }) {
  const router = useRouter(); const [profile, setProfile] = useState(user); const [profileError, setProfileError] = useState("");
  const courses = useTeacherCourses(); const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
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
  const academicYearName = courses.academicYear?.name || (courses.data || [])[0]?.academic_year?.name || "—";
  const loadError = profileError || courses.error || submissions.error;
  return <><Heading title="Profil Guru & Pengaturan Akun" description="Informasi data pendidik, penugasan mengajar, dan keamanan akun." />{loadError && <Notice tone="error">{loadError}</Notice>}<Card><div className="tg-between"><div className="tg-row"><span className="tg-avatar tg-profile-avatar">{initials(profile.name)}</span><div><h2>{profile.name}</h2><div className="tg-inline"><Badge>NIP: {profile.teacher?.employee_no || profile.username}</Badge></div></div></div></div></Card><Card title="Informasi Data Pribadi" description="Identitas akun pendidik yang terdaftar di sekolah" action={<Badge>Hanya Lihat</Badge>}><div className="tg-form-grid">{fields.map(([label, value]) => <div className="tg-field" key={label}><span className="tg-small">{label}</span><div className="tg-readonly">{value}</div></div>)}</div><div className="tg-divider"><Notice>Hubungi operator sekolah jika terdapat kesalahan pada identitas akun Anda.</Notice></div></Card><Card title="Penugasan & Beban Mengajar" description={`Alokasi mata pelajaran dan rombongan belajar ${formatSemesterName(courses.semester)} TA ${academicYearName}`} action={<Period academicYear={courses.academicYear} semester={courses.semester} />}><Table headers={["Mata Pelajaran", "Kode Mapel", "Rombongan Belajar", "Jumlah Siswa"]}>{assignmentRows.map(item => <tr key={item.id}><td><Link href={subjectUrl(item.subjectId)}><strong>{item.name}</strong></Link></td><td><Badge>{item.code}</Badge></td><td>{item.groups.join(", ") || "—"}</td><td>{item.students ?? "—"} Siswa</td></tr>)}</Table><div className="tg-divider"><Notice tone="success"><h3>Total Beban Mengajar</h3>{assignmentRows.length} Mata Pelajaran</Notice></div></Card><Card title="Keamanan Akun" description="Pengelolaan kredensial akun guru"><Notice><h3>Jaga Kerahasiaan Kata Sandi</h3>Gunakan kata sandi yang kuat. Hubungi operator sekolah jika membutuhkan pemulihan akun.</Notice><div className="tg-divider"><Action href="/password-update" secondary>Ubah Kata Sandi</Action></div></Card></>;
}
