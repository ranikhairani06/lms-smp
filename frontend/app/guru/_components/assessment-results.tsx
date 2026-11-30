"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { initials } from "@/lib/auth-types";
import { Action, Badge, Button, Card, Chart, Dialog, Empty, Heading, Notice, Progress, Search, Stats, Table } from "./ui";
import { exportCsv, subjectUrl, type Subject } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherResource, useTeacherMutation } from "./useTeacherApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { displayDate, fieldErrorMessage, submissionClassName, submissionStudentName, submissionStudentNumber, type TeacherAssessmentDiagnostics, type TeacherSubmission } from "./teacher-api";

function submissionAttachment(submission?: TeacherSubmission): string | undefined {
  const filePath = submission?.answers?.find(answer => Boolean(answer.file_path))?.file_path;
  if (!filePath) return undefined;
  return filePath.split(/[\\/]/).pop()?.split("?")[0] || filePath;
}

export function Submissions({ subject, assessment }: { subject: Subject; assessment: string }) {
  const base = `${subjectUrl(subject.id)}/asesmen/${assessment}`;
  const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const [search, setSearch] = useState("");
  const [group, setGroup] = useState("");
  const [remindOpen, setRemindOpen] = useState(false);
  const [remindText, setRemindText] = useState("Halo, tugas/asesmen ini belum dikumpulkan. Silakan segera menyelesaikan sebelum tenggat waktu.");
  const [remindNotice, setRemindNotice] = useState("");
  useAutoDismiss(remindNotice, () => setRemindNotice(""));
  const remindMutation = useTeacherMutation("POST", `assessments/${assessment}/remind`, async () => {
    setRemindOpen(false);
    setRemindNotice("Pengingat berhasil dikirim ke siswa yang belum mengumpulkan.");
  });
  const submissions = (resource.data || []).filter(item => String(item.assessment?.id) === assessment);
  const availableGroups = [...new Set(submissions.map(submissionClassName).filter(Boolean))];
  const rows = submissions.map(item => ({
    submission: item,
    id: submissionStudentNumber(item),
    name: submissionStudentName(item),
    attendanceNumber: item.student?.attendance_number ?? "—",
    gender: item.student?.gender ?? "",
    group: submissionClassName(item) || "—",
    attachment: submissionAttachment(item),
    tasks: 1,
    scores: [],
    progress: 0,
    activity: "—",
  })).filter(student => `${student.name} ${student.id}`.toLowerCase().includes(search.toLowerCase()) && (!group || student.group === group));
  const gradedCount = submissions.filter(item => typeof item.score === "number" && !item.is_draft_grade).length;
  const waitingCount = submissions.length - gradedCount;
  const score = (student: typeof rows[number]) => typeof student.submission.score === "number" ? student.submission.score : "—";
  return <>
    <Card className="tg-submission-header">
      <div className="tg-between" style={{ width: "100%", flexWrap: "wrap", gap: "var(--space-sm)" }}>
        <div className="tg-submission-header-copy">
          <Badge tone="warning"><Solar name="clock-circle" />Tenggat: {displayDate(submissions[0]?.assessment?.end_at)}</Badge>
          <h1>{submissions[0]?.assessment?.title || "Pengumpulan"}</h1>
        </div>
        <Button tone="outline" onClick={() => setRemindOpen(true)}><Solar name="bell" />Ingatkan Belum Kumpul</Button>
      </div>
    </Card>
    {(remindNotice || remindMutation.error) && <Notice tone={remindMutation.error ? "error" : "success"}>{fieldErrorMessage(remindMutation.fieldErrors) || remindMutation.error || remindNotice}</Notice>}
    <Stats variant="summary" items={[
      { label: "Total Pengumpulan", value: <><span>{submissions.length}</span><small>/ — Siswa</small></>, note: "", icon: "book-2", tone: "primary" },
      { label: "Menunggu Koreksi", value: `${waitingCount} Berkas`, note: "", icon: "clipboard-list", tone: "warning" },
      { label: "Selesai Dinilai", value: `${gradedCount} Siswa`, note: "", icon: "check-circle", tone: "success" },
      { label: "Belum Mengumpulkan", value: "—", note: "", icon: "info-circle", tone: "error" },
    ]} />
    <Card><div className="tg-toolbar"><Search value={search} onChange={setSearch} /><select aria-label="Filter rombel pengumpulan" value={group} onChange={event => setGroup(event.target.value)}><option value="">Semua Rombel</option>{availableGroups.map(value => <option key={value}>{value}</option>)}</select></div></Card>
    <Card className="tg-submission-table"><Table headers={["No", "NISN", "Nama Lengkap Siswa", "Rombel", "Waktu Pengumpulan", "Berkas Lampiran", "Nilai", "Aksi"]}>{rows.map((student, index) => <tr key={student.submission.id} className={student.tasks === 0 ? "tg-submission-row-missing" : undefined}><td>{String(index + 1).padStart(2, "0")}</td><td>{student.id}</td><td><div className="tg-row"><span className="tg-avatar">{initials(student.name)}</span><div><strong>{student.name}</strong><small>Absen {student.attendanceNumber}{student.gender ? ` · ${student.gender}` : ""}</small></div></div></td><td><Badge>{student.group}</Badge></td><td><><small>{displayDate(student.submission.submitted_at || student.submission.created_at)}</small><br /><Badge tone={student.submission.is_draft_grade ? "warning" : "success"}>{student.submission.is_draft_grade ? "Draf Nilai" : "Terkumpul"}</Badge></></td><td>{student.attachment || "—"}</td><td className="tg-score">{typeof score(student) !== "number" ? <span className="tg-submission-score-empty">—</span> : <span className="tg-submission-score-value">{score(student)}</span>}</td><td><Action href={`${base}/nilai/${student.submission.id}`} secondary={typeof score(student) === "number" && !student.submission.is_draft_grade}><Solar name={typeof score(student) !== "number" || student.submission.is_draft_grade ? "pen-new-square" : "eye"} />{typeof score(student) !== "number" ? "Nilai" : student.submission.is_draft_grade ? "Lanjutkan Draf" : "Ubah Nilai"}</Action></td></tr>)}</Table>{!rows.length && <Empty text={resource.error || (resource.loading ? "Memuat pengumpulan..." : "Tidak ada pengumpulan yang sesuai.")} isError={Boolean(resource.error)} reset={() => { setSearch(""); setGroup(""); void resource.reload(); }} />}<div className="tg-submission-footer"><span>Menampilkan <strong>{rows.length}</strong> pengumpulan</span><div className="tg-submission-pages" aria-label="Pagination"><span aria-disabled="true">&larr;</span><span aria-current="page">1</span><span aria-hidden="true">&rarr;</span></div></div></Card>
    <div className="tg-submission-back"><Action href={`${subjectUrl(subject.id)}/asesmen`} secondary>&larr; Kembali ke Asesmen</Action></div>
    {remindOpen && <Dialog title="Ingatkan Siswa yang Belum Mengumpulkan" onClose={() => setRemindOpen(false)}>
      <form className="tg-stack tg-divider" onSubmit={event => {
        event.preventDefault();
        void remindMutation.run({ message: remindText.trim() });
      }}>
        <label className="tg-field"><span>Pesan Pengingat</span><textarea rows={3} required value={remindText} onChange={event => setRemindText(event.target.value)} /></label>
        <Notice>Notifikasi pengingat akan dikirim otomatis ke siswa yang belum mengumpulkan asesmen ini.</Notice>
        {(remindMutation.error || Object.keys(remindMutation.fieldErrors).length > 0) && (
          <Notice tone="error">{fieldErrorMessage(remindMutation.fieldErrors) || remindMutation.error}</Notice>
        )}
        <div className="tg-actions"><Button type="button" tone="outline" onClick={() => setRemindOpen(false)}>Batal</Button><Button type="submit" disabled={remindMutation.loading}>{remindMutation.loading ? "Mengirim..." : "Kirim Pengingat"}</Button></div>
      </form>
    </Dialog>}
  </>;
}
export function Grading({ subject, assessment, studentId, fromAnalysis = false }: { subject: Subject; assessment: string; studentId: string; fromAnalysis?: boolean }) {
  const router = useRouter(); const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const assessmentSubmissions = (resource.data || []).filter(item => String(item.assessment?.id) === assessment);
  const currentIndex = assessmentSubmissions.findIndex(item => String(item.id) === studentId);
  const submission = currentIndex >= 0 ? assessmentSubmissions[currentIndex] : undefined;
  const prevSubmission = currentIndex > 0 ? assessmentSubmissions[currentIndex - 1] : undefined;
  const nextSiblingSubmission = currentIndex >= 0 && currentIndex < assessmentSubmissions.length - 1 ? assessmentSubmissions[currentIndex + 1] : undefined;
  const [gradeError, setGradeError] = useState("");
  const gradeMutation = useTeacherMutation(
    "POST",
    `submissions/${studentId}/grade`,
    async () => { await resource.reload(); },
    async () => { await resource.reload(); },
    (errorMessage, fieldErrors) => {
      setGradeError(fieldErrorMessage(fieldErrors) || errorMessage || "Nilai belum dapat disimpan. Silakan coba lagi.");
    },
  );
  const student = { id: submission ? submissionStudentNumber(submission) : "—", name: submission ? submissionStudentName(submission) : "—", group: submission ? submissionClassName(submission) || "—" : "—", scores: [], progress: 0, tasks: 0, activity: "—" };
  const answersByQuestionId = new Map((submission?.answers || []).map(answer => [answer.question_id, answer]));
  const scoreItems = (submission?.assessment?.questions || []).map(question => {
    const answer = answersByQuestionId.get(question.id);
    const isAutoGraded = ["multiple_choice", "true_false"].includes(question.type) && answer !== undefined && (typeof answer.points_awarded === "number" || typeof answer.is_correct === "boolean");
    return {
      id: question.id,
      title: question.prompt,
      max: Number(question.points),
      criteria: [] as string[],
      type: question.type,
      answer,
      isAutoGraded,
    };
  });
  const rubricByQuestionId = new Map((submission?.rubric_scores || []).filter(r => typeof r.question_id === "number").map(r => [r.question_id as number, r]));
  const initialScores = scoreItems.map(item => {
    const savedRubric = rubricByQuestionId.get(item.id);
    if (typeof savedRubric?.score === "number") return Number(savedRubric.score);
    return typeof item.answer?.points_awarded === "number" ? Number(item.answer.points_awarded) : undefined;
  });
  const hasAllInitialScores = scoreItems.length > 0 && initialScores.every((val): val is number => typeof val === "number");
  const [modified, setModified] = useState<{ scores: (number | undefined)[]; feedback: string } | null>(null);
  const form = modified || { scores: initialScores, feedback: submission?.feedback || "" };
  const [message, setMessage] = useState(""); const [documentPage, setDocumentPage] = useState(1); const [zoom, setZoom] = useState(100); const [highlight, setHighlight] = useState(false);
  useAutoDismiss(message, () => setMessage(""));
  const computedSum = form.scores.reduce<number>((sum, value) => sum + (typeof value === "number" ? value : 0), 0);
  const total = modified ? computedSum : submission?.score ?? (hasAllInitialScores ? computedSum : 0);
  const totalPoints = scoreItems.reduce((sum, question) => sum + question.max, 0); const base = `${subjectUrl(subject.id)}/asesmen/${assessment}`;
  const backHref = fromAnalysis ? `${base}/analisis` : `${base}/pengumpulan`;
  const originQuery = fromAnalysis ? "?from=analisis" : "";
  const changeScore = (index: number, score: number) => { const scores = [...form.scores]; scores[index] = Math.min(scoreItems[index]?.max ?? 100, Math.max(0, score)); setModified({ ...form, scores }); setMessage(""); setGradeError(""); };
  const saveGrade = async (isDraft: boolean, next: boolean) => {
    setMessage(""); setGradeError("");
    if (!submission) { setGradeError(resource.error || "Pengumpulan tidak ditemukan."); return; }
    const hasMissingScore = scoreItems.length > 0 && form.scores.slice(0, scoreItems.length).some(value => typeof value !== "number" || Number.isNaN(value));
    const score = modified ? computedSum : (submission.score ?? (hasAllInitialScores ? computedSum : undefined));
    if (!isDraft && modified && hasMissingScore) { setGradeError("Lengkapi skor untuk setiap soal sebelum menyimpan final."); return; }
    if (!totalPoints) { setGradeError("Total poin soal tidak tersedia. Nilai belum dapat disimpan."); return; }
    const finalScoreValue = typeof score === "number" ? score : computedSum;
    if (finalScoreValue < 0 || finalScoreValue > 100 || finalScoreValue > totalPoints) { setGradeError("Nilai harus antara 0–100 dan tidak boleh melebihi total poin soal."); return; }
    const rubricScores = scoreItems
      .map((item, idx) => ({
        question_id: item.id,
        criteria: `Soal ${idx + 1}`,
        score: typeof form.scores[idx] === "number" ? form.scores[idx] : 0,
        max_score: item.max,
      }));
    const result = await gradeMutation.run({
      score: finalScoreValue,
      ...(form.feedback ? { feedback: form.feedback } : {}),
      is_draft: isDraft,
      rubric_scores: rubricScores,
    });
    if (!result) return;
    setModified(null);
    setMessage(isDraft ? "Draf penilaian berhasil disimpan." : "Nilai final berhasil disimpan.");
    if (next) {
      const nextSubmission = assessmentSubmissions.find(item => item.id !== submission.id && (typeof item.score !== "number" || item.is_draft_grade));
      router.push(nextSubmission ? `${base}/nilai/${nextSubmission.id}${originQuery}` : backHref);
    }
  };
  const groupRoman = student.group.startsWith("8") ? "VIII" : student.group.startsWith("7") ? "VII" : student.group.startsWith("9") ? "IX" : "—";
  const groupSize = assessmentSubmissions.length ? String(assessmentSubmissions.length) : "—";
  const groupPosition = currentIndex >= 0 ? String(currentIndex + 1) : "—";
  const pageTitles = scoreItems.map(item => item.title);
  const pageText = scoreItems.map(item => {
    const answer = item.answer;
    if (!answer) return "Siswa belum mengisi jawaban pada soal ini.";
    const parts: string[] = [];
    if (answer.answer_text && answer.answer_text.trim()) parts.push(answer.answer_text.trim());
    if (answer.file_path) parts.push(`Lampiran berkas: ${answer.file_path.split(/[\\/]/).pop()?.split("?")[0] || answer.file_path}`);
    return parts.length ? parts.join("\n\n") : "Siswa belum mengisi jawaban pada soal ini.";
  });
  const pageCount = Math.max(1, pageText.length);
  const safeDocumentPage = Math.min(documentPage, pageCount);
  const passingScore = submission?.assessment?.passing_score;
  const attachedFile = submissionAttachment(submission);
  const manualCriteria = scoreItems.map(() => [] as { label: string; points: number }[]);
  return <div className="tg-grading-page">
    <div className="tg-grading-heading">
      <Heading hero title={submission?.assessment?.title || "Penilaian Jawaban Siswa"} description="Penilaian Jawaban Siswa secara Manual Grading" action={<Badge><Solar name="users-group-rounded" />Rombel {student.group}<small>{groupSize} Pengumpulan</small></Badge>} />
    </div>
    <div className="tg-grading-layout">
      <main className="tg-grading-left">
        <Card className="tg-grading-file">
          <div className="tg-grading-file-info">
            <span className="tg-grading-file-icon">{attachedFile?.split(".").at(-1)?.toUpperCase() || "—"}</span>
            <div><strong>{attachedFile || "Tidak ada berkas lampiran"}</strong><Badge tone="success">{submission ? "Terkumpul" : "—"}</Badge><small>{displayDate(submission?.submitted_at || submission?.created_at)}</small></div>
          </div>
          <div className="tg-grading-file-actions">
            <Button tone="outline" aria-label="Unduh berkas" disabled><Solar name="download-minimalistic" /></Button>
            <Button tone="outline" aria-label="Buka layar penuh" disabled><Solar name="maximize" /></Button>
          </div>
        </Card>
        <Card className="tg-grading-document-card">
          <div className="tg-grading-viewer-tools">
            <Button tone="outline" aria-pressed={highlight} onClick={() => setHighlight(!highlight)}>Sorot Jawaban</Button>
            <div className="tg-inline">
              <Button tone="outline" aria-label="Perkecil dokumen" disabled={zoom <= 80} onClick={() => setZoom(zoom - 10)}>−</Button>
              <span className="tg-small">{zoom}%</span>
              <Button tone="outline" aria-label="Perbesar dokumen" disabled={zoom >= 140} onClick={() => setZoom(zoom + 10)}>+</Button>
            </div>
          </div>
          <article className="tg-grading-paper">
            <Badge>Lembar Kerja Peserta Didik</Badge>
            <h2>{submission?.assessment?.title || "—"}</h2>
            <p className="tg-small">Nama: {student.name} · NISN: {student.id} · Kelas: {groupRoman}-{student.group.slice(-1)}</p>
            <h3>{safeDocumentPage}. {pageTitles[safeDocumentPage - 1] || "—"}</h3>
            <div className="tg-grading-answer">
              <p style={{ whiteSpace: "pre-wrap", fontSize: `calc(var(--text-p12-size) * ${zoom / 100})`, lineHeight: `calc(var(--text-p12-line) * ${zoom / 100})`, background: highlight ? "var(--lms-secondary-soft)" : undefined }}>
                {pageText[safeDocumentPage - 1] || "—"}
              </p>
            </div>
            <div className="tg-grading-answer-lines" aria-hidden="true"><span /><span /><span /><span /><span /></div>
          </article>
          <div className="tg-grading-pagination">
            <Button tone="outline" disabled={safeDocumentPage === 1} aria-label="Halaman jawaban sebelumnya" onClick={() => setDocumentPage(safeDocumentPage - 1)}>‹</Button>
            <span>Halaman <strong>{safeDocumentPage}</strong> dari {pageCount}</span>
            <Button tone="outline" disabled={safeDocumentPage === pageCount} aria-label="Halaman jawaban berikutnya" onClick={() => setDocumentPage(safeDocumentPage + 1)}>›</Button>
          </div>
        </Card>
      </main>
      <aside className="tg-grading-right">
        <Card className="tg-grading-student">
          <span className="tg-avatar">{initials(student.name)}</span>
          <div><h2>{student.name}</h2><p className="tg-small">Kelas {groupRoman}-{student.group.slice(-1)}</p><p className="tg-small">NISN {student.id}</p></div>
          <Badge>Siswa {groupPosition} dari {groupSize}</Badge>
        </Card>
        <Card className="tg-grading-summary">
          <div className="tg-grading-summary-head">
            <div><span className="tg-label">AKUMULASI NILAI AKHIR</span><div className="tg-grade-total">{modified ? total : (submission?.score ?? (hasAllInitialScores ? total : "—"))} <small>/ 100 Poin</small></div></div>
            <div className="tg-grading-summary-status"><Badge tone={typeof passingScore === "number" && total >= passingScore ? "success" : "warning"}><Solar name="check-circle" />{typeof passingScore !== "number" ? "—" : total >= passingScore ? "Tuntas KKTP" : "Perlu Bimbingan"}</Badge><small>{typeof passingScore === "number" ? `KKTP ${passingScore}` : "KKTP —"}</small></div>
          </div>
          <div className="tg-grading-scale" role="progressbar" aria-label="Akumulasi nilai akhir" aria-valuenow={total} aria-valuemin={0} aria-valuemax={100}>
            <span className="tg-grading-scale-value" style={{ width: Math.min(100, Math.max(0, total)) + "%" }} />
            {typeof passingScore === "number" && <span className="tg-grading-kktp-marker"><Badge>KKTP {passingScore}</Badge></span>}
          </div>
          <div className="tg-grading-scale-labels"><span>0</span><span>25</span><span>50</span><span>100</span></div>
        </Card>
        {scoreItems.map((item, index) => <Card className="tg-grading-question" key={item.id}>
          <div className="tg-grading-question-heading">
            <div className="tg-grading-question-title">
              <Badge>SOAL {String(index + 1).padStart(2, "0")}</Badge>
              <div><h2>{item.type}</h2><small>Bobot Soal: {item.max} Poin</small></div>
            </div>
            <strong className="tg-grading-question-score">{form.scores[index] ?? "—"} <small>/ {item.max} Poin</small></strong>
          </div>
          {item.isAutoGraded ? <div className="tg-grading-auto-row"><span aria-hidden="true">▣</span><span>Dinilai otomatis oleh sistem ({item.answer?.is_correct ? "Benar" : "Salah"})</span><strong>{form.scores[index] ?? "—"} / {item.max}</strong><button type="button" className="tg-grading-static-action" onClick={() => setDocumentPage(index + 1)}>Lihat Jawaban</button></div> : <>
            <div className="tg-grading-criteria">
              {manualCriteria[index].map((criterion, criterionIndex) => <div className={"tg-grading-criterion " + (criterionIndex < 2 ? "is-earned" : "")} key={criterion.label}>
                <span className="tg-grading-check" aria-hidden="true">{criterionIndex < 2 ? "✓" : ""}</span>
                <span>{criterion.label}</span><strong>+{criterion.points}</strong>
              </div>)}
            </div>
            <div className="tg-grading-question-footer">
              <span>Subtotal: <strong>{form.scores[index] ?? "—"} / {item.max} Poin</strong></span>
              <button type="button" className="tg-grading-static-action" onClick={() => setDocumentPage(index + 1)}>Lihat Jawaban</button>
            </div>
          </>}
          <div className="tg-grading-score-controls" aria-label={"Kontrol skor soal " + (index + 1)}>
            <Button tone="outline" aria-label={"Kurangi nilai soal " + (index + 1)} disabled={(form.scores[index] ?? 0) === 0} onClick={() => changeScore(index, (form.scores[index] ?? 0) - 1)}>−</Button>
            <input className="tg-grade-input" type="number" min={0} max={item.max} aria-label={"Skor soal " + (index + 1)} value={form.scores[index] ?? ""} onChange={event => changeScore(index, Number(event.target.value))} />
            <Button tone="outline" aria-label={"Tambah nilai soal " + (index + 1)} disabled={(form.scores[index] ?? 0) === item.max} onClick={() => changeScore(index, (form.scores[index] ?? 0) + 1)}>+</Button>
          </div>
        </Card>)}
        <Card className="tg-grading-feedback">
          <div className="tg-grading-feedback-heading"><strong>Catatan untuk Siswa</strong><span>{form.feedback.length} / 300 karakter</span></div>
          <textarea id="teacher-feedback" value={form.feedback} onChange={event => { setModified({ ...form, feedback: event.target.value }); setMessage(""); }} placeholder="Tuliskan catatan penilaian atau arahan perbaikan untuk siswa..." />
        </Card>
        <div className="tg-grading-note"><Notice>{submission?.is_draft_grade ? "Status saat ini: Draf penilaian (belum tampil ke siswa)." : "Nilai final tampil di dashboard siswa dan orang tua setelah disimpan. Draf tidak terlihat oleh siswa."}</Notice></div>
        {gradeError && <Notice tone="error">{gradeError}</Notice>}
        {message && <div role="status"><Notice tone="success">{message}</Notice></div>}
      </aside>
    </div>
    <div className="tg-grading-footer">
      <Action href={backHref} secondary>← {fromAnalysis ? "Kembali ke Analisis Hasil" : "Kembali ke Pengumpulan"}</Action>
      <div className="tg-grading-student-nav">
        <Button tone="outline" aria-label="Siswa sebelumnya" disabled={!prevSubmission} onClick={() => prevSubmission && router.push(`${base}/nilai/${prevSubmission.id}${originQuery}`)}>‹</Button>
        <span>Siswa: <strong>{groupPosition} dari {groupSize}</strong> · <strong>{student.name}</strong></span>
        <Button tone="outline" aria-label="Siswa berikutnya" disabled={!nextSiblingSubmission} onClick={() => nextSiblingSubmission && router.push(`${base}/nilai/${nextSiblingSubmission.id}${originQuery}`)}>›</Button>
      </div>
      <div className="tg-actions"><Button tone="outline" disabled={gradeMutation.loading} onClick={() => saveGrade(true, false)}>Simpan Draf</Button><Button disabled={gradeMutation.loading} onClick={() => saveGrade(false, true)}>Simpan & Lanjut Siswa Berikutnya</Button></div>
    </div>
  </div>;
}
export function AssessmentAnalysis({ subject, assessment }: { subject: Subject; assessment: string }) {
  const resource = useTeacherResource<TeacherSubmission[]>("submissions");
  const diagnostics = useTeacherResource<TeacherAssessmentDiagnostics>(`assessments/${assessment}/diagnostics`);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [publication, setPublication] = useState(false);
  const [pubNotice, setPubNotice] = useState("");
  useAutoDismiss(pubNotice, () => setPubNotice(""));
  const publishMutation = useTeacherMutation("PATCH", `assessments/${assessment}/publish-grades`, async () => {
    setPublication(false);
    setPubNotice(isGradesPublished ? "Publikasi nilai berhasil ditarik." : "Nilai berhasil dipublikasikan ke siswa dan orang tua.");
    await diagnostics.reload();
  });
  const base = `${subjectUrl(subject.id)}/asesmen/${assessment}`;
  const submissions = (resource.data || []).filter(item => String(item.assessment?.id) === assessment);
  const allRows = submissions.map(item => ({ submission: item, id: submissionStudentNumber(item), name: submissionStudentName(item), group: submissionClassName(item) || "—", score: typeof item.score === "number" ? item.score : null }));
  const scores = allRows.map(row => row.score).filter((score): score is number => score !== null);
  const passingScore = submissions[0]?.assessment?.passing_score;
  const rows = allRows.filter(row => `${row.name} ${row.id}`.toLowerCase().includes(search.toLowerCase()) && (!status || (typeof passingScore === "number" && (status === "remedial" ? (row.score ?? -1) < passingScore : status === "excellent" ? (row.score ?? -1) >= 90 : (row.score ?? -1) >= passingScore))));
  const average = scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : null;
  const histogram = [0, 0, 0, 0, 0]; scores.forEach(score => { const index = score < 60 ? 0 : score < 70 ? 1 : score < 80 ? 2 : score < 90 ? 3 : 4; histogram[index] += 1; });
  const assessmentTitle = diagnostics.data?.title || submissions[0]?.assessment?.title || "Analisis Hasil Asesmen";
  const isGradesPublished = Boolean(diagnostics.data?.grades_published ?? submissions[0]?.assessment?.grades_published);
  const questionDiagnostics = diagnostics.data?.questions || [];
  return <>
    <Heading hero title={`Analisis Hasil Asesmen ${assessmentTitle}`} description={assessmentTitle} action={<div className="tg-inline"><Badge tone={isGradesPublished ? "success" : "muted"}>{isGradesPublished ? "Nilai Dipublikasikan" : "Nilai Belum Dipublikasikan"}</Badge><Badge tone="warning">KKTP: {typeof passingScore === "number" ? passingScore : "—"}</Badge></div>} />
    {(pubNotice || publishMutation.error) && <Notice tone={publishMutation.error ? "error" : "success"}>{fieldErrorMessage(publishMutation.fieldErrors) || publishMutation.error || pubNotice}</Notice>}
    <Stats items={[{ label: "Rata-rata Nilai Kelas", value: average === null ? "—" : `${average.toFixed(1)} / 100`, note: `Tercatat ${scores.length} nilai` }, { label: "Ketuntasan KKTP", value: typeof passingScore === "number" && scores.length ? `${(scores.filter(score => score >= passingScore).length / scores.length * 100).toFixed(1)}%` : "—", note: typeof passingScore === "number" ? `${scores.filter(score => score >= passingScore).length} dari ${scores.length} siswa tuntas` : "" }, { label: "Rentang Nilai", value: scores.length ? `${Math.max(...scores)} / ${Math.min(...scores)}` : "—", note: "Nilai maksimum / minimum" }, { label: "Perlu Intervensi", value: typeof passingScore === "number" ? `${scores.filter(score => score < passingScore).length} Siswa` : "—", note: "", warning: true }]} />
    <div className="tg-columns">
      <Card title="Distribusi Interval Nilai Siswa"><Chart values={scores.length ? histogram : []} labels={["0–59", "60–69", "70–79", "80–89", "90–100"]} /><div className="tg-inline tg-divider"><span className="tg-small">Pintasan Analisis:</span><Button tone="outline" onClick={() => setStatus("remedial")}>Di Bawah KKTP</Button><Button tone="outline" onClick={() => setStatus("excellent")}>Kelompok Unggul (≥ 90)</Button></div></Card>
      <Card title="Diagnostik Butir Soal" description="Persentase pemenuhan capaian rubrik">
        <div className="tg-stack">
          {diagnostics.error && <Notice tone="error">Data diagnostik belum dapat dimuat. Silakan coba lagi.</Notice>}
          {questionDiagnostics.length > 0 ? questionDiagnostics.map((item, index) => (
            <div className="tg-subcard tg-soft" key={item.question_id}>
              <Progress value={typeof item.mastery_percent === "number" ? Math.round(item.mastery_percent) : null} label={`${item.position ?? index + 1}. ${item.prompt}`} tone={typeof item.mastery_percent === "number" && item.mastery_percent < 60 ? "warning" : "success"} emptyLabel="—" />
              <small>{item.correct_count ?? 0} benar dari {item.total_answered ?? 0} jawaban{item.difficulty_level ? ` · Tingkat: ${item.difficulty_level}` : ""}</small>
            </div>
          )) : (submissions[0]?.assessment?.questions || []).map((item, index) => (
            <div className="tg-subcard tg-soft" key={item.id}><Progress value={null} label={`${index + 1}. ${item.prompt}`} tone="success" emptyLabel="—" /><small>{diagnostics.loading ? "Memuat diagnostik..." : "Belum ada jawaban"}</small></div>
          ))}
        </div>
      </Card>
    </div>
    <Card><div className="tg-toolbar"><Badge>Kelas {submissions[0] ? submissionClassName(submissions[0]) || "—" : "—"}</Badge><select aria-label="Filter KKTP analisis" value={status} onChange={event => setStatus(event.target.value)}><option value="">Status KKTP: Semua</option><option value="passed">Tuntas</option><option value="remedial">Belum Tuntas</option><option value="excellent">Unggul (≥ 90)</option></select><Search value={search} onChange={setSearch} /></div><div className="tg-divider"><Table headers={["No", "NISN", "Nama Siswa", "Kelas", "Nilai Akhir", "Predikat", "Keterangan KKTP", "Aksi"]}>{rows.map((row, index) => <tr key={row.submission.id} className={row.score !== null && typeof passingScore === "number" && row.score < passingScore ? "is-warning" : ""}><td>{index + 1}</td><td>{row.id}</td><td><strong>{row.name}</strong></td><td>{row.group}</td><td className="tg-score">{row.score ?? "—"}</td><td><Badge>{row.score === null ? "—" : row.score >= 90 ? "A" : row.score >= 80 ? "B" : row.score >= 70 ? "C" : "D"}</Badge></td><td><Badge tone={row.score !== null && typeof passingScore === "number" && row.score >= passingScore ? "success" : "error"}>{row.score === null || typeof passingScore !== "number" ? "—" : row.score >= passingScore ? "Tuntas" : "Belum Tuntas (Remedial)"}</Badge></td><td><Action href={`${base}/nilai/${row.submission.id}?from=analisis`} secondary>Lembar Jawaban</Action></td></tr>)}</Table>{!rows.length && <Empty text={resource.error || (resource.loading ? "Memuat analisis..." : undefined)} isError={Boolean(resource.error)} reset={() => { setSearch(""); setStatus(""); void resource.reload(); }} />}</div><p className="tg-small tg-divider">Menampilkan {rows.length} pengumpulan</p></Card>
    <div className="tg-form-actions"><Action href={subjectUrl(subject.id) + "/asesmen"} secondary>← Kembali ke Asesmen</Action><div className="tg-actions"><Button tone="outline" onClick={() => exportCsv("analisis-nilai", [["NISN", "Nama", "Kelas", "Nilai"], ...rows.map(row => [row.id, row.name, row.group, row.score ?? "—"])])}>Unduh Rekap Nilai CSV</Button><Button onClick={() => setPublication(true)}>{isGradesPublished ? "Tarik Publikasi Nilai" : "Publikasikan Nilai"}</Button></div></div>
    {publication && <Dialog title={isGradesPublished ? "Tarik Publikasi Nilai?" : "Publikasikan Nilai ke Siswa & Orang Tua?"} onClose={() => setPublication(false)}><div className="tg-stack tg-divider"><p>{isGradesPublished ? "Nilai akan disembunyikan kembali dari tampilan hasil siswa dan orang tua." : `Nilai dari ${allRows.length} pengumpulan akan dipublikasikan dan notifikasi otomatis dikirim ke siswa serta orang tua.`}</p>{(publishMutation.error || Object.keys(publishMutation.fieldErrors).length > 0) && <Notice tone="error">{fieldErrorMessage(publishMutation.fieldErrors) || publishMutation.error}</Notice>}<div className="tg-actions"><Button tone="outline" onClick={() => setPublication(false)}>Batal</Button><Button disabled={publishMutation.loading} onClick={() => void publishMutation.run({ grades_published: !isGradesPublished })}>{publishMutation.loading ? "Memproses..." : isGradesPublished ? "Ya, Tarik Publikasi" : "Ya, Publikasikan"}</Button></div></div></Dialog>}
  </>;
}
