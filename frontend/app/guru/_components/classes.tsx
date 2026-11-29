"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Action, Badge, Button, Card, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table, Tabs } from "./ui";
import { classUrl, exportCsv, mean } from "./data";
import { useTeacherData } from "./store";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourses, useTeacherCoursesProgress, useTeacherResource } from "./useTeacherApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { courseAllIds, courseClassNames, courseHasClass, courseStudentsCountForClass, displayDate, downloadTeacherGradesExport, formatSemesterName, submissionClassName, type TeacherGradeReport, type TeacherSubmission } from "./teacher-api";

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

export function ClassList() {
  const [search, setSearch] = useState(""); const [level, setLevel] = useState(""); const [subject, setSubject] = useState(""); const [page, setPage] = useState(1);
  const courses = useTeacherCourses(); const submissions = useTeacherResource<TeacherSubmission[]>("submissions"); const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const progressState = useTeacherCoursesProgress([...new Set((courses.data || []).flatMap(course => courseAllIds(course)))]);
  const submissionRows = submissions.data || [];
  const courseGroups = (courses.data || []).flatMap(course => courseClassNames(course)).filter(Boolean);
  const progressGroups = progressState.data.flatMap(course => course.students.map(student => normalizeClassName(student.class_room))).filter(Boolean);
  const reportGroups = (gradeReport.data?.recap_by_class || []).map(recap => normalizeClassName(recap.class_room_name)).filter(name => Boolean(name) && name !== "Tanpa Rombel");
  const availableGroups = [...new Set([...courseGroups, ...submissionRows.map(submissionClassName).filter(Boolean), ...progressGroups, ...reportGroups])];
  const availableSubjects = [...new Set([
    ...(courses.data || []).map(course => course.name).filter(Boolean),
    ...submissionRows.map(item => item.course?.name || item.assessment?.course?.name).filter((name): name is string => Boolean(name)),
    ...progressState.data.map(course => course.course_name).filter(Boolean),
  ])];
  const rows = availableGroups.filter(group => group.toLowerCase().includes(search.toLowerCase()) && (!level || group.startsWith(level)) && (!subject || (courses.data || []).some(course => courseHasClass(course, group) && course.name.toLowerCase().includes(subject.toLowerCase())) || submissionRows.some(item => submissionClassName(item) === group && (item.course?.name || item.assessment?.course?.name || "").toLowerCase().includes(subject.toLowerCase())) || progressState.data.some(course => course.course_name.toLowerCase().includes(subject.toLowerCase()) && course.students.some(student => normalizeClassName(student.class_room) === group))));
  const maxPage = Math.max(1, Math.ceil(rows.length / 6)); const visible = rows.slice((Math.min(page, maxPage) - 1) * 6, Math.min(page, maxPage) * 6);
  const needsGrading = submissionRows.filter(item => typeof item.score !== "number").length;
  const totalStudents = new Set(progressState.data.flatMap(course => course.students.map(student => student.student_id))).size;
  const error = courses.error || submissions.error || progressState.error || gradeReport.error;
  const groupSubmissions = (group: string) => submissionRows.filter(item => submissionClassName(item) === group);
  const groupStudentCount = (group: string) => {
    const fromProgress = new Set(progressState.data.flatMap(course => course.students.filter(student => normalizeClassName(student.class_room) === group).map(student => student.student_id))).size;
    if (fromProgress > 0) return fromProgress;
    const fromCourse = (courses.data || []).map(course => courseStudentsCountForClass(course, group)).find((count): count is number => typeof count === "number");
    return fromCourse ?? 0;
  };
  const groupRecap = (group: string) => gradeReport.data?.recap_by_class.find(recap => normalizeClassName(recap.class_room_name) === group);
  const academicYearName = courses.academicYear?.name || (courses.data || [])[0]?.academic_year?.name || "—";
  return <><Heading title="Kelas yang Diampu" description={`Daftar rombongan belajar tahun ajaran ${academicYearName}. Kelola pembelajaran dan pantau ketuntasan KKTP.`} action={<Button tone="outline" onClick={() => exportCsv("jadwal-mengajar", [["Kelas", "Jadwal"], ...rows.map(group => [group, "—"])])}>Unduh Rekap Jadwal</Button>} /><Stats items={[{ label: "Cakupan Mengajar", value: `${rows.length} Rombel`, note: `${totalStudents || "—"} siswa aktif · Kelas 7, 8, & 9`, icon: "users-group-rounded" }, { label: "Tugas Perlu Dinilai", value: `${needsGrading} Berkas`, note: "—", warning: true }]} /><Card><div className="tg-toolbar"><Search value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Cari nama rombel..." /><select aria-label="Tingkat kelas" value={level} onChange={event => { setLevel(event.target.value); setPage(1); }}><option value="">Semua Tingkat</option>{[7, 8, 9].map(value => <option value={value} key={value}>Kelas {value}</option>)}</select><select aria-label="Mata pelajaran kelas" value={subject} onChange={event => { setSubject(event.target.value); setPage(1); }}><option value="">Semua Mapel Diampu</option>{availableSubjects.map(value => <option key={value}>{value}</option>)}</select></div></Card><div className="tg-grid-3">{visible.map(group => { const items = groupSubmissions(group); const recap = groupRecap(group); const studentCount = groupStudentCount(group); const coursesForGroup = [...new Set([...(courses.data || []).filter(course => courseHasClass(course, group)).map(course => course.name), ...items.map(item => item.course?.name || item.assessment?.course?.name).filter((name): name is string => Boolean(name)), ...progressState.data.filter(course => course.students.some(student => normalizeClassName(student.class_room) === group)).map(course => course.course_name)])]; const pending = recap?.pending_grading_count ?? items.filter(item => typeof item.score !== "number").length; const scores = items.filter(item => typeof item.score === "number").map(item => item.score as number); const average = recap?.average_score !== undefined && recap?.average_score !== null ? recap.average_score.toFixed(1) : scores.length ? mean(scores).toFixed(1) : "—"; return <Card key={group}><div className="tg-stack"><div className="tg-between"><Badge>{coursesForGroup[0] || "—"}</Badge><Badge tone={pending ? "warning" : "success"}>{pending ? `${pending} Perlu Dinilai` : "Tugas Dinilai"}</Badge></div><h2>Kelas {group}</h2><div className="tg-stack tg-small"><div className="tg-inline"><Solar name="users-group-rounded" />{studentCount || "—"} Siswa Terdaftar</div><div className="tg-inline"><Solar name="user" />Wali: —</div><div className="tg-inline"><Solar name="clock-circle" />—</div><div className="tg-inline"><Solar name="home-2" />—</div></div><div className="tg-between tg-divider"><div><small>Rata-rata Kelas</small><h3>{average}</h3></div><Action href={classUrl(group)}>Buka Kelas →</Action></div></div></Card>; })}</div>{!rows.length && <Card><Empty text={error || (courses.loading || submissions.loading || progressState.loading ? "Memuat data kelas..." : "Tidak ada kelas yang sesuai.")} reset={() => { setSearch(""); setLevel(""); setSubject(""); void courses.reload(); void submissions.reload(); void progressState.reload(); }} /></Card>}<Card><div className="tg-between"><small>Menampilkan {visible.length} dari {rows.length} rombel</small><div className="tg-pages">{Array.from({ length: maxPage }, (_, index) => <button key={index} aria-label={`Halaman kelas ${index + 1}`} aria-current={page === index + 1 ? "page" : undefined} onClick={() => setPage(index + 1)}>{index + 1}</button>)}</div></div></Card></>;
}export function ClassTabs({ group, tab = "" }: { group: string; tab?: string }) { const base = classUrl(group); return <Tabs active={base + tab} items={[{ label: "Daftar Siswa", href: base }, { label: "Buku Nilai Siswa", href: base + "/nilai" }, { label: "Progres Siswa", href: base + "/progres" }]} />; }
export function StudentDetail({ id, close, group, materialProgress = null, taskProgress = null, studentName }: { id: string; close: () => void; group: string; materialProgress?: number | null; taskProgress?: number | null; studentName?: string }) {
  const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const submission = (resource.data || []).filter(item => String(item.student?.nisn || item.student?.id) === id && submissionClassName(item) === group).sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  const name = studentName || (submission ? (submission.student?.user?.name || "—") : "—");
  return <Dialog title={name} onClose={close}><div className="tg-stack tg-divider"><p>NISN: {submission?.student?.nisn || id || "—"} · Kelas {group}</p><Progress value={materialProgress} label="Penyelesaian materi" emptyLabel="—" /><Progress value={taskProgress} label="Penyelesaian tugas" emptyLabel="—" /><Notice>Aktivitas terakhir: {displayDate(submission?.created_at)}</Notice><Action href={classUrl(group) + "/nilai"}>Buka Buku Nilai</Action></div></Dialog>;
}export function ClassDetail({ group, teacher }: { group: string; teacher: string }) {
  const [search, setSearch] = useState(""); const [gender, setGender] = useState(""); const [status, setStatus] = useState(""); const [selected, setSelected] = useState(""); const [agendaOpen, setAgendaOpen] = useState(false); const [agendas, setAgendas] = useState<{ title: string; date: string }[]>([]);
  const resource = useTeacherResource<TeacherSubmission[]>("submissions"); const courses = useTeacherCourses(); const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const progressState = useTeacherCoursesProgress([...new Set((courses.data || []).flatMap(course => courseAllIds(course)))]);
  const records = (resource.data || []).filter(item => submissionClassName(item) === group);
  const studentsById = new Map<string, TeacherSubmission[]>();
  records.forEach(item => { const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`); studentsById.set(key, [...(studentsById.get(key) || []), item]); });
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
      gender: "—",
      submissions: items,
      averageTask: scored.length ? mean(scored).toFixed(1) : "—",
      status: rowStatus,
      materialPercent: prog?.materialPercent ?? null,
      taskPercent: prog?.taskPercent ?? null,
    };
  });
  const rows = allRows.filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase()) && (!gender || student.gender === gender) && (!status || student.status === status));
  const courseIds = new Set(records.map(item => item.course?.id || item.assessment?.course?.id).filter((id): id is number => typeof id === "number"));
  const progressCourse = progressState.data.find(course => course.students.some(student => normalizeClassName(student.class_room) === group));
  const course = (courses.data || []).find(item => courseHasClass(item, group) || courseAllIds(item).some(id => courseIds.has(id) || id === progressCourse?.course_id));
  const subjectName = course?.name || progressCourse?.course_name || records[0]?.assessment?.course?.name || records[0]?.course?.name || "—";
  const recap = gradeReport.data?.recap_by_class.find(item => normalizeClassName(item.class_room_name) === group);
  const avgMaterialProgress = allRows.filter(r => r.materialPercent !== null).length
    ? Math.round(mean(allRows.filter(r => r.materialPercent !== null).map(r => r.materialPercent as number)))
    : null;
  const selectedRow = allRows.find(row => row.id === selected);
  const error = resource.error || courses.error || progressState.error || gradeReport.error;
  const academicYearName = courses.academicYear?.name || course?.academic_year?.name || "—";
  return <><Heading title={`Detail Rombongan Belajar: Kelas ${group}`} description={`Tingkat ${group[0]} · ${formatSemesterName(courses.semester)} TA ${academicYearName}`} /><Card><div className="tg-grid-3">{[["Nama Kelas", group], ["Mata Pelajaran", subjectName], ["Guru Pengampu", teacher], ["Wali Kelas", "—"], ["Ruang Belajar", "—"], ["Jumlah Siswa", allRows.length ? `${allRows.length} Siswa` : "—"]].map(([label, value]) => <div key={label}><span className="tg-label">{label}</span><h3>{value}</h3></div>)}</div></Card><ClassTabs group={group} /><div className="tg-columns"><Card title={`Daftar Siswa Kelas ${group}`} description="Kelola capaian belajar dan data asesmen individual" action={<Button tone="outline" onClick={() => exportCsv(`siswa-${group}`, [["NISN", "Nama", "Kelas", "Gender"], ...rows.map(row => [row.id, row.name, group, row.gender])])}>Ekspor Kelas</Button>}><div className="tg-toolbar"><Search value={search} onChange={setSearch} /><select aria-label="Jenis kelamin siswa" value={gender} onChange={event => setGender(event.target.value)}><option value="">Gender: Semua</option><option value="P">Perempuan</option><option value="L">Laki-laki</option></select><select aria-label="Ketuntasan siswa" value={status} onChange={event => setStatus(event.target.value)}><option value="">Ketercapaian: Semua</option><option>Tuntas</option><option>Remedial</option></select></div><div className="tg-divider"><Table headers={["No", "NISN", "Nama Siswa", "Gender", "Rata Tugas", "Status", "Aksi"]}>{rows.map((student, index) => <tr key={student.id}><td>{index + 1}</td><td>{student.id}</td><td><strong>{student.name}</strong></td><td>{student.gender}</td><td className="tg-score">{student.averageTask}</td><td><Badge tone={student.status === "Tuntas" ? "success" : student.status === "Remedial" ? "warning" : undefined}>{student.status}</Badge></td><td><Button tone="ghost" onClick={() => setSelected(student.id)}>Detail</Button></td></tr>)}</Table>{!rows.length && <Empty text={error || (resource.loading || courses.loading || progressState.loading ? "Memuat daftar siswa..." : undefined)} />}</div><p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p></Card><aside className="tg-stack"><Card title="Rangkuman Semester" description={`Progres pembelajaran Kelas ${group}`}><div className="tg-stack"><Progress value={avgMaterialProgress} label="Progres pembelajaran" emptyLabel="—" /><div className="tg-grid-2"><div className="tg-subcard tg-soft"><small>Rata-rata Nilai</small><h2>{recap?.average_score !== undefined && recap?.average_score !== null ? recap.average_score.toFixed(1) : "—"}</h2></div><div className="tg-subcard tg-soft"><small>Siswa Tuntas</small><h2>{recap ? `${recap.passed_count}` : "—"}</h2></div></div></div></Card><Card title="Agenda Berikutnya"><div className="tg-stack"><div className="tg-subcard tg-warning"><h3>—</h3><p className="tg-small">—</p><Badge tone="warning">—</Badge></div><div className="tg-subcard tg-soft"><h3>—</h3><p className="tg-small">—</p></div>{agendas.map((agenda, index) => <div className="tg-subcard" key={index}><h3>{agenda.title}</h3><small>{agenda.date}</small></div>)}<Button tone="outline" onClick={() => setAgendaOpen(true)}>+ Tambah Agenda Belajar</Button></div></Card></aside></div>{selected && <StudentDetail id={selected} close={() => setSelected("")} group={group} studentName={selectedRow?.name} materialProgress={selectedRow?.materialPercent ?? null} taskProgress={selectedRow?.taskPercent ?? null} />}{agendaOpen && <Dialog title="Tambah Agenda Belajar" onClose={() => setAgendaOpen(false)}><form className="tg-stack tg-divider" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); setAgendas([...agendas, { title: String(form.get("title")), date: String(form.get("date")).replace("T", " · ") }]); setAgendaOpen(false); }}><label className="tg-field">Judul Agenda<input required name="title" maxLength={120} /></label><label className="tg-field">Waktu Agenda<input required name="date" type="datetime-local" /></label><Button type="submit">Tambahkan ke Pratinjau</Button></form></Dialog>}</>;
}export function Gradebook({ group }: { group: string }) {
  const [search, setSearch] = useState(""); const [status, setStatus] = useState(""); const [category, setCategory] = useState("all"); const [editing, setEditing] = useState(""); const [draft, setDraft] = useState<number[]>([]); const [error, setError] = useState(""); const [exporting, setExporting] = useState(false); const [exportMessage, setExportMessage] = useState("");
  useAutoDismiss(error, () => setError(""));
  useAutoDismiss(exportMessage, () => setExportMessage(""));
  const { data, save } = useTeacherData();
  const router = useRouter(); const courses = useTeacherCourses(); const submissions = useTeacherResource<TeacherSubmission[]>("submissions"); const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const records = (submissions.data || []).filter(item => submissionClassName(item) === group);
  const recap = gradeReport.data?.recap_by_class.find(item => normalizeClassName(item.class_room_name) === group);
  const grouped = new Map<string, TeacherSubmission[]>();
  records.forEach(item => { const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`); grouped.set(key, [...(grouped.get(key) || []), item]); });
  const allRows = [...grouped.entries()].map(([key, items]) => {
    const scored = items.filter(item => typeof item.score === "number");
    const practice = scored.filter(item => item.assessment?.assessment_type === "practice").map(item => item.score as number);
    const summative = scored.filter(item => ["midterm", "final"].includes(item.assessment?.assessment_type || "")).map(item => item.score as number);
    const passing = [...items].reverse().find(item => typeof item.score === "number" && typeof item.assessment?.passing_score === "number");
    const average = scored.length ? mean(scored.map(item => item.score as number)) : null;
    const passingValue = passing?.assessment?.passing_score;
    const studentId = items[0].student?.nisn || key;
    const localScores = data.grades[`ledger:${group}:${studentId}`]?.scores;
    return { id: studentId, name: items[0].student?.user?.name || "—", gender: "—", submissions: items, scores: localScores || [null, null, null, null, null], formative: practice.length ? mean(practice).toFixed(1) : "—", summative: summative.length ? mean(summative).toFixed(1) : "—", average: average === null ? "—" : average.toFixed(1), status: typeof passingValue === "number" && typeof passing?.score === "number" ? (passing.score >= passingValue ? "Tuntas" : "Remedial") : "—" };
  }).filter(row => `${row.name} ${row.id}`.toLowerCase().includes(search.toLowerCase()) && (!status || row.status === status) && (category === "all" || row.submissions.some(item => category === "formative" ? item.assessment?.assessment_type === "practice" : ["midterm", "final"].includes(item.assessment?.assessment_type || ""))));
  const scoredValues = records.filter(item => typeof item.score === "number").map(item => item.score as number);
  const average = recap?.average_score !== undefined && recap?.average_score !== null ? recap.average_score.toFixed(1) : scoredValues.length ? mean(scoredValues).toFixed(1) : "—";
  const kktpPassRate = recap?.pass_rate_percent !== undefined && recap?.pass_rate_percent !== null ? `${recap.pass_rate_percent}%` : "—";
  const kktpNote = recap ? `${recap.passed_count} tuntas dari ${recap.graded_count} dinilai` : "—";
  const failedCount = recap ? `${recap.failed_count} Siswa` : "—";
  const labels = ["TP 01", "TP 02", "TP 03", "Kuis CBT 1", "STS"];
  async function handleExportExcel() {
    setExporting(true); setExportMessage("");
    try {
      await downloadTeacherGradesExport({ class_room_id: recap?.class_room_id ?? undefined }, `rekap_nilai_${group}.xlsx`);
      setExportMessage("Berkas Excel rekap nilai berhasil diunduh.");
    } catch (cause) {
      setExportMessage(cause instanceof Error ? cause.message : "Rekap nilai Excel belum dapat diunduh.");
    } finally {
      setExporting(false);
    }
  }
  return <><Heading title="Buku Nilai Siswa" description="Pengelolaan asesmen formatif, sumatif, dan kalkulasi nilai rapor." action={<Button tone="outline" disabled={exporting} onClick={() => void handleExportExcel()}><Solar name="download-minimalistic" />{exporting ? "Mengunduh..." : "Unduh Excel (.xlsx)"}</Button>} /><Stats items={[{ label: `Rata-rata Kelas ${group}`, value: average, note: recap ? `${recap.graded_count} nilai dari ${recap.total_submissions} pengumpulan` : scoredValues.length ? `${scoredValues.length} nilai dari pengumpulan` : "—" }, { label: "Ketuntasan KKTP", value: kktpPassRate, note: kktpNote, icon: "check-circle" }, { label: "Perlu Perhatian", value: failedCount, note: recap ? `${recap.pending_grading_count} menunggu koreksi` : "—", warning: true }]} />{exportMessage && <Notice>{exportMessage}</Notice>}<ClassTabs group={group} tab="/nilai" /><Card><div className="tg-toolbar"><select aria-label="Rombel buku nilai" value={group} onChange={event => router.push(classUrl(event.target.value) + "/nilai")}>{[...new Set([...(submissions.data || []).map(submissionClassName).filter(Boolean), ...(gradeReport.data?.recap_by_class || []).map(r => normalizeClassName(r.class_room_name)).filter(name => Boolean(name) && name !== "Tanpa Rombel")])].map(value => <option key={value}>{value}</option>)}</select><select aria-label="Kategori asesmen" value={category} onChange={event => setCategory(event.target.value)}><option value="all">Semua Asesmen</option><option value="formative">Formatif</option><option value="summative">Sumatif</option></select><select aria-label="Status ketuntasan" value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua Status</option><option>Tuntas</option><option>Remedial</option></select><Search value={search} onChange={setSearch} /><Button tone="ghost" onClick={() => { setStatus(""); setSearch(""); setCategory("all"); }}>Reset Filter</Button></div></Card><Card title="Ledger Nilai Kumulatif" description="Rekap nilai dan ketercapaian tujuan pembelajaran"><Table headers={["No", "NISN", "Nama Siswa", ...labels, "Rata Formatif", "Rata Sumatif", "Nilai Rapor", "Predikat", "Status", "Aksi"]}>{allRows.map((row, index) => { return <tr key={row.id}><td>{index + 1}</td><td>{row.id}</td><td><strong>{row.name}</strong><small>—</small></td>{row.scores.map((value, i) => <td key={i}>{value ?? "—"}</td>)}<td>{row.formative}</td><td>{row.summative}</td><td className="tg-score">{row.average}</td><td><Badge>—</Badge></td><td><Badge tone={row.status === "Tuntas" ? "success" : "warning"}>{row.status}</Badge></td><td><Button tone="ghost" onClick={() => { setEditing(row.id); setDraft([...row.scores].filter((value): value is number => typeof value === "number")); setError(""); }}>Edit Nilai</Button></td></tr>; })}</Table>{!allRows.length && <Empty text={courses.error || submissions.error || gradeReport.error || (courses.loading || submissions.loading || gradeReport.loading ? "Memuat buku nilai..." : undefined)} reset={() => { setStatus(""); setSearch(""); setCategory("all"); void courses.reload(); void submissions.reload(); void gradeReport.reload(); }} />}<p className="tg-small tg-divider">Menampilkan {allRows.length} siswa</p></Card><Notice>KKTP: — · Nilai Rapor: —</Notice>{editing && <Dialog title={`Nilai ${allRows.find(student => student.id === editing)?.name || "—"}`} onClose={() => { setEditing(""); setError(""); }}><form className="tg-stack tg-divider" onSubmit={event => { event.preventDefault(); if (draft.length !== labels.length) { setError("Lengkapi seluruh nilai sebelum menyimpan."); return; } try { save({ grades: { ...data.grades, [`ledger:${group}:${editing}`]: { scores: draft, feedback: "" } } }); setEditing(""); setError(""); } catch { setError("Nilai belum tersimpan. Periksa penyimpanan browser."); } }}><div className="tg-form-grid">{labels.map((label, index) => <label className="tg-field" key={label}>{label}<input type="number" min={0} max={100} required value={draft[index] ?? ""} onChange={event => setDraft(current => { const next = [...current]; next[index] = Number(event.target.value); return next; })} /></label>)}</div>{error && <p role="alert">{error}</p>}<Button type="submit">Simpan Nilai Pratinjau</Button></form></Dialog>}</>;
}
export function StudentProgress({ group }: { group: string }) {
  const [search, setSearch] = useState(""); const [status, setStatus] = useState(""); const [selected, setSelected] = useState(""); const [reminder, setReminder] = useState(false); const [copyMessage, setCopyMessage] = useState("");
  useAutoDismiss(copyMessage, () => setCopyMessage(""));
  const courses = useTeacherCourses();
  const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const progressState = useTeacherCoursesProgress([...new Set((courses.data || []).flatMap(course => courseAllIds(course)))]);
  const records = (submissions.data || []).filter(item => submissionClassName(item) === group);
  const grouped = new Map<string, TeacherSubmission[]>();
  records.forEach(item => { const key = item.student?.nisn || (item.student?.id ? String(item.student.id) : `submission-${item.id}`); grouped.set(key, [...(grouped.get(key) || []), item]); });
  const progressByStudent = new Map<string, { name: string; nisn: string; materialPercent: number; taskPercent: number; materialsCompleted: number; materialsTotal: number; submissionsCount: number; assessmentsTotal: number }>();
  progressState.data.forEach(course => {
    course.students.filter(student => normalizeClassName(student.class_room) === group).forEach(student => {
      const key = student.nisn || String(student.student_id);
      const taskPercent = course.assessments_total > 0 ? Math.min(100, Math.round(student.submissions_count / course.assessments_total * 100)) : 0;
      const existing = progressByStudent.get(key);
      if (!existing) {
        progressByStudent.set(key, {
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
  const atRiskCount = allRows.filter(r => r.status === "Perlu Perhatian" || r.status === "Berisiko" || r.status === "Belum Mulai").length;
  const selectedRow = allRows.find(row => row.id === selected);
  const error = courses.error || submissions.error || progressState.error;
  return <><Heading hero title="Pelacakan Progres Belajar Siswa" description="Pantau materi, pengumpulan tugas, dan kendala belajar siswa." action={<Button onClick={() => setReminder(true)}>Siapkan Pengingat Tugas</Button>} /><Stats items={[{ label: "Penyelesaian Materi", value: materialPercents.length ? `${Math.round(mean(materialPercents))}%` : "—", note: materialPercents.length ? `Rata-rata ${materialPercents.length} siswa` : "—" }, { label: "Penyelesaian Tugas", value: taskPercents.length ? `${Math.round(mean(taskPercents))}%` : "—", note: taskPercents.length ? `Rata-rata ${taskPercents.length} siswa` : "—" }, { label: "Rata-rata Asesmen", value: numericScores.length ? mean(numericScores).toFixed(1) : "—", note: numericScores.length ? `${numericScores.length} siswa ternilai` : "—" }, { label: "Perlu Perhatian", value: allRows.length ? `${atRiskCount} Siswa` : "—", note: "Progres < 75%", warning: true }]} /><ClassTabs group={group} tab="/progres" /><Card><div className="tg-toolbar"><Badge>Kelas {group}</Badge><Badge>{allRows.length} Siswa</Badge><Search value={search} onChange={setSearch} /><select aria-label="Status progres" value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua Status</option>{["Aman", "Perlu Perhatian", "Berisiko", "Belum Mulai"].map(value => <option key={value}>{value}</option>)}</select></div></Card><Card title={`Daftar Progres Siswa — Kelas ${group}`}><Table headers={["NISN", "Nama Siswa", "Penyelesaian Materi", "Penyelesaian Tugas", "Rata Nilai", "Aktivitas Terakhir", "Status", "Aksi"]}>{rows.map(student => <tr key={student.id}><td>{student.id}</td><td><strong>{student.name}</strong></td><td><Progress value={student.progress} label="Penyelesaian materi" emptyLabel="—" /></td><td><Progress value={student.tasks} label="Penyelesaian tugas" emptyLabel="—" /></td><td>{student.score}</td><td>{student.activity}</td><td><Badge tone={student.status === "Aman" ? "success" : student.status === "Berisiko" ? "error" : student.status === "Perlu Perhatian" ? "warning" : undefined}>{student.status}</Badge></td><td><Button tone="ghost" onClick={() => setSelected(student.id)}>Detail</Button></td></tr>)}</Table>{!rows.length && <Empty text={error || (courses.loading || submissions.loading || progressState.loading ? "Memuat progres siswa..." : undefined)} reset={() => { setSearch(""); setStatus(""); void courses.reload(); void submissions.reload(); void progressState.reload(); }} />}<p className="tg-small tg-divider">Menampilkan {rows.length} siswa</p></Card><Card title="Diagnostik Modul yang Mengalami Kendala" description="Berdasarkan penyelesaian materi dan capaian asesmen formatif"><Notice>—</Notice><div className="tg-grid-3 tg-divider">{[].map(index => <div className="tg-subcard" key={index}><Badge>—</Badge><h3>—</h3><h2>—</h2><Progress value={null} label="Ketuntasan kelas" emptyLabel="—" /><Button tone="ghost" onClick={() => { setStatus(index === 0 ? "Berisiko" : "Perlu Perhatian"); document.getElementById("teacher-content")?.scrollIntoView({ behavior: "smooth" }); }}>Lihat siswa terkendala →</Button></div>)}</div></Card>{selected && <StudentDetail id={selected} group={group} close={() => setSelected("")} studentName={selectedRow?.name} materialProgress={selectedRow?.progress ?? null} taskProgress={selectedRow?.tasks ?? null} />}{reminder && <Dialog title="Draf Pengingat Tugas" onClose={() => setReminder(false)}><form className="tg-stack tg-divider" onSubmit={async event => { event.preventDefault(); const message = String(new FormData(event.currentTarget).get("message")); try { await navigator.clipboard.writeText(message); setCopyMessage("Pesan disalin. Kirim melalui kanal komunikasi kelas Anda."); } catch { setCopyMessage("Salin teks pengingat secara manual dari kolom di atas."); } }}><textarea aria-label="Isi pengingat" name="message" defaultValue={`Halo siswa Kelas ${group}, silakan lengkapi asesmen sebelum —. Hubungi guru jika mengalami kendala.`} /><Notice>Pesan belum dikirim. Anda dapat menyalinnya untuk dibagikan ke kelas.</Notice><Button type="submit">Salin Pengingat</Button>{copyMessage && <p role="status" className="tg-small">{copyMessage}</p>}</form></Dialog>}</>;
}
