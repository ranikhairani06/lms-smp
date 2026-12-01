import Link from "next/link";
import { Solar } from "../../siswa/_components/icon";
import { ParentCard, ParentPageHeading, ParentStat } from "../parent-components";
import ParentChildSwitcher from "../parent-child-switcher";
import { formatScore, getParentDashboard, parentSubjects, parseStudentIdParam, resolveCommonKktp, studentName, withStudentQuery } from "../parent-api";
import { EmptyState } from "@/components/lms/state";

export default async function ParentResultsPage({
  searchParams,
}: {
  searchParams: Promise<{ student_id?: string | string[] }>;
}) {
  const studentId = parseStudentIdParam((await searchParams).student_id);
  const data = await getParentDashboard(studentId);
  const parentSubjectResults = parentSubjects(data.submissions, data.courseProgress);
  if (!parentSubjectResults.length) {
    return (
      <>
        <ParentChildSwitcher childrenList={data.children} />
        <EmptyState title="Belum ada hasil belajar." description="Data penilaian akan tampil setelah tersedia." />
      </>
    );
  }

  const gradedSubmissions = data.submissions.filter((item) => item.score !== null);
  const overallAverage = gradedSubmissions.length > 0
    ? gradedSubmissions.reduce((sum, item) => sum + (item.score ?? 0), 0) / gradedSubmissions.length
    : null;
  const commonKktp = resolveCommonKktp(parentSubjectResults);
  const overallBadge = overallAverage === null
    ? "Belum ada nilai"
    : commonKktp !== null
      ? (overallAverage >= commonKktp ? "Di atas KKTP" : "Perlu perhatian")
      : "Tersedia";

  const scoredSubjects = parentSubjectResults.filter((subject) => subject.average !== null);
  const kktpEvaluated = parentSubjectResults.filter((subject) => subject.average !== null && subject.kktp !== null);
  const passedSubjects = kktpEvaluated.filter((subject) => (subject.average as number) >= (subject.kktp as number));
  const attentionSubjects = parentSubjectResults.filter((subject) => subject.status === "Perlu Perhatian");

  return (
    <>
      <ParentPageHeading title="Hasil Belajar Peserta Didik" description={`Ringkasan evaluasi formatif, sumatif, dan rekapitulasi nilai akademik ananda ${studentName(data.student)}.`} />
      <ParentChildSwitcher childrenList={data.children} />
      <div className="parent-stats-grid parent-results-stats">
        <ParentStat
          label="RATA-RATA NILAI AKHIR"
          value={formatScore(overallAverage)}
          description="Skala evaluasi 0 – 100"
          note={gradedSubmissions.length > 0 ? `Berdasarkan ${gradedSubmissions.length} penilaian terpublikasi` : "Belum ada nilai dipublikasikan"}
          badge={overallBadge}
          tone="blue"
        />
        <ParentStat
          label="KETUNTASAN CAPAIAN"
          value={kktpEvaluated.length > 0
            ? <>{passedSubjects.length} <span>dari {kktpEvaluated.length}</span></>
            : <>{scoredSubjects.length} <span>dari {parentSubjectResults.length}</span></>}
          description="Mata Pelajaran"
          note={kktpEvaluated.length > 0 ? "Mata pelajaran mencapai standar KKTP" : "Mata pelajaran memiliki nilai terpublikasi"}
          icon="check-circle"
          tone="blue"
        />
        <ParentStat
          label="PERLU PENDAMPINGAN"
          value={`${attentionSubjects.length} Mapel`}
          description={attentionSubjects.length > 0 ? attentionSubjects.map((subject) => subject.name).join(", ") : "Tidak ada mapel di bawah KKTP"}
          note={attentionSubjects.length > 0
            ? "Dukungan belajar mandiri di rumah"
            : kktpEvaluated.length > 0
              ? "Seluruh mapel ternilai mencapai KKTP"
              : "Menunggu penetapan KKTP / nilai"}
          icon="users-group-rounded"
          tone="amber"
          emphasis
        />
        <ParentStat
          label="TOTAL BEBAN BELAJAR"
          value={<>{parentSubjectResults.length} <span>Mata Pelajaran</span></>}
          note={`${data.submissions.length} asesmen dikerjakan`}
          tone="purple"
        />
      </div>
      <ParentCard className="parent-results-card">
        <div className="parent-section-title parent-results-heading"><div><h2>Rekapitulasi Nilai Capaian Pembelajaran Siswa</h2><p>Daftar akumulasi nilai tugas, asesmen formatif, dan ujian tengah semester.</p></div></div>
        <div className="parent-table-wrap" tabIndex={0} role="region" aria-label="Rekapitulasi hasil belajar"><table className="parent-results-table">
          <thead><tr><th>No</th><th>Mata Pelajaran</th><th>Guru Pengampu</th><th>KKTP</th><th>Tugas</th><th>Formatif</th><th>UTS</th><th>Nilai Akhir</th><th>Status</th><th>Rincian</th></tr></thead>
          <tbody>{parentSubjectResults.map((subject, index) => {
            const statusClass = subject.status === "Tuntas" || subject.status === "Tersedia"
              ? "is-done"
              : subject.status === "Perlu Perhatian"
                ? "is-attention"
                : "is-neutral";
            const avgClass = subject.average !== null && subject.kktp !== null
              ? (subject.average < subject.kktp ? "is-low" : "is-score")
              : subject.average !== null
                ? "is-score"
                : undefined;
            return <tr key={subject.slug}>
              <td>{String(index + 1).padStart(2, "0")}</td><td><strong>{subject.name}</strong></td><td>{subject.teacher}</td>
              <td>{formatScore(subject.kktp)}</td><td>{formatScore(subject.task)}</td><td>{formatScore(subject.formative)}</td><td>{formatScore(subject.uts)}</td>
              <td><strong className={avgClass}>{formatScore(subject.average)}</strong></td>
              <td><span className={`parent-status ${statusClass}`}>{subject.status}</span></td>
              <td><Link className="parent-detail-link" href={withStudentQuery(`/orang-tua/hasil-belajar/${subject.slug}`, studentId)} aria-label={`Lihat detail nilai ${subject.name}`}>Lihat Rincian <Solar name="alt-arrow-right" /></Link></td>
            </tr>;
          })}</tbody>
        </table></div>
        <div className="parent-table-footer"><span>Menampilkan {parentSubjectResults.length} mata pelajaran</span><span>Halaman <strong>1</strong> dari 1</span></div>
      </ParentCard>
      <div className="parent-info-banner"><Solar name="info-circle" /><div><strong>Catatan Evaluasi Orang Tua</strong><p>Bapak/Ibu wali murid disarankan berkoordinasi dengan wali kelas dan guru pengampu terkait mata pelajaran yang belum mencapai Kriteria Ketercapaian Tujuan Pembelajaran (KKTP).</p></div></div>
    </>
  );
}
