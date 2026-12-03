"use client";
import Link from "next/link";
import { useState } from "react";
import { Action, Badge, Button, Card, Chart, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table, Tabs } from "./ui";
import { subjectUrl, subjectClassUrl, exportXlsx, mean, type Subject } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useSemesterState } from "@/lib/semester";
import { useTeacherCourse, useTeacherCourses, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { courseAllIds, courseClassName, courseClassNames, courseClassRoomIds, courseSingleClassName, courseStudentsCountForClass, displayDate, formatAcademicPeriod, formatMaterialFileLabel, gradeFromCourseOrSubject, normalizeClassLabel, subjectFromCourse, submissionClassName, type TeacherAssessment, type TeacherGradeReport, type TeacherMaterial, type TeacherSection, type TeacherSubmission } from "./teacher-api";

const gradeRoman: Record<string, string> = { "7": "VII", "8": "VIII", "9": "IX" };

export function SubjectList() {
  const [search, setSearch] = useState(""); const [grade, setGrade] = useState("");
  const resource = useTeacherCourses(true);
  const allCourses = resource.data || [];
  const rows = allCourses.map(course => {
    const mapped = subjectFromCourse(course);
    return { ...mapped, course, grade: gradeFromCourseOrSubject(course, mapped), lastUpdatedAt: course.last_updated_at ?? null };
  }).filter(subject => `${subject.name} ${subject.code}`.toLowerCase().includes(search.toLowerCase()) && (!grade || String(subject.grade ?? "") === grade));
  const totalClassIds = new Set(allCourses.flatMap(course => courseClassRoomIds(course)));
  const totalStudents = allCourses.length ? allCourses.reduce((sum, course) => sum + (course.students_count ?? 0), 0) : null;
  const academicYearName = resource.academicYear?.name || allCourses[0]?.academic_year?.name || "—";

  return <div className="tg-subject-list">
    <Heading hero title="Mata Pelajaran" description={`Daftar mata pelajaran yang diampu pada Tahun Ajaran ${academicYearName}`} action={<Badge><Solar name="calendar" />{formatAcademicPeriod(resource.academicYear || allCourses[0]?.academic_year, resource.semester)}</Badge>} />
    <Stats items={[
      { label: "TOTAL MAPEL DIAMPU", value: <><span className="tg-subject-stat-number">{resource.data?.length ?? "—"}</span><span className="tg-subject-stat-title">Mata Pelajaran Terdaftar</span></>, note: "", icon: "book-2" },
      { label: "TOTAL ROMBEL MENGAJAR", value: <><span className="tg-subject-stat-number">{totalClassIds.size || "—"}</span><span className="tg-subject-stat-title">Kelas Aktif</span></>, note: "", icon: "users-group-rounded" },
      { label: "TOTAL SISWA AKTIF", value: <><span className="tg-subject-stat-number">{totalStudents ?? "—"}</span><span className="tg-subject-stat-title">Siswa Terdaftar</span></>, note: "", icon: "user" },
    ]} />
    <Card className="tg-subject-filters"><div className="tg-toolbar"><Search value={search} onChange={setSearch} placeholder="Cari nama mata pelajaran atau kode..." /><select aria-label="Filter kategori mata pelajaran" value={grade} onChange={event => setGrade(event.target.value)}><option value="">Semua Kategori</option>{[7, 8, 9].map(level => <option key={level} value={level}>Kelas {level}</option>)}</select></div></Card>
    <div className="tg-grid-2 tg-subject-cards">
      {rows.map(subject => <Card key={subject.id} className={`tg-subject-card ${subject.id === "matematika-7" ? "tg-subject-card-math" : ""}`}>
        <div className="tg-stack">
          <div className="tg-subject-intro">
            <Badge tone={subject.id === "matematika-7" ? "warning" : "primary"}>{subject.code}</Badge>
            <div className="tg-subject-title"><h3>{subject.name}</h3><p className="tg-small">{subject.description}</p></div>
          </div>
          <div className="tg-between tg-subject-classes">
            <div className="tg-inline tg-small"><span>Rombel:</span>{subject.classes.length ? subject.classes.map(group => {
              const matchedCourseId = subject.course.course_classes?.find(item => normalizeClassLabel(item.class_room_name) === group)?.course_id ?? subject.course.id;
              return <Link className="tg-subject-group" key={group} href={subjectClassUrl(String(matchedCourseId), group)}><Badge>{group}</Badge></Link>;
            }) : <Badge tone="muted">—</Badge>}</div>
            <Badge>{subject.students ?? "—"} Siswa Total</Badge>
          </div>
          <Progress value={subject.progress} label="Progres Materi Semester" emptyLabel="—" />
          <div className="tg-between tg-divider tg-subject-updated"><small><Solar name="clock-circle" />{subject.lastUpdatedAt ? `Diperbarui ${displayDate(subject.lastUpdatedAt)}` : "—"}</small><Action href={subjectUrl(subject.id)}>Buka Mata Pelajaran <Solar name="arrow-right" /></Action></div>
        </div>
      </Card>)}
    </div>
    {!rows.length && <Card><Empty text={resource.error || (resource.loading ? "Memuat data mata pelajaran..." : "Mata pelajaran tidak ditemukan.")} isError={Boolean(resource.error)} reset={() => { setSearch(""); setGrade(""); void resource.reload(); }} /></Card>}
  </div>;
}
export function SubjectTabs({ subject, tab = "" }: { subject: Subject; tab?: string }) {
  const base = subjectUrl(subject.id);
  const items = [
    { label: "Ringkasan & Silabus", href: base },
    { label: "Daftar Materi", href: base + "/materi" },
    { label: "Daftar Tugas & Asesmen", href: base + "/asesmen" },
  ];
  const uniqueItems = items.filter((item, index, all) => all.findIndex(candidate => candidate.label === item.label) === index);
  return <Tabs active={base + tab} items={uniqueItems} className="tg-subject-tabs" />;
}
export function SubjectSummary({ subject, teacher }: { subject: Subject; teacher: string }) {
  const { isReadOnly } = useSemesterState();
  const base = subjectUrl(subject.id);
  const courseState = useTeacherCourse(subject);
  const apiCourse = courseState.course;
  const courseIdsList = courseAllIds(apiCourse);
  const courseFilterQuery = courseIdsList.map(id => `course_ids[]=${id}`).join("&");
  const gradeReport = useTeacherResource<TeacherGradeReport>(courseFilterQuery ? `grades/report?${courseFilterQuery}` : "grades/report", Boolean(apiCourse));
  const submissionsState = useTeacherResource<TeacherSubmission[]>(courseFilterQuery ? `submissions?${courseFilterQuery}` : "submissions", Boolean(apiCourse));
  const courseSections = (apiCourse?.sections || []) as TeacherSection[];
  const apiAssessments = courseSections.flatMap(section => section.assessments || []) as TeacherAssessment[];
  const apiMaterials = courseSections.flatMap(section => section.materials || []) as TeacherMaterial[];
  const latestMaterial = [...apiMaterials].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  const now = Date.now();
  const activeAssessments = apiAssessments
    .filter(item => item.is_published && (!item.end_at || new Date(item.end_at).getTime() > now))
    .sort((a, b) => {
      const aCreated = (a as { created_at?: string }).created_at || a.start_at || "";
      const bCreated = (b as { created_at?: string }).created_at || b.start_at || "";
      const aTime = aCreated ? new Date(aCreated).getTime() : 0;
      const bTime = bCreated ? new Date(bCreated).getTime() : 0;
      if (bTime !== aTime) return bTime - aTime;
      return (b.id ?? 0) - (a.id ?? 0);
    })
    .slice(0, 5);

  const courseClasses = Array.isArray(apiCourse?.course_classes)
    ? apiCourse.course_classes.filter(item => item && typeof item.course_id === "number")
    : [];
  const totalGroupStudents = courseClasses.length > 1
    ? courseClasses.reduce((sum, item) => sum + (item.students_count ?? 0), 0)
    : apiCourse?.students_count;
  const fallbackClassNames = courseClassNames(apiCourse);

  const courseIdSet = new Set(courseIdsList);
  const reportRows = (gradeReport.data?.submissions || []).filter(row => row.course_id !== null && courseIdSet.has(row.course_id));
  const gradedRows = reportRows.filter(row => !row.is_draft_grade && typeof row.score === "number");
  const scores = gradedRows.map(row => row.score as number);
  const averageScore = scores.length ? mean(scores) : null;
  const withKktp = gradedRows.filter(row => row.kktp !== null);
  const passedCount = withKktp.filter(row => row.kktp_status === "tuntas").length;
  const passRate = withKktp.length ? Math.round((passedCount / withKktp.length) * 1000) / 10 : null;
  const histogram = [0, 0, 0, 0, 0];
  scores.forEach(score => {
    const idx = score < 60 ? 0 : score < 70 ? 1 : score < 80 ? 2 : score < 90 ? 3 : 4;
    histogram[idx] += 1;
  });

  const activeAssessmentRows = activeAssessments.map(assessment => {
    const assessmentSubmissions = (submissionsState.data || []).filter(item => item.assessment?.id === assessment.id && item.status !== "in_progress");
    const submittedCount = new Set(assessmentSubmissions.map(item => item.student?.id ?? item.id)).size;
    const studentsTotal = typeof assessment.audience_students_count === "number"
      ? assessment.audience_students_count
      : (totalGroupStudents ?? apiCourse?.students_count ?? 0);
    return { assessment, submittedCount, studentsTotal, percent: studentsTotal > 0 ? Math.min(100, Math.round((submittedCount / studentsTotal) * 100)) : 0 };
  });

  return <div className="tg-subject-summary">
    <Heading title={`Detail Mata Pelajaran ${apiCourse?.name || "—"}`} />
    <SubjectTabs subject={subject} />
    <Stats items={[
      { label: "Guru Pengampu", value: <span style={{ fontSize: "var(--text-l16-size)" }}>{teacher}</span>, note: "Guru mata pelajaran", icon: "user" },
      { label: "Rombel Terdaftar", value: courseClassName(apiCourse) || "—", note: `${totalGroupStudents ?? apiCourse?.students_count ?? "—"} Siswa Total`, icon: "users-group-rounded" },
      { label: "Rata-rata Nilai", value: averageScore !== null ? averageScore.toFixed(1) : "—", note: scores.length ? `Dari ${scores.length} nilai` : "", icon: "chart-square" },
    ]} />
    {(courseState.error || gradeReport.error || submissionsState.error) && (
      <Notice tone="error">{courseState.error || gradeReport.error || submissionsState.error}</Notice>
    )}
    <div className="tg-columns">
      <Card title="Tugas & Asesmen Berjalan" action={<Link className="tg-link" href={`${base}/asesmen`}>Lihat Semua <Solar name="arrow-right" /></Link>}>
        <div className="tg-stack tg-summary-task">
          {activeAssessmentRows.map(({ assessment, submittedCount, studentsTotal, percent }) => (
            <div className="tg-subcard tg-soft" key={assessment.id}>
              <p className="tg-summary-deadline"><Solar name="clock-circle" />{assessment.end_at ? `Tenggat ${displayDate(assessment.end_at)}` : "Belum ada tenggat"}</p>
              <h3>{assessment.title}</h3><p className="tg-small">{assessment.description || ""}</p>
              <div className="tg-summary-collection">
                <div className="tg-between tg-small"><span>Progres Pengumpulan</span><strong>{studentsTotal > 0 ? `${submittedCount} / ${studentsTotal} Siswa Terkumpul` : `${submittedCount} Pengumpulan`}</strong></div>
                <div className="tg-track" role="progressbar" aria-label={`Progres pengumpulan ${assessment.title}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${percent}%` }} /></div>
                {studentsTotal > 0 && <div className="tg-between tg-small"><span /><strong>{percent}%</strong></div>}
              </div>
              <Action href={`${base}/asesmen/${assessment.id}/pengumpulan`}><Solar name="clipboard-check" />Periksa Pengumpulan</Action>
            </div>
          ))}
          {!activeAssessmentRows.length && <p className="tg-small">{courseState.loading || submissionsState.loading ? "Memuat tugas dan asesmen..." : "Tidak ada tugas atau asesmen yang belum melewati tenggat."}</p>}
        </div>
      </Card>
      <aside className="tg-stack">
        <Card title="Distribusi Nilai & Ketuntasan" action={<Badge tone={passRate !== null ? (passRate >= 75 ? "success" : "warning") : "muted"}>{passRate !== null ? `${passRate}% Tuntas` : scores.length ? `${scores.length} Nilai` : "—"}</Badge>}>
          <strong className="tg-grade-total">{averageScore !== null ? averageScore.toFixed(1) : "—"} <small>/ 100 Rata-rata Gabungan</small></strong>
          <div className="tg-summary-chart-label tg-label">Distribusi Nilai Siswa</div><Chart values={scores.length ? histogram : []} labels={["0–59", "60–69", "70–79", "80–89", "90–100"]} maxBarHeight={56} />
          <div className="tg-stack tg-divider tg-summary-groups">
            <h3>Rincian Rombongan Belajar</h3>
            {courseClasses.length > 0 ? courseClasses.map(item => {
              const label = normalizeClassLabel(item.class_room_name);
              return (
                <div key={item.course_id} className="tg-subcard tg-soft tg-summary-group-item">
                  <div className="tg-summary-group-copy">
                    <strong>{label ? `Kelas ${label}` : `Rombel #${item.course_id}`}</strong>
                    <p className="tg-small">{item.students_count ?? "—"} Siswa</p>
                  </div>
                  {label && <Link className="tg-link tg-summary-group-link" href={subjectClassUrl(String(item.course_id), label)}>Buka Kelas <Solar name="arrow-right" /></Link>}
                </div>
              );
            }) : fallbackClassNames.map(label => (
              <div key={label} className="tg-subcard tg-soft tg-summary-group-item">
                <div className="tg-summary-group-copy">
                  <strong>Kelas {label}</strong>
                  <p className="tg-small">{apiCourse?.students_count ?? "—"} Siswa</p>
                </div>
                <Link className="tg-link tg-summary-group-link" href={subjectClassUrl(String(apiCourse?.id ?? subject.id), label)}>Buka Kelas <Solar name="arrow-right" /></Link>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Modul Materi Terbaru" description="Aktivitas pembacaan bahan ajar siswa">
          <div className="tg-subcard tg-soft tg-summary-module">
            <span className="tg-summary-file-icon"><Solar name="file-text" /></span>
            <div className="tg-summary-module-copy">
              <h3>{latestMaterial?.title || "—"}</h3>
              <p className="tg-small">{latestMaterial ? `${displayDate(latestMaterial.created_at)} · ${latestMaterial.type}` : "—"}</p>
              <div className="tg-summary-module-actions">
                <span className="tg-summary-read-status"><Solar name="check-circle" /><span className="tg-summary-read-label">{latestMaterial && (typeof latestMaterial.completed_students_count === "number" || typeof latestMaterial.total_students_count === "number") ? `${latestMaterial.completed_students_count ?? 0} / ${latestMaterial.total_students_count ?? 0} siswa membaca` : "—"}</span></span>
                <Action href={`${base}/materi`} secondary>Lihat Modul <Solar name="arrow-right" /></Action>
              </div>
            </div>
          </div>
          {!isReadOnly && <div className="tg-divider tg-summary-upload"><Action href={`${base}/materi/baru`} secondary><Solar name="pen-new-square" />Unggah Dokumen Bahan Ajar Tambahan</Action></div>}
        </Card>
      </aside>
    </div>
  </div>;
}
export function MaterialList({ subject }: { subject: Subject }) {
  const { isReadOnly } = useSemesterState();
  const base = subjectUrl(subject.id); const courseState = useTeacherCourse(subject); const [search, setSearch] = useState(""); const [status, setStatus] = useState(""); const [sort, setSort] = useState("newest"); const [page, setPage] = useState(1); const [deletingId, setDeletingId] = useState<string | null>(null);
  const deleteMaterial = useTeacherMutation("DELETE", "materials/0", async () => { setDeletingId(null); await courseState.reload(); }, async () => { setDeletingId(null); await courseState.reload(); });
  const list = ((courseState.course?.sections || []) as TeacherSection[]).flatMap(section => (section.materials || []) as TeacherMaterial[]).map(item => ({ id: String(item.id), title: item.title, description: item.description || "", progress: null as number | null, file: formatMaterialFileLabel(item), createdAt: item.created_at || "", date: displayDate(item.created_at), status: item.is_published === false ? "Draf" : "Diterbitkan", content: item.body || "", files: item.file_path ? [item.file_path] : [], targetClasses: Array.isArray(item.target_classes) && item.target_classes.length ? item.target_classes : null }));
  const activeClassLabel = courseSingleClassName(courseState.course);
  const availableGroups: string[] = activeClassLabel ? [activeClassLabel] : courseClassNames(courseState.course);
  const rows = list
    .filter(item => `${item.title} ${item.description}`.toLowerCase().includes(search.toLowerCase()) && (!status || item.status === status))
    .sort((a, b) => sort === "title" ? a.title.localeCompare(b.title, "id") : sort === "oldest" ? a.createdAt.localeCompare(b.createdAt) : b.createdAt.localeCompare(a.createdAt));
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const published = courseState.loading && !courseState.course ? "—" : list.filter(item => item.status === "Diterbitkan").length;
  const draftCount = courseState.loading && !courseState.course ? "—" : list.filter(item => item.status === "Draf").length;
  const draft = list.find(item => item.status === "Draf");
  return <div className="tg-material-list">
    <Heading title={`Detail Mata Pelajaran ${courseState.course?.name || "—"}`} action={!isReadOnly ? <Action href={`${base}/materi/baru`}><Solar name="book-2" />Tambah Modul Materi</Action> : undefined} />
    <SubjectTabs subject={subject} tab="/materi" />
    {isReadOnly && <Notice tone="info">Semester sebelumnya hanya dapat dilihat. Pilih semester aktif pada bilah atas untuk menambah, mengubah, menghapus, atau memublikasikan materi.</Notice>}
    {!isReadOnly && draft && <section className="tg-material-alert" role="status">
      <span className="tg-material-alert-icon"><Solar name="clipboard-list" /></span>
      <div className="tg-material-alert-copy"><h3>Perhatian Guru: {draft.title} berstatus Draf Belum Terbit.</h3><p>Terbitkan sekarang agar materi dapat diakses tepat waktu.</p></div>
      <Action href={`${base}/materi/${draft.id}/edit`} secondary><span>Publikasikan Sekarang</span><Solar name="arrow-right" /></Action>
    </section>}
    <Stats variant="compact" items={[
      { label: "MODUL DITERBITKAN", value: <><span>{published}</span><small>Modul Diunggah</small></>, note: "", icon: "clipboard-check" },
      { label: "DRAF BELUM RILIS", value: <><span>{draftCount}</span><small>Modul Disiapkan</small></>, note: "", icon: "calendar", warning: true },
    ]} />
    <Card className="tg-material-filter-card"><div className="tg-toolbar">
      <Search value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Cari judul atau deskripsi materi..." />
      <select aria-label="Filter status materi" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">Semua Status</option><option value="Diterbitkan">Diterbitkan</option><option value="Draf">Draf</option></select>
      <select aria-label="Urutkan materi" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}><option value="newest">Terbaru</option><option value="oldest">Terlama</option><option value="title">Judul A–Z</option></select>
      <Button tone="outline" onClick={() => exportXlsx("daftar-materi", [["Judul Materi", "Berkas Digital", "Sasaran Rombel", "Status"], ...rows.map(row => [row.title, row.file, (row.targetClasses || availableGroups).join(", ") || "—", row.status])], "Daftar Materi")}>Ekspor XLSX</Button>
    </div></Card>
    <Card className="tg-material-table-card" title="Daftar Materi Pokok & Modul Ajar">
      <Table label="Daftar materi dan modul ajar" headers={["Judul Materi", "Berkas Digital", "Sasaran Rombel", "Status", "Aksi Guru"]}>
        {pagedRows.map(item => <tr key={item.id} className={item.status === "Draf" ? "is-warning" : ""}>
          <td><strong>{item.title}</strong><small>{item.description}</small></td>
          <td><strong>{item.file}</strong><small>{item.date}</small></td>
          <td><div className="tg-material-groups">{(item.targetClasses || availableGroups).map(group => <span key={group}>{group}</span>)}</div></td>
          <td><Badge tone={item.status === "Diterbitkan" ? "success" : "warning"}>{item.status}</Badge></td>
          <td><div className="tg-material-row-actions">{isReadOnly ? <Badge tone="muted">Hanya lihat</Badge> : <><Action href={`${base}/materi/${item.id}/edit`} secondary>{item.status === "Draf" ? "Edit Konten" : "Edit"}</Action><Button tone="danger" onClick={() => setDeletingId(item.id)}>Hapus</Button></>}</div></td>
        </tr>)}
      </Table>
      {deleteMaterial.error && <Notice tone="error">{deleteMaterial.error}</Notice>}
      {!rows.length && <Empty text={courseState.error || (courseState.loading ? "Memuat materi..." : undefined)} isError={Boolean(courseState.error)} reset={() => { setSearch(""); setStatus(""); setPage(1); void courseState.reload(); }} />}
      <div className="tg-table-foot"><span>Menampilkan <strong>{pagedRows.length}</strong> dari <strong>{rows.length} Modul</strong></span><div className="tg-pages" aria-label="Halaman daftar materi">
        <button type="button" disabled={currentPage <= 1} aria-label="Halaman sebelumnya" onClick={() => setPage(currentPage - 1)}>‹</button>
        <span aria-current="page">{currentPage}</span>
        <button type="button" disabled={currentPage >= totalPages} aria-label="Halaman berikutnya" onClick={() => setPage(currentPage + 1)}>›</button>
      </div></div>
    </Card>
    {deletingId && <Dialog title="Hapus materi ini?" onClose={() => setDeletingId(null)}><p>Materi yang dihapus tidak dapat dikembalikan.</p>{deleteMaterial.error && <Notice tone="error">{deleteMaterial.error}</Notice>}<div className="tg-actions"><Button tone="outline" onClick={() => setDeletingId(null)}>Batal</Button><Button tone="danger" disabled={deleteMaterial.loading} onClick={() => { void deleteMaterial.run(undefined, `materials/${deletingId}`); }}>Hapus Materi</Button></div></Dialog>}
  </div>;
}
function assessmentTypeLabel(type: TeacherAssessment["assessment_type"]) {
  if (type === "practice") return "Tugas";
  if (type === "midterm") return "UTS";
  if (type === "final") return "UAS";
  return "Asesmen / Kuis";
}
export function AssessmentList({ subject }: { subject: Subject }) {
  const { isReadOnly } = useSemesterState();
  const base = subjectUrl(subject.id); const courseState = useTeacherCourse(subject);
  const courseIdsList = courseAllIds(courseState.course);
  const courseFilterQuery = courseIdsList.map(id => `course_ids[]=${id}`).join("&");
  const submissionsState = useTeacherResource<TeacherSubmission[]>(courseFilterQuery ? `submissions?${courseFilterQuery}` : "submissions", Boolean(courseState.course));
  const [search, setSearch] = useState(""); const [timeFilter, setTimeFilter] = useState(""); const [type, setType] = useState(""); const [status, setStatus] = useState(""); const [sort, setSort] = useState("deadline-desc"); const [page, setPage] = useState(1); const [deletingId, setDeletingId] = useState<string | null>(null);
  const [nowMs] = useState(() => Date.now());
  const deleteAssessment = useTeacherMutation("DELETE", "assessments/0", async () => { setDeletingId(null); await courseState.reload(); }, async () => { setDeletingId(null); await courseState.reload(); });
  const assessments = ((courseState.course?.sections || []) as TeacherSection[]).flatMap(section => (section.assessments || []) as TeacherAssessment[]);
  const list = assessments.map(item => ({ ...item, id: String(item.id), routeId: String(item.id), type: item.assessment_type, status: item.is_published ? "Diterbitkan" : "Draf" }));
  const nowDate = new Date(nowMs);
  const rows = list.filter(item => {
    if (!item.title.toLowerCase().includes(search.toLowerCase())) return false;
    if (type === "tugas" && item.type !== "practice") return false;
    if (type === "asesmen" && item.type === "practice") return false;
    if (status && item.status !== status) return false;
    if (timeFilter) {
      const targetDate = item.end_at || item.start_at;
      if (!targetDate) return false;
      const targetMs = new Date(targetDate).getTime();
      if (Number.isNaN(targetMs)) return false;
      if (timeFilter === "mendatang" && targetMs < nowMs) return false;
      if (timeFilter === "berakhir" && targetMs >= nowMs) return false;
      if (timeFilter === "minggu-ini" && (targetMs < nowMs || targetMs > nowMs + 7 * 24 * 60 * 60 * 1000)) return false;
      if (timeFilter === "bulan-ini") {
        const parsed = new Date(targetMs);
        if (parsed.getFullYear() !== nowDate.getFullYear() || parsed.getMonth() !== nowDate.getMonth()) return false;
      }
    }
    return true;
  }).sort((a, b) => {
    if (sort === "title") return a.title.localeCompare(b.title, "id");
    if (sort === "deadline-asc") return (a.end_at || "9999").localeCompare(b.end_at || "9999");
    return (b.end_at || "").localeCompare(a.end_at || "");
  });
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const courseGroups = courseClassNames(courseState.course);
  const activeClassLabel = courseSingleClassName(courseState.course) || (courseGroups.length === 1 ? courseGroups[0] : undefined);
  const gradebookHref = activeClassLabel
    ? `${subjectClassUrl(String(courseState.course?.id ?? subject.id), activeClassLabel)}/nilai`
    : "/guru/ekspor";
  const deletingItem = deletingId ? list.find(item => item.routeId === deletingId) : undefined;
  const deletingIsTask = deletingItem?.assessment_type === "practice";
  return <div className="tg-assessment-list">
    <Heading title="Tugas & Asesmen Pembelajaran" action={<div className="tg-actions tg-assessment-heading-actions"><Action href={gradebookHref} secondary>Rekap Nilai</Action>{!isReadOnly && <><Action href={`${base}/asesmen/baru?jenis=tugas`} secondary><Solar name="pen-new-square" />Buat Tugas Baru</Action><Action href={`${base}/asesmen/baru?jenis=kuis`}><Solar name="pen-new-square" />Buat Asesmen Baru</Action></>}</div>} />
    <SubjectTabs subject={subject} tab="/asesmen" />
    {isReadOnly && <Notice tone="info">Semester sebelumnya hanya dapat dilihat. Pilih semester aktif pada bilah atas untuk menambah, mengubah, menghapus, atau memublikasikan tugas maupun asesmen.</Notice>}
    <div className="tg-assessment-overview">
      <Card className="tg-assessment-summary"><div className="tg-assessment-summary-label"><span className="tg-assessment-summary-icon"><Solar name="clipboard-list" /></span><span>TOTAL TUGAS &amp; ASESMEN AKTIF</span></div><strong>{list.filter(item => item.is_published).length} Item</strong></Card>
      <Card className="tg-assessment-summary"><div className="tg-assessment-summary-label"><span className="tg-assessment-summary-icon tg-assessment-summary-scheduled"><Solar name="calendar" /></span><span>TERJADWAL</span></div><strong>{list.filter(item => item.start_at).length} Item</strong></Card>
    </div>
    <Card className="tg-assessment-filter-card"><div className="tg-toolbar">
      <Search value={search} onChange={value => { setSearch(value); setPage(1); }} placeholder="Cari judul tugas atau asesmen..." />
      <span className="tg-assessment-sort-label">Filter:</span>
      <select aria-label="Filter waktu" value={timeFilter} onChange={event => { setTimeFilter(event.target.value); setPage(1); }}>
        <option value="">Semua Waktu</option>
        <option value="minggu-ini">7 Hari ke Depan</option>
        <option value="bulan-ini">Bulan Ini</option>
        <option value="mendatang">Akan Datang</option>
        <option value="berakhir">Sudah Berakhir</option>
      </select>
      <select aria-label="Kategori tugas atau asesmen" value={type} onChange={event => { setType(event.target.value); setPage(1); }}>
        <option value="">Semua Kategori</option>
        <option value="tugas">Tugas</option>
        <option value="asesmen">Asesmen</option>
      </select>
      <select className="tg-assessment-status-filter" aria-label="Status tugas atau asesmen" value={status} onChange={event => { setStatus(event.target.value); setPage(1); }}><option value="">Semua Status</option><option>Diterbitkan</option><option>Draf</option></select>
      <select aria-label="Urutkan asesmen" value={sort} onChange={event => { setSort(event.target.value); setPage(1); }}>
        <option value="deadline-desc">Tenggat Terbaru</option>
        <option value="deadline-asc">Tenggat Terdekat</option>
        <option value="title">Judul A–Z</option>
      </select>
    </div></Card>
    {pagedRows.map(item => {
      const routeId = item.routeId;
      const taskRecord = item.assessment_type === "practice";
      const itemSubmissions = (submissionsState.data || []).filter(submission => String(submission.assessment?.id) === String(item.id) && submission.status !== "in_progress");
      const itemScores = itemSubmissions.filter(submission => !submission.is_draft_grade && typeof submission.score === "number").map(submission => submission.score as number);
      const itemGraded = itemScores.length;
      const itemWaiting = itemSubmissions.length - itemGraded;
      const passingScore = typeof item.passing_score === "number" ? item.passing_score : null;
      const followUpCount = passingScore !== null
        ? itemScores.filter(score => score < passingScore).length
        : itemWaiting;
      const itemMetrics = [
        { label: "Rata-Rata Nilai Sementara", value: itemScores.length ? mean(itemScores).toFixed(1) : "—", note: itemScores.length ? `${itemScores.length} nilai` : "", tone: "average" },
        { label: "Nilai Tertinggi Sementara", value: itemScores.length ? String(Math.max(...itemScores)) : "—", note: "", tone: "highest" },
        { label: "Nilai Terendah Sementara", value: itemScores.length ? String(Math.min(...itemScores)) : "—", note: "", tone: "lowest" },
        { label: "Perlu Tindak Lanjut", value: itemSubmissions.length ? `${followUpCount} Siswa` : "—", note: passingScore !== null ? `Di bawah KKTP ${passingScore}` : "Menunggu koreksi", tone: "follow-up" },
      ];
      const explicitAudience = Array.isArray(item.audience_class_room_names) && item.audience_class_room_names.length > 0
        ? item.audience_class_room_names.map(normalizeClassLabel).filter(Boolean)
        : Array.isArray(item.target_classes) && item.target_classes.length > 0
          ? item.target_classes.map(normalizeClassLabel).filter(Boolean)
          : [];
      const fallbackOwnerGroup = courseSingleClassName(courseState.course) || courseGroups[0];
      const itemGroups = explicitAudience.length > 0
        ? explicitAudience
        : [...new Set([
            ...(fallbackOwnerGroup ? [fallbackOwnerGroup] : []),
            ...itemSubmissions.map(submissionClassName).filter(Boolean),
          ])];
      const itemGroupPending = itemGroups.map(group => {
        const groupSubs = itemSubmissions.filter(submission => submissionClassName(submission) === group);
        const completed = groupSubs.filter(submission => !submission.is_draft_grade && typeof submission.score === "number").length;
        const pending = groupSubs.length - completed;
        const students = courseStudentsCountForClass(courseState.course, group) ?? (itemGroups.length === 1 ? (courseState.course?.students_count ?? groupSubs.length) : groupSubs.length);
        const missing = Math.max(0, students - groupSubs.length);
        return { group, pending, students, missing, completed };
      });
      const taskDistribution = [{ label: "Sudah Dinilai", count: itemGraded, tone: "graded" }, { label: "Menunggu Koreksi", count: itemWaiting, tone: "pending" }];
      const itemPercent = itemSubmissions.length ? Math.round(itemGraded / itemSubmissions.length * 100) : 0;
      const audienceStudentsTotal = typeof item.audience_students_count === "number"
        ? item.audience_students_count
        : (itemGroupPending.length > 0
          ? itemGroupPending.reduce((sum, g) => sum + g.students, 0)
          : courseState.course?.students_count);
      const audienceLabel = itemGroups.length > 0 ? itemGroups.join(", ") : (courseSingleClassName(courseState.course) || courseClassName(courseState.course) || "—");
      return <Card key={item.id} className={`tg-assessment-card tg-assessment-record ${taskRecord ? "tg-task-record" : item.status === "Berjalan" ? "tg-quiz-state-running" : item.status === "Telah Ditutup" ? "tg-quiz-state-closed" : ""}`}>
        <div className="tg-assessment-record-content">
          <div className="tg-assessment-record-heading">
            <div className="tg-assessment-record-meta"><Badge tone={taskRecord ? "primary" : "info"}>{assessmentTypeLabel(item.assessment_type)}</Badge>{taskRecord ? <Badge tone={item.status === "Diterbitkan" ? "success" : "warning"}><Solar name="clipboard-check" />{item.status}</Badge> : <Badge tone={item.status === "Diterbitkan" ? "info" : "warning"}><Solar name="smartphone" />{item.status}</Badge>}<Badge tone="muted">Kelas {audienceLabel} ({audienceStudentsTotal ?? "—"} siswa)</Badge></div>
            <div className={`tg-assessment-deadline ${taskRecord ? "" : "tg-assessment-finished"}`}><span>{taskRecord ? "Tenggat Pengumpulan" : "Selesai Pada"}</span><strong>{displayDate(item.end_at)}</strong></div>
          </div>
          <h2>{item.title}</h2>
          {taskRecord ? <>
            <div className="tg-assessment-progress-card">
              <div className="tg-assessment-progress-heading"><strong>Progres Pengoreksian Rombel Target ({audienceStudentsTotal ?? "—"} Siswa)</strong><span>{itemSubmissions.length} pengumpulan dari {audienceStudentsTotal ?? "—"} siswa</span></div>
              <div className="tg-assessment-segmented-progress" role="progressbar" aria-label="Progres pengumpulan dan koreksi" aria-valuenow={itemPercent} aria-valuemin={0} aria-valuemax={100}>{taskDistribution.map(part => <span key={part.tone} className={`tg-assessment-segment tg-${part.tone}`} style={{ flexGrow: part.count }} />)}</div>
              <div className="tg-assessment-legend">{taskDistribution.map(part => <span key={part.tone} className={`tg-assessment-legend-${part.tone}`}><strong>{part.count}</strong> {part.label} ({itemSubmissions.length ? Math.round(part.count / itemSubmissions.length * 100) : 0}%)</span>)}</div>
            </div>
            <div className="tg-assessment-groups">{itemGroupPending.map(({ group, pending, students, missing, completed }) => <div className="tg-assessment-group" key={group}><div><strong>Kelas {gradeRoman[group[0]] || group[0]}-{group.slice(1)}</strong><span>{students} Siswa • {missing ? `${missing} Belum Kumpul` : "100% Kumpul"}</span></div><div className="tg-assessment-group-status"><Badge tone={pending > 0 ? "error" : "success"}>{pending} Tunggu</Badge><span className="tg-assessment-completed">{completed} Selesai</span></div></div>)}</div>
          </> : <div className="tg-quiz-metrics">{itemMetrics.map(metric => <div key={metric.label} className={`tg-quiz-metric tg-quiz-metric-${metric.tone}`}><strong>{metric.label}</strong><b>{metric.value}</b><span>{metric.note}</span></div>)}</div>}
          <div className="tg-assessment-record-actions">{!isReadOnly && <><Action href={`${base}/asesmen/${routeId}/edit?jenis=${taskRecord ? "tugas" : "kuis"}`} secondary><Solar name="pen-new-square" />Edit</Action><Button tone="danger" onClick={() => setDeletingId(routeId)}>Hapus</Button></>}<Action href={`${base}/asesmen/${routeId}/analisis`} secondary><Solar name="eye" />Lihat Hasil &amp; Analisis</Action><Action href={`${base}/asesmen/${routeId}/pengumpulan`}><Solar name="clipboard-check" />{taskRecord ? "Periksa Pengumpulan" : "Pengumpulan"}</Action></div>
        </div>
      </Card>;
    })}
    {deleteAssessment.error && <Notice tone="error">{deleteAssessment.error}</Notice>}
    {!rows.length && <Card><Empty text={courseState.error || submissionsState.error || (courseState.loading || submissionsState.loading ? "Memuat tugas & asesmen..." : (!search && !timeFilter && !type && !status ? "Belum ada tugas atau asesmen pada mata pelajaran ini." : undefined))} isError={Boolean(courseState.error || submissionsState.error)} reset={() => { setSearch(""); setTimeFilter(""); setType(""); setStatus(""); setPage(1); void courseState.reload(); void submissionsState.reload(); }} /></Card>}
    <Card className="tg-assessment-pagination"><span>Menampilkan <strong>{pagedRows.length}</strong> dari <strong>{rows.length}</strong> Tugas &amp; Asesmen Terdaftar</span><div className="tg-pages" aria-label="Halaman tugas dan asesmen">
      <button type="button" disabled={currentPage <= 1} aria-label="Halaman sebelumnya" onClick={() => setPage(currentPage - 1)}>←</button>
      <span aria-current="page">{currentPage}</span>
      <button type="button" disabled={currentPage >= totalPages} aria-label="Halaman berikutnya" onClick={() => setPage(currentPage + 1)}>→</button>
    </div></Card>
    {deletingId && <Dialog title={deletingIsTask ? "Hapus tugas ini?" : "Hapus asesmen ini?"} onClose={() => setDeletingId(null)}><p>{deletingIsTask ? "Tugas beserta seluruh soalnya akan dihapus dan tidak dapat dikembalikan." : "Asesmen beserta seluruh soalnya akan dihapus dan tidak dapat dikembalikan."}</p>{deleteAssessment.error && <Notice tone="error">{deleteAssessment.error}</Notice>}<div className="tg-actions"><Button tone="outline" onClick={() => setDeletingId(null)}>Batal</Button><Button tone="danger" disabled={deleteAssessment.loading} onClick={() => { void deleteAssessment.run(undefined, `assessments/${deletingId}`); }}>{deletingIsTask ? "Hapus Tugas" : "Hapus Asesmen"}</Button></div></Dialog>}
  </div>;
}
