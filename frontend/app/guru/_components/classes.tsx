"use client";
import { useState } from "react";
import { Action, Badge, Button, Card, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table, Tabs } from "./ui";
import { exportCsv, exportXlsx, mean, subjectClassUrl, subjectUrl, type Subject } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourse, useTeacherCourses, useTeacherCoursesProgress, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import {
  courseForSubject,
  displayDate,
  fieldErrorMessage,
  formatSemesterName,
  submissionClassName,
  type TeacherClassAgenda,
  type TeacherClassSummary,
  type TeacherCourse,
  type TeacherCourseDiagnostics,
  type TeacherGradeLedger,
  type TeacherGradeLedgerComponent,
  type TeacherGradeReport,
  type TeacherSubmission,
} from "./teacher-api";

function normalizeClassName(name?: string | null) {
  return name?.replace(/^Kelas\s+/i, "").trim() || "";
}

function progressStatusLabel(materialPercent: number, taskPercent: number) {
  if (materialPercent === 0 && taskPercent === 0) return "Belum Mulai";
  const avg = (materialPercent + taskPercent) / 2;
  if (avg >= 75) return "Aman";
  if (avg >= 40) return "Perlu Perhatian";
  return "Berisiko";
}

function submissionCourseId(item: TeacherSubmission): number | undefined {
  return item.course?.id ?? item.assessment?.course?.id ?? item.assessment?.section?.course?.id;
}

function resolveScopedCourseId(
  apiCourse: TeacherCourse | null | undefined,
  courses: TeacherCourse[],
  subject: Subject,
  group: string,
): number | undefined {
  const matchedInDetail = apiCourse?.course_classes?.find(item => normalizeClassName(item.class_room_name) === group);
  if (typeof matchedInDetail?.course_id === "number") return matchedInDetail.course_id;
  if (typeof apiCourse?.id === "number") return apiCourse.id;
  if (/^\d+$/.test(subject.id)) return Number(subject.id);
  const found = courseForSubject(courses, subject);
  const matchedInList = found?.course_classes?.find(item => normalizeClassName(item.class_room_name) === group);
  if (typeof matchedInList?.course_id === "number") return matchedInList.course_id;
  return found?.id;
}

function resolveScopedSubjectName(
  apiCourse: TeacherCourse | null | undefined,
  classInfo: TeacherClassSummary | undefined,
  targetCourseId: number | undefined,
  subject: Subject,
  fallback?: string,
): string {
  const matchedClassCourse = typeof targetCourseId === "number"
    ? classInfo?.courses?.find(item => item.id === targetCourseId)
    : undefined;
  return apiCourse?.name
    || matchedClassCourse?.name
    || fallback
    || (subject.name && subject.name !== "—" ? subject.name : "")
    || "—";
}

function computeScopedRecap(
  gradeReport: TeacherGradeReport | null | undefined,
  targetCourseId: number | undefined,
  group: string,
) {
  if (!gradeReport || !targetCourseId) return null;
  const rows = (gradeReport.submissions || []).filter(row => {
    if (row.course_id !== targetCourseId) return false;
    const rowClass = normalizeClassName(row.class_room_name);
    return !rowClass || rowClass === group;
  });
  const totalSubmissions = rows.length;
  const gradedRows = rows.filter(row => !row.is_draft_grade && typeof row.score === "number");
  const gradedCount = gradedRows.length;
  const pendingGradingCount = totalSubmissions - gradedCount;
  const averageScore = gradedCount ? mean(gradedRows.map(row => row.score as number)) : null;
  const withKktp = gradedRows.filter(
    row => row.kktp !== null || row.is_passed !== null || row.kktp_status === "tuntas" || row.kktp_status === "belum_tuntas",
  );
  const passedCount = withKktp.filter(row => row.kktp_status === "tuntas" || row.is_passed === true).length;
  const failedCount = withKktp.filter(row => row.kktp_status === "belum_tuntas" || row.is_passed === false).length;
  const passRatePercent = withKktp.length ? Math.round((passedCount / withKktp.length) * 1000) / 10 : null;
  return {
    total_submissions: totalSubmissions,
    graded_count: gradedCount,
    pending_grading_count: pendingGradingCount,
    average_score: averageScore,
    passed_count: passedCount,
    failed_count: failedCount,
    pass_rate_percent: passRatePercent,
    class_room_id: rows.find(row => typeof row.class_room_id === "number")?.class_room_id ?? null,
  };
}

function normalizeLedgerComponent(component: TeacherGradeLedgerComponent | string, index: number): TeacherGradeLedgerComponent {
  if (typeof component === "string") {
    return { key: component, label: component };
  }
  return {
    key: component.key || `comp_${index + 1}`,
    label: component.label || component.key || `Komponen ${index + 1}`,
  };
}

export function ClassTabs({ subjectId, group, tab = "" }: { subjectId: string; group: string; tab?: string }) {
  const base = subjectClassUrl(subjectId, group);
  return <Tabs active={base + tab} items={[
    { label: "Daftar Siswa", href: base },
    { label: "Buku Nilai Siswa", href: base + "/nilai" },
    { label: "Progres Siswa", href: base + "/progres" },
  ]} />;
}

export function StudentDetail({
  id,
  close,
  group,
  courseId,
  baseUrl,
  subjectName,
  materialProgress = null,
  taskProgress = null,
  studentName,
}: {
  id: string;
  close: () => void;
  group: string;
  courseId?: number;
  baseUrl: string;
  subjectName?: string;
  materialProgress?: number | null;
  taskProgress?: number | null;
  studentName?: string;
}) {
  const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const submission = (resource.data || [])
    .filter(item =>
      String(item.student?.nisn || item.student?.id) === id
      && submissionClassName(item) === group
      && (!courseId || submissionCourseId(item) === courseId),
    )
    .sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  const name = studentName || (submission ? (submission.student?.user?.name || "—") : "—");
  return <Dialog title={name} onClose={close}>
    <div className="tg-stack tg-divider">
      <p>NISN: {submission?.student?.nisn || id || "—"} · Kelas {group}{subjectName && subjectName !== "—" ? ` · ${subjectName}` : ""}</p>
      <Progress value={materialProgress} label="Penyelesaian materi" emptyLabel="—" />
      <Progress value={taskProgress} label="Penyelesaian tugas" emptyLabel="—" />
      {resource.error && <Notice tone="error">{resource.error}</Notice>}
      <Notice>Aktivitas terakhir: {displayDate(submission?.created_at)}</Notice>
      <Action href={`${baseUrl}/nilai`}>Buka Buku Nilai</Action>
    </div>
  </Dialog>;
}

export function ClassDetail({ subject, group }: { subject: Subject; group: string; teacher?: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("");
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [editingAgendaId, setEditingAgendaId] = useState<number | null>(null);
  const [agendaTitle, setAgendaTitle] = useState("");
  const [agendaDate, setAgendaDate] = useState("");
  const [agendaEndDate, setAgendaEndDate] = useState("");
  const [agendaType, setAgendaType] = useState<"learning" | "exam" | "assignment" | "event">("learning");
  const [agendaRoom, setAgendaRoom] = useState("");
  const [agendaDesc, setAgendaDesc] = useState("");
  const [agendaMessage, setAgendaMessage] = useState("");
  useAutoDismiss(agendaMessage, () => setAgendaMessage(""));

  const courseState = useTeacherCourse(subject);
  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();

  const apiCourse = courseState.course;
  const targetCourseId = resolveScopedCourseId(apiCourse, courses.data || [], subject, group);
  const activeSubjectId = String(targetCourseId ?? subject.id);
  const baseUrl = subjectClassUrl(activeSubjectId, group);
  const resource = useTeacherResource<TeacherSubmission[]>(targetCourseId ? `submissions?course_ids[]=${targetCourseId}` : "submissions", Boolean(targetCourseId));
  const gradeReport = useTeacherResource<TeacherGradeReport>(targetCourseId ? `grades/report?course_id=${targetCourseId}` : "grades/report", Boolean(targetCourseId));
  const progressState = useTeacherCoursesProgress(targetCourseId ? [targetCourseId] : []);

  const classInfo = (classesRes.data || []).find(item => normalizeClassName(item.name) === group);
  const matchedCourseClass = apiCourse?.course_classes?.find(item => normalizeClassName(item.class_room_name) === group);
  const classRoomId = matchedCourseClass?.class_room_id
    ?? (normalizeClassName(apiCourse?.class_room?.name) === group ? apiCourse?.class_room?.id : undefined)
    ?? classInfo?.id;
  const agendasRes = useTeacherResource<TeacherClassAgenda[]>(`classes/${classRoomId ?? 0}/agendas?status=all`, Boolean(classRoomId));
  const resetAgendaForm = () => {
    setAgendaOpen(false);
    setEditingAgendaId(null);
    setAgendaTitle("");
    setAgendaDate("");
    setAgendaEndDate("");
    setAgendaType("learning");
    setAgendaRoom("");
    setAgendaDesc("");
  };
  const createAgenda = useTeacherMutation("POST", `classes/${classRoomId ?? 0}/agendas`, async () => {
    resetAgendaForm();
    setAgendaMessage("Agenda belajar berhasil ditambahkan.");
    await agendasRes.reload();
  });
  const updateAgenda = useTeacherMutation("PUT", "agendas/0", async () => {
    resetAgendaForm();
    setAgendaMessage("Agenda belajar berhasil diperbarui.");
    await agendasRes.reload();
  });
  const deleteAgenda = useTeacherMutation("DELETE", "agendas/0", async () => {
    setAgendaMessage("Agenda belajar berhasil dihapus.");
    await agendasRes.reload();
  });

  const records = targetCourseId
    ? (resource.data || []).filter(item => submissionClassName(item) === group && submissionCourseId(item) === targetCourseId)
    : [];
  const studentsById = new Map<string, TeacherSubmission[]>();
  records.forEach(item => {
    const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`);
    studentsById.set(key, [...(studentsById.get(key) || []), item]);
  });
  const progressByStudent = new Map<string, { name: string; nisn: string; materialPercent: number; taskPercent: number }>();
  progressState.data.forEach(course => {
    course.students.filter(student => {
      const studentClass = normalizeClassName(student.class_room);
      return !studentClass || studentClass === group;
    }).forEach(student => {
      const key = student.nisn || String(student.student_id);
      const taskPercent = typeof student.assessment_progress_percent === "number"
        ? Math.min(100, Math.round(student.assessment_progress_percent))
        : (course.assessments_total > 0 ? Math.min(100, Math.round(student.submissions_count / course.assessments_total * 100)) : 0);
      progressByStudent.set(key, {
        name: student.name || "—",
        nisn: student.nisn || String(student.student_id),
        materialPercent: Math.round(student.progress_percent),
        taskPercent,
      });
    });
  });
  const allKeys = [...new Set([...progressByStudent.keys(), ...studentsById.keys()])];
  const allRows = allKeys.map(key => {
    const items = studentsById.get(key) || [];
    const prog = progressByStudent.get(key);
    const scoredItems = items.filter(item => !item.is_draft_grade && typeof item.score === "number");
    const scored = scoredItems.map(item => item.score as number);
    const kktpItems = scoredItems.filter(item => typeof item.assessment?.passing_score === "number");
    let rowStatus = "—";
    if (kktpItems.length > 0) {
      const bestByAssessment = new Map<number, { score: number; passing: number }>();
      kktpItems.forEach(item => {
        const aid = item.assessment?.id ?? item.id;
        const currentScore = item.score as number;
        const passing = item.assessment!.passing_score as number;
        const prev = bestByAssessment.get(aid);
        if (!prev || currentScore > prev.score) {
          bestByAssessment.set(aid, { score: currentScore, passing });
        }
      });
      const allPassed = [...bestByAssessment.values()].every(entry => entry.score >= entry.passing);
      rowStatus = allPassed ? "Tuntas" : "Remedial";
    }
    return {
      id: prog?.nisn || items[0]?.student?.nisn || key,
      name: prog?.name || items[0]?.student?.user?.name || "—",
      submissions: items,
      averageTask: scored.length ? mean(scored).toFixed(1) : "—",
      status: rowStatus,
      materialPercent: prog?.materialPercent ?? null,
      taskPercent: prog?.taskPercent ?? null,
    };
  });
  const rows = allRows.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase()) && (!status || student.status === status));
  const progressCourse = progressState.data[0];
  const subjectName = resolveScopedSubjectName(apiCourse, classInfo, targetCourseId, subject, progressCourse?.course_name);
  const recap = computeScopedRecap(gradeReport.data, targetCourseId, group);
  const avgMaterialProgress = allRows.filter(r => r.materialPercent !== null).length
    ? Math.round(mean(allRows.filter(r => r.materialPercent !== null).map(r => r.materialPercent as number)))
    : null;
  const selectedRow = allRows.find(row => row.id === selected);
  const error = courseState.error || classesRes.error || resource.error || courses.error || progressState.error || gradeReport.error || agendasRes.error;
  const academicYearName = courses.academicYear?.name || apiCourse?.academic_year?.name || "—";
  const agendas = (agendasRes.data || []).filter(agenda => !agenda.course_id || !targetCourseId || agenda.course_id === targetCourseId);
  const roomName = matchedCourseClass?.room_name || classInfo?.room_name;
  const homeroomName = matchedCourseClass?.homeroom_teacher?.name || classInfo?.homeroom_teacher?.name;
  const studentsCount = matchedCourseClass?.students_count ?? classInfo?.students_count ?? (allRows.length || undefined);

  return <>
    <Heading
      title={`Detail Rombongan Belajar: Kelas ${group}`}
      description={`${subjectName !== "—" ? `${subjectName} · ` : ""}Tingkat ${group[0]} · ${formatSemesterName(courses.semester)} TA ${academicYearName}${homeroomName ? ` · Wali Kelas: ${homeroomName}` : ""}`}
      action={<Action href={subjectUrl(activeSubjectId)} secondary>Kembali ke Mata Pelajaran</Action>}
    />
    <Card>
      <div className="tg-grid-3">
        {[
          ["Nama Kelas", `${group}${roomName ? ` (${roomName})` : ""}`],
          ["Mata Pelajaran", subjectName],
          ["Jumlah Siswa", studentsCount ? `${studentsCount} Siswa` : "—"],
        ].map(([label, value]) => <div key={label}><span className="tg-label">{label}</span><h3>{value}</h3></div>)}
      </div>
    </Card>
    <ClassTabs subjectId={activeSubjectId} group={group} />
    {(agendaMessage || createAgenda.error || updateAgenda.error || deleteAgenda.error) && <Notice tone={createAgenda.error || updateAgenda.error || deleteAgenda.error ? "error" : "success"}>{fieldErrorMessage(createAgenda.fieldErrors) || createAgenda.error || fieldErrorMessage(updateAgenda.fieldErrors) || updateAgenda.error || deleteAgenda.error || agendaMessage}</Notice>}
    <div className="tg-columns">
      <Card
        title={`Daftar Siswa Kelas ${group}${subjectName !== "—" ? ` — ${subjectName}` : ""}`}
        description="Kelola capaian belajar dan data asesmen individual"
        action={<Button tone="outline" onClick={() => exportCsv(`siswa-${group}-${subjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, [["No", "NISN", "Nama Siswa", "Rata Tugas", "Status"], ...rows.map((row, index) => [index + 1, row.id, row.name, row.averageTask, row.status])])}>Ekspor Kelas</Button>}
      >
        <div className="tg-toolbar">
          <Search value={search} onChange={setSearch} />
          <select aria-label="Ketuntasan siswa" value={status} onChange={event => setStatus(event.target.value)}>
            <option value="">Ketercapaian: Semua</option>
            <option>Tuntas</option>
            <option>Remedial</option>
          </select>
        </div>
        <div className="tg-divider">
          <Table headers={["No", "NISN", "Nama Siswa", "Rata Tugas", "Status", "Aksi"]}>
            {rows.map((student, index) => <tr key={student.id}>
              <td>{index + 1}</td>
              <td>{student.id}</td>
              <td><strong>{student.name}</strong></td>
              <td className="tg-score">{student.averageTask}</td>
              <td><Badge tone={student.status === "Tuntas" ? "success" : student.status === "Remedial" ? "warning" : undefined}>{student.status}</Badge></td>
              <td><Button tone="ghost" onClick={() => setSelected(student.id)}>Detail</Button></td>
            </tr>)}
          </Table>
          {!rows.length && <Empty text={error || (courseState.loading || resource.loading || courses.loading || progressState.loading ? "Memuat daftar siswa..." : undefined)} isError={Boolean(error)} reset={error ? () => { void courseState.reload(); void classesRes.reload(); void resource.reload(); void courses.reload(); void progressState.reload(); void gradeReport.reload(); void agendasRes.reload(); } : undefined} />}
        </div>
        <p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p>
      </Card>
      <aside className="tg-stack">
        <Card title="Rangkuman Semester" description={`Progres pembelajaran Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""}`}>
          <div className="tg-stack">
            <Progress value={avgMaterialProgress} label="Progres pembelajaran" emptyLabel="—" />
            <div className="tg-grid-2">
              <div className="tg-subcard tg-soft"><small>Rata-rata Nilai</small><h2>{recap?.average_score !== undefined && recap?.average_score !== null ? recap.average_score.toFixed(1) : "—"}</h2></div>
              <div className="tg-subcard tg-soft"><small>Siswa Tuntas</small><h2>{recap ? `${recap.passed_count}` : "—"}</h2></div>
            </div>
          </div>
        </Card>
        <Card title="Agenda Berikutnya">
          <div className="tg-stack">
            {agendas.map((agenda, index) => (
              <div className={`tg-subcard ${index === 0 ? "tg-warning" : "tg-soft"}`} key={agenda.id}>
                <div className="tg-between">
                  <h3>{agenda.title}</h3>
                  <div className="tg-inline">
                    <Button tone="ghost" onClick={() => {
                      const toLocal = (val?: string | null) => {
                        if (!val) return "";
                        const d = new Date(val);
                        return Number.isNaN(d.getTime()) ? "" : new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
                      };
                      setEditingAgendaId(agenda.id);
                      setAgendaTitle(agenda.title);
                      setAgendaDate(toLocal(agenda.scheduled_at));
                      setAgendaEndDate(toLocal(agenda.end_at));
                      setAgendaType((agenda.agenda_type as "learning" | "exam" | "assignment" | "event") || "learning");
                      setAgendaRoom(agenda.room_name || "");
                      setAgendaDesc(agenda.description || "");
                      setAgendaOpen(true);
                    }}>Edit</Button>
                    <Button tone="ghost" disabled={deleteAgenda.loading} onClick={() => void deleteAgenda.run(undefined, `agendas/${agenda.id}`)}>Hapus</Button>
                  </div>
                </div>
                <p className="tg-small">{displayDate(agenda.scheduled_at)}{agenda.end_at ? ` – ${displayDate(agenda.end_at)}` : ""}{agenda.room_name ? ` · ${agenda.room_name}` : ""}</p>
                {agenda.description && <p className="tg-small">{agenda.description}</p>}
                {agenda.agenda_type && <Badge tone={agenda.agenda_type === "exam" ? "warning" : "info"}>{agenda.agenda_type}</Badge>}
              </div>
            ))}
            {!agendas.length && <p className="tg-small">{agendasRes.loading ? "Memuat agenda..." : "Belum ada agenda belajar terjadwal."}</p>}
            <Button tone="outline" disabled={!classRoomId} onClick={() => { resetAgendaForm(); setAgendaOpen(true); }}>+ Tambah Agenda Belajar</Button>
          </div>
        </Card>
      </aside>
    </div>
    {selected && <StudentDetail id={selected} close={() => setSelected("")} group={group} courseId={targetCourseId} baseUrl={baseUrl} subjectName={subjectName} studentName={selectedRow?.name} materialProgress={selectedRow?.materialPercent ?? null} taskProgress={selectedRow?.taskPercent ?? null} />}
    {agendaOpen && classRoomId && <Dialog title={editingAgendaId ? "Edit Agenda Belajar" : "Tambah Agenda Belajar"} onClose={resetAgendaForm}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        if (!agendaTitle.trim() || !agendaDate) return;
        const payload = {
          title: agendaTitle.trim(),
          scheduled_at: new Date(agendaDate).toISOString(),
          ...(agendaEndDate ? { end_at: new Date(agendaEndDate).toISOString() } : { end_at: null }),
          ...(targetCourseId ? { course_id: targetCourseId } : {}),
          agenda_type: agendaType,
          room_name: agendaRoom.trim() || null,
          description: agendaDesc.trim() || null,
        };
        if (editingAgendaId) {
          void updateAgenda.run(payload, `agendas/${editingAgendaId}`);
        } else {
          void createAgenda.run(payload, `classes/${classRoomId}/agendas`);
        }
      }}>
        <label className="tg-field"><span>Judul Agenda *</span><input required maxLength={120} value={agendaTitle} onChange={event => setAgendaTitle(event.target.value)} placeholder="Contoh: Praktikum Jaringan LAN" /></label>
        <div className="tg-form-grid">
          <label className="tg-field"><span>Waktu Mulai *</span><input required type="datetime-local" value={agendaDate} onChange={event => setAgendaDate(event.target.value)} /></label>
          <label className="tg-field"><span>Waktu Selesai (Opsional)</span><input type="datetime-local" value={agendaEndDate} onChange={event => setAgendaEndDate(event.target.value)} /></label>
        </div>
        <div className="tg-form-grid">
          <label className="tg-field"><span>Jenis Agenda</span><select value={agendaType} onChange={event => setAgendaType(event.target.value as "learning" | "exam" | "assignment" | "event")}><option value="learning">Pembelajaran</option><option value="assignment">Tugas</option><option value="exam">Ujian</option><option value="event">Kegiatan</option></select></label>
          <label className="tg-field"><span>Ruangan (Opsional)</span><input value={agendaRoom} onChange={event => setAgendaRoom(event.target.value)} placeholder="Contoh: Lab Komputer 1" /></label>
        </div>
        <label className="tg-field"><span>Catatan (Opsional)</span><textarea rows={2} value={agendaDesc} onChange={event => setAgendaDesc(event.target.value)} /></label>
        {(createAgenda.error || updateAgenda.error || Object.keys(createAgenda.fieldErrors).length > 0 || Object.keys(updateAgenda.fieldErrors).length > 0) && (
          <Notice tone="error">{fieldErrorMessage(createAgenda.fieldErrors) || createAgenda.error || fieldErrorMessage(updateAgenda.fieldErrors) || updateAgenda.error}</Notice>
        )}
        <div className="tg-actions"><Button type="button" tone="outline" onClick={resetAgendaForm}>Batal</Button><Button type="submit" disabled={createAgenda.loading || updateAgenda.loading}>{createAgenda.loading || updateAgenda.loading ? "Menyimpan..." : editingAgendaId ? "Simpan Perubahan" : "Simpan Agenda"}</Button></div>
      </form>
    </Dialog>}
  </>;
}

export function Gradebook({ subject, group }: { subject: Subject; group: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  const [exportError, setExportError] = useState("");
  useAutoDismiss(exportMessage, () => setExportMessage(""));

  const courseState = useTeacherCourse(subject);
  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();
  const apiCourse = courseState.course;
  const targetCourseId = resolveScopedCourseId(apiCourse, courses.data || [], subject, group);
  const gradeReport = useTeacherResource<TeacherGradeReport>(targetCourseId ? `grades/report?course_id=${targetCourseId}` : "grades/report", Boolean(targetCourseId));
  const activeSubjectId = String(targetCourseId ?? subject.id);
  const ledgerRes = useTeacherResource<TeacherGradeLedger>(`courses/${targetCourseId ?? 0}/grade-ledger`, Boolean(targetCourseId));
  const saveLedger = useTeacherMutation("PUT", `courses/${targetCourseId ?? 0}/grade-ledger`, async () => {
    setEditingStudentId(null);
    setDraftScores({});
    setExportMessage("Nilai buku nilai (ledger) berhasil disimpan ke server.");
    await Promise.all([ledgerRes.reload(), gradeReport.reload()]);
  });

  const classInfo = (classesRes.data || []).find(item => normalizeClassName(item.name) === group);
  const subjectName = resolveScopedSubjectName(apiCourse, classInfo, targetCourseId, subject, ledgerRes.data?.course_name || undefined);
  const recap = computeScopedRecap(gradeReport.data, targetCourseId, group);
  const ledgerKktp = typeof ledgerRes.data?.kktp === "number" ? ledgerRes.data.kktp : 75;
  const rawComponents = ledgerRes.data?.components?.length
    ? ledgerRes.data.components
    : [
      { key: "tp_01", label: "TP 01" },
      { key: "tp_02", label: "TP 02" },
      { key: "tp_03", label: "TP 03" },
      { key: "quiz_cbt_1", label: "Kuis CBT 1" },
      { key: "sts", label: "STS" },
    ];
  const components = rawComponents.map(normalizeLedgerComponent);

  const ledgerStudents = (ledgerRes.data?.students || []).filter(student => {
    const className = normalizeClassName(student.class_room_name);
    return !className || className === group;
  });

  const allRows = ledgerStudents.map(student => {
    const avg = typeof student.average_score === "number" ? student.average_score : null;
    const rowStatus = avg === null ? "—" : avg >= ledgerKktp ? "Tuntas" : "Remedial";
    return {
      studentId: student.student_id,
      attendanceNumber: student.attendance_number ?? "—",
      nisn: student.nisn || String(student.student_id),
      name: student.name || "—",
      gender: student.gender || "—",
      components: student.components || {},
      average: avg === null ? "—" : avg.toFixed(1),
      predicate: student.predicate || "—",
      status: rowStatus,
    };
  }).filter(row => `${row.name} ${row.nisn}`.toLowerCase().includes(search.toLowerCase()) && (!status || row.status === status));

  const numericAverages = ledgerStudents.map(s => s.average_score).filter((v): v is number => typeof v === "number");
  const average = recap?.average_score !== undefined && recap?.average_score !== null
    ? recap.average_score.toFixed(1)
    : numericAverages.length ? mean(numericAverages).toFixed(1) : "—";
  const ledgerPassed = numericAverages.filter(v => v >= ledgerKktp).length;
  const ledgerFailed = numericAverages.length - ledgerPassed;
  const kktpPassRate = recap?.pass_rate_percent !== undefined && recap?.pass_rate_percent !== null
    ? `${recap.pass_rate_percent}%`
    : numericAverages.length ? `${Math.round((ledgerPassed / numericAverages.length) * 1000) / 10}%` : "—";
  const kktpNote = recap && recap.graded_count > 0
    ? `${recap.passed_count} tuntas dari ${recap.graded_count} dinilai`
    : numericAverages.length ? `${ledgerPassed} tuntas dari ${numericAverages.length} siswa` : "—";
  const failedCount = recap && recap.graded_count > 0
    ? `${recap.failed_count} Siswa`
    : numericAverages.length ? `${ledgerFailed} Siswa` : "—";

  const editingRow = allRows.find(row => row.studentId === editingStudentId);

  function handleExportExcel() {
    setExporting(true);
    setExportMessage("");
    setExportError("");
    try {
      const slug = subjectName !== "—" ? `${subjectName.toLowerCase().replace(/[^a-z0-9]+/g, "_")}_` : "";
      const headers = ["Absen", "NISN", "Nama Siswa", ...components.map(c => c.label), "Nilai Rapor", "Predikat", "Status"];
      const bodyRows = allRows.map(row => [
        row.attendanceNumber,
        row.nisn,
        row.name,
        ...components.map(comp => (typeof row.components[comp.key] === "number" ? (row.components[comp.key] as number) : "—")),
        row.average,
        row.predicate,
        row.status,
      ]);
      exportXlsx(`buku_nilai_${slug}${group}`, [headers, ...bodyRows], `Nilai ${group}`);
      setExportMessage("Berkas Excel buku nilai berhasil diunduh sesuai pratinjau.");
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "Buku nilai Excel belum dapat diunduh. Silakan coba lagi.");
    } finally {
      setExporting(false);
    }
  }

  return <>
    <Heading
      title="Buku Nilai Siswa"
      description={`Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""} — Pengelolaan asesmen formatif, sumatif, dan kalkulasi nilai rapor.`}
      action={<Button tone="outline" disabled={exporting || !allRows.length} onClick={handleExportExcel}><Solar name="download-minimalistic" />{exporting ? "Mengunduh..." : "Unduh Excel (.xlsx)"}</Button>}
    />
    <Stats items={[
      { label: `Rata-rata Kelas ${group}`, value: average, note: recap && recap.total_submissions > 0 ? `${recap.graded_count} nilai dari ${recap.total_submissions} pengumpulan` : numericAverages.length ? `${numericAverages.length} siswa ternilai` : "—" },
      { label: "Ketuntasan KKTP", value: kktpPassRate, note: kktpNote, icon: "check-circle" },
      { label: "Perlu Perhatian", value: failedCount, note: recap ? `${recap.pending_grading_count} menunggu koreksi` : "—", warning: true },
    ]} />
    {(exportError || saveLedger.error || classesRes.error) && <Notice tone="error">{exportError || fieldErrorMessage(saveLedger.fieldErrors) || saveLedger.error || classesRes.error}</Notice>}
    {exportMessage && !exportError && <Notice tone="success">{exportMessage}</Notice>}
    <ClassTabs subjectId={activeSubjectId} group={group} tab="/nilai" />
    <Card>
      <div className="tg-toolbar">
        <select aria-label="Status ketuntasan" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Semua Status</option>
          <option>Tuntas</option>
          <option>Remedial</option>
        </select>
        <Search value={search} onChange={setSearch} />
        <Button tone="ghost" onClick={() => { setStatus(""); setSearch(""); }}>Reset Filter</Button>
      </div>
    </Card>
    <Card title={`Ledger Nilai Kumulatif${subjectName !== "—" ? ` — ${subjectName} (${group})` : ""}`} description="Rekap nilai dan ketercapaian tujuan pembelajaran">
      <Table headers={["Absen", "NISN", "Nama Siswa", ...components.map(c => c.label), "Nilai Rapor", "Predikat", "Status", "Aksi"]}>
        {allRows.map(row => (
          <tr key={row.studentId}>
            <td>{row.attendanceNumber}</td>
            <td>{row.nisn}</td>
            <td><strong>{row.name}</strong><small>{row.gender}</small></td>
            {components.map(comp => <td key={comp.key}>{typeof row.components[comp.key] === "number" ? row.components[comp.key] : "—"}</td>)}
            <td className="tg-score">{row.average}</td>
            <td><Badge>{row.predicate}</Badge></td>
            <td><Badge tone={row.status === "Tuntas" ? "success" : row.status === "Remedial" ? "warning" : undefined}>{row.status}</Badge></td>
            <td><Button tone="ghost" onClick={() => {
              const nextDraft: Record<string, string> = {};
              components.forEach(comp => {
                const val = row.components[comp.key];
                nextDraft[comp.key] = typeof val === "number" ? String(val) : "";
              });
              setEditingStudentId(row.studentId);
              setDraftScores(nextDraft);
              setError("");
            }}>Edit Nilai</Button></td>
          </tr>
        ))}
      </Table>
      {!allRows.length && <Empty text={courseState.error || courses.error || ledgerRes.error || gradeReport.error || (courseState.loading || courses.loading || ledgerRes.loading || gradeReport.loading ? "Memuat buku nilai..." : undefined)} isError={Boolean(courseState.error || courses.error || ledgerRes.error || gradeReport.error)} reset={() => { setStatus(""); setSearch(""); void courseState.reload(); void courses.reload(); void ledgerRes.reload(); void gradeReport.reload(); }} />}
      <p className="tg-small tg-divider">Menampilkan {allRows.length} siswa</p>
    </Card>
    {editingRow && targetCourseId && <Dialog title={`Edit Nilai — ${editingRow.name}`} onClose={() => { setEditingStudentId(null); setError(""); }}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        const entries = components
          .filter(comp => draftScores[comp.key] !== "" && draftScores[comp.key] !== undefined)
          .map(comp => ({
            student_id: editingRow.studentId,
            component_key: comp.key,
            component_label: comp.label,
            score: Number(draftScores[comp.key]),
          }));
        if (!entries.length) {
          setError("Isi minimal satu komponen nilai sebelum menyimpan.");
          return;
        }
        if (entries.some(entry => Number.isNaN(entry.score) || entry.score < 0 || entry.score > 100)) {
          setError("Setiap nilai harus berada di antara 0 sampai 100.");
          return;
        }
        void saveLedger.run({ entries }, `courses/${targetCourseId}/grade-ledger`);
      }}>
        <div className="tg-form-grid">
          {components.map(comp => (
            <label className="tg-field" key={comp.key}>
              <span>{comp.label}</span>
              <input
                type="number"
                min={0}
                max={100}
                step="any"
                value={draftScores[comp.key] ?? ""}
                onChange={event => setDraftScores(current => ({ ...current, [comp.key]: event.target.value }))}
              />
            </label>
          ))}
        </div>
        {(error || saveLedger.error || Object.keys(saveLedger.fieldErrors).length > 0) && (
          <Notice tone="error">{error || fieldErrorMessage(saveLedger.fieldErrors) || saveLedger.error}</Notice>
        )}
        <div className="tg-actions">
          <Button type="button" tone="outline" onClick={() => setEditingStudentId(null)}>Batal</Button>
          <Button type="submit" disabled={saveLedger.loading}>{saveLedger.loading ? "Menyimpan..." : "Simpan Nilai"}</Button>
        </div>
      </form>
    </Dialog>}
  </>;
}

export function StudentProgress({ subject, group }: { subject: Subject; group: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("");
  const [reminder, setReminder] = useState(false);
  const [remindTitle, setRemindTitle] = useState(`Pengingat Tugas Kelas ${group}`);
  const [remindMessage, setRemindMessage] = useState(`Halo siswa Kelas ${group}, silakan lengkapi materi dan asesmen yang belum selesai. Hubungi guru jika mengalami kendala.`);
  const [remindFeedback, setRemindFeedback] = useState("");
  useAutoDismiss(remindFeedback, () => setRemindFeedback(""));

  const courseState = useTeacherCourse(subject);
  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();
  const apiCourse = courseState.course;
  const targetCourseId = resolveScopedCourseId(apiCourse, courses.data || [], subject, group);
  const submissions = useTeacherResource<TeacherSubmission[]>(targetCourseId ? `submissions?course_ids[]=${targetCourseId}` : "submissions", Boolean(targetCourseId));
  const activeSubjectId = String(targetCourseId ?? subject.id);
  const baseUrl = subjectClassUrl(activeSubjectId, group);
  const progressState = useTeacherCoursesProgress(targetCourseId ? [targetCourseId] : []);
  const diagnosticsRes = useTeacherResource<TeacherCourseDiagnostics>(`courses/${targetCourseId ?? 0}/diagnostics`, Boolean(targetCourseId));
  const sendReminder = useTeacherMutation("POST", `courses/${targetCourseId ?? 0}/remind`, async () => {
    setRemindFeedback("Pengingat berhasil dikirim ke siswa melalui notifikasi LMS.");
    setReminder(false);
  });

  const classInfo = (classesRes.data || []).find(item => normalizeClassName(item.name) === group);
  const subjectName = resolveScopedSubjectName(apiCourse, classInfo, targetCourseId, subject, progressState.data[0]?.course_name);

  const records = targetCourseId
    ? (submissions.data || []).filter(item => submissionClassName(item) === group && submissionCourseId(item) === targetCourseId)
    : [];
  const grouped = new Map<string, TeacherSubmission[]>();
  records.forEach(item => {
    const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`);
    grouped.set(key, [...(grouped.get(key) || []), item]);
  });
  const progressByStudent = new Map<string, { studentId: number; name: string; nisn: string; materialPercent: number; taskPercent: number; materialsCompleted: number; materialsTotal: number; submissionsCount: number; assessmentsTotal: number }>();
  progressState.data.forEach(course => {
    course.students.filter(student => {
      const studentClass = normalizeClassName(student.class_room);
      return !studentClass || studentClass === group;
    }).forEach(student => {
      const key = student.nisn || String(student.student_id);
      const taskPercent = typeof student.assessment_progress_percent === "number"
        ? Math.min(100, Math.round(student.assessment_progress_percent))
        : (course.assessments_total > 0 ? Math.min(100, Math.round(student.submissions_count / course.assessments_total * 100)) : 0);
      progressByStudent.set(key, {
        studentId: student.student_id,
        name: student.name || "—",
        nisn: student.nisn || String(student.student_id),
        materialPercent: Math.round(student.progress_percent),
        taskPercent,
        materialsCompleted: student.materials_completed,
        materialsTotal: course.materials_total,
        submissionsCount: student.submissions_count,
        assessmentsTotal: course.assessments_total,
      });
    });
  });
  const allKeys = [...new Set([...progressByStudent.keys(), ...grouped.keys()])];
  const allRows = allKeys.map(key => {
    const items = grouped.get(key) || [];
    const prog = progressByStudent.get(key);
    const scores = items.filter(item => !item.is_draft_grade && typeof item.score === "number").map(item => item.score as number);
    const latest = [...items].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
    const materialPercent = prog?.materialPercent ?? null;
    const taskPercent = prog?.taskPercent ?? null;
    const rowStatus = materialPercent !== null && taskPercent !== null ? progressStatusLabel(materialPercent, taskPercent) : "—";
    return {
      studentId: prog?.studentId ?? latest?.student?.id,
      id: prog?.nisn || latest?.student?.nisn || key,
      name: prog?.name || latest?.student?.user?.name || "—",
      progress: materialPercent,
      tasks: taskPercent,
      score: scores.length ? mean(scores).toFixed(1) : "—",
      numericScore: scores.length ? mean(scores) : null,
      activity: displayDate(latest?.created_at),
      status: rowStatus,
      items,
    };
  });
  const rows = allRows.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase()) && (!status || student.status === status));
  const materialPercents = allRows.map(r => r.progress).filter((v): v is number => v !== null);
  const taskPercents = allRows.map(r => r.tasks).filter((v): v is number => v !== null);
  const numericScores = allRows.map(r => r.numericScore).filter((v): v is number => v !== null);
  const atRiskRows = allRows.filter(r => r.status === "Perlu Perhatian" || r.status === "Berisiko" || r.status === "Belum Mulai");
  const atRiskCount = atRiskRows.length;
  const selectedRow = allRows.find(row => row.id === selected);
  const troubledModules = diagnosticsRes.data?.troubled_modules || [];
  const error = courseState.error || courses.error || classesRes.error || submissions.error || progressState.error;

  const openReminder = () => {
    const subjectSuffix = subjectName !== "—" ? ` (${subjectName})` : "";
    setRemindTitle(`Pengingat Tugas Kelas ${group}${subjectSuffix}`);
    setRemindMessage(`Halo siswa Kelas ${group}, silakan lengkapi materi dan asesmen${subjectName !== "—" ? ` ${subjectName}` : ""} yang belum selesai. Hubungi guru jika mengalami kendala.`);
    setReminder(true);
  };

  return <>
    <Heading
      hero
      title="Pelacakan Progres Belajar Siswa"
      description={`Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""} — Pantau materi, pengumpulan tugas, dan kendala belajar siswa.`}
      action={<Button disabled={!targetCourseId} onClick={openReminder}>Kirim Pengingat Tugas</Button>}
    />
    {(remindFeedback || sendReminder.error) && <Notice tone={sendReminder.error ? "error" : "success"}>{fieldErrorMessage(sendReminder.fieldErrors) || sendReminder.error || remindFeedback}</Notice>}
    <Stats items={[
      { label: "Penyelesaian Materi", value: materialPercents.length ? `${Math.round(mean(materialPercents))}%` : "—", note: materialPercents.length ? `Rata-rata ${materialPercents.length} siswa` : "—" },
      { label: "Penyelesaian Tugas", value: taskPercents.length ? `${Math.round(mean(taskPercents))}%` : "—", note: taskPercents.length ? `Rata-rata ${taskPercents.length} siswa` : "—" },
      { label: "Rata-rata Asesmen", value: numericScores.length ? mean(numericScores).toFixed(1) : "—", note: numericScores.length ? `${numericScores.length} siswa ternilai` : "—" },
      { label: "Perlu Perhatian", value: allRows.length ? `${atRiskCount} Siswa` : "—", note: "Progres < 75%", warning: true },
    ]} />
    <ClassTabs subjectId={activeSubjectId} group={group} tab="/progres" />
    <Card>
      <div className="tg-toolbar">
        <Search value={search} onChange={setSearch} />
        <select aria-label="Status progres" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Semua Status</option>
          {["Aman", "Perlu Perhatian", "Berisiko", "Belum Mulai"].map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
    </Card>
    <Card title={`Daftar Progres Siswa — Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""}`}>
      <Table headers={["NISN", "Nama Siswa", "Penyelesaian Materi", "Penyelesaian Tugas", "Rata Nilai", "Aktivitas Terakhir", "Status", "Aksi"]}>
        {rows.map(student => (
          <tr key={student.id}>
            <td>{student.id}</td>
            <td><strong>{student.name}</strong></td>
            <td><Progress value={student.progress} label="Penyelesaian materi" emptyLabel="—" /></td>
            <td><Progress value={student.tasks} label="Penyelesaian tugas" emptyLabel="—" /></td>
            <td>{student.score}</td>
            <td>{student.activity}</td>
            <td><Badge tone={student.status === "Aman" ? "success" : student.status === "Berisiko" ? "error" : student.status === "Perlu Perhatian" ? "warning" : undefined}>{student.status}</Badge></td>
            <td><Button tone="ghost" onClick={() => setSelected(student.id)}>Detail</Button></td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty text={error || (courseState.loading || courses.loading || submissions.loading || progressState.loading ? "Memuat progres siswa..." : undefined)} isError={Boolean(error)} reset={() => { setSearch(""); setStatus(""); void courseState.reload(); void courses.reload(); void submissions.reload(); void progressState.reload(); }} />}
      <p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p>
    </Card>
    <Card title="Diagnostik Modul yang Mengalami Kendala" description="Berdasarkan penyelesaian materi dan capaian asesmen formatif">
      {troubledModules.length > 0 ? (
        <>
          <Notice tone="warning">{troubledModules.length} modul/asesmen terdeteksi memiliki tingkat penyelesaian atau ketuntasan rendah.</Notice>
          <div className="tg-grid-3 tg-divider">
            {troubledModules.map((mod, index) => {
              const percent = typeof mod.completion_percent === "number"
                ? Math.round(mod.completion_percent)
                : typeof mod.pass_rate_percent === "number"
                  ? Math.round(mod.pass_rate_percent)
                  : null;
              return (
                <div className="tg-subcard" key={`${mod.type || "mod"}-${mod.id ?? index}`}>
                  <Badge tone="warning">{mod.type || "Modul"}</Badge>
                  <h3>{mod.title}</h3>
                  <h2>{percent !== null ? `${percent}%` : (typeof mod.average_score === "number" ? mod.average_score.toFixed(1) : "—")}</h2>
                  <Progress value={percent} label="Ketuntasan kelas" emptyLabel="—" />
                  {typeof mod.troubled_students_count === "number" && <small>{mod.troubled_students_count} siswa perlu perhatian</small>}
                  {mod.reason && <p className="tg-small">{mod.reason}</p>}
                  <Button tone="ghost" onClick={() => { setStatus(index === 0 ? "Berisiko" : "Perlu Perhatian"); document.getElementById("teacher-content")?.scrollIntoView({ behavior: "smooth" }); }}>Lihat siswa terkendala →</Button>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        diagnosticsRes.error ? (
          <Notice tone="error" role="alert">Data diagnostik belum dapat dimuat. Silakan coba lagi.</Notice>
        ) : (
          <Notice>{diagnosticsRes.loading ? "Menganalisis diagnostik modul..." : "Tidak ada modul yang mengalami kendala signifikan saat ini."}</Notice>
        )
      )}
    </Card>
    {selected && <StudentDetail id={selected} group={group} courseId={targetCourseId} baseUrl={baseUrl} subjectName={subjectName} close={() => setSelected("")} studentName={selectedRow?.name} materialProgress={selectedRow?.progress ?? null} taskProgress={selectedRow?.tasks ?? null} />}
    {reminder && targetCourseId && <Dialog title="Kirim Pengingat Tugas ke Siswa" onClose={() => setReminder(false)}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        const studentIds = atRiskRows.map(r => r.studentId).filter((id): id is number => typeof id === "number");
        void sendReminder.run({
          ...(studentIds.length ? { student_ids: studentIds } : {}),
          title: remindTitle.trim() || `Pengingat Tugas Kelas ${group}`,
          message: remindMessage.trim(),
        }, `courses/${targetCourseId}/remind`);
      }}>
        <label className="tg-field"><span>Judul Pengingat</span><input required value={remindTitle} onChange={event => setRemindTitle(event.target.value)} /></label>
        <label className="tg-field"><span>Isi Pesan Pengingat *</span><textarea required rows={4} value={remindMessage} onChange={event => setRemindMessage(event.target.value)} /></label>
        <Notice>{atRiskRows.length > 0 ? `Pengingat akan dikirim ke ${atRiskRows.length} siswa yang perlu perhatian di Kelas ${group}.` : `Pengingat akan dikirim ke seluruh siswa terdaftar pada mata pelajaran ini.`}</Notice>
        {(sendReminder.error || Object.keys(sendReminder.fieldErrors).length > 0) && (
          <Notice tone="error">{fieldErrorMessage(sendReminder.fieldErrors) || sendReminder.error}</Notice>
        )}
        <div className="tg-actions">
          <Button type="button" tone="outline" onClick={() => setReminder(false)}>Batal</Button>
          <Button type="submit" disabled={sendReminder.loading}>{sendReminder.loading ? "Mengirim..." : "Kirim Pengingat"}</Button>
        </div>
      </form>
    </Dialog>}
  </>;
}
