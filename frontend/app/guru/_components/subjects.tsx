"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Action, Badge, Button, Card, Chart, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table, Tabs } from "./ui";
import { subjectUrl, classUrl, exportCsv, mean, type Subject } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherCourse, useTeacherCourses, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { assessmentTypeForUiLabel, courseAllIds, courseClassName, courseClassNames, courseClassRoomIds, courseSingleClassName, courseStudentsCountForClass, displayDate, fieldErrorMessage, formatAcademicPeriod, formatMaterialFileLabel, gradeFromCourseOrSubject, normalizeClassLabel, subjectFromCourse, submissionClassName, type TeacherAssessment, type TeacherCourse, type TeacherGradeReport, type TeacherMaterial, type TeacherSection, type TeacherSubmission } from "./teacher-api";

const gradeRoman: Record<string, string> = { "7": "VII", "8": "VIII", "9": "IX" };

export function SubjectList() {
  const [search, setSearch] = useState(""); const [grade, setGrade] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [assignmentId, setAssignmentId] = useState("");
  const [courseName, setCourseName] = useState("");
  const [courseDesc, setCourseDesc] = useState("");
  const [createMessage, setCreateMessage] = useState("");
  useAutoDismiss(createMessage, () => setCreateMessage(""));
  const resource = useTeacherCourses();
  const createCourse = useTeacherMutation("POST", "courses", async () => {
    setCreateOpen(false);
    setAssignmentId("");
    setCourseName("");
    setCourseDesc("");
    setCreateMessage("Mata pelajaran berhasil ditambahkan.");
    await resource.reload();
  });
  const allCourses = resource.data || [];
  const rows = allCourses.map(course => {
    const mapped = subjectFromCourse(course);
    return { ...mapped, grade: gradeFromCourseOrSubject(course, mapped) };
  }).filter(subject => `${subject.name} ${subject.code}`.toLowerCase().includes(search.toLowerCase()) && (!grade || String(subject.grade ?? "") === grade));
  const totalClassIds = new Set(allCourses.flatMap(course => courseClassRoomIds(course)));
  const totalStudents = allCourses.length ? allCourses.reduce((sum, course) => sum + (course.students_count ?? 0), 0) : null;
  const academicYearName = resource.academicYear?.name || allCourses[0]?.academic_year?.name || "—";

  return <div className="tg-subject-list">
    <Heading hero title="Mata Pelajaran" description={`Daftar mata pelajaran yang diampu pada Tahun Ajaran ${academicYearName}`} action={<div className="tg-inline"><Badge><Solar name="calendar" />{formatAcademicPeriod(resource.academicYear || allCourses[0]?.academic_year, resource.semester)}</Badge><Button onClick={() => setCreateOpen(true)}><Solar name="add-circle" />Buat Mapel</Button></div>} />
    {(createMessage || createCourse.error) && <Notice tone={createCourse.error ? "error" : "success"}>{fieldErrorMessage(createCourse.fieldErrors) || createCourse.error || createMessage}</Notice>}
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
            <div className="tg-inline tg-small"><span>Rombel:</span>{subject.classes.length ? subject.classes.map(group => <Link className="tg-subject-group" key={group} href={classUrl(group)}><Badge>{group}</Badge></Link>) : <Badge tone="muted">—</Badge>}</div>
            <Badge>{subject.students ?? "—"} Siswa Total</Badge>
          </div>
          <Progress value={subject.progress} label="Progres Materi Semester" emptyLabel="—" />
          <div className="tg-between tg-divider tg-subject-updated"><small><Solar name="clock-circle" />—</small><Action href={subjectUrl(subject.id)}>Buka Mata Pelajaran <Solar name="arrow-right" /></Action></div>
        </div>
      </Card>)}
    </div>
    {!rows.length && <Card><Empty text={resource.error || (resource.loading ? "Memuat data mata pelajaran..." : "Mata pelajaran tidak ditemukan")} reset={() => { setSearch(""); setGrade(""); void resource.reload(); }} /></Card>}
    {createOpen && <Dialog title="Buat Mata Pelajaran (Course)" onClose={() => setCreateOpen(false)}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        const numericId = Number(assignmentId);
        if (!Number.isInteger(numericId) || numericId <= 0) return;
        void createCourse.run({
          teaching_assignment_id: numericId,
          ...(courseName.trim() ? { name: courseName.trim() } : {}),
          ...(courseDesc.trim() ? { description: courseDesc.trim() } : {}),
        });
      }}>
        <label className="tg-field"><span>ID Penugasan Mengajar (Teaching Assignment) *</span><input type="number" min={1} required value={assignmentId} onChange={event => setAssignmentId(event.target.value)} placeholder="Contoh: 1" /></label>
        <label className="tg-field"><span>Nama Mata Pelajaran (Opsional)</span><input maxLength={255} value={courseName} onChange={event => setCourseName(event.target.value)} placeholder="Kosongkan untuk memakai nama mapel dari penugasan" /></label>
        <label className="tg-field"><span>Deskripsi (Opsional)</span><textarea rows={3} value={courseDesc} onChange={event => setCourseDesc(event.target.value)} placeholder="Deskripsi singkat mata pelajaran..." /></label>
        {createCourse.error && <Notice tone="error">{fieldErrorMessage(createCourse.fieldErrors) || createCourse.error}</Notice>}
        <div className="tg-actions"><Button type="button" tone="outline" onClick={() => setCreateOpen(false)}>Batal</Button><Button type="submit" disabled={createCourse.loading}>{createCourse.loading ? "Menyimpan..." : "Buat Mata Pelajaran"}</Button></div>
      </form>
    </Dialog>}
  </div>;
}
export function SubjectTabs({ subject, tab = "" }: { subject: Subject; tab?: string }) {
  const base = subjectUrl(subject.id);
  const items = [
    { label: "Ringkasan & Silabus", href: base },
    { label: "Daftar Materi", href: base + "/materi" },
    { label: "Daftar Tugas", href: base + "/asesmen?tugas" },
    { label: "Daftar Asesmen", href: base + "/asesmen" },
  ];
  const uniqueItems = items.filter((item, index, all) => all.findIndex(candidate => candidate.label === item.label) === index);
  return <Tabs active={base + tab} items={uniqueItems} className="tg-subject-tabs" />;
}
function CourseClassSwitcher({ course, tab = "" }: { course?: TeacherCourse | null; tab?: string }) {
  const courseClasses = Array.isArray(course?.course_classes)
    ? course.course_classes.filter(item => item && typeof item.course_id === "number")
    : [];
  if (courseClasses.length <= 1) return null;
  return (
    <Card>
      <div className="tg-between" style={{ flexWrap: "wrap", gap: "var(--space-sm)" }}>
        <div className="tg-inline tg-small">
          <Solar name="users-group-rounded" />
          <strong>Pilih Rombel:</strong>
        </div>
        <div className="tg-inline" style={{ flexWrap: "wrap", gap: "var(--space-xs)" }}>
          {courseClasses.map(item => {
            const isActive = item.course_id === course?.id;
            const label = normalizeClassLabel(item.class_room_name) || `Kelas #${item.course_id}`;
            return (
              <Link
                key={item.course_id}
                href={`${subjectUrl(String(item.course_id))}${tab}`}
                className={`tg-button ${isActive ? "" : "tg-button-outline"}`}
                aria-current={isActive ? "page" : undefined}
              >
                {label}
                {typeof item.students_count === "number" ? ` (${item.students_count})` : ""}
              </Link>
            );
          })}
        </div>
      </div>
    </Card>
  );
}
export function SubjectSummary({ subject, teacher }: { subject: Subject; teacher: string }) {
  const router = useRouter();
  const base = subjectUrl(subject.id);
  const courseState = useTeacherCourse(subject);
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const submissionsState = useTeacherResource<TeacherSubmission[]>("submissions");
  const apiCourse = courseState.course;
  const courseSections = (apiCourse?.sections || []) as TeacherSection[];
  const apiAssessments = courseSections.flatMap(section => section.assessments || []) as TeacherAssessment[];
  const apiMaterials = courseSections.flatMap(section => section.materials || []) as TeacherMaterial[];
  const latestMaterial = [...apiMaterials].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || ""))[0];
  const activeAssessment = apiAssessments.find(item => item.is_published);
  const [semester, setSemester] = useState("Ganjil");
  const [cp, setCp] = useState(false);
  const [editCourseOpen, setEditCourseOpen] = useState(false);
  const [editCourseName, setEditCourseName] = useState("");
  const [editCourseDesc, setEditCourseDesc] = useState("");
  const [editCourseActive, setEditCourseActive] = useState(true);
  const [deleteCourseOpen, setDeleteCourseOpen] = useState(false);
  const [newSectionTitle, setNewSectionTitle] = useState("");
  const [editingSection, setEditingSection] = useState<TeacherSection | null>(null);
  const [editSectionTitle, setEditSectionTitle] = useState("");
  const [deletingSection, setDeletingSection] = useState<TeacherSection | null>(null);
  const [message, setMessage] = useState("");
  useAutoDismiss(message, () => setMessage(""));

  const updateCourse = useTeacherMutation("PUT", `courses/${apiCourse?.id ?? 0}`, async () => {
    setEditCourseOpen(false);
    setMessage("Informasi mata pelajaran berhasil diperbarui.");
    await courseState.reload();
  });
  const deleteCourse = useTeacherMutation("DELETE", `courses/${apiCourse?.id ?? 0}`, async () => {
    setDeleteCourseOpen(false);
    router.push("/guru/mata-pelajaran");
  });
  const createSection = useTeacherMutation("POST", `courses/${apiCourse?.id ?? 0}/sections`, async () => {
    setNewSectionTitle("");
    setMessage("Bab / bagian berhasil ditambahkan.");
    await courseState.reload();
  });
  const updateSection = useTeacherMutation("PUT", "sections/0", async () => {
    setEditingSection(null);
    setEditSectionTitle("");
    setMessage("Nama bab / bagian berhasil diperbarui.");
    await courseState.reload();
  });
  const deleteSection = useTeacherMutation("DELETE", "sections/0", async () => {
    setDeletingSection(null);
    setMessage("Bab / bagian berhasil dihapus.");
    await courseState.reload();
  });

  const titles: { element: string; title: string }[] = [];
  const courseClasses = Array.isArray(apiCourse?.course_classes)
    ? apiCourse.course_classes.filter(item => item && typeof item.course_id === "number")
    : [];
  const totalGroupStudents = courseClasses.length > 1
    ? courseClasses.reduce((sum, item) => sum + (item.students_count ?? 0), 0)
    : apiCourse?.students_count;
  const fallbackClassNames = courseClassNames(apiCourse);

  const courseIdSet = new Set(courseAllIds(apiCourse));
  const reportRows = (gradeReport.data?.submissions || []).filter(row => row.course_id !== null && courseIdSet.has(row.course_id));
  const gradedRows = reportRows.filter(row => typeof row.score === "number");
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

  const activeSubmissions = activeAssessment
    ? (submissionsState.data || []).filter(item => item.assessment?.id === activeAssessment.id)
    : [];
  const activeStudentsTotal = totalGroupStudents ?? apiCourse?.students_count ?? 0;
  const activePercent = activeStudentsTotal > 0
    ? Math.min(100, Math.round((activeSubmissions.length / activeStudentsTotal) * 100))
    : 0;

  const mutationError = fieldErrorMessage(updateCourse.fieldErrors) || updateCourse.error || deleteCourse.error || fieldErrorMessage(createSection.fieldErrors) || createSection.error || fieldErrorMessage(updateSection.fieldErrors) || updateSection.error || deleteSection.error;

  return <div className="tg-subject-summary">
    <Heading title={`Detail Mata Pelajaran ${apiCourse?.name || "—"}`} action={<div className="tg-actions">
      {apiCourse && <Button tone="outline" onClick={() => { setEditCourseName(apiCourse.name); setEditCourseDesc(apiCourse.description || ""); setEditCourseActive(apiCourse.is_active !== false); setEditCourseOpen(true); }}><Solar name="pen-new-square" />Edit Mapel</Button>}
      {apiCourse && <Button tone="danger" onClick={() => setDeleteCourseOpen(true)}>Hapus Mapel</Button>}
      <Button onClick={() => setCp(true)}>Kelola Capaian Pembelajaran (CP)</Button>
    </div>} />
    <SubjectTabs subject={subject} />
    <CourseClassSwitcher course={apiCourse} />
    <Stats items={[
      { label: "Guru Pengampu", value: <span style={{ fontSize: "var(--text-l16-size)" }}>{teacher}</span>, note: "Guru mata pelajaran", icon: "user" },
      { label: "Rombel Terdaftar", value: courseClassName(apiCourse) || "—", note: `${totalGroupStudents ?? apiCourse?.students_count ?? "—"} Siswa Total`, icon: "users-group-rounded" },
      { label: "Ketuntasan KKTP", value: passRate !== null ? <>{passRate}%</> : <>— <small>Poin</small></>, note: withKktp.length ? `${passedCount} dari ${withKktp.length} tuntas` : "", icon: "target" },
      { label: "Rata-rata Nilai", value: averageScore !== null ? averageScore.toFixed(1) : "—", note: scores.length ? `Dari ${scores.length} nilai` : "", icon: "chart-square" },
    ]} />
    {(courseState.error || mutationError || message) && <Notice tone={courseState.error || mutationError ? "error" : "info"}>{courseState.error || mutationError || message}</Notice>}
    <div className="tg-columns">
      <div className="tg-stack">
      <Card title="Bab & Bagian Pembelajaran (Section)" description="Kelola struktur pertemuan atau bab pada mata pelajaran ini">
        <div className="tg-stack">
          {courseSections.map((sec, idx) => <div key={sec.id} className="tg-subcard tg-soft tg-between">
            <div>
              <strong>{String(idx + 1).padStart(2, "0")}. {sec.title}</strong>
              <p className="tg-small">{(sec.materials || []).length} materi · {(sec.assessments || []).length} asesmen</p>
            </div>
            <div className="tg-inline">
              <Button tone="outline" onClick={() => { setEditingSection(sec); setEditSectionTitle(sec.title); }}>Ubah</Button>
              <Button tone="danger" onClick={() => setDeletingSection(sec)}>Hapus</Button>
            </div>
          </div>)}
          {!courseSections.length && <p className="tg-small">Belum ada bab / bagian. Tambahkan di bawah ini atau otomatis dibuat saat menambah materi/asesmen.</p>}
          {apiCourse && <form className="tg-inline tg-divider" onSubmit={event => {
            event.preventDefault();
            if (!newSectionTitle.trim()) return;
            void createSection.run({ title: newSectionTitle.trim() }, `courses/${apiCourse.id}/sections`);
          }}>
            <input style={{ flex: 1 }} maxLength={255} value={newSectionTitle} onChange={event => setNewSectionTitle(event.target.value)} placeholder="Judul bab / bagian baru, mis. Pertemuan 2..." />
            <Button type="submit" disabled={createSection.loading || !newSectionTitle.trim()}>{createSection.loading ? "Menambah..." : "+ Tambah Bab"}</Button>
          </form>}
        </div>
      </Card>
      <Card title="Alur Tujuan Pembelajaran" action={<select aria-label="Semester silabus" value={semester} onChange={event => setSemester(event.target.value)}><option>Ganjil</option><option>Genap</option></select>}>
        <Table headers={["No", "Elemen CP", "Judul Materi", "Status", "Aksi"]}>
          {titles.map((item, index) => <tr key={item.element} className={index === 3 && semester === "Ganjil" ? "is-active" : ""}>
            <td>{String(index + 1).padStart(2, "0")}</td><td><strong>{item.element}</strong></td><td>{item.title}</td>
            <td><Badge tone={semester === "Genap" ? "muted" : index < 3 ? "success" : "primary"}>{semester === "Genap" ? "Belum" : index < 3 ? "Selesai" : "Berjalan"}</Badge></td>
            <td>{index === 3 && semester === "Ganjil" ? <Action href={`${base}/materi/bab-4/edit`}><Solar name="eye" />Buka Materi</Action> : <Link className="tg-link" href={`${base}/materi`}>Rincian <Solar name="arrow-right" /></Link>}</td>
          </tr>)}
        </Table>
        <div className="tg-divider tg-stack tg-summary-task">
          <div className="tg-between"><h3>Tugas & Asesmen Berjalan</h3><Link className="tg-link" href={`${base}/asesmen`}>Lihat Semua Tugas <Solar name="arrow-right" /></Link></div>
          <div className="tg-subcard tg-soft">
            <p className="tg-summary-deadline"><Solar name="clock-circle" />{displayDate(activeAssessment?.end_at)}</p>
            <h3>{activeAssessment?.title || "—"}</h3><p className="tg-small">{activeAssessment?.description || "—"}</p>
            <div className="tg-summary-collection">
              <div className="tg-between tg-small"><span>Progres Pengumpulan</span><strong>{activeAssessment ? (activeStudentsTotal > 0 ? `${activeSubmissions.length} / ${activeStudentsTotal} Siswa Terkumpul` : `${activeSubmissions.length} Pengumpulan`) : "— / — Siswa Terkumpul"}</strong></div>
              <div className="tg-track" role="progressbar" aria-label="Progres Pengumpulan" aria-valuenow={activePercent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${activePercent}%` }} /></div>
              <div className="tg-between tg-small"><span /><strong>{activeAssessment && activeStudentsTotal > 0 ? `${activePercent}%` : "—"}</strong></div>
            </div>
          </div>
          <Action href={activeAssessment ? `${base}/asesmen/${activeAssessment.id}/pengumpulan` : `${base}/asesmen`}><Solar name="clipboard-check" />Periksa Tugas</Action>
        </div>
      </Card>
      </div>
      <aside className="tg-stack">
        <Card title="Distribusi Nilai & Ketuntasan" action={<Badge tone={passRate !== null ? (passRate >= 75 ? "success" : "warning") : "muted"}>{passRate !== null ? `${passRate}% Tuntas` : scores.length ? `${scores.length} Nilai` : "—"}</Badge>}>
          <strong className="tg-grade-total">{averageScore !== null ? averageScore.toFixed(1) : "—"} <small>/ 100 Rata-rata Gabungan</small></strong>
          <div className="tg-summary-chart-label tg-label">Distribusi Nilai Siswa</div><Chart values={scores.length ? histogram : []} labels={["0–59", "60–69", "70–79", "80–89", "90–100"]} maxBarHeight={56} />
          <div className="tg-stack tg-divider tg-summary-groups">
            <h3>Rincian Rombongan Belajar</h3>
            {courseClasses.length > 0 ? courseClasses.map(item => {
              const label = normalizeClassLabel(item.class_room_name);
              const isActive = item.course_id === apiCourse?.id;
              return (
                <div key={item.course_id} className="tg-subcard tg-soft tg-between">
                  <div>
                    <div className="tg-inline">
                      <strong>{label ? `Kelas ${label}` : `Rombel #${item.course_id}`}</strong>
                      {isActive && courseClasses.length > 1 && <Badge tone="primary">Aktif</Badge>}
                    </div>
                    <p className="tg-small">{item.students_count ?? "—"} Siswa</p>
                  </div>
                  <div className="tg-inline">
                    {!isActive && <Action href={subjectUrl(String(item.course_id))} secondary>Pilih</Action>}
                    {label && <Link className="tg-link" href={classUrl(label)}>Buka Kelas <Solar name="arrow-right" /></Link>}
                  </div>
                </div>
              );
            }) : fallbackClassNames.map(label => (
              <div key={label} className="tg-subcard tg-soft tg-between">
                <div>
                  <strong>Kelas {label}</strong>
                  <p className="tg-small">{apiCourse?.students_count ?? "—"} Siswa</p>
                </div>
                <Link className="tg-link" href={classUrl(label)}>Buka Kelas <Solar name="arrow-right" /></Link>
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
                <span className="tg-summary-read-status"><Solar name="check-circle" /><span className="tg-summary-read-label">—</span></span>
                <Action href={`${base}/materi`} secondary>Lihat Modul <Solar name="arrow-right" /></Action>
              </div>
            </div>
          </div>
          <div className="tg-divider tg-summary-upload"><Action href={`${base}/materi/baru`} secondary><Solar name="pen-new-square" />Unggah Dokumen Bahan Ajar Tambahan</Action></div>
        </Card>
      </aside>
    </div>
    {cp && <Dialog title="Capaian Pembelajaran" onClose={() => setCp(false)}><form className="tg-stack tg-divider" onSubmit={event => { event.preventDefault(); const value = new FormData(event.currentTarget).get("cp"); try { sessionStorage.setItem(`teacher-cp-${subject.id}`, String(value)); setMessage("Capaian pembelajaran disimpan pada pratinjau sesi ini."); setCp(false); } catch { setMessage("Penyimpanan browser tidak tersedia."); } }}><label className="tg-field"><span>Tujuan Pembelajaran</span><textarea name="cp" required defaultValue={typeof window === "undefined" ? "" : sessionStorage.getItem(`teacher-cp-${subject.id}`) || "Peserta didik mampu merancang konfigurasi topologi jaringan lokal dan menjelaskan cara kerja jaringan komputer."} /></label><Button type="submit">Simpan Capaian</Button></form></Dialog>}
    {editCourseOpen && apiCourse && <Dialog title="Edit Informasi Mata Pelajaran" onClose={() => setEditCourseOpen(false)}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        if (!editCourseName.trim()) return;
        void updateCourse.run({ name: editCourseName.trim(), description: editCourseDesc.trim() || null, is_active: editCourseActive }, `courses/${apiCourse.id}`);
      }}>
        <label className="tg-field"><span>Nama Mata Pelajaran *</span><input required maxLength={255} value={editCourseName} onChange={event => setEditCourseName(event.target.value)} /></label>
        <label className="tg-field"><span>Deskripsi</span><textarea rows={3} value={editCourseDesc} onChange={event => setEditCourseDesc(event.target.value)} /></label>
        <label className="tg-inline"><input type="checkbox" checked={editCourseActive} onChange={event => setEditCourseActive(event.target.checked)} /><span>Mata pelajaran aktif</span></label>
        <div className="tg-actions"><Button type="button" tone="outline" onClick={() => setEditCourseOpen(false)}>Batal</Button><Button type="submit" disabled={updateCourse.loading}>{updateCourse.loading ? "Menyimpan..." : "Simpan Perubahan"}</Button></div>
      </form>
    </Dialog>}
    {deleteCourseOpen && apiCourse && <Dialog title="Hapus mata pelajaran ini?" onClose={() => setDeleteCourseOpen(false)}>
      <p>Mata pelajaran <strong>{apiCourse.name}</strong> akan dinonaktifkan dan dihapus dari daftar mata pelajaran Anda.</p>
      <div className="tg-actions"><Button tone="outline" onClick={() => setDeleteCourseOpen(false)}>Batal</Button><Button tone="danger" disabled={deleteCourse.loading} onClick={() => void deleteCourse.run(undefined, `courses/${apiCourse.id}`)}>{deleteCourse.loading ? "Menghapus..." : "Hapus Mata Pelajaran"}</Button></div>
    </Dialog>}
    {editingSection && <Dialog title="Ubah Nama Bab / Bagian" onClose={() => setEditingSection(null)}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        if (!editSectionTitle.trim()) return;
        void updateSection.run({ title: editSectionTitle.trim() }, `sections/${editingSection.id}`);
      }}>
        <label className="tg-field"><span>Judul Bab / Bagian *</span><input required maxLength={255} value={editSectionTitle} onChange={event => setEditSectionTitle(event.target.value)} /></label>
        <div className="tg-actions"><Button type="button" tone="outline" onClick={() => setEditingSection(null)}>Batal</Button><Button type="submit" disabled={updateSection.loading}>{updateSection.loading ? "Menyimpan..." : "Simpan"}</Button></div>
      </form>
    </Dialog>}
    {deletingSection && <Dialog title="Hapus bab / bagian ini?" onClose={() => setDeletingSection(null)}>
      <p>Bab <strong>{deletingSection.title}</strong> beserta materi dan asesmen di dalamnya akan dihapus.</p>
      <div className="tg-actions"><Button tone="outline" onClick={() => setDeletingSection(null)}>Batal</Button><Button tone="danger" disabled={deleteSection.loading} onClick={() => void deleteSection.run(undefined, `sections/${deletingSection.id}`)}>{deleteSection.loading ? "Menghapus..." : "Hapus Bab"}</Button></div>
    </Dialog>}
  </div>;
}
export function MaterialList({ subject }: { subject: Subject }) {
  const base = subjectUrl(subject.id); const courseState = useTeacherCourse(subject); const [search, setSearch] = useState(""); const [status, setStatus] = useState(""); const [deletingId, setDeletingId] = useState<string | null>(null);
  const deleteMaterial = useTeacherMutation("DELETE", "materials/0", async () => { setDeletingId(null); await courseState.reload(); }, async () => { setDeletingId(null); await courseState.reload(); });
  const list = ((courseState.course?.sections || []) as TeacherSection[]).flatMap(section => (section.materials || []) as TeacherMaterial[]).map(item => ({ id: String(item.id), title: item.title, description: "", progress: null as number | null, file: formatMaterialFileLabel(item), date: displayDate(item.created_at), status: item.is_published === false ? "Draf" : "Diterbitkan", content: item.body || "", files: item.file_path ? [item.file_path] : [] }));
  const activeClassLabel = courseSingleClassName(courseState.course);
  const availableGroups: string[] = activeClassLabel ? [activeClassLabel] : courseClassNames(courseState.course);
  const rows = list.filter(item => `${item.title} ${item.description}`.toLowerCase().includes(search.toLowerCase()) && (!status || item.status === status));
  const published = courseState.loading && !courseState.course ? "—" : list.filter(item => item.status === "Diterbitkan").length;
  const draftCount = courseState.loading && !courseState.course ? "—" : list.filter(item => item.status === "Draf").length;
  const draft = list.find(item => item.status === "Draf");
  return <div className="tg-material-list">
    <Heading title={`Detail Mata Pelajaran ${courseState.course?.name || "—"}`} action={<Action href={`${base}/materi/baru`}><Solar name="book-2" />Tambah Modul Materi</Action>} />
    <SubjectTabs subject={subject} tab="/materi" />
    <CourseClassSwitcher course={courseState.course} tab="/materi" />
    {draft && <section className="tg-material-alert" role="status">
      <span className="tg-material-alert-icon"><Solar name="clipboard-list" /></span>
      <div className="tg-material-alert-copy"><h3>Perhatian Guru: {draft.title} berstatus Draf Belum Terbit.</h3><p>Terbitkan sekarang agar materi dapat diakses tepat waktu.</p></div>
      <Action href={`${base}/materi/${draft.id}/edit`} secondary><span>Publikasikan Sekarang</span><Solar name="arrow-right" /></Action>
    </section>}
    <Stats variant="compact" items={[
      { label: "MODUL DITERBITKAN", value: <><span>{published}</span><small>Modul Diunggah</small></>, note: "", icon: "clipboard-check" },
      { label: "DRAF BELUM RILIS", value: <><span>{draftCount}</span><small>Modul Disiapkan</small></>, note: "", icon: "calendar", warning: true },
    ]} />
    <Card className="tg-material-filter-card"><div className="tg-toolbar">
      <Search value={search} onChange={setSearch} placeholder="Cari nama mata pelajaran..." />
      <select aria-label="Filter status materi" value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua Status</option><option value="Diterbitkan">Diterbitkan</option><option value="Draf">Draf</option></select>
      <Button tone="outline" onClick={() => exportCsv("daftar-materi", [["Judul", "Status"], ...rows.map(row => [row.title, row.status])])}>Ekspor CSV</Button>
    </div></Card>
    <Card className="tg-material-table-card" title="Daftar Materi Pokok & Modul Ajar">
      <Table label="Daftar materi dan modul ajar" headers={["Bab & Judul Modul", "Berkas Digital", "Sasaran Rombel", "Status", "Aksi Guru"]}>
        {rows.map(item => <tr key={item.id} className={item.status === "Draf" ? "is-warning" : ""}>
          <td><strong>{item.title}</strong><small>{item.description}</small></td>
          <td><strong>{item.file}</strong><small>{item.date}</small></td>
          <td><div className="tg-material-groups">{availableGroups.map(group => <span key={group}>{group}</span>)}</div></td>
          <td><Badge tone={item.status === "Diterbitkan" ? "success" : "warning"}>{item.status}</Badge></td>
          <td><div className="tg-material-row-actions"><Action href={`${base}/materi/${item.id}/edit`} secondary>{item.status === "Draf" ? "Edit Konten" : "Edit"}</Action><Button tone="danger" onClick={() => setDeletingId(item.id)}>Hapus</Button></div></td>
        </tr>)}
      </Table>
      {deleteMaterial.error && <Notice tone="error">{deleteMaterial.error}</Notice>}
      {!rows.length && <Empty text={courseState.error || (courseState.loading ? "Memuat materi..." : undefined)} reset={() => { setSearch(""); setStatus(""); void courseState.reload(); }} />}
      <div className="tg-table-foot"><span>Menampilkan <strong>{rows.length}</strong> dari <strong>{list.length} Modul</strong></span><div className="tg-pages" aria-label="Halaman daftar materi">
        {/* TODO-DATA: kontrol halaman mengikuti tampilan Figma; pagination belum tersedia. */}
        <span aria-hidden="true">‹</span><span aria-current="page">1</span><span aria-hidden="true">›</span>
      </div></div>
    </Card>
    {deletingId && <Dialog title="Hapus materi ini?" onClose={() => setDeletingId(null)}><p>Materi yang dihapus tidak dapat dikembalikan.</p><div className="tg-actions"><Button tone="outline" onClick={() => setDeletingId(null)}>Batal</Button><Button tone="danger" disabled={deleteMaterial.loading} onClick={() => { void deleteMaterial.run(undefined, `materials/${deletingId}`); }}>Hapus Materi</Button></div></Dialog>}
  </div>;
}
export function AssessmentList({ subject }: { subject: Subject }) {
  const base = subjectUrl(subject.id); const courseState = useTeacherCourse(subject); const submissionsState = useTeacherResource<TeacherSubmission[]>("submissions"); const searchParams = useSearchParams(); const isTaskView = searchParams.get("tugas") !== null;
  const [search, setSearch] = useState(""); const [type, setType] = useState(""); const [status, setStatus] = useState(""); const [deletingId, setDeletingId] = useState<string | null>(null);
  const deleteAssessment = useTeacherMutation("DELETE", "assessments/0", async () => { setDeletingId(null); await courseState.reload(); }, async () => { setDeletingId(null); await courseState.reload(); });
  const assessments = ((courseState.course?.sections || []) as TeacherSection[]).flatMap(section => (section.assessments || []) as TeacherAssessment[]);
  const assessmentList = assessments.map(item => ({ ...item, id: String(item.id), routeId: String(item.id), type: item.assessment_type, status: item.is_published ? "Diterbitkan" : "Draf" }));
  const taskList = assessmentList.filter(item => item.assessment_type === "practice");
  const quizAssessmentList = assessmentList.filter(item => item.assessment_type !== "practice");
  const list = isTaskView ? taskList : quizAssessmentList;
  const selectedApiType = type ? assessmentTypeForUiLabel(type) || type : "";
  const rows = list.filter(item => item.title.toLowerCase().includes(search.toLowerCase()) && (!selectedApiType || item.type === selectedApiType) && (!status || item.status === status));
  const courseGroups = courseClassNames(courseState.course);
  return <div className="tg-assessment-list">
    <Heading title={isTaskView ? "Tugas Pembelajaran" : "Asesmen Pembelajaran"} action={<div className="tg-actions tg-assessment-heading-actions">{isTaskView && <Action href={subject.classes[0] ? classUrl(subject.classes[0]) + "/nilai" : "/guru/kelas"} secondary>Rekap Nilai</Action>}<Action href={`${base}/asesmen/baru?jenis=${isTaskView ? "tugas" : "kuis"}`}><Solar name="pen-new-square" />{isTaskView ? "Buat Tugas Baru" : "Buat Asesmen Baru"}</Action></div>} />
    <SubjectTabs subject={subject} tab={isTaskView ? "/asesmen?tugas" : "/asesmen"} />
    <CourseClassSwitcher course={courseState.course} tab={isTaskView ? "/asesmen?tugas" : "/asesmen"} />
    {!isTaskView && <div className="tg-assessment-overview">
      {/* TODO-DATA: ringkasan aktif dan terjadwal belum bersumber dari data backend. */}
      <Card className="tg-assessment-summary"><div className="tg-assessment-summary-label"><span className="tg-assessment-summary-icon"><Solar name="clipboard-list" /></span><span>TOTAL ASESMEN AKTIF</span></div><strong>{quizAssessmentList.filter(item => item.is_published).length} Asesmen</strong></Card>
      <Card className="tg-assessment-summary"><div className="tg-assessment-summary-label"><span className="tg-assessment-summary-icon tg-assessment-summary-scheduled"><Solar name="calendar" /></span><span>ASESMEN TERJADWAL</span></div><strong>{quizAssessmentList.filter(item => item.start_at).length} Asesmen</strong></Card>
    </div>}
    <Card className="tg-assessment-filter-card"><div className="tg-toolbar">
      <Search value={search} onChange={setSearch} placeholder={isTaskView ? "Cari judul tugas..." : "Cari judul asesmen..."} />
      <span className="tg-assessment-sort-label">Urutkan:</span>
      {/* TODO-DATA: pengurutan waktu belum tersedia; kontrol ditampilkan mengikuti desain. */}
      <select aria-label="Urutkan waktu" disabled><option>Semua Waktu</option></select>
      <select aria-label={isTaskView ? "Kategori tugas" : "Kategori asesmen"} value={type} onChange={event => setType(event.target.value)}>
        <option value="">Semua Kategori</option>
        {isTaskView
          ? <><option>Tugas</option><option>Latihan</option></>
          : <><option>Kuis</option><option>Ujian Harian</option><option>UTS</option><option>UAS</option></>}
      </select>
      <select className="tg-assessment-status-filter" aria-label={isTaskView ? "Status tugas" : "Status asesmen"} value={status} onChange={event => setStatus(event.target.value)}><option value="">Semua Status</option><option>Belum dinilai</option><option>Berjalan</option><option>Telah Ditutup</option><option>Ditutup</option><option>Draf</option><option>Diterbitkan</option></select>
    </div></Card>
    {rows.map(item => {
      const routeId = item.routeId;
      const taskRecord = isTaskView;
      const itemSubmissions = (submissionsState.data || []).filter(submission => String(submission.assessment?.id) === String(item.id));
      const itemScores = itemSubmissions.filter(submission => typeof submission.score === "number").map(submission => submission.score as number);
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
      const itemGroups = [...new Set([
        ...(Array.isArray(item.target_classes) ? item.target_classes.map(normalizeClassLabel).filter(Boolean) : []),
        ...courseGroups,
        ...itemSubmissions.map(submissionClassName).filter(Boolean),
      ])];
      const itemGroupPending = itemGroups.map(group => {
        const groupSubs = itemSubmissions.filter(submission => submissionClassName(submission) === group);
        const completed = groupSubs.filter(submission => typeof submission.score === "number").length;
        const pending = groupSubs.length - completed;
        const students = courseStudentsCountForClass(courseState.course, group) ?? (itemGroups.length === 1 ? (courseState.course?.students_count ?? groupSubs.length) : groupSubs.length);
        const missing = Math.max(0, students - groupSubs.length);
        return { group, pending, students, missing, completed };
      });
      const taskDistribution = [{ label: "Sudah Dinilai", count: itemGraded, tone: "graded" }, { label: "Menunggu Koreksi", count: itemWaiting, tone: "pending" }];
      const itemPercent = itemSubmissions.length ? Math.round(itemGraded / itemSubmissions.length * 100) : 0;
      const totalCourseStudents = courseState.course?.students_count;
      return <Card key={item.id} className={`tg-assessment-card tg-assessment-record ${taskRecord ? "tg-task-record" : item.status === "Berjalan" ? "tg-quiz-state-running" : item.status === "Telah Ditutup" ? "tg-quiz-state-closed" : ""}`}>
        <div className="tg-assessment-record-content">
          <div className="tg-assessment-record-heading">
            <div className="tg-assessment-record-meta">{taskRecord ? <Badge tone={item.status === "Diterbitkan" ? "success" : "warning"}><Solar name="clipboard-check" />{item.status}</Badge> : <Badge tone={item.status === "Diterbitkan" ? "info" : "warning"}><Solar name="smartphone" />{item.status}</Badge>}<Badge tone="muted">Kelas {courseSingleClassName(courseState.course) || courseClassName(courseState.course) || "—"} ({totalCourseStudents ?? "—"} siswa)</Badge></div>
            <div className={`tg-assessment-deadline ${taskRecord ? "" : "tg-assessment-finished"}`}><span>{taskRecord ? "Tenggat Pengumpulan" : "Selesai Pada"}</span><strong>{displayDate(item.end_at)}</strong></div>
          </div>
          <h2>{item.title}</h2>
          {taskRecord ? <>
            <div className="tg-assessment-progress-card">
              <div className="tg-assessment-progress-heading"><strong>Progres Pengoreksian Seluruh Rombel ({totalCourseStudents ?? "—"} Siswa)</strong><span>{itemSubmissions.length} pengumpulan dari {totalCourseStudents ?? "—"} siswa</span></div>
              <div className="tg-assessment-segmented-progress" role="progressbar" aria-label="Progres pengumpulan dan koreksi" aria-valuenow={itemPercent} aria-valuemin={0} aria-valuemax={100}>{taskDistribution.map(part => <span key={part.tone} className={`tg-assessment-segment tg-${part.tone}`} style={{ flexGrow: part.count }} />)}</div>
              <div className="tg-assessment-legend">{taskDistribution.map(part => <span key={part.tone} className={`tg-assessment-legend-${part.tone}`}><strong>{part.count}</strong> {part.label} ({itemSubmissions.length ? Math.round(part.count / itemSubmissions.length * 100) : 0}%)</span>)}</div>
            </div>
            <div className="tg-assessment-groups">{itemGroupPending.map(({ group, pending, students, missing, completed }) => <div className="tg-assessment-group" key={group}><div><strong>Kelas {gradeRoman[group[0]] || group[0]}-{group.slice(1)}</strong><span>{students} Siswa • {missing ? `${missing} Belum Kumpul` : "100% Kumpul"}</span></div><div className="tg-assessment-group-status"><Badge tone={pending > 0 ? "error" : "success"}>{pending} Tunggu</Badge><span className="tg-assessment-completed">{completed} Selesai</span></div></div>)}</div>
          </> : <div className="tg-quiz-metrics">{itemMetrics.map(metric => <div key={metric.label} className={`tg-quiz-metric tg-quiz-metric-${metric.tone}`}><strong>{metric.label}</strong><b>{metric.value}</b><span>{metric.note}</span></div>)}</div>}
          <div className="tg-assessment-record-actions"><Action href={`${base}/asesmen/${routeId}/edit?jenis=${taskRecord ? "tugas" : "kuis"}`} secondary><Solar name="pen-new-square" />Edit</Action><Button tone="danger" onClick={() => setDeletingId(routeId)}>Hapus</Button>{taskRecord ? <><Action href={`${base}/asesmen/${routeId}/analisis`} secondary><Solar name="eye" />Lihat Hasil & Analisis</Action><Action href={`${base}/asesmen/${routeId}/pengumpulan`}><Solar name="clipboard-check" />Periksa Pengumpulan</Action></> : <><Action href={`${base}/asesmen/${routeId}/analisis`} secondary><Solar name="eye" />Lihat Hasil & Analisis</Action><Action href={`${base}/asesmen/${routeId}/pengumpulan`}><Solar name="clipboard-check" />Pengumpulan</Action></>}</div>
        </div>
      </Card>;
    })}
    {deleteAssessment.error && <Notice tone="error">{deleteAssessment.error}</Notice>}
    {!rows.length && <Card><Empty text={courseState.error || submissionsState.error || (courseState.loading || submissionsState.loading ? (isTaskView ? "Memuat tugas..." : "Memuat asesmen...") : (!search && !type && !status ? (isTaskView ? "Belum ada tugas pada mata pelajaran ini." : "Belum ada asesmen pada mata pelajaran ini.") : undefined))} reset={() => { setSearch(""); setType(""); setStatus(""); void courseState.reload(); void submissionsState.reload(); }} /></Card>}
    <Card className="tg-assessment-pagination"><span>Menampilkan <strong>{rows.length}</strong> dari <strong>{list.length}</strong> {isTaskView ? "Tugas Terdaftar" : "Asesmen Terdaftar"}</span><div className="tg-pages" aria-label={isTaskView ? "Halaman tugas" : "Halaman asesmen"}>
      {/* TODO-DATA: pagination belum tersedia; angka dan panah hanya mengikuti bentuk desain. */}
      <span className="is-disabled" aria-hidden="true">←</span><span aria-current="page">1</span><span>2</span><span>3</span><span aria-hidden="true">→</span>
    </div></Card>
    {deletingId && <Dialog title={isTaskView ? "Hapus tugas ini?" : "Hapus asesmen ini?"} onClose={() => setDeletingId(null)}><p>{isTaskView ? "Tugas beserta seluruh soalnya akan dihapus dan tidak dapat dikembalikan." : "Asesmen beserta seluruh soalnya akan dihapus dan tidak dapat dikembalikan."}</p><div className="tg-actions"><Button tone="outline" onClick={() => setDeletingId(null)}>Batal</Button><Button tone="danger" disabled={deleteAssessment.loading} onClick={() => { void deleteAssessment.run(undefined, `assessments/${deletingId}`); }}>{isTaskView ? "Hapus Tugas" : "Hapus Asesmen"}</Button></div></Dialog>}
  </div>;
}
