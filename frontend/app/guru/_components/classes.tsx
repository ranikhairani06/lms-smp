"use client";
import { useState } from "react";
import { Action, Badge, Button, Card, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table, Tabs } from "./ui";
import { exportXlsx, mean, subjectClassUrl, subjectUrl, type Subject } from "./data";
import { useTeacherCourse, useTeacherCourses, useTeacherCoursesProgress, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import {
  courseForSubject,
  displayDate,
  fieldErrorMessage,
  formatSemesterName,
  submissionClassName,
  type TeacherClassSummary,
  type TeacherCourse,
  type TeacherCourseDiagnostics,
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
  const [selected, setSelected] = useState("");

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
    const submitted = items.filter(item => item.status === "submitted" || item.status === "auto_submitted" || item.status === "graded");
    const rowStatus = items.some(item => item.status === "in_progress")
      ? "Sedang mengerjakan"
      : submitted.some(item => item.is_draft_grade || typeof item.score !== "number")
        ? "Menunggu penilaian"
        : prog?.taskPercent === 100
          ? "Semua tugas dikumpulkan"
          : submitted.length || (prog?.taskPercent ?? 0) > 0
            ? "Sebagian tugas dikumpulkan"
            : "Belum mengumpulkan";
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
  const rows = allRows.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase()));
  const progressCourse = progressState.data[0];
  const subjectName = resolveScopedSubjectName(apiCourse, classInfo, targetCourseId, subject, progressCourse?.course_name);
  const recap = computeScopedRecap(gradeReport.data, targetCourseId, group);
  const avgMaterialProgress = allRows.filter(r => r.materialPercent !== null).length
    ? Math.round(mean(allRows.filter(r => r.materialPercent !== null).map(r => r.materialPercent as number)))
    : null;
  const selectedRow = allRows.find(row => row.id === selected);
  const error = courseState.error || classesRes.error || resource.error || courses.error || progressState.error || gradeReport.error;
  const academicYearName = courses.academicYear?.name || apiCourse?.academic_year?.name || "—";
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
          ["Nama Kelas", group],
          ["Mata Pelajaran", subjectName],
          ["Jumlah Siswa", studentsCount ? `${studentsCount} Siswa` : "—"],
        ].map(([label, value]) => <div key={label}><span className="tg-label">{label}</span><h3>{value}</h3></div>)}
      </div>
    </Card>
    <ClassTabs subjectId={activeSubjectId} group={group} />
    <div className="tg-columns">
      <Card
        title={`Daftar Siswa Kelas ${group}${subjectName !== "—" ? ` — ${subjectName}` : ""}`}
        description="Data pengumpulan tugas siswa di kelas ini"
        action={<Button tone="outline" onClick={() => exportXlsx(`siswa-${group}-${subjectName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, [["No", "NISN", "Nama Siswa", "Rata Tugas", "Status"], ...rows.map((row, index) => [index + 1, row.id, row.name, row.averageTask, row.status])], "Daftar Siswa")}>Ekspor Kelas (XLSX)</Button>}
      >
        <div className="tg-toolbar">
          <Search value={search} onChange={setSearch} />
        </div>
        <div className="tg-divider">
          <Table headers={["No", "NISN", "Nama Siswa", "Rata Tugas", "Status", "Aksi"]}>
            {rows.map((student, index) => <tr key={student.id}>
              <td>{index + 1}</td>
              <td>{student.id}</td>
              <td><strong>{student.name}</strong></td>
              <td className="tg-score">{student.averageTask}</td>
              <td>{student.status}</td>
              <td><Button tone="ghost" onClick={() => setSelected(student.id)}>Detail</Button></td>
            </tr>)}
          </Table>
          {!rows.length && <Empty text={error || (courseState.loading || resource.loading || courses.loading || progressState.loading ? "Memuat daftar siswa..." : undefined)} isError={Boolean(error)} reset={error ? () => { void courseState.reload(); void classesRes.reload(); void resource.reload(); void courses.reload(); void progressState.reload(); void gradeReport.reload(); } : undefined} />}
        </div>
        <p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p>
      </Card>
      <aside className="tg-stack">
        <Card title="Rangkuman Semester" description={`Progres pembelajaran Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""}`}>
          <div className="tg-stack">
            <Progress value={avgMaterialProgress} label="Progres pembelajaran" emptyLabel="—" />
            <div>
              <div className="tg-subcard tg-soft"><small>Rata-rata Nilai</small><h2>{recap?.average_score !== undefined && recap?.average_score !== null ? recap.average_score.toFixed(1) : "—"}</h2></div>
            </div>
          </div>
        </Card>
      </aside>
    </div>
    {selected && <StudentDetail id={selected} close={() => setSelected("")} group={group} courseId={targetCourseId} baseUrl={baseUrl} subjectName={subjectName} studentName={selectedRow?.name} materialProgress={selectedRow?.materialPercent ?? null} taskProgress={selectedRow?.taskPercent ?? null} />}
  </>;
}

export function Gradebook({ subject, group }: { subject: Subject; group: string }) {
  const [search, setSearch] = useState("");
  const courseState = useTeacherCourse(subject);
  const classesRes = useTeacherResource<TeacherClassSummary[]>("classes");
  const courses = useTeacherCourses();
  const apiCourse = courseState.course;
  const targetCourseId = resolveScopedCourseId(apiCourse, courses.data || [], subject, group);
  const submissions = useTeacherResource<TeacherSubmission[]>(targetCourseId ? `submissions?course_ids[]=${targetCourseId}` : "submissions", Boolean(targetCourseId));
  const progressState = useTeacherCoursesProgress(targetCourseId ? [targetCourseId] : []);
  const activeSubjectId = String(targetCourseId ?? subject.id);
  const classInfo = (classesRes.data || []).find(item => normalizeClassName(item.name) === group);
  const subjectName = resolveScopedSubjectName(apiCourse, classInfo, targetCourseId, subject, progressState.data[0]?.course_name);
  const records = (submissions.data || []).filter(item => submissionClassName(item) === group && submissionCourseId(item) === targetCourseId);
  const assignments = new Map<number, { id: number; title: string }>();
  (apiCourse?.sections || []).flatMap(section => section.assessments || []).forEach(assessment => {
    const audience = assessment.target_classes || assessment.audience_class_room_names;
    if (!audience?.length || audience.some(name => normalizeClassName(name) === group)) {
      assignments.set(assessment.id, { id: assessment.id, title: assessment.title });
    }
  });
  records.forEach(item => {
    if (item.assessment?.id) assignments.set(item.assessment.id, { id: item.assessment.id, title: item.assessment.title });
  });
  const assignmentColumns = [...assignments.values()];
  const studentMap = new Map<string, { id: string; name: string; scores: Map<number, number | null> }>();
  progressState.data.forEach(course => course.students.filter(student => !student.class_room || normalizeClassName(student.class_room) === group).forEach(student => {
    const id = student.nisn || String(student.student_id);
    studentMap.set(id, { id, name: student.name || "—", scores: new Map() });
  }));
  records.forEach(item => {
    const id = item.student?.nisn || String(item.student?.id ?? item.id);
    const row = studentMap.get(id) || { id, name: item.student?.user?.name || "—", scores: new Map<number, number | null>() };
    if (item.assessment?.id) row.scores.set(item.assessment.id, !item.is_draft_grade && typeof item.score === "number" ? item.score : null);
    studentMap.set(id, row);
  });
  const rows = [...studentMap.values()].filter(row => `${row.name} ${row.id}`.toLowerCase().includes(search.toLowerCase()));
  const loadError = courseState.error || classesRes.error || courses.error || submissions.error || progressState.error;

  return <>
    <Heading
      title="Buku Nilai Siswa"
      description={`Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""} — Nilai tugas dan asesmen di kelas.`}
    />
    <ClassTabs subjectId={activeSubjectId} group={group} tab="/nilai" />
    <Card title={`Nilai Tugas Kelas ${group}${subjectName !== "—" ? ` — ${subjectName}` : ""}`}>
      <div className="tg-toolbar"><Search value={search} onChange={setSearch} /></div>
      <Table headers={["NISN", "Nama Siswa", ...assignmentColumns.map(item => item.title)]}>
        {rows.map(row => <tr key={row.id}>
          <td>{row.id}</td>
          <td><strong>{row.name}</strong></td>
          {assignmentColumns.map(assignment => <td key={assignment.id} className="tg-score">{row.scores.get(assignment.id) ?? "—"}</td>)}
        </tr>)}
      </Table>
      {!rows.length && <Empty text={loadError || (courseState.loading || courses.loading || submissions.loading || progressState.loading ? "Memuat buku nilai..." : "Belum ada nilai tugas untuk kelas ini.")} isError={Boolean(loadError)} reset={() => { setSearch(""); void courseState.reload(); void classesRes.reload(); void courses.reload(); void submissions.reload(); void progressState.reload(); }} />}
      <p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p>
    </Card>
  </>;
}

export function StudentProgress({ subject, group }: { subject: Subject; group: string }) {
  const [search, setSearch] = useState("");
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
  const rows = allRows.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase()));
  const materialPercents = allRows.map(r => r.progress).filter((v): v is number => v !== null);
  const taskPercents = allRows.map(r => r.tasks).filter((v): v is number => v !== null);
  const numericScores = allRows.map(r => r.numericScore).filter((v): v is number => v !== null);
  const atRiskRows = allRows.filter(r => r.status === "Perlu Perhatian" || r.status === "Berisiko" || r.status === "Belum Mulai");
  const atRiskCount = atRiskRows.length;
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
    <Card title={`Daftar Progres Siswa — Kelas ${group}${subjectName !== "—" ? ` · ${subjectName}` : ""}`}>
      <div className="tg-toolbar"><Search value={search} onChange={setSearch} /></div>
      <Table headers={["NISN", "Nama Siswa", "Penyelesaian Materi", "Penyelesaian Tugas", "Rata Nilai", "Aktivitas Terakhir"]}>
        {rows.map(student => (
          <tr key={student.id}>
            <td>{student.id}</td>
            <td><strong>{student.name}</strong></td>
            <td><Progress value={student.progress} label="Penyelesaian materi" emptyLabel="—" /></td>
            <td><Progress value={student.tasks} label="Penyelesaian tugas" emptyLabel="—" /></td>
            <td>{student.score}</td>
            <td>{student.activity}</td>
          </tr>
        ))}
      </Table>
      {!rows.length && <Empty text={error || (courseState.loading || courses.loading || submissions.loading || progressState.loading ? "Memuat progres siswa..." : undefined)} isError={Boolean(error)} reset={() => { setSearch(""); void courseState.reload(); void courses.reload(); void submissions.reload(); void progressState.reload(); }} />}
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
