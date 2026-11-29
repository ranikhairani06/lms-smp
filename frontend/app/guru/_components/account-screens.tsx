"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { type AuthUser, initials } from "@/lib/auth-types";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { Action, Badge, Button, Card, Empty, Heading, Notice, Period, Stats, Table } from "./ui";
import { exportCsv, mean, subjectUrl } from "./data";
import { useTeacherData } from "./store";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourses, useTeacherResource } from "./useTeacherApi";
import { courseAllIds, courseClassNames, displayDate, downloadTeacherGradesExport, formatSemesterName, submissionClassName, submissionStudentName, type TeacherGradeReport, type TeacherSubmission } from "./teacher-api";

export function ResultsExport() {
  const courses = useTeacherCourses(); const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const [subjectId, setSubjectId] = useState(""); const [groups, setGroups] = useState<string[] | null>(null); const [components, setComponents] = useState(["Tugas", "Kuis", "UTS", "UAS", "Akhir"]); const [downloaded, setDownloaded] = useState(""); const [exportingExcel, setExportingExcel] = useState(false); const [exportError, setExportError] = useState("");
  useAutoDismiss(downloaded, () => setDownloaded(""));
  useAutoDismiss(exportError, () => setExportError(""));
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
  return <><Heading hero title="Ekspor Hasil Pembelajaran" description="Unduh rekap nilai dalam format Excel (.xlsx) dari server atau CSV." action={<Period academicYear={courses.academicYear} semester={courses.semester} />} /><div className="tg-export-columns"><Card title="Konfigurasi Ekspor"><div className="tg-stack"><label className="tg-field"><span className="tg-label">Mata Pelajaran</span><select value={subject?.id || ""} onChange={event => { setSubjectId(event.target.value); setGroups(null); setDownloaded(""); setExportError(""); }}>{availableSubjects.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label><fieldset className="tg-stack"><legend className="tg-label">Rombongan Belajar / Kelas</legend>{availableGroups.map(group => <label className="tg-check-row" key={group}><input type="checkbox" checked={selectedGroups.includes(group)} onChange={event => { setGroups(event.target.checked ? [...selectedGroups, group] : selectedGroups.filter(value => value !== group)); setDownloaded(""); setExportError(""); }} /><span>Kelas {group}</span></label>)}</fieldset><fieldset className="tg-stack"><legend className="tg-label">Komponen Nilai</legend>{["Tugas", "Kuis", "UTS", "UAS", "Akhir"].map(component => <label className="tg-inline" key={component}><input type="checkbox" checked={components.includes(component)} onChange={event => { setComponents(event.target.checked ? [...components, component] : components.filter(value => value !== component)); setDownloaded(""); }} />{component === "Akhir" ? "Nilai Akhir Rapor" : component}</label>)}</fieldset><Notice tone="warning">Format berkas: Excel (.xlsx) dari server atau CSV</Notice><p className="tg-small">{rows.length} siswa · {components.length} komponen nilai</p><Button disabled={exportingExcel} onClick={() => void handleExportExcel()}><Solar name="download-minimalistic" />{exportingExcel ? "Mengunduh Excel..." : "Unduh Excel (.xlsx)"}</Button><Button tone="outline" disabled={!rows.length || !components.length} onClick={() => { exportCsv(`Nilai_${subject?.id || "hasil"}_${selectedGroups.join("-")}`, [["No", "NISN", "Nama Siswa", "Kelas", ...components], ...rows.map((row, index) => [index + 1, row.id, row.name, row.group, ...components.map(component => value(row, component))])]); setDownloaded("Berkas rekap nilai CSV berhasil dibuat."); }}><Solar name="download-minimalistic" />Unduh CSV</Button>{exportError && <div role="alert"><Notice tone="error">{exportError}</Notice></div>}{downloaded && <div role="status"><Notice tone="success">{downloaded}</Notice></div>}</div></Card><Card title="Pratinjau" action={<span className="tg-small">{rows.length} siswa</span>}><Table headers={["No", "NISN", "Nama Siswa", "Kelas", ...components]}>{rows.map((row, index) => <tr key={`${row.id}-${row.group}`}><td>{index + 1}</td><td>{row.id}</td><td><strong>{row.name}</strong></td><td>{row.group}</td>{components.map(component => <td key={component} className={component === "Akhir" ? "tg-score" : undefined}>{value(row, component)}</td>)}</tr>)}</Table>{!rows.length && <Empty text={courseError || (courses.loading || gradeReport.loading ? "Memuat hasil belajar..." : "Pilih kelas untuk menampilkan nilai.")} /> }<div className="tg-divider"><Notice>Data pratinjau bersumber dari laporan nilai backend ({gradeReport.data?.summary.total_submissions ?? 0} pengumpulan tercatat).</Notice></div></Card></div></>;
}type TeacherDashboardData = { alerts?: unknown[] | { submissions_need_grading?: number } };
export function Notifications() {
  const { data, save } = useTeacherData(); const [error, setError] = useState("");
  useAutoDismiss(error, () => setError(""));
  const dashboard = useTeacherResource<TeacherDashboardData>("dashboard"); const submissions = useTeacherResource<TeacherSubmission[]>("submissions"); const courses = useTeacherCourses();
  const rawAlerts = dashboard.data?.alerts;
  const alerts: string[] = Array.isArray(rawAlerts)
    ? rawAlerts.map(alert => typeof alert === "string" ? alert : "Pembaruan pembelajaran")
    : rawAlerts && typeof rawAlerts === "object" && typeof rawAlerts.submissions_need_grading === "number" && rawAlerts.submissions_need_grading > 0
      ? [`${rawAlerts.submissions_need_grading} pengumpulan siswa menunggu penilaian`]
      : [];
  const alertItems = alerts.map((alert, index) => ({ id: `alert-${index}`, title: alert, description: "Perlu ditindaklanjuti di menu penilaian", time: "Hari ini", status: "Perlu Dinilai", tone: "warning", icon: "info-circle", href: "/guru", action: "Lihat Detail", day: "Hari Ini" }));
  const submissionItems = (submissions.data || []).map(item => {
    const assessmentCourseId = item.assessment?.course?.id;
    const course = item.course || item.assessment?.section?.course || courses.data?.find(value => value.id === assessmentCourseId || (typeof assessmentCourseId === "number" && courseAllIds(value).includes(assessmentCourseId)));
    const date = item.created_at ? new Date(item.created_at) : undefined;
    const now = new Date(); const yesterday = new Date(now); yesterday.setDate(now.getDate() - 1);
    const dateKey = date && !Number.isNaN(date.getTime()) ? date.toDateString() : "—";
    const day = dateKey === now.toDateString() ? "Hari Ini" : dateKey === yesterday.toDateString() ? "Kemarin" : date ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium" }).format(date) : "—";
    const assessmentId = item.assessment?.id;
    const path = course?.id && assessmentId ? `${subjectUrl(String(course.id))}/asesmen/${assessmentId}` : "/guru/hasil-belajar";
    return { id: `submission-${item.id}`, title: `${submissionStudentName(item)} mengumpulkan ${item.assessment?.title || "asesmen"}`, description: course?.name || "—", time: displayDate(item.created_at), status: "Terkumpul", tone: "success", icon: "document-add", href: `${path}/nilai/${item.id}`, action: typeof item.score === "number" ? "Ubah Nilai" : "Nilai Sekarang", day };
  });
  const notificationItems = [...submissionItems, ...alertItems];
  const days = [...new Set(notificationItems.map(item => item.day))];
  const unreadCount = notificationItems.filter(item => !data.read.includes(item.id)).length;
  const markRead = (ids: string[]) => { try { save({ read: [...new Set([...data.read, ...ids])] }); } catch { setError("Status baca belum tersimpan. Periksa penyimpanan browser."); } };
  const resourceError = dashboard.error || submissions.error || courses.error;
  return <><Heading hero title="Pusat Notifikasi Guru" description="Pantau pengumpulan tugas, status asesmen, dan pembaruan kelas." action={<Button tone="outline" disabled={!notificationItems.length || unreadCount === 0} onClick={() => markRead(notificationItems.map(item => item.id))}>Tandai Semua Sudah Dibaca</Button>} /><Stats items={[{ label: "Pengumpulan Tugas Baru", value: `${new Set((submissions.data || []).map(item => item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`))).size} Siswa`, note: "—", icon: "document-add" }, { label: "Belum Dibaca", value: unreadCount, note: "Notifikasi pembelajaran", warning: true }]} />{(error || resourceError) && <Notice tone="error">{error || resourceError}</Notice>}<Card>{days.map((day, dayIndex) => { const dayItems = notificationItems.filter(item => item.day === day); return <div key={day} className={dayIndex ? "tg-divider" : ""}><div className="tg-between"><h2>{day}</h2><Badge>{dayItems.length} Notifikasi</Badge></div><div className="tg-stack tg-divider">{dayItems.map(item => <div className={`tg-subcard ${data.read.includes(item.id) ? "" : "tg-soft"}`} key={item.id}><div className="tg-row"><span className="tg-icon-tile"><Solar name={item.icon} /></span><div><div className="tg-inline"><h3>{item.title}</h3><Badge tone={item.tone}>{item.status}</Badge></div><p className="tg-small">{item.description}</p><small>{item.time} · {data.read.includes(item.id) ? "Sudah dibaca" : "Belum dibaca"}</small></div><Link className="tg-button tg-button-outline" href={item.href} onClick={() => markRead([item.id])}>{item.action}</Link></div></div>)}</div></div>; })}</Card></>;
}
export function TeacherProfile({ user }: { user: AuthUser }) {
  const router = useRouter(); const [profile, setProfile] = useState(user);
  const courses = useTeacherCourses(); const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  useEffect(() => {
    let active = true;
    void apiRequest<{ user: AuthUser }>("me").then(result => { if (active && result?.user) setProfile(result.user); }).catch(async cause => { if (cause instanceof ApiError && cause.status === 401) { await apiRequest("auth/logout", { method: "POST" }).catch(() => undefined); router.replace("/login?role=teacher&reason=session-expired"); } });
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
  return <><Heading title="Profil Guru & Pengaturan Akun" description="Informasi data pendidik, penugasan mengajar, dan keamanan akun." /><Card><div className="tg-between"><div className="tg-row"><span className="tg-avatar tg-profile-avatar">{initials(profile.name)}</span><div><h2>{profile.name}</h2><div className="tg-inline"><Badge>NIP: {profile.teacher?.employee_no || profile.username}</Badge></div></div></div></div></Card><Card title="Informasi Data Pribadi" description="Identitas akun pendidik yang terdaftar di sekolah" action={<Badge>Hanya Lihat</Badge>}><div className="tg-form-grid">{fields.map(([label, value]) => <div className="tg-field" key={label}><span className="tg-small">{label}</span><div className="tg-readonly">{value}</div></div>)}</div><div className="tg-divider"><Notice>Hubungi operator sekolah jika terdapat kesalahan pada identitas akun Anda.</Notice></div></Card><Card title="Penugasan & Beban Mengajar" description={`Alokasi mata pelajaran dan rombongan belajar ${formatSemesterName(courses.semester)} TA ${academicYearName}`} action={<Period academicYear={courses.academicYear} semester={courses.semester} />}><Table headers={["Mata Pelajaran", "Kode Mapel", "Rombongan Belajar", "Jumlah Siswa"]}>{assignmentRows.map(item => <tr key={item.id}><td><Link href={subjectUrl(item.subjectId)}><strong>{item.name}</strong></Link></td><td><Badge>{item.code}</Badge></td><td>{item.groups.join(", ") || "—"}</td><td>{item.students ?? "—"} Siswa</td></tr>)}</Table><div className="tg-divider"><Notice tone="success"><h3>Total Beban Mengajar</h3>{assignmentRows.length} Mata Pelajaran</Notice></div></Card><Card title="Keamanan Akun" description="Pengelolaan kredensial akun guru"><Notice><h3>Jaga Kerahasiaan Kata Sandi</h3>Gunakan kata sandi yang kuat. Hubungi operator sekolah jika membutuhkan pemulihan akun.</Notice><div className="tg-divider"><Action href="/password-update" secondary>Ubah Kata Sandi</Action></div></Card></>;
}
