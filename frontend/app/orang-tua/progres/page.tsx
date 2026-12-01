import { Solar } from "../../siswa/_components/icon";
import { ParentCard, ParentPageHeading, ParentProgressBar, ParentStat } from "../parent-components";
import ParentChildSwitcher from "../parent-child-switcher";
import { formatDateTime, formatShortDate, getParentDashboard, parseStudentIdParam, selectUpcomingSubmissions, studentName } from "../parent-api";
import { EmptyState } from "@/components/lms/state";

export default async function ParentProgressPage({
  searchParams,
}: {
  searchParams: Promise<{ student_id?: string | string[] }>;
}) {
  const studentId = parseStudentIdParam((await searchParams).student_id);
  const data = await getParentDashboard(studentId);
  if (!data.courseProgress.length && !data.submissions.length) {
    return (
      <>
        <ParentChildSwitcher childrenList={data.children} />
        <EmptyState title="Belum ada data progres belajar." description="Data progres akan tampil setelah tersedia." />
      </>
    );
  }

  const totalMaterials = data.courseProgress.reduce((sum, item) => sum + item.materialsTotal, 0);
  const completedMaterials = data.courseProgress.reduce((sum, item) => sum + item.materialsCompleted, 0);
  const overallProgressPercent = totalMaterials > 0 ? Math.round((completedMaterials / totalMaterials) * 100) : 0;

  const completedSubmissions = data.submissions.filter((item) => item.status !== "in_progress");
  const gradedSubmissions = data.submissions.filter((item) => item.score !== null);

  const upcomingSubmissions = selectUpcomingSubmissions(data.submissions);

  return <>
    <ParentPageHeading title="Pemantauan Progres Belajar Siswa" description={<>Pelacakan ketuntasan materi pembelajaran dan penyelesaian asesmen ananda <strong className="parent-inline-link">{studentName(data.student)}</strong>.</>} />
    <ParentChildSwitcher childrenList={data.children} />
    <div className="parent-stats-grid parent-progress-stats">
      <ParentStat
        label="MATERI TUNTAS"
        value={<>{completedMaterials} <span>/ {totalMaterials} Materi</span></>}
        note={totalMaterials > 0 ? `${overallProgressPercent}% total materi dipelajari` : "Belum ada materi terdaftar"}
        icon="book-2"
      />
      <ParentStat
        label="ASESMEN SELESAI"
        value={<>{completedSubmissions.length} <span>Asesmen</span></>}
        note={gradedSubmissions.length > 0 ? `${gradedSubmissions.length} nilai sudah dipublikasikan` : "Belum ada nilai dipublikasikan"}
        icon="clipboard-check"
        tone="green"
      />
      <ParentStat
        label="TUGAS MENUNGGU"
        value={<>{data.pendingGrading} <span>Asesmen</span></>}
        note={data.pendingGrading > 0 ? "Menunggu koreksi guru" : "Semua pengumpulan telah dikoreksi"}
        icon="clipboard-text"
        tone="amber"
      />
    </div>
    <div className="parent-progress-page-grid">
      <section className="parent-subject-progress-list" aria-label="Progres per mata pelajaran">
        <div className="parent-section-title parent-list-title"><div><h2>Progres per Mata Pelajaran</h2><p>Rincian pemenuhan materi dan ketuntasan asesmen siswa</p></div></div>
        {data.courseProgress.length > 0 ? data.courseProgress.map((course) => {
          const percent = Math.round(course.progressPercent);
          const remaining = Math.max(0, course.materialsTotal - course.materialsCompleted);
          const courseSubmissions = data.submissions.filter((item) =>
            course.courseId !== null && item.courseId !== null ? item.courseId === course.courseId : item.slug === course.slug,
          );
          const gradedCount = courseSubmissions.filter((item) => item.score !== null).length;
          const pendingCount = courseSubmissions.filter((item) => item.status === "submitted" || !item.gradeVisible).length;
          const latestCourseSubmission = courseSubmissions[0] ?? null;
          const statusLabel = course.materialsTotal === 0
            ? "Belum ada materi"
            : percent >= 75
              ? "Tuntas / Melampaui"
              : percent >= 60
                ? "Sedang Berjalan"
                : "Perlu Perhatian";

          return (
            <ParentCard className={`parent-subject-progress ${percent >= 75 ? "is-green" : "is-blue"}`} key={`${course.courseId ?? course.slug}`}>
              <div className="parent-subject-progress-head">
                <div><h2>{course.courseName}</h2><p>Guru Pengampu: {course.teacherName ?? "—"}</p></div>
                <div className="parent-subject-progress-value"><div><strong>{percent}%</strong><span>Tuntas</span></div><small>{statusLabel}</small></div>
              </div>
              <ParentProgressBar value={percent} label={"Progres " + course.courseName} />
              <div className="parent-module-metrics">
                <div>
                  <span>MODUL MATERI</span>
                  <strong>{course.materialsCompleted} dari {course.materialsTotal} Selesai</strong>
                  <p>{course.materialsTotal > 0 ? (remaining > 0 ? `${remaining} materi tersisa` : "Seluruh materi selesai") : "Belum ada materi"}</p>
                </div>
                <div>
                  <span>TUGAS &amp; ASESMEN</span>
                  <strong>{courseSubmissions.length} Terkumpul</strong>
                  <p className={pendingCount > 0 ? "is-low" : gradedCount > 0 ? "is-positive" : undefined}>
                    {courseSubmissions.length === 0
                      ? "Belum ada pengumpulan"
                      : pendingCount > 0
                        ? `${pendingCount} menunggu publikasi/nilai`
                        : `${gradedCount} sudah dinilai`}
                  </p>
                </div>
                <div>
                  <span>AKTIVITAS TERAKHIR</span>
                  <strong>{latestCourseSubmission ? formatShortDate(latestCourseSubmission.submittedAt) : "—"}</strong>
                  <p>{latestCourseSubmission ? latestCourseSubmission.assessmentName : "Belum ada aktivitas asesmen"}</p>
                </div>
              </div>
            </ParentCard>
          );
        }) : (
          <EmptyState title="Rincian progres belum tersedia" description="Rincian akan muncul setelah mata pelajaran aktif tersedia." />
        )}
      </section>
      <aside className="parent-progress-aside">
        <ParentCard className="parent-upcoming-card">
          <div className="parent-section-title parent-divided-heading"><h2>Asesmen Terdekat</h2></div>
          <p className="parent-side-caption">Jadwal pengumpulan tugas mandiri atau ujian terdekat yang memerlukan motivasi orang tua:</p>
          {upcomingSubmissions.length > 0 ? upcomingSubmissions.map((item) => (
            <article className="parent-upcoming-item" key={item.id}>
              <div><span className="parent-inline-link">{item.courseName}</span><span className="parent-status is-attention">Sedang Dikerjakan</span></div>
              <h3>{item.assessmentName}</h3>
              <p><Solar name="clock-circle" />{item.assessmentEndAt ? `Batas: ${formatDateTime(item.assessmentEndAt)}` : "Jadwal belum ditentukan"}</p>
            </article>
          )) : (
            <p className="parent-side-caption">Belum ada jadwal asesmen terdekat yang tersedia.</p>
          )}
        </ParentCard>
        <div className="parent-progress-guide">
          <h2><Solar name="info-circle" />Keterangan &amp; Panduan</h2>
          <ul>
            <li><span className="guide-dot is-green" /><div><strong>Tuntas / Melampaui (75% – 100%)</strong><p>Ananda menguasai capaian pembelajaran dengan sangat baik.</p></div></li>
            <li><span className="guide-dot is-blue" /><div><strong>Sedang Berjalan (60% – 74%)</strong><p>Progres materi berjalan normal sesuai ritme sekolah.</p></div></li>
            <li><span className="guide-dot is-amber" /><div><strong>Perlu Perhatian (&lt; 60%)</strong><p>Disarankan pendampingan ekstra untuk mengejar ketertinggalan.</p></div></li>
          </ul>
        </div>
      </aside>
    </div>
  </>;
}
