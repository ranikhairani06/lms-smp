"use client";
import { useState } from "react";
import { Action, Badge, Button, Card, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table, Tabs } from "./ui";
import { classUrl, exportCsv, mean } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourses, useTeacherCoursesProgress, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import {
  courseAllIds,
  courseClassNames,
  courseHasClass,
  courseStudentsCountForClass,
  displayDate,
  downloadTeacherGradesExport,
  downloadTeacherSchedulesExport,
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

function resolveCourseIdForGroup(courses: TeacherCourse[], classes: TeacherClassSummary[], group: string): number | undefined {
  const matchedClass = classes.find(item => normalizeClassName(item.name) === group);
  const classCourseId = matchedClass?.courses?.[0]?.id;
  if (typeof classCourseId === "number") return classCourseId;
  for (const course of courses) {
    const matched = course.course_classes?.find(item => normalizeClassName(item.class_room_name) === group);
    if (matched?.course_id) return matched.course_id;
    if (courseHasClass(course, group)) return course.id;
  }
  return courses[0]?.id;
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

export function ClassList() {
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("");
  const [subject, setSubject] = useState("");
  const [page, setPage] = useState(1);
  const [exportingSchedule, setExportingSchedule] = useState(false);
  const [scheduleMessage, setScheduleMessage] = useState("");
  useAutoDismiss(scheduleMessage, () => setScheduleMessage(""));

  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();
  const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const progressState = useTeacherCoursesProgress([...new Set((courses.data || []).flatMap(course => courseAllIds(course)))]);

  const classList = classesRes.data || [];
  const submissionRows = submissions.data || [];
  const apiClassGroups = classList.map(item => normalizeClassName(item.name)).filter(Boolean);
  const courseGroups = (courses.data || []).flatMap(course => courseClassNames(course)).filter(Boolean);
  const progressGroups = progressState.data.flatMap(course => course.students.map(student => normalizeClassName(student.class_room))).filter(Boolean);
  const reportGroups = (gradeReport.data?.recap_by_class || []).map(recap => normalizeClassName(recap.class_room_name)).filter(name => Boolean(name) && name !== "Tanpa Rombel");
  const availableGroups = [...new Set([...apiClassGroups, ...courseGroups, ...submissionRows.map(submissionClassName).filter(Boolean), ...progressGroups, ...reportGroups])];

  const availableSubjects = [...new Set([
    ...classList.flatMap(item => (item.courses || []).map(c => c.name || "").filter(Boolean)),
    ...(courses.data || []).map(course => course.name).filter(Boolean),
    ...submissionRows.map(item => item.course?.name || item.assessment?.course?.name).filter((name): name is string => Boolean(name)),
    ...progressState.data.map(course => course.course_name).filter(Boolean),
  ])];

  const classInfoFor = (group: string) => classList.find(item => normalizeClassName(item.name) === group);

  const rows = availableGroups.filter(group => {
    const info = classInfoFor(group);
    const matchesSearch = group.toLowerCase().includes(search.toLowerCase()) || (info?.homeroom_teacher?.name || "").toLowerCase().includes(search.toLowerCase());
    const matchesLevel = !level || group.startsWith(level) || String(info?.grade_level ?? "") === level;
    const matchesSubject = !subject
      || (info?.courses || []).some(c => (c.name || "").toLowerCase().includes(subject.toLowerCase()))
      || (courses.data || []).some(course => courseHasClass(course, group) && course.name.toLowerCase().includes(subject.toLowerCase()))
      || submissionRows.some(item => submissionClassName(item) === group && (item.course?.name || item.assessment?.course?.name || "").toLowerCase().includes(subject.toLowerCase()))
      || progressState.data.some(course => course.course_name.toLowerCase().includes(subject.toLowerCase()) && course.students.some(student => normalizeClassName(student.class_room) === group));
    return matchesSearch && matchesLevel && matchesSubject;
  });

  const maxPage = Math.max(1, Math.ceil(rows.length / 6));
  const visible = rows.slice((Math.min(page, maxPage) - 1) * 6, Math.min(page, maxPage) * 6);
  const needsGrading = submissionRows.filter(item => typeof item.score !== "number").length;
  const totalStudentsFromClasses = classList.reduce((sum, item) => sum + (item.students_count ?? 0), 0);
  const totalStudents = totalStudentsFromClasses || new Set(progressState.data.flatMap(course => course.students.map(student => student.student_id))).size;
  const error = classesRes.error || courses.error || submissions.error || progressState.error || gradeReport.error;
  const groupSubmissions = (group: string) => submissionRows.filter(item => submissionClassName(item) === group);
  const groupStudentCount = (group: string) => {
    const info = classInfoFor(group);
    if (typeof info?.students_count === "number") return info.students_count;
    const fromProgress = new Set(progressState.data.flatMap(course => course.students.filter(student => normalizeClassName(student.class_room) === group).map(student => student.student_id))).size;
    if (fromProgress > 0) return fromProgress;
    const fromCourse = (courses.data || []).map(course => courseStudentsCountForClass(course, group)).find((count): count is number => typeof count === "number");
    return fromCourse ?? 0;
  };
  const groupRecap = (group: string) => gradeReport.data?.recap_by_class.find(recap => normalizeClassName(recap.class_room_name) === group);
  const academicYearName = courses.academicYear?.name || (courses.data || [])[0]?.academic_year?.name || "—";

  async function handleExportSchedules() {
    setExportingSchedule(true);
    setScheduleMessage("");
    try {
      await downloadTeacherSchedulesExport();
      setScheduleMessage("Berkas Excel rekap jadwal mengajar berhasil diunduh.");
    } catch (cause) {
      setScheduleMessage(cause instanceof Error ? cause.message : "Rekap jadwal mengajar belum dapat diunduh.");
    } finally {
      setExportingSchedule(false);
    }
  }

  return <>
    <Heading
      title="Kelas yang Diampu"
      description={`Daftar rombongan belajar tahun ajaran ${academicYearName}. Kelola pembelajaran dan pantau ketuntasan KKTP.`}
      action={<Button tone="outline" disabled={exportingSchedule} onClick={() => void handleExportSchedules()}><Solar name="download-minimalistic" />{exportingSchedule ? "Mengunduh..." : "Unduh Rekap Jadwal (.xlsx)"}</Button>}
    />
    {scheduleMessage && <Notice>{scheduleMessage}</Notice>}
    <Stats items={[
      { label: "Cakupan Mengajar", value: `${rows.length} Rombel`, note: `${totalStudents || "—"} siswa aktif · Kelas 7, 8, & 9`, icon: "users-group-rounded" },
      { label: "Tugas Perlu Dinilai", value: `${needsGrading} Berkas`, note: needsGrading > 0 ? "Menunggu penilaian guru" : "Semua tugas sudah dinilai", warning: true },
    ]} />
    <Card>
      <div className="tg-toolbar">
        <Search value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Cari nama rombel atau wali kelas..." />
        <select aria-label="Tingkat kelas" value={level} onChange={event => { setLevel(event.target.value); setPage(1); }}>
          <option value="">Semua Tingkat</option>
          {[7, 8, 9].map(value => <option value={value} key={value}>Kelas {value}</option>)}
        </select>
        <select aria-label="Mata pelajaran kelas" value={subject} onChange={event => { setSubject(event.target.value); setPage(1); }}>
          <option value="">Semua Mapel Diampu</option>
          {availableSubjects.map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
    </Card>
    <div className="tg-grid-3">
      {visible.map(group => {
        const info = classInfoFor(group);
        const items = groupSubmissions(group);
        const recap = groupRecap(group);
        const studentCount = groupStudentCount(group);
        const coursesForGroup = [...new Set([
          ...(info?.courses || []).map(c => c.name || "").filter(Boolean),
          ...(courses.data || []).filter(course => courseHasClass(course, group)).map(course => course.name),
          ...items.map(item => item.course?.name || item.assessment?.course?.name).filter((name): name is string => Boolean(name)),
          ...progressState.data.filter(course => course.students.some(student => normalizeClassName(student.class_room) === group)).map(course => course.course_name),
        ])];
        const firstSchedule = info?.schedules?.[0];
        const scheduleLabel = firstSchedule
          ? `${firstSchedule.day_name || `Hari ${firstSchedule.day_of_week}`}, ${firstSchedule.start_time.slice(0, 5)}–${firstSchedule.end_time.slice(0, 5)}`
          : "—";
        const roomLabel = info?.room_name || firstSchedule?.room_name || "—";
        const homeroomLabel = info?.homeroom_teacher?.name || "—";
        const pending = recap?.pending_grading_count ?? items.filter(item => typeof item.score !== "number").length;
        const scores = items.filter(item => typeof item.score === "number").map(item => item.score as number);
        const average = recap?.average_score !== undefined && recap?.average_score !== null ? recap.average_score.toFixed(1) : scores.length ? mean(scores).toFixed(1) : "—";
        return <Card key={group}>
          <div className="tg-stack">
            <div className="tg-between">
              <Badge>{coursesForGroup[0] || "—"}</Badge>
              <Badge tone={pending ? "warning" : "success"}>{pending ? `${pending} Perlu Dinilai` : "Tugas Dinilai"}</Badge>
            </div>
            <h2>Kelas {group}</h2>
            <div className="tg-stack tg-small">
              <div className="tg-inline"><Solar name="users-group-rounded" />{studentCount || "—"} Siswa Terdaftar</div>
              <div className="tg-inline"><Solar name="user" />Wali: {homeroomLabel}</div>
              <div className="tg-inline"><Solar name="clock-circle" />{scheduleLabel}</div>
              <div className="tg-inline"><Solar name="home-2" />{roomLabel}</div>
            </div>
            <div className="tg-between tg-divider">
              <div><small>Rata-rata Kelas</small><h3>{average}</h3></div>
              <Action href={classUrl(group)}>Buka Kelas →</Action>
            </div>
          </div>
        </Card>;
      })}
    </div>
    {!rows.length && <Card><Empty text={error || (classesRes.loading || courses.loading || submissions.loading || progressState.loading ? "Memuat data kelas..." : "Tidak ada kelas yang sesuai.")} reset={() => { setSearch(""); setLevel(""); setSubject(""); void classesRes.reload(); void courses.reload(); void submissions.reload(); void progressState.reload(); }} /></Card>}
    <Card>
      <div className="tg-between">
        <small>Menampilkan {visible.length} dari {rows.length} rombel</small>
        <div className="tg-pages">
          {Array.from({ length: maxPage }, (_, index) => <button key={index} aria-label={`Halaman kelas ${index + 1}`} aria-current={page === index + 1 ? "page" : undefined} onClick={() => setPage(index + 1)}>{index + 1}</button>)}
        </div>
      </div>
    </Card>
  </>;
}

export function ClassTabs({ group, tab = "" }: { group: string; tab?: string }) {
  const base = classUrl(group);
  return <Tabs active={base + tab} items={[
    { label: "Daftar Siswa", href: base },
    { label: "Buku Nilai Siswa", href: base + "/nilai" },
    { label: "Progres Siswa", href: base + "/progres" },
  ]} />;
}

export function StudentDetail({ id, close, group, materialProgress = null, taskProgress = null, studentName }: { id: string; close: () => void; group: string; materialProgress?: number | null; taskProgress?: number | null; studentName?: string }) {
  const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const submission = (resource.data || []).filter(item => String(item.student?.nisn || item.student?.id) === id && submissionClassName(item) === group).sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  const name = studentName || (submission ? (submission.student?.user?.name || "—") : "—");
  return <Dialog title={name} onClose={close}>
    <div className="tg-stack tg-divider">
      <p>NISN: {submission?.student?.nisn || id || "—"} · Kelas {group}</p>
      <Progress value={materialProgress} label="Penyelesaian materi" emptyLabel="—" />
      <Progress value={taskProgress} label="Penyelesaian tugas" emptyLabel="—" />
      <Notice>Aktivitas terakhir: {displayDate(submission?.created_at)}</Notice>
      <Action href={classUrl(group) + "/nilai"}>Buka Buku Nilai</Action>
    </div>
  </Dialog>;
}

export function ClassDetail({ group }: { group: string; teacher?: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("");
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [agendaTitle, setAgendaTitle] = useState("");
  const [agendaDate, setAgendaDate] = useState("");
  const [agendaType, setAgendaType] = useState<"learning" | "exam" | "assignment" | "event">("learning");
  const [agendaRoom, setAgendaRoom] = useState("");
  const [agendaDesc, setAgendaDesc] = useState("");
  const [agendaMessage, setAgendaMessage] = useState("");
  useAutoDismiss(agendaMessage, () => setAgendaMessage(""));

  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const courses = useTeacherCourses();
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const progressState = useTeacherCoursesProgress([...new Set((courses.data || []).flatMap(course => courseAllIds(course)))]);

  const classInfo = (classesRes.data || []).find(item => normalizeClassName(item.name) === group);
  const classRoomId = classInfo?.id;
  const agendasRes = useTeacherResource<TeacherClassAgenda[]>(`classes/${classRoomId ?? 0}/agendas?status=all`, Boolean(classRoomId));
  const createAgenda = useTeacherMutation("POST", `classes/${classRoomId ?? 0}/agendas`, async () => {
    setAgendaOpen(false);
    setAgendaTitle("");
    setAgendaDate("");
    setAgendaRoom("");
    setAgendaDesc("");
    setAgendaMessage("Agenda belajar berhasil ditambahkan.");
    await agendasRes.reload();
  });
  const deleteAgenda = useTeacherMutation("DELETE", "agendas/0", async () => {
    setAgendaMessage("Agenda belajar berhasil dihapus.");
    await agendasRes.reload();
  });

  const records = (resource.data || []).filter(item => submissionClassName(item) === group);
  const studentsById = new Map<string, TeacherSubmission[]>();
  records.forEach(item => {
    const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`);
    studentsById.set(key, [...(studentsById.get(key) || []), item]);
  });
  const progressByStudent = new Map<string, { name: string; nisn: string; materialPercent: number; taskPercent: number }>();
  progressState.data.forEach(course => {
    course.students.filter(student => normalizeClassName(student.class_room) === group).forEach(student => {
      const key = student.nisn || String(student.student_id);
      const taskPercent = course.assessments_total > 0 ? Math.min(100, Math.round(student.submissions_count / course.assessments_total * 100)) : 0;
      const existing = progressByStudent.get(key);
      if (!existing) {
        progressByStudent.set(key, { name: student.name || "—", nisn: student.nisn || String(student.student_id), materialPercent: Math.round(student.progress_percent), taskPercent });
      } else {
        progressByStudent.set(key, { ...existing, materialPercent: Math.round((existing.materialPercent + student.progress_percent) / 2), taskPercent: Math.round((existing.taskPercent + taskPercent) / 2) });
      }
    });
  });
  const allKeys = [...new Set([...progressByStudent.keys(), ...studentsById.keys()])];
  const allRows = allKeys.map(key => {
    const items = studentsById.get(key) || [];
    const prog = progressByStudent.get(key);
    const scored = items.filter(item => typeof item.score === "number").map(item => item.score as number);
    const passing = items.find(item => typeof item.score === "number" && typeof item.assessment?.passing_score === "number");
    const rowStatus = passing && typeof passing.score === "number" && typeof passing.assessment?.passing_score === "number"
      ? (passing.score >= passing.assessment.passing_score ? "Tuntas" : "Remedial")
      : "—";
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
  const courseIds = new Set(records.map(item => item.course?.id || item.assessment?.course?.id).filter((id): id is number => typeof id === "number"));
  const progressCourse = progressState.data.find(course => course.students.some(student => normalizeClassName(student.class_room) === group));
  const course = (courses.data || []).find(item => courseHasClass(item, group) || courseAllIds(item).some(id => courseIds.has(id) || id === progressCourse?.course_id));
  const targetCourseId = resolveCourseIdForGroup(courses.data || [], classesRes.data || [], group);
  const subjectName = classInfo?.courses?.[0]?.name || course?.name || progressCourse?.course_name || records[0]?.assessment?.course?.name || records[0]?.course?.name || "—";
  const recap = gradeReport.data?.recap_by_class.find(item => normalizeClassName(item.class_room_name) === group);
  const avgMaterialProgress = allRows.filter(r => r.materialPercent !== null).length
    ? Math.round(mean(allRows.filter(r => r.materialPercent !== null).map(r => r.materialPercent as number)))
    : null;
  const selectedRow = allRows.find(row => row.id === selected);
  const error = classesRes.error || resource.error || courses.error || progressState.error || gradeReport.error || agendasRes.error;
  const academicYearName = courses.academicYear?.name || course?.academic_year?.name || "—";
  const agendas = agendasRes.data || [];

  return <>
    <Heading title={`Detail Rombongan Belajar: Kelas ${group}`} description={`Tingkat ${group[0]} · ${formatSemesterName(courses.semester)} TA ${academicYearName}${classInfo?.homeroom_teacher?.name ? ` · Wali Kelas: ${classInfo.homeroom_teacher.name}` : ""}`} />
    <Card>
      <div className="tg-grid-3">
        {[
          ["Nama Kelas", `${group}${classInfo?.room_name ? ` (${classInfo.room_name})` : ""}`],
          ["Mata Pelajaran", subjectName],
          ["Jumlah Siswa", (classInfo?.students_count ?? allRows.length) ? `${classInfo?.students_count ?? allRows.length} Siswa` : "—"],
        ].map(([label, value]) => <div key={label}><span className="tg-label">{label}</span><h3>{value}</h3></div>)}
      </div>
    </Card>
    <ClassTabs group={group} />
    {(agendaMessage || createAgenda.error || deleteAgenda.error) && <Notice tone={createAgenda.error || deleteAgenda.error ? "error" : "success"}>{fieldErrorMessage(createAgenda.fieldErrors) || createAgenda.error || deleteAgenda.error || agendaMessage}</Notice>}
    <div className="tg-columns">
      <Card
        title={`Daftar Siswa Kelas ${group}`}
        description="Kelola capaian belajar dan data asesmen individual"
        action={<Button tone="outline" onClick={() => exportCsv(`siswa-${group}`, [["NISN", "Nama", "Kelas"], ...rows.map(row => [row.id, row.name, group])])}>Ekspor Kelas</Button>}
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
          {!rows.length && <Empty text={error || (resource.loading || courses.loading || progressState.loading ? "Memuat daftar siswa..." : undefined)} />}
        </div>
        <p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p>
      </Card>
      <aside className="tg-stack">
        <Card title="Rangkuman Semester" description={`Progres pembelajaran Kelas ${group}`}>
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
                  <Button tone="ghost" disabled={deleteAgenda.loading} onClick={() => void deleteAgenda.run(undefined, `agendas/${agenda.id}`)}>Hapus</Button>
                </div>
                <p className="tg-small">{displayDate(agenda.scheduled_at)}{agenda.room_name ? ` · ${agenda.room_name}` : ""}</p>
                {agenda.description && <p className="tg-small">{agenda.description}</p>}
                {agenda.agenda_type && <Badge tone={agenda.agenda_type === "exam" ? "warning" : "info"}>{agenda.agenda_type}</Badge>}
              </div>
            ))}
            {!agendas.length && <p className="tg-small">{agendasRes.loading ? "Memuat agenda..." : "Belum ada agenda belajar terjadwal."}</p>}
            <Button tone="outline" disabled={!classRoomId} onClick={() => setAgendaOpen(true)}>+ Tambah Agenda Belajar</Button>
          </div>
        </Card>
      </aside>
    </div>
    {selected && <StudentDetail id={selected} close={() => setSelected("")} group={group} studentName={selectedRow?.name} materialProgress={selectedRow?.materialPercent ?? null} taskProgress={selectedRow?.taskPercent ?? null} />}
    {agendaOpen && classRoomId && <Dialog title="Tambah Agenda Belajar" onClose={() => setAgendaOpen(false)}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        if (!agendaTitle.trim() || !agendaDate) return;
        void createAgenda.run({
          title: agendaTitle.trim(),
          scheduled_at: new Date(agendaDate).toISOString(),
          ...(targetCourseId ? { course_id: targetCourseId } : {}),
          agenda_type: agendaType,
          ...(agendaRoom.trim() ? { room_name: agendaRoom.trim() } : {}),
          ...(agendaDesc.trim() ? { description: agendaDesc.trim() } : {}),
        }, `classes/${classRoomId}/agendas`);
      }}>
        <label className="tg-field"><span>Judul Agenda *</span><input required maxLength={120} value={agendaTitle} onChange={event => setAgendaTitle(event.target.value)} placeholder="Contoh: Praktikum Jaringan LAN" /></label>
        <div className="tg-form-grid">
          <label className="tg-field"><span>Waktu Agenda *</span><input required type="datetime-local" value={agendaDate} onChange={event => setAgendaDate(event.target.value)} /></label>
          <label className="tg-field"><span>Jenis Agenda</span><select value={agendaType} onChange={event => setAgendaType(event.target.value as "learning" | "exam" | "assignment" | "event")}><option value="learning">Pembelajaran</option><option value="assignment">Tugas</option><option value="exam">Ujian</option><option value="event">Kegiatan</option></select></label>
        </div>
        <label className="tg-field"><span>Ruangan (Opsional)</span><input value={agendaRoom} onChange={event => setAgendaRoom(event.target.value)} placeholder="Contoh: Lab Komputer 1" /></label>
        <label className="tg-field"><span>Catatan (Opsional)</span><textarea rows={2} value={agendaDesc} onChange={event => setAgendaDesc(event.target.value)} /></label>
        <div className="tg-actions"><Button type="button" tone="outline" onClick={() => setAgendaOpen(false)}>Batal</Button><Button type="submit" disabled={createAgenda.loading}>{createAgenda.loading ? "Menyimpan..." : "Simpan Agenda"}</Button></div>
      </form>
    </Dialog>}
  </>;
}

export function Gradebook({ group }: { group: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [editingStudentId, setEditingStudentId] = useState<number | null>(null);
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportMessage, setExportMessage] = useState("");
  useAutoDismiss(error, () => setError(""));
  useAutoDismiss(exportMessage, () => setExportMessage(""));

  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const targetCourseId = resolveCourseIdForGroup(courses.data || [], classesRes.data || [], group);
  const ledgerRes = useTeacherResource<TeacherGradeLedger>(`courses/${targetCourseId ?? 0}/grade-ledger`, Boolean(targetCourseId));
  const saveLedger = useTeacherMutation("PUT", `courses/${targetCourseId ?? 0}/grade-ledger`, async () => {
    setEditingStudentId(null);
    setDraftScores({});
    setExportMessage("Nilai buku nilai (ledger) berhasil disimpan ke server.");
    await Promise.all([ledgerRes.reload(), gradeReport.reload()]);
  });

  const recap = gradeReport.data?.recap_by_class.find(item => normalizeClassName(item.class_room_name) === group);
  const rawComponents = ledgerRes.data?.components?.length
    ? ledgerRes.data.components
    : [
      { key: "tp_01", label: "TP 01" },
      { key: "tp_02", label: "TP 02" },
      { key: "tp_03", label: "TP 03" },
      { key: "kuis_cbt_1", label: "Kuis CBT 1" },
      { key: "sts", label: "STS" },
    ];
  const components = rawComponents.map(normalizeLedgerComponent);

  const ledgerStudents = (ledgerRes.data?.students || []).filter(student => {
    const className = normalizeClassName(student.class_room_name);
    return !className || className === group;
  });

  const allRows = ledgerStudents.map(student => {
    const avg = typeof student.average_score === "number" ? student.average_score : null;
    const rowStatus = avg === null ? "—" : avg >= 75 ? "Tuntas" : "Remedial";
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
  const kktpPassRate = recap?.pass_rate_percent !== undefined && recap?.pass_rate_percent !== null ? `${recap.pass_rate_percent}%` : "—";
  const kktpNote = recap ? `${recap.passed_count} tuntas dari ${recap.graded_count} dinilai` : "—";
  const failedCount = recap ? `${recap.failed_count} Siswa` : "—";

  const editingRow = allRows.find(row => row.studentId === editingStudentId);

  async function handleExportExcel() {
    setExporting(true);
    setExportMessage("");
    try {
      await downloadTeacherGradesExport({ class_room_id: recap?.class_room_id ?? undefined, course_id: targetCourseId }, `rekap_nilai_${group}.xlsx`);
      setExportMessage("Berkas Excel rekap nilai berhasil diunduh.");
    } catch (cause) {
      setExportMessage(cause instanceof Error ? cause.message : "Rekap nilai Excel belum dapat diunduh.");
    } finally {
      setExporting(false);
    }
  }

  return <>
    <Heading
      title="Buku Nilai Siswa"
      description="Pengelolaan asesmen formatif, sumatif, dan kalkulasi nilai rapor."
      action={<Button tone="outline" disabled={exporting} onClick={() => void handleExportExcel()}><Solar name="download-minimalistic" />{exporting ? "Mengunduh..." : "Unduh Excel (.xlsx)"}</Button>}
    />
    <Stats items={[
      { label: `Rata-rata Kelas ${group}`, value: average, note: recap ? `${recap.graded_count} nilai dari ${recap.total_submissions} pengumpulan` : numericAverages.length ? `${numericAverages.length} siswa ternilai` : "—" },
      { label: "Ketuntasan KKTP", value: kktpPassRate, note: kktpNote, icon: "check-circle" },
      { label: "Perlu Perhatian", value: failedCount, note: recap ? `${recap.pending_grading_count} menunggu koreksi` : "—", warning: true },
    ]} />
    {(exportMessage || saveLedger.error) && <Notice tone={saveLedger.error ? "error" : "success"}>{fieldErrorMessage(saveLedger.fieldErrors) || saveLedger.error || exportMessage}</Notice>}
    <ClassTabs group={group} tab="/nilai" />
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
    <Card title="Ledger Nilai Kumulatif" description="Rekap nilai dan ketercapaian tujuan pembelajaran">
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
      {!allRows.length && <Empty text={courses.error || ledgerRes.error || gradeReport.error || (courses.loading || ledgerRes.loading || gradeReport.loading ? "Memuat buku nilai..." : undefined)} reset={() => { setStatus(""); setSearch(""); void courses.reload(); void ledgerRes.reload(); void gradeReport.reload(); }} />}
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
        {error && <p role="alert">{error}</p>}
        <div className="tg-actions">
          <Button type="button" tone="outline" onClick={() => setEditingStudentId(null)}>Batal</Button>
          <Button type="submit" disabled={saveLedger.loading}>{saveLedger.loading ? "Menyimpan..." : "Simpan Nilai"}</Button>
        </div>
      </form>
    </Dialog>}
  </>;
}

export function StudentProgress({ group }: { group: string }) {
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("");
  const [reminder, setReminder] = useState(false);
  const [remindTitle, setRemindTitle] = useState(`Pengingat Tugas Kelas ${group}`);
  const [remindMessage, setRemindMessage] = useState(`Halo siswa Kelas ${group}, silakan lengkapi materi dan asesmen yang belum selesai. Hubungi guru jika mengalami kendala.`);
  const [remindFeedback, setRemindFeedback] = useState("");
  useAutoDismiss(remindFeedback, () => setRemindFeedback(""));

  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();
  const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const progressState = useTeacherCoursesProgress([...new Set((courses.data || []).flatMap(course => courseAllIds(course)))]);
  const targetCourseId = resolveCourseIdForGroup(courses.data || [], classesRes.data || [], group);
  const diagnosticsRes = useTeacherResource<TeacherCourseDiagnostics>(`courses/${targetCourseId ?? 0}/diagnostics`, Boolean(targetCourseId));
  const sendReminder = useTeacherMutation("POST", `courses/${targetCourseId ?? 0}/remind`, async () => {
    setRemindFeedback("Pengingat berhasil dikirim ke siswa melalui notifikasi LMS.");
    setReminder(false);
  });

  const records = (submissions.data || []).filter(item => submissionClassName(item) === group);
  const grouped = new Map<string, TeacherSubmission[]>();
  records.forEach(item => {
    const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`);
    grouped.set(key, [...(grouped.get(key) || []), item]);
  });
  const progressByStudent = new Map<string, { studentId: number; name: string; nisn: string; materialPercent: number; taskPercent: number; materialsCompleted: number; materialsTotal: number; submissionsCount: number; assessmentsTotal: number }>();
  progressState.data.forEach(course => {
    course.students.filter(student => normalizeClassName(student.class_room) === group).forEach(student => {
      const key = student.nisn || String(student.student_id);
      const taskPercent = course.assessments_total > 0 ? Math.min(100, Math.round(student.submissions_count / course.assessments_total * 100)) : 0;
      const existing = progressByStudent.get(key);
      if (!existing) {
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
      } else {
        const materialsCompleted = existing.materialsCompleted + student.materials_completed;
        const materialsTotal = existing.materialsTotal + course.materials_total;
        const submissionsCount = existing.submissionsCount + student.submissions_count;
        const assessmentsTotal = existing.assessmentsTotal + course.assessments_total;
        progressByStudent.set(key, {
          ...existing,
          materialsCompleted,
          materialsTotal,
          submissionsCount,
          assessmentsTotal,
          materialPercent: materialsTotal > 0 ? Math.round(materialsCompleted / materialsTotal * 100) : 0,
          taskPercent: assessmentsTotal > 0 ? Math.min(100, Math.round(submissionsCount / assessmentsTotal * 100)) : 0,
        });
      }
    });
  });
  const allKeys = [...new Set([...progressByStudent.keys(), ...grouped.keys()])];
  const allRows = allKeys.map(key => {
    const items = grouped.get(key) || [];
    const prog = progressByStudent.get(key);
    const scores = items.filter(item => typeof item.score === "number").map(item => item.score as number);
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
  const error = courses.error || submissions.error || progressState.error;

  return <>
    <Heading
      hero
      title="Pelacakan Progres Belajar Siswa"
      description="Pantau materi, pengumpulan tugas, dan kendala belajar siswa."
      action={<Button disabled={!targetCourseId} onClick={() => setReminder(true)}>Kirim Pengingat Tugas</Button>}
    />
    {(remindFeedback || sendReminder.error) && <Notice tone={sendReminder.error ? "error" : "success"}>{fieldErrorMessage(sendReminder.fieldErrors) || sendReminder.error || remindFeedback}</Notice>}
    <Stats items={[
      { label: "Penyelesaian Materi", value: materialPercents.length ? `${Math.round(mean(materialPercents))}%` : "—", note: materialPercents.length ? `Rata-rata ${materialPercents.length} siswa` : "—" },
      { label: "Penyelesaian Tugas", value: taskPercents.length ? `${Math.round(mean(taskPercents))}%` : "—", note: taskPercents.length ? `Rata-rata ${taskPercents.length} siswa` : "—" },
      { label: "Rata-rata Asesmen", value: numericScores.length ? mean(numericScores).toFixed(1) : "—", note: numericScores.length ? `${numericScores.length} siswa ternilai` : "—" },
      { label: "Perlu Perhatian", value: allRows.length ? `${atRiskCount} Siswa` : "—", note: "Progres < 75%", warning: true },
    ]} />
    <ClassTabs group={group} tab="/progres" />
    <Card>
      <div className="tg-toolbar">
        <Search value={search} onChange={setSearch} />
        <select aria-label="Status progres" value={status} onChange={event => setStatus(event.target.value)}>
          <option value="">Semua Status</option>
          {["Aman", "Perlu Perhatian", "Berisiko", "Belum Mulai"].map(value => <option key={value}>{value}</option>)}
        </select>
      </div>
    </Card>
    <Card title={`Daftar Progres Siswa — Kelas ${group}`}>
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
      {!rows.length && <Empty text={error || (courses.loading || submissions.loading || progressState.loading ? "Memuat progres siswa..." : undefined)} reset={() => { setSearch(""); setStatus(""); void courses.reload(); void submissions.reload(); void progressState.reload(); }} />}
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
                  {mod.reason && <p className="tg-small">{mod.reason}</p>}
                  <Button tone="ghost" onClick={() => { setStatus(index === 0 ? "Berisiko" : "Perlu Perhatian"); document.getElementById("teacher-content")?.scrollIntoView({ behavior: "smooth" }); }}>Lihat siswa terkendala →</Button>
                </div>
              );
            })}
          </div>
        </>
      ) : (
        <Notice>{diagnosticsRes.loading ? "Menganalisis diagnostik modul..." : "Tidak ada modul yang mengalami kendala signifikan saat ini."}</Notice>
      )}
    </Card>
    {selected && <StudentDetail id={selected} group={group} close={() => setSelected("")} studentName={selectedRow?.name} materialProgress={selectedRow?.progress ?? null} taskProgress={selectedRow?.tasks ?? null} />}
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
        <div className="tg-actions">
          <Button type="button" tone="outline" onClick={() => setReminder(false)}>Batal</Button>
          <Button type="submit" disabled={sendReminder.loading}>{sendReminder.loading ? "Mengirim..." : "Kirim Pengingat"}</Button>
        </div>
      </form>
    </Dialog>}
  </>;
}
