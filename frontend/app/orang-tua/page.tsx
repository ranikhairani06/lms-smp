import Link from "next/link";
import { Solar } from "../siswa/_components/icon";
import { ParentCard } from "./parent-components";
import ParentChildSwitcher from "./parent-child-switcher";
import {
  assessmentCategory,
  formatScore,
  formatShortDate,
  getParentDashboard,
  parentSubjects,
  parseStudentIdParam,
  resolveCommonKktp,
  studentAcademicYear,
  studentClass,
  studentName,
  studentNisn,
  withStudentQuery,
} from "./parent-api";
import { requireUser } from "@/lib/backend";
import { initials } from "@/lib/auth-types";
import { EmptyState } from "@/components/lms/state";

export default async function ParentDashboard({
  searchParams,
}: {
  searchParams: Promise<{ student_id?: string | string[] }>;
}) {
  const user = await requireUser("parent");
  const studentId = parseStudentIdParam((await searchParams).student_id);
  const data = await getParentDashboard(studentId);
  const student = data.student;
  if (!student) return <EmptyState title="Belum ada siswa yang terhubung." description="Hubungi pihak sekolah untuk memeriksa tautan akun siswa." />;

  const subjects = parentSubjects(data.submissions, data.courseProgress);
  const scoredSubjects = subjects.filter((subject) => subject.average !== null);
  const gradedSubmissions = data.submissions.filter((submission) => submission.score !== null);
  const overallAverage = gradedSubmissions.length > 0
    ? gradedSubmissions.reduce((sum, item) => sum + (item.score ?? 0), 0) / gradedSubmissions.length
    : null;
  const commonKktp = resolveCommonKktp(subjects);
  const averageBadge = overallAverage === null
    ? "Belum Ada Nilai"
    : commonKktp !== null
      ? (overallAverage >= commonKktp ? `Di Atas KKTP ${formatScore(commonKktp)}` : `Di Bawah KKTP ${formatScore(commonKktp)}`)
      : "Nilai Tersedia";

  const totalMaterials = data.courseProgress.reduce((sum, item) => sum + item.materialsTotal, 0);
  const completedMaterials = data.courseProgress.reduce((sum, item) => sum + item.materialsCompleted, 0);
  const overallProgressPercent = totalMaterials > 0 ? Math.round((completedMaterials / totalMaterials) * 100) : 0;
  const remainingMaterials = Math.max(0, totalMaterials - completedMaterials);
  const progressBadge = totalMaterials === 0
    ? "Belum Ada Materi"
    : overallProgressPercent >= 75
      ? "Tuntas / Melampaui"
      : overallProgressPercent >= 60
        ? "Sedang Berjalan"
        : "Perlu Perhatian";

  const latestScored = gradedSubmissions[0] ?? null;
  const latestSubmission = data.submissions[0] ?? null;
  const latestItem = latestScored ?? latestSubmission;
  const yearLabel = studentAcademicYear(student, data.courseProgress, data.submissions, data.academicYearName);

  return (
    <div className="parent-dashboard">
      <section className="parent-welcome">
        <div>
          <h1>Halo, {user.name}!</h1>
          <p>Pantau perkembangan akademik dan hasil belajar putra/putri Anda. Informasi ini diverifikasi langsung oleh guru.</p>
        </div>
      </section>

      <ParentChildSwitcher childrenList={data.children} />

      <ParentCard className="parent-student-card">
        <div className="parent-student-photo" aria-hidden="true">{initials(studentName(student))}</div>
        <div className="parent-student-details">
          <h2>{studentName(student)}</h2>
          <p><Solar name="card" /> NISN: <strong>{studentNisn(student)}</strong></p>
          <p><Solar name="square-academic-cap" /> Kelas: <strong>{studentClass(student)}</strong></p>
        </div>
        <div className="parent-year-chip"><Solar name="calendar" /><span>Tahun Ajaran<strong>{yearLabel}</strong></span></div>
      </ParentCard>

      <div className="parent-overview-grid">
        <ParentCard className="parent-average-card">
          <div className="parent-section-title"><h2>Rata-rata Nilai</h2><span className="parent-kktp-badge"><Solar name="check-circle" /> {averageBadge}</span></div>
          <div className="parent-average-content"><div className="parent-score-ring"><Solar name="square-academic-cap" /></div><div>
            <strong className="parent-average-score">{formatScore(overallAverage)}</strong>
              <span className="parent-score-outof"> / 100</span>
              <p className="parent-average-caption">
                {scoredSubjects.length > 0
                  ? `Berdasarkan ${scoredSubjects.length} mata pelajaran ternilai`
                  : `Berdasarkan ${subjects.length} mata pelajaran terdaftar`}
              </p></div></div>
          <p className="parent-card-footnote"><Solar name="info-circle" /> {gradedSubmissions.length > 0 ? `Nilai gabungan dari ${gradedSubmissions.length} asesmen yang telah dipublikasikan guru.` : "Belum ada nilai asesmen yang dipublikasikan guru."}</p>
        </ParentCard>

        <ParentCard className="parent-progress-card">
          <div className="parent-section-title"><h2>Progres Belajar</h2><span className="parent-target-badge"><Solar name="check-circle" /> {progressBadge}</span></div>
          <div className="parent-progress-summary">
          <div className="parent-progress-meta"><strong>{totalMaterials > 0 ? `${overallProgressPercent}%` : "—"}</strong><span>tercapai</span><span className="parent-progress-count">{totalMaterials > 0 ? `${completedMaterials} / ${totalMaterials} Materi selesai` : "Belum ada materi"}</span></div>
          <div className="parent-progress-track" role="progressbar" aria-label="Progres belajar semester" aria-valuenow={overallProgressPercent} aria-valuemin={0} aria-valuemax={100}><span style={{ width: `${overallProgressPercent}%` }} /></div>
          </div>
          <div className="parent-progress-foot">
            <span>{data.courseProgress.length} mata pelajaran aktif</span>
            <strong>{totalMaterials > 0 ? (remainingMaterials > 0 ? `Sisa ${remainingMaterials} Materi` : "Seluruh materi tuntas") : "—"}</strong>
          </div>
        </ParentCard>
      </div>

      <div className="parent-lower-grid">
        <ParentCard className="parent-grades-card">
          <div className="parent-section-title parent-grades-title"><div><h2>Daftar Nilai Mata Pelajaran</h2><p>Rekap nilai</p></div><span className="parent-kktp-badge parent-kktp-blue"><Solar name="tuning-2" /> Standar KKTP: {commonKktp !== null ? formatScore(commonKktp) : "—"}</span></div>
          <div className="parent-table-wrap" tabIndex={0} role="region" aria-label="Daftar nilai mata pelajaran"><table className="parent-grades-table">
            <thead><tr><th>Mata Pelajaran</th><th>Guru Pengampu</th><th>Tugas</th><th>Formatif</th><th>UTS</th><th>Status KKTP</th></tr></thead>
            <tbody>{subjects.map((subject) => {
              const statusClass = subject.status === "Tuntas" || subject.status === "Tersedia"
                ? "is-done"
                : subject.status === "Perlu Perhatian"
                  ? "is-attention"
                  : "is-neutral";
              const utsLow = subject.uts !== null && subject.kktp !== null && subject.uts < subject.kktp;
              return <tr className={subject.status === "Perlu Perhatian" ? "parent-row-attention" : undefined} key={subject.slug}>
                <td><strong>{subject.slug === "ipa" ? "IPA" : subject.name}</strong></td><td>{subject.teacher}</td><td><strong>{formatScore(subject.task)}</strong></td><td><strong>{formatScore(subject.formative)}</strong></td>
                <td><strong className={utsLow ? "is-low" : undefined}>{formatScore(subject.uts)}</strong></td>
                <td><span className={`parent-status ${statusClass}`}>{subject.status}</span></td>
              </tr>;
            })}{!subjects.length && <tr><td colSpan={6} className="parent-empty-state">Belum ada hasil belajar.</td></tr>}</tbody>
          </table></div>
          <div className="parent-table-footer"><span>Menampilkan {subjects.length} mata pelajaran terdaftar</span><Link className="parent-table-footer-link" href={withStudentQuery("/orang-tua/hasil-belajar", studentId)}>Lihat Semua Hasil Belajar <Solar name="arrow-right" /></Link></div>
        </ParentCard>

        <aside className="parent-side-stack">
          <ParentCard className="parent-agenda-card"><div className="parent-section-title"><h2>Agenda &amp; Penilaian</h2></div><p className="parent-side-caption">Status penilaian dan agenda terdekat</p>
            <div className="parent-agenda-list">
              {data.alerts.map((alert, index) => (
                <article className="parent-agenda-item is-info" key={`${index}-${alert}`}>
                  <div className="parent-agenda-heading"><strong>{alert}</strong><span>Info</span></div>
                  <p><Solar name="calendar" /> Pemberitahuan akademik</p>
                </article>
              ))}
              {data.pendingGrading > 0 && (
                <article className="parent-agenda-item is-warning">
                  <div className="parent-agenda-heading"><strong>{data.pendingGrading} Penilaian Menunggu Guru</strong><span><Solar name="hourglass" /> Menunggu</span></div>
                  <p><Solar name="clock-circle" /> Menunggu koreksi dan publikasi nilai</p>
                </article>
              )}
              {!data.alerts.length && data.pendingGrading === 0 && (
                <p className="parent-side-caption">Tidak ada agenda atau penilaian tertunda saat ini.</p>
              )}
            </div>
          </ParentCard>
          <ParentCard className="parent-latest-card"><div className="parent-section-title"><h2>Nilai Terbaru</h2></div><p className="parent-side-caption">Aktivitas penilaian yang baru dinilai guru</p>
            <div className="parent-latest-result">
              <div className="parent-latest-heading">
                <div>
                  <strong>{latestItem ? latestItem.assessmentName : "Belum ada penilaian"}</strong>
                  <small>{latestItem ? latestItem.courseName : "—"}</small>
                </div>
                <div className="parent-latest-score">
                  <strong>{latestItem && latestItem.score !== null ? formatScore(latestItem.score) : "—"}</strong>
                  <small>{!latestItem
                    ? "—"
                    : latestItem.score !== null
                      ? (latestItem.kktpStatus === "tuntas" ? "Tuntas" : latestItem.kktpStatus === "belum_tuntas" ? "Perlu Perhatian" : assessmentCategory(latestItem.assessmentType))
                      : (!latestItem.gradeVisible ? "Menunggu publikasi" : "Menunggu dinilai")}</small>
                </div>
              </div>
              <div className="parent-latest-bottom">
                <span><Solar name="check-read" /> {!latestItem
                  ? "Belum ada aktivitas penilaian"
                  : latestItem.score !== null
                    ? `Dinilai · ${formatShortDate(latestItem.submittedAt)}`
                    : `Dikumpulkan · ${formatShortDate(latestItem.submittedAt)}`}</span>
              </div>
            </div>
          </ParentCard>
        </aside>
      </div>
    </div>
  );
}
