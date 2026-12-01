import { notFound } from "next/navigation";
import { ParentCard, ParentPageHeading, ParentProgressBar, ParentStat } from "../../parent-components";
import { assessmentCategory, formatScore, formatShortDate, getParentDashboard, parentSubjects, parseStudentIdParam, withStudentQuery } from "../../parent-api";
import AssessmentTable from "./assessment-table";

export default async function ParentSubjectDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ subject: string }>;
  searchParams: Promise<{ student_id?: string | string[] }>;
}) {
  const { subject: slug } = await params;
  const studentId = parseStudentIdParam((await searchParams).student_id);
  const data = await getParentDashboard(studentId);
  const subject = parentSubjects(data.submissions, data.courseProgress).find((item) => item.slug === slug);
  if (!subject) notFound();

  const components = [
    { label: "Tugas / LKPD", score: subject.task, count: subject.taskCount, tone: "blue" },
    { label: "Formatif / Kuis", score: subject.formative, count: subject.formativeCount, tone: "amber" },
    { label: "UTS", score: subject.uts, count: subject.utsCount, tone: "green" },
    { label: "UAS", score: subject.final, count: subject.finalCount, tone: "blue" },
  ].filter((part): part is { label: string; score: number; count: number; tone: string } => part.score !== null);

  const subjectSubmissions = data.submissions.filter((submission) => submission.slug === slug && submission.status !== "in_progress");
  const completedAssessmentIds = new Set(subjectSubmissions.map((submission) => submission.assessmentId));
  const assessmentRows = [
    ...subjectSubmissions.map((submission) => ({
    id: submission.id,
    name: submission.assessmentName,
    category: assessmentCategory(submission.assessmentType),
    date: formatShortDate(submission.submittedAt),
    score: submission.score,
    status: submission.score !== null ? "Selesai" : "Menunggu penilaian",
  })),
    ...data.availableAssessments
      .filter((assessment) => assessment.slug === slug && !completedAssessmentIds.has(assessment.id))
      .map((assessment) => ({
        id: `assessment-${assessment.id}`,
        name: assessment.assessmentName,
        category: assessmentCategory(assessment.assessmentType),
        date: formatShortDate(assessment.endAt),
        score: null,
        status: "Belum dikerjakan",
      })),
  ];

  const averageNote = subject.average === null
    ? "Belum ada nilai"
    : subject.kktp !== null
      ? (subject.average >= subject.kktp ? "Di atas KKTP" : "Perlu perhatian")
      : `${subject.scoredCount} asesmen dinilai`;

  return <>
    <ParentPageHeading title={"Detail Hasil Belajar: " + subject.name} description="Rincian nilai asesmen yang tersedia." action={{ href: withStudentQuery("/orang-tua/hasil-belajar", studentId), label: "Kembali ke Hasil Belajar" }} />
    <div className="parent-stats-grid parent-detail-stats">
      <ParentStat label="NILAI AKHIR TERHITUNG" value={<>{formatScore(subject.average)} <span>/ 100</span></>} note={averageNote} tone="blue" />
      <ParentStat label="RATA-RATA TUGAS / LKPD" value={formatScore(subject.task)} note={subject.taskCount > 0 ? `${subject.taskCount} tugas dinilai` : "Belum ada tugas dinilai"} icon="clipboard-check" tone="purple" />
      <ParentStat label="RATA-RATA FORMATIF" value={formatScore(subject.formative)} note={subject.formativeCount > 0 ? `${subject.formativeCount} formatif dinilai` : "Belum ada formatif dinilai"} icon="clipboard-text" tone="amber" />
    </div>
    <div className="parent-detail-grid">
      <AssessmentTable rows={assessmentRows} />
      <aside className="parent-detail-aside">
        <ParentCard className="parent-breakdown-card">
          <div className="parent-section-title parent-divided-heading"><div><h2>Ringkasan Nilai Komponen</h2><p>Rata-rata komponen nilai yang telah dipublikasikan</p></div></div>
          <div className="parent-breakdown-list">{components.length > 0 ? components.map((part) => <div className={"tone-" + part.tone} key={part.label}>
            <div className="parent-breakdown-label"><strong>{part.label}</strong><span>{part.count} penilaian</span></div>
            <ParentProgressBar value={Math.round(part.score)} label={"Nilai " + part.label} />
            <p>Rata-rata: {formatScore(part.score)}</p>
          </div>) : (
            <p className="parent-side-caption">Belum ada komponen nilai yang dipublikasikan.</p>
          )}</div>
          <div className="parent-total-score"><span>NILAI AKHIR TERHITUNG</span><strong>{formatScore(subject.average)} <small>/ 100</small></strong></div>
        </ParentCard>
      </aside>
    </div>
  </>;
}
