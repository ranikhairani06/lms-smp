"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { MouseEvent } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Solar } from "./icon";
import { AssessmentInstructions, ButtonLink, Card } from "./ui";
import { StudentEmpty, StudentError, StudentLoading } from "./api-state";
import { ApiError } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { useStudentResource } from "@/lib/useStudentResource";
import {
  getStudentAssessment,
  getStudentSubmissionDetail,
  getStudentSubmissions,
  logStudentExamActivity,
  saveStudentAssessmentDraft,
  submitStudentAssessment,
  type StudentAssessment,
  type StudentSubmissionDetail,
  type StudentSubmissionRow,
} from "@/lib/student-api";
import { isAllowedUploadExtension, MAX_UPLOAD_FILE_SIZE_BYTES, MAX_UPLOAD_FILE_SIZE_LABEL, uploadAccept, uploadExtensionsLabel } from "@/lib/uploadLimits";

function assessmentTypeLabel(type?: string | null, isExam?: boolean) {
  if (type === "practice") return "Tugas";
  if (type === "midterm") return "UTS";
  if (type === "final") return "UAS";
  if (type === "daily_exam" || isExam) return "Kuis / Ujian";
  return "Asesmen";
}

function questionTypeLabel(type: string) {
  if (type === "multiple_choice") return "Pilihan Ganda";
  if (type === "true_false") return "Benar / Salah";
  if (type === "essay") return "Uraian / Jawaban Singkat";
  if (type === "file_upload") return "Unggah Berkas";
  return type;
}

function shuffleWithSeed<T>(items: T[], seed: number): T[] {
  const shuffled = [...items];
  let state = seed >>> 0 || 1;
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    state = (state * 1664525 + 1013904223) >>> 0;
    const target = state % (index + 1);
    [shuffled[index], shuffled[target]] = [shuffled[target], shuffled[index]];
  }
  return shuffled;
}

function orderAssessmentQuestions(assessment: StudentAssessment, seed: number | null) {
  const source = assessment.questions ?? [];
  if (seed === null) return source;
  const ordered = assessment.shuffle_questions ? shuffleWithSeed(source, seed) : source;
  return ordered.map((question) => (
    assessment.shuffle_options
      ? { ...question, options: shuffleWithSeed(question.options, seed ^ Math.imul(question.id, 2654435761)) }
      : question
  ));
}

function hasOngoingLocalAttempt(subjectSlug: string, quizId: string): boolean {
  if (typeof window === "undefined") return false;
  try {
    const deadlineRaw = window.localStorage.getItem(`eduspace-student:${subjectSlug}:${quizId}:deadline`);
    if (deadlineRaw) {
      const deadlineMs = Number(deadlineRaw);
      if (Number.isFinite(deadlineMs) && deadlineMs > Date.now()) return true;
    }
    const draftRaw = window.localStorage.getItem(`eduspace-student:${subjectSlug}:${quizId}:draft`);
    if (draftRaw && draftRaw.trim().length > 2) return true;
  } catch {
    // Abaikan error storage
  }
  return false;
}

export function QuizIntro() {
  const params = useParams();
  const router = useRouter();
  const subjectSlug = typeof params.subject === "string" ? params.subject : String(params.subject?.[0] ?? "");
  const quizId = typeof params.quiz === "string" ? params.quiz : String(params.quiz?.[0] ?? "");
  const loadAssessment = useCallback(async () => {
    const [assessmentData, submissions] = await Promise.all([
      getStudentAssessment(quizId, { preview: true }),
      getStudentSubmissions().catch(() => [] as StudentSubmissionRow[]),
    ]);
    return { ...assessmentData, submissions };
  }, [quizId]);
  const resource = useStudentResource(loadAssessment);
  const [nowMs] = useState(() => Date.now());
  const b = `/siswa/mata-pelajaran/${subjectSlug}/kuis/${quizId}`;

  if (resource.status === "loading") return <StudentLoading title="Memuat asesmen..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Asesmen belum tersedia." />;
  const { assessment, can_attempt: canAttempt, exam_session: activeSession, remaining_seconds: remainingSeconds, draft_answers: draftAnswers, submissions } = resource.data;
  const hasOngoingAttempt = Boolean(
    activeSession
    || (draftAnswers && Object.keys(draftAnswers).length > 0)
    || hasOngoingLocalAttempt(subjectSlug, quizId),
  );
  const title = assessment.title;
  const notStartedYet = Boolean(assessment.start_at && nowMs < new Date(assessment.start_at).getTime());
  const deadlinePassed = Boolean(assessment.end_at && nowMs >= new Date(assessment.end_at).getTime());
  const withinSchedule = !notStartedYet && !deadlinePassed;
  const assessmentSubs = submissions.filter((s) => s.assessment_id === assessment.id);
  const usedAttempts = assessmentSubs.length;
  const maxAttempts = assessment.maximum_attempt ?? 1;
  const attemptsExhausted = maxAttempts < 999 && usedAttempts >= maxAttempts && !activeSession;
  const canStartNow = canAttempt && withinSchedule && !attemptsExhausted;
  const latestSubmissionId = assessmentSubs[0]?.submission_id ?? null;

  const questionBreakdown = ["multiple_choice", "true_false", "essay", "file_upload"]
    .map((type, idx) => {
      const items = assessment.questions.filter((q) => q.type === type);
      const totalPoints = items.reduce((sum, q) => sum + Number(q.points || 0), 0);
      return {
        type,
        label: questionTypeLabel(type),
        count: items.length,
        totalPoints,
        tone: idx % 2 === 0 ? "blue" : "yellow",
      };
    })
    .filter((group) => group.count > 0);
  const totalMaxPoints = assessment.questions.reduce((sum, q) => sum + Number(q.points || 0), 0);

  const rules = [
    {
      title: "Navigasi Bebas & Tombol Ragu-ragu",
      description:
        "Siswa dapat berpindah antar nomor soal dan menandai soal dengan label Ragu-ragu untuk ditinjau kembali sebelum mengumpulkan.",
      tone: "blue",
    },
    {
      title: "Penyimpanan Draft Otomatis",
      description:
        "Jawaban disimpan otomatis secara berkala selama sesi pengerjaan.",
      tone: "green",
    },
    ...(assessment.require_fullscreen || assessment.anti_copy_paste || assessment.is_exam
      ? [{
          title: assessment.require_fullscreen ? "Mode Ujian & Layar Penuh" : "Pengawasan Mode Ujian",
          description: assessment.anti_copy_paste
            ? "Kerjakan secara mandiri. Salin-tempel dinonaktifkan dan aktivitas perpindahan tab dicatat selama ujian."
            : "Kerjakan secara mandiri dan tetap berada di halaman ujian selama pengerjaan.",
          tone: "red",
        }]
      : []),
    ...(assessment.duration_minutes
      ? [{
          title: "Penutupan Otomatis (Auto-Submit)",
          description:
            "Jika waktu pengerjaan habis, sistem akan mengumpulkan jawaban yang sudah terisi secara otomatis.",
          tone: "yellow",
        }]
      : []),
  ];

  return (
    <div className="es-qi">
      {/* Header */}
      <section className="es-qi-hero">
        <div className="es-qi-hero-copy">
          <h1>{title}</h1>

          {assessment.description ? <AssessmentInstructions content={assessment.description} /> : <p>Tidak ada instruksi tambahan dari guru.</p>}
        </div>

        <div className="es-qi-schedule">
          <span>{assessment.end_at ? "BATAS WAKTU" : "JADWAL DIMULAI"}</span>
          <strong>
            {assessment.end_at
              ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(assessment.end_at))
              : assessment.start_at
                ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(assessment.start_at))
                : "Fleksibel"}
          </strong>
        </div>
      </section>

      {/* Statistik */}
      <div className="es-qi-stats">
        {[
          {
            label: "DURASI UJIAN",
            value: assessment.duration_minutes ? `${assessment.duration_minutes} Menit` : "Fleksibel",
            icon: "clock-circle",
            hint: assessment.duration_minutes ? "Timer otomatis & auto-submit aktif" : "Tidak dibatasi timer",
            tone: "blue",
          },
          {
            label: "TOTAL SOAL",
            value: `${assessment.questions.length} Butir`,
            icon: "document-text",
            hint: `Total bobot ${totalMaxPoints} poin`,
            tone: "sky",
          },
          {
            label: "PERCOBAAN",
            value: assessment.maximum_attempt >= 999 ? `${usedAttempts}x / Bebas` : `${usedAttempts} / ${assessment.maximum_attempt}x`,
            icon: "restart",
            hint: assessment.maximum_attempt >= 999 ? "Dapat dikerjakan berulang kali selama jadwal aktif." : `Terpakai ${usedAttempts} dari ${assessment.maximum_attempt} kesempatan.`,
            tone: "yellow",
          },
        ].map((item) => (
          <Card className="es-qi-stat" key={item.label}>
            <div className="es-qi-stat-top">
              <span
                className={`es-qi-stat-icon es-qi-icon-${item.tone}`}
              >
                <Solar name={item.icon} />
              </span>

              <span className="es-qi-stat-label">
                {item.label}
              </span>
            </div>

            <div className="es-qi-stat-value">
              <strong>{item.value}</strong>
            </div>

            <p>{item.hint}</p>
          </Card>
        ))}
      </div>

      {/* Mulai & bantuan */}
      <div className="es-qi-access-grid">
        <Card className="es-qi-token-card">
          <div className="es-qi-section-heading">
            <h2>
              {hasOngoingAttempt
                ? `Lanjutkan Pengerjaan ${assessmentTypeLabel(assessment.assessment_type, assessment.is_exam)}`
                : `Siap Mengerjakan ${assessmentTypeLabel(assessment.assessment_type, assessment.is_exam)}?`}
            </h2>
            <p>
              {hasOngoingAttempt
                ? "Sesi pengerjaan sebelumnya masih aktif. Klik tombol di bawah untuk melanjutkan asesmen."
                : "Pastikan koneksi internet stabil dan baca seluruh petunjuk sebelum memulai."}
            </p>
          </div>

          <div className="es-qi-start" style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "16px" }}>
            {canStartNow ? (
              <Link
                href={`${b}/kerjakan`}
                className="es-button es-button-primary es-qi-button"
                onClick={(event: MouseEvent<HTMLAnchorElement>) => {
                  event.preventDefault();
                  if (assessment.require_fullscreen) {
                    document.querySelector(".student-app")?.classList.add("es-quiz-fullscreen");
                    const root = document.documentElement as HTMLElement & {
                      webkitRequestFullscreen?: () => Promise<void> | void;
                    };
                    const requestFs = root.requestFullscreen ?? root.webkitRequestFullscreen;
                    if (requestFs) {
                      try {
                        void Promise.resolve(requestFs.call(root)).catch(() => undefined);
                      } catch {
                        // Fallback CSS full-viewport tetap aktif di mobile/tablet
                      }
                    }
                  }
                  router.push(`${b}/kerjakan`);
                }}
              >
                {hasOngoingAttempt ? "Lanjutkan Pengerjaan Asesmen" : "Mulai Pengerjaan Sekarang"}
                <Solar name="alt-arrow-right" />
              </Link>
            ) : (
              <button
                type="button"
                className="es-qi-button"
                disabled
              >
                {notStartedYet
                  ? "Asesmen Belum Dibuka"
                  : deadlinePassed
                    ? "Batas Waktu Berakhir"
                    : "Batas Percobaan Tercapai"}
                <Solar name="alt-arrow-right" />
              </button>
            )}
            {usedAttempts > 0 && (
              <ButtonLink href={latestSubmissionId ? `${b}/hasil?submission=${latestSubmissionId}` : `${b}/hasil`} variant="outline">
                Lihat Hasil Sebelumnya
              </ButtonLink>
            )}
          </div>
          {activeSession && typeof remainingSeconds === "number" && (
            <p className="es-small" style={{ marginTop: "10px" }}>
              Sesi ujian aktif masih berjalan (sisa waktu sekitar {Math.max(1, Math.ceil(remainingSeconds / 60))} menit).
            </p>
          )}
        </Card>

        <Card className="es-qi-help-card">
          <div className="es-qi-help-heading">
            <span className="es-qi-help-icon">
              <Solar name="shield-warning" />
            </span>

            <div>
              <h2>Bantuan &amp; Protokol Darurat</h2>
              <p>Panduan jika terjadi kendala tak terduga</p>
            </div>
          </div>

          <p>
            Jika koneksi terputus atau browser macet saat pengerjaan:
          </p>

          <div className="es-qi-help-message">
            <strong>
              <Solar name="info-circle" />
              Pedoman Siswa:
            </strong>

            <p>
              “Tetap tenang, jangan panik. Segera lapor ke guru atau pengawas. Jawaban yang sudah tersimpan dapat dilanjutkan selama waktu masih tersedia.”
            </p>
          </div>
        </Card>
      </div>

      {/* Struktur soal */}
      <Card className="es-qi-structure-card">
        <div className="es-qi-section-heading">
          <h2>Struktur Soal &amp; Distribusi Bobot Nilai</h2>
          <p>Komposisi butir soal berdasarkan jenis pertanyaan</p>
        </div>

        <div className="es-qi-parts">
          {questionBreakdown.map((group, idx) => (
            <div className={`es-qi-part es-qi-part-${group.tone}`} key={group.type}>
              <div className="es-qi-part-top">
                <span>Bagian {String.fromCharCode(65 + idx)}</span>
                <strong>{group.count} Butir Soal</strong>
              </div>

              <h3>{group.label}</h3>

              <div className="es-qi-part-bottom">
                <span>{group.count > 0 ? `Rata-rata ${(group.totalPoints / group.count).toFixed(1)} Poin / Butir` : "—"}</span>
                <strong>Bobot: {group.totalPoints} Poin</strong>
              </div>
            </div>
          ))}
        </div>

        <div className="es-qi-total">
          <span>
            <Solar name="calculator" />
            Akumulasi Nilai Maksimum
          </span>
          <strong>{totalMaxPoints} Poin</strong>
        </div>
      </Card>

      {/* Tata tertib */}
      <Card className="es-qi-rules-card">
        <div className="es-qi-section-heading">
          <h2>Tata Tertib &amp; Panduan Pengerjaan</h2>
          <p>Peraturan teknis yang berlaku selama sesi asesmen berlangsung</p>
        </div>

        <div className="es-qi-rules-grid">
          {rules.map((rule, index) => (
            <div
              className={`es-qi-rule es-qi-rule-${rule.tone}`}
              key={rule.title}
            >
              <h3>
                <span>{index + 1}</span>
                {rule.title}
              </h3>

              <p>{rule.description}</p>
            </div>
          ))}
        </div>
      </Card>

      {/* Tombol kembali */}
      <Card className="es-qi-bottom">
        <ButtonLink
          href={`/siswa/mata-pelajaran/${params.subject}?tab=asesmen`}
          variant="outline"
          className="es-qi-back"
        >
          <Solar name="alt-arrow-left" />
          Kembali ke Daftar Asesmen
        </ButtonLink>
      </Card>
    </div>
  );
}

function toAssessmentAnswers(
  questions: { id: number; type: string; options: { id: number }[] }[],
  answers: Record<number, number>,
  textAnswers: Record<number, string> = {},
): Record<number, string | number> {
  const payload: Record<number, string | number> = {};
  questions.forEach((question, index) => {
    if (question.type === "essay") {
      const text = (textAnswers[question.id] ?? "").trim();
      if (text) payload[question.id] = text;
      return;
    }
    const selected = answers[index];
    if (selected === undefined) return;
    if (question.type === "multiple_choice") {
      const option = question.options[selected];
      if (option) payload[question.id] = option.id;
    } else if (question.type === "true_false") {
      payload[question.id] = selected === 0 ? "true" : "false";
    }
  });
  return payload;
}

export function QuizWork() {
  const params = useParams();
  const router = useRouter();
  const subjectSlug = typeof params.subject === "string" ? params.subject : String(params.subject?.[0] ?? "");
  const quizId = typeof params.quiz === "string" ? params.quiz : String(params.quiz?.[0] ?? "");
  const b = `/siswa/mata-pelajaran/${subjectSlug}/kuis/${quizId}`;
  const storageKey = `eduspace-student:${subjectSlug}:${quizId}:draft`;
  const deadlineKey = `eduspace-student:${subjectSlug}:${quizId}:deadline`;
  const loadAssessment = useCallback(() => getStudentAssessment(quizId), [quizId]);
  const resource = useStudentResource(loadAssessment);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [textAnswers, setTextAnswers] = useState<Record<number, string>>({});
  const [fileAnswers, setFileAnswers] = useState<Record<number, File>>({});
  const [number, setNumber] = useState(0);
  const [marked, setMarked] = useState<number[]>([]);
  const [remaining, setRemaining] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [savedAt, setSavedAt] = useState("");
  const [submitError, setSubmitError] = useState("");
  useAutoDismiss(submitError, () => setSubmitError(""));
  const [shuffleSeed, setShuffleSeed] = useState<number | null>(null);
  const submitting = useRef(false);
  const loggedSession = useRef<number | null>(null);
  const lastSavedDraft = useRef<Record<number, string | number>>({});
  const pendingDraftRef = useRef<{ assessmentId: number; payload: Record<number, string | number> } | null>(null);
  const draftQueue = useRef<Promise<void>>(Promise.resolve());
  const draftTimer = useRef<number | null>(null);
  const deadlineMsRef = useRef<number | null>(null);
  const assessmentResponse = resource.status === "ready" ? resource.data : null;
  const assessment = assessmentResponse?.assessment ?? null;
  const questions = useMemo(() => {
    if (!assessment) return [];
    return orderAssessmentQuestions(assessment, shuffleSeed);
  }, [assessment, shuffleSeed]);
  const durationSeconds = assessmentResponse?.remaining_seconds ?? (assessment?.duration_minutes ? assessment.duration_minutes * 60 : null);

  useEffect(() => {
    if (!assessment?.require_fullscreen) return;
    const shell = document.querySelector(".student-app");
    shell?.classList.add("es-quiz-fullscreen");
    const doc = document as Document & {
      webkitFullscreenElement?: Element | null;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    const root = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    const getFsElement = () => doc.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
    let enteredNativeFullscreen = Boolean(getFsElement());
    if (!enteredNativeFullscreen) {
      const requestFs = root.requestFullscreen ?? root.webkitRequestFullscreen;
      if (requestFs) {
        try {
          void Promise.resolve(requestFs.call(root))
            .then(() => {
              if (getFsElement()) enteredNativeFullscreen = true;
            })
            .catch(() => undefined);
        } catch {
          // Fallback CSS full-viewport tetap aktif di mobile/tablet
        }
      }
    }
    const sessionId = assessmentResponse?.exam_session?.id;
    const handleFullscreenChange = () => {
      if (getFsElement()) {
        enteredNativeFullscreen = true;
        shell?.classList.add("es-quiz-fullscreen");
      } else if (enteredNativeFullscreen) {
        enteredNativeFullscreen = false;
        if (sessionId) void logStudentExamActivity(sessionId, "fullscreen_exit").catch(() => undefined);
      }
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("webkitfullscreenchange", handleFullscreenChange);
      shell?.classList.remove("es-quiz-fullscreen");
      if (getFsElement()) {
        const exitFs = doc.exitFullscreen ?? doc.webkitExitFullscreen;
        if (exitFs) {
          try {
            void Promise.resolve(exitFs.call(doc)).catch(() => undefined);
          } catch {
            // Abaikan error saat keluar fullscreen
          }
        }
      }
    };
  }, [assessment?.require_fullscreen, assessmentResponse?.exam_session?.id, subjectSlug, quizId]);

  useEffect(() => {
    const sessionId = assessmentResponse?.exam_session?.id;
    if (!loaded || !sessionId) return;
    const onVisibility = () => {
      if (document.hidden) void logStudentExamActivity(sessionId, "tab_switch").catch(() => undefined);
    };
    const onBlur = () => {
      void logStudentExamActivity(sessionId, "window_blur").catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
    };
  }, [assessmentResponse?.exam_session?.id, loaded]);

  useEffect(() => {
    if (!assessment?.anti_copy_paste) return;
    const sessionId = assessmentResponse?.exam_session?.id;
    const preventClipboard = (event: ClipboardEvent) => {
      event.preventDefault();
      if (sessionId) void logStudentExamActivity(sessionId, "clipboard_blocked", event.type).catch(() => undefined);
    };
    const preventClipboardShortcut = (event: KeyboardEvent) => {
      const key = event.key.toLowerCase();
      if ((event.ctrlKey || event.metaKey) && ["c", "x", "v"].includes(key)) {
        event.preventDefault();
        if (sessionId) void logStudentExamActivity(sessionId, "clipboard_shortcut_blocked", key).catch(() => undefined);
      }
    };
    document.addEventListener("copy", preventClipboard);
    document.addEventListener("cut", preventClipboard);
    document.addEventListener("paste", preventClipboard);
    document.addEventListener("keydown", preventClipboardShortcut);
    return () => {
      document.removeEventListener("copy", preventClipboard);
      document.removeEventListener("cut", preventClipboard);
      document.removeEventListener("paste", preventClipboard);
      document.removeEventListener("keydown", preventClipboardShortcut);
    };
  }, [assessment?.anti_copy_paste, assessmentResponse?.exam_session?.id]);

  useEffect(() => {
    if (!assessmentResponse) return;
    let cancelled = false;
    let savedSeed = 0;
    let localAnswers: Record<number, number> | null = null;
    let localTextAnswers: Record<number, string> | null = null;
    let hadStorageError = false;
    try {
      const raw = sessionStorage.getItem(storageKey);
      if (raw) {
        const saved = JSON.parse(raw) as {
          answers?: Record<number, number>;
          textAnswers?: Record<number, string>;
          submitted?: boolean;
          shuffleSeed?: number;
        };
        savedSeed = saved.shuffleSeed || 0;
        if (saved && !saved.submitted) {
          localAnswers = saved.answers || null;
          localTextAnswers = saved.textAnswers || null;
        }
      }
      if (!savedSeed) savedSeed = Number(sessionStorage.getItem(`${storageKey}:shuffle-seed`)) || 0;
      if (!savedSeed) {
        savedSeed = window.crypto.getRandomValues(new Uint32Array(1))[0] || 1;
        sessionStorage.setItem(`${storageKey}:shuffle-seed`, String(savedSeed));
      }
    } catch {
      hadStorageError = true;
      if (!savedSeed) savedSeed = 1;
    }

    const orderedQuestions = orderAssessmentQuestions(assessmentResponse.assessment, savedSeed);
    const serverDraft = assessmentResponse.draft_answers;
    const restoredAnswers: Record<number, number> = {};
    const restoredTextAnswers: Record<number, string> = {};

    if (serverDraft && Object.keys(serverDraft).length > 0) {
      orderedQuestions.forEach((question, index) => {
        const rawVal = serverDraft[String(question.id)];
        if (rawVal === undefined || rawVal === null || String(rawVal) === "") return;
        if (question.type === "essay") {
          restoredTextAnswers[question.id] = String(rawVal);
        } else if (question.type === "multiple_choice") {
          const optIdx = question.options.findIndex((opt) => String(opt.id) === String(rawVal));
          if (optIdx >= 0) restoredAnswers[index] = optIdx;
        } else if (question.type === "true_false") {
          const optIdx = question.options.findIndex((opt) => String(opt.id) === String(rawVal));
          if (optIdx >= 0) {
            restoredAnswers[index] = optIdx;
          } else {
            const normalized = String(rawVal).toLowerCase();
            if (normalized === "true" || normalized === "1") restoredAnswers[index] = 0;
            else if (normalized === "false" || normalized === "0") restoredAnswers[index] = 1;
          }
        }
      });
    } else {
      if (localAnswers) Object.assign(restoredAnswers, localAnswers);
      if (localTextAnswers) Object.assign(restoredTextAnswers, localTextAnswers);
    }

    lastSavedDraft.current = toAssessmentAnswers(orderedQuestions, restoredAnswers, restoredTextAnswers);
    let resolvedDeadlineMs: number | null = null;
    if (typeof assessmentResponse.remaining_seconds === "number") {
      resolvedDeadlineMs = Date.now() + Math.max(0, assessmentResponse.remaining_seconds) * 1000;
      try {
        localStorage.setItem(deadlineKey, String(resolvedDeadlineMs));
      } catch {
        // ignore storage errors
      }
    } else if (assessmentResponse.assessment.duration_minutes) {
      let storedDeadline: number | null = null;
      try {
        const rawDeadline = localStorage.getItem(deadlineKey);
        const parsed = rawDeadline ? Number(rawDeadline) : Number.NaN;
        if (Number.isFinite(parsed) && parsed > 0) storedDeadline = parsed;
      } catch {
        // ignore storage errors
      }
      if (storedDeadline !== null) {
        resolvedDeadlineMs = storedDeadline;
      } else {
        resolvedDeadlineMs = Date.now() + assessmentResponse.assessment.duration_minutes * 60 * 1000;
        try {
          localStorage.setItem(deadlineKey, String(resolvedDeadlineMs));
        } catch {
          // ignore storage errors
        }
      }
    }
    deadlineMsRef.current = resolvedDeadlineMs;
    const initialRemaining = resolvedDeadlineMs !== null
      ? Math.max(0, Math.ceil((resolvedDeadlineMs - Date.now()) / 1000))
      : (durationSeconds ?? 0);

    queueMicrotask(() => {
      if (cancelled) return;
      setStorageError(hadStorageError);
      setShuffleSeed(savedSeed);
      setAnswers(restoredAnswers);
      setTextAnswers(restoredTextAnswers);
      setRemaining(initialRemaining);
      setLoaded(true);
    });
    return () => {
      cancelled = true;
    };
  }, [assessmentResponse, deadlineKey, durationSeconds, storageKey]);

  useEffect(() => {
    if (!loaded || !assessmentResponse?.exam_session || loggedSession.current === assessmentResponse.exam_session.id) return;
    loggedSession.current = assessmentResponse.exam_session.id;
    void logStudentExamActivity(assessmentResponse.exam_session.id, "started").catch(() => undefined);
  }, [assessmentResponse, loaded]);

  useEffect(() => {
    if (!loaded || !assessment || !assessmentResponse?.can_attempt || (Object.keys(answers).length === 0 && Object.keys(textAnswers).length === 0) || submitting.current) return;
    const payload = toAssessmentAnswers(questions, answers, textAnswers);
    if (JSON.stringify(payload) === JSON.stringify(lastSavedDraft.current)) {
      pendingDraftRef.current = null;
      return;
    }
    pendingDraftRef.current = { assessmentId: assessment.id, payload };
    if (draftTimer.current !== null) window.clearTimeout(draftTimer.current);
    draftTimer.current = window.setTimeout(() => {
      draftTimer.current = null;
      draftQueue.current = draftQueue.current
        .catch(() => undefined)
        .then(async () => {
          await saveStudentAssessmentDraft(assessment.id, payload);
          lastSavedDraft.current = payload;
          if (pendingDraftRef.current?.payload === payload) {
            pendingDraftRef.current = null;
          }
          setSavedAt(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Jakarta", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }).format(new Date()));
          setSubmitError("");
        })
        .catch(() => {
          setSubmitError("Jawaban belum tersimpan ke server, tetapi masih tersimpan di perangkat Anda.");
        });
    }, 700);
    return () => {
      if (draftTimer.current !== null) window.clearTimeout(draftTimer.current);
    };
  }, [answers, assessment, assessmentResponse?.can_attempt, loaded, questions, textAnswers]);

  useEffect(() => {
    const flushPendingDraft = () => {
      if (submitting.current) return;
      const pending = pendingDraftRef.current;
      if (!pending || JSON.stringify(pending.payload) === JSON.stringify(lastSavedDraft.current)) return;
      if (draftTimer.current !== null) {
        window.clearTimeout(draftTimer.current);
        draftTimer.current = null;
      }
      pendingDraftRef.current = null;
      lastSavedDraft.current = pending.payload;
      void saveStudentAssessmentDraft(pending.assessmentId, pending.payload, { keepalive: true }).catch(() => undefined);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden") flushPendingDraft();
    };
    window.addEventListener("pagehide", flushPendingDraft);
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => {
      window.removeEventListener("pagehide", flushPendingDraft);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flushPendingDraft();
    };
  }, []);

  useEffect(() => {
    if (!loaded || durationSeconds === null || deadlineMsRef.current === null) return;
    const syncRemaining = () => {
      const target = deadlineMsRef.current;
      if (target === null) return;
      setRemaining(Math.max(0, Math.ceil((target - Date.now()) / 1000)));
    };
    syncRemaining();
    const timer = window.setInterval(syncRemaining, 500);
    const onVisibility = () => {
      if (document.visibilityState === "visible") syncRemaining();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("focus", syncRemaining);
    window.addEventListener("pageshow", syncRemaining);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("focus", syncRemaining);
      window.removeEventListener("pageshow", syncRemaining);
    };
  }, [durationSeconds, loaded]);

  const submit = useCallback(async (timeExpired = false) => {
    if (!assessment || !assessmentResponse?.can_attempt || submitting.current) return;
    submitting.current = true;
    if (draftTimer.current !== null) {
      window.clearTimeout(draftTimer.current);
      draftTimer.current = null;
    }
    setSubmitError("");
    try {
      await draftQueue.current;
      const currentPayload = toAssessmentAnswers(questions, answers, textAnswers);
      const payload = Object.keys(currentPayload).length > 0 ? currentPayload : lastSavedDraft.current;
      if (assessmentResponse.exam_session) {
        await logStudentExamActivity(assessmentResponse.exam_session.id, timeExpired ? "auto_submitted" : "submitted").catch(() => undefined);
      }
      const result = await submitStudentAssessment(assessment.id, payload, fileAnswers);
      try {
        sessionStorage.removeItem(storageKey);
        sessionStorage.removeItem(`${storageKey}:shuffle-seed`);
        localStorage.removeItem(deadlineKey);
      } catch {
        // ignore storage cleanup errors
      }
      router.push(`${b}/hasil?submission=${result.id}`);
    } catch (cause) {
      setSubmitError(cause instanceof ApiError ? cause.message : "Jawaban belum dapat dikirim. Silakan coba lagi.");
      submitting.current = false;
    }
  }, [assessment, assessmentResponse, answers, b, deadlineKey, fileAnswers, questions, router, storageKey, textAnswers]);

  useEffect(() => {
    if (!loaded || durationSeconds === null || remaining !== 0) return;
    const timeout = window.setTimeout(() => {
      void submit(true);
    }, 0);
    return () => window.clearTimeout(timeout);
  }, [durationSeconds, loaded, remaining, submit]);

  useEffect(() => {
    if (!loaded || (Object.keys(answers).length === 0 && Object.keys(textAnswers).length === 0)) return;
    let cancelled = false;
    let failed = false;
    try {
      sessionStorage.setItem(storageKey, JSON.stringify({ answers, textAnswers, submitted: false, shuffleSeed }));
    } catch {
      failed = true;
    }
    queueMicrotask(() => {
      if (!cancelled) setStorageError(failed);
    });
    return () => {
      cancelled = true;
    };
  }, [answers, loaded, shuffleSeed, storageKey, textAnswers]);

  if (resource.status === "loading") return <StudentLoading title="Memuat soal asesmen..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (!loaded) return <StudentLoading title="Menyiapkan soal asesmen..." />;
  if (resource.status === "empty" || questions.length === 0) return <StudentEmpty title="Soal asesmen belum tersedia." />;
  if (!assessmentResponse?.can_attempt) return <StudentError resource={{ status: "error", statusCode: 403, message: "Asesmen ini tidak dapat dikerjakan saat ini." }} />;

  const q = questions[number];
  if (!q) return <StudentEmpty title="Soal asesmen tidak ditemukan." />;
  if (!assessment) return <StudentEmpty title="Data asesmen tidak tersedia." />;
  const options = q.options.length ? q.options.map((option) => ({ text: option.option_text })) :
    q.type === "true_false" ? [{ text: "Benar" }, { text: "Salah" }] : [];
  const isQuestionAnswered = (question: (typeof questions)[number], idx: number) => {
    if (question.type === "essay") return Boolean((textAnswers[question.id] ?? "").trim());
    if (question.type === "file_upload") return Boolean(fileAnswers[question.id]);
    return answers[idx] !== undefined;
  };
  const answeredCount = questions.filter((question, idx) => isQuestionAnswered(question, idx)).length;
  const unansweredCount = questions.length - answeredCount;
  const progressPercent = Math.round((answeredCount / questions.length) * 100);
  const timeText = durationSeconds === null ? "—" : [Math.floor(remaining / 3600), Math.floor((remaining % 3600) / 60), remaining % 60].map((value) => String(value).padStart(2, "0")).join(":");
  return (
    <div className="es-qw">
      {/* Header */}
      <Card className="es-qw-heading">
        <div className="es-qw-heading-copy">
          <span className="es-qw-subject">{assessmentTypeLabel(assessment.assessment_type, assessment.is_exam)}</span>
          <h1>{assessment.title}</h1>
        </div>

        <div className="es-qw-timer" role="timer">
          <span className="es-qw-timer-icon">
            <Solar name="clock-circle" />
          </span>

          <div>
            <span>SISA WAKTU</span>
            <p>
              <strong>{timeText}</strong>
            </p>
          </div>
        </div>
      </Card>

      {storageError && (
        <div className="es-qw-storage-warning" role="alert">
          Penyimpanan peramban tidak tersedia. Hindari memuat ulang
          halaman selama mengerjakan.
        </div>
      )}
      {submitError && <p className="es-ad-error" role="alert">{submitError}</p>}

      <div className="es-qw-columns">
        <div className="es-qw-main">
          {/* Nomor soal dan tombol ragu-ragu */}
          <Card className="es-qw-question-top">
            <div className="es-qw-question-badges">
              <span className="es-qw-number-badge">
                Soal Nomor {number + 1} dari {questions.length}
              </span>

              <span className="es-qw-weight-badge">
                Bobot: {q.points} Poin
              </span>
            </div>

            <button
              type="button"
              className={`es-qw-mark ${
                marked.includes(number) ? "is-marked" : ""
              }`}
              aria-pressed={marked.includes(number)}
              onClick={() =>
                setMarked((items) =>
                  items.includes(number)
                    ? items.filter((value) => value !== number)
                    : [...items, number],
                )
              }
            >
              <Solar name="flag" />
              {marked.includes(number)
                ? "Hapus Tanda Ragu-ragu"
                : "Tandai Ragu-ragu"}
            </button>
          </Card>

          {/* Pertanyaan dan pilihan */}
          <Card className="es-qw-question-card">
            <p className="es-qw-question-text">{q.prompt}</p>

            <p className="es-qw-question-instruction">
              {q.type === "essay"
                ? "Tuliskan jawaban uraian Anda pada kolom berikut:"
                : q.type === "file_upload"
                  ? `Unggah berkas jawaban (${uploadExtensionsLabel("studentAssessment")}, maks. ${MAX_UPLOAD_FILE_SIZE_LABEL}):`
                  : "Pilihlah satu opsi jawaban yang paling tepat:"}
            </p>

            <fieldset className="es-qw-options">
              <legend className="es-sr-only">
                Pilih jawaban untuk soal {number + 1}
              </legend>

              {q.type === "essay" ? (
                <textarea
                  rows={5}
                  aria-label={`Jawaban uraian soal ${number + 1}`}
                  value={textAnswers[q.id] ?? ""}
                  onChange={(event) => setTextAnswers((items) => ({ ...items, [q.id]: event.target.value }))}
                  placeholder="Tuliskan jawaban Anda di sini..."
                  style={{ width: "100%", padding: "12px", borderRadius: "10px", border: "1px solid var(--es-border, #d9e2ec)" }}
                />
              ) : q.type === "file_upload" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                  <input
                    type="file"
                    aria-label={`Unggah berkas soal ${number + 1}`}
                    accept={uploadAccept("studentAssessment")}
                    onChange={(event) => {
                      const picked = event.target.files?.[0];
                      event.target.value = "";
                      if (!picked) return;
                      if (!isAllowedUploadExtension(picked.name, "studentAssessment")) {
                        setSubmitError("Format berkas tidak didukung. Gunakan PDF, PNG, JPG, atau JPEG.");
                        return;
                      }
                      if (picked.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
                        setSubmitError(`Ukuran berkas melebihi ${MAX_UPLOAD_FILE_SIZE_LABEL}.`);
                        return;
                      }
                      setSubmitError("");
                      setFileAnswers((items) => ({ ...items, [q.id]: picked }));
                    }}
                  />
                  {fileAnswers[q.id] && (
                    <p className="es-small">
                      Berkas terpilih: <strong>{fileAnswers[q.id].name}</strong> ({(fileAnswers[q.id].size / (1024 * 1024)).toFixed(2)} MB)
                    </p>
                  )}
                </div>
              ) : options.length ? options.map((option, index) => (
                <label
                  className={`es-qw-option ${
                    answers[number] === index ? "is-selected" : ""
                  }`}
                  key={`${q.id}-${index}`}
                >
                  <input
                    type="radio"
                    name={`question-${number}`}
                    checked={answers[number] === index}
                    onChange={() =>
                      setAnswers((items) => ({
                        ...items,
                        [number]: index,
                      }))
                    }
                  />

                  <span className="es-qw-option-letter">
                    {String.fromCharCode(65 + index)}
                  </span>

                  <span>{option.text}</span>
                </label>
              )) : <p>Jenis jawaban ini belum didukung.</p>}
            </fieldset>
          </Card>

          {/* Navigasi bawah */}
          <Card className="es-qw-controls">
            <button
              type="button"
              className="es-qw-previous"
              disabled={number === 0}
              onClick={() => setNumber((value) => value - 1)}
            >
              <Solar name="arrow-left" />
              Soal Sebelumnya
            </button>

            <span className="es-qw-save-status" role="status">
              <Solar
                name={storageError ? "info-circle" : "check-circle"}
              />

              <span>
                {storageError
                  ? "Penyimpanan sementara perangkat tidak tersedia"
                  : savedAt
                    ? `Draft tersimpan ke server pada ${savedAt} WIB`
                    : "Jawaban kuis tersimpan otomatis sebagai draft ke server"}
              </span>
            </span>

            <button
              type="button"
              className="es-qw-primary-button"
              disabled={number === questions.length - 1}
              onClick={() => setNumber((value) => value + 1)}
            >
              Soal Berikutnya
              <Solar name="arrow-right" />
            </button>
          </Card>
        </div>

        {/* Kolom kanan */}
        <aside className="es-qw-aside">
          <Card className="es-qw-navigation">
            <div className="es-qw-card-heading">
              <h2>Nomor Soal</h2>
              <span>{questions.length} Butir</span>
            </div>

            <div className="es-qw-number-grid">
              {questions.map((question, index) => {
                const isAnswered = isQuestionAnswered(question, index);
                const isMarked = marked.includes(index);
                const isCurrent = number === index;

                return (
                  <button
                    type="button"
                    key={index}
                    className={[
                      isAnswered ? "is-answered" : "",
                      isMarked ? "is-marked" : "",
                      isCurrent ? "is-current" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                    aria-label={`Soal ${index + 1}${
                      isAnswered ? ", sudah dijawab" : ", belum dijawab"
                    }${isMarked ? ", ragu-ragu" : ""}`}
                    aria-current={isCurrent ? "step" : undefined}
                    onClick={() => setNumber(index)}
                  >
                    <span>{index + 1}</span>

                    <small aria-hidden="true">
                      {isMarked
                        ? "?"
                        : isAnswered
                          ? "✓"
                          : isCurrent
                            ? "•"
                            : "·"}
                    </small>
                  </button>
                );
              })}
            </div>

            <div className="es-qw-legend">
              <p>
                <span>
                  <i className="es-qw-dot-blue" />
                  Sudah Dijawab
                </span>
                <strong>{answeredCount} Butir</strong>
              </p>

              <p>
                <span>
                  <i className="es-qw-dot-yellow" />
                  Ragu-ragu
                </span>
                <strong>{marked.length} Butir</strong>
              </p>

              <p>
                <span>
                  <i className="es-qw-dot-grey" />
                  Belum Dijawab
                </span>
                <strong>{unansweredCount} Butir</strong>
              </p>
            </div>
          </Card>

          <Card className="es-qw-summary">
            <h2>Ringkasan Ujian</h2>

            <div className="es-qw-summary-copy">
              <p>
                <span>Total Butir Soal</span>
                <strong>{questions.length} Butir</strong>
              </p>

              <p>
                <span>Progres Pengerjaan</span>
                <strong className="es-qw-progress-value">
                  {progressPercent}% Selesai
                </strong>
              </p>
            </div>

            <div
              className="es-qw-progress-track"
              role="progressbar"
              aria-label="Progres pengerjaan kuis"
              aria-valuenow={progressPercent}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${progressPercent}%` }} />
            </div>

            <div className="es-qw-time-note">
              <Solar name="lock-keyhole" />
              <span>
                Ujian dikumpulkan otomatis apabila timer berakhir.
                Periksa jawaban sebelum waktu habis.
              </span>
            </div>
          </Card>

          <Card className="es-qw-submit-card">
            <button
              type="button"
              className="es-qw-primary-button"
              disabled={!loaded}
              onClick={() => setConfirm(true)}
            >
              <Solar name="clipboard-check" />
              Kumpulkan & Selesaikan Ujian
            </button>

            <p>
              <Solar name="info-circle" />
              <span>
                Pastikan seluruh soal telah dijawab dan diperiksa
                kembali sebelum menyelesaikan ujian. Jawaban tidak
                dapat diubah setelah dikumpulkan.
              </span>
            </p>
          </Card>
        </aside>
      </div>

      {/* Konfirmasi pengumpulan */}
      {confirm && (
        <div className="es-modal-overlay">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-title"
            className="es-card es-modal es-qw-modal"
          >
            <h2 id="submit-title">Kumpulkan jawaban kuis?</h2>

            <p>
              {answeredCount} dari {questions.length} soal telah
              dijawab. Jawaban tidak dapat diubah setelah
              dikumpulkan.
            </p>

            <div className="es-actions">
              <button
                type="button"
                autoFocus
                className="es-qw-previous"
                onClick={() => setConfirm(false)}
              >
                Periksa Kembali
              </button>

              <button
                type="button"
                className="es-qw-primary-button"
                onClick={() => void submit()}
              >
                Kumpulkan
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
export function QuizResult() {
  const params = useParams();
  const searchParams = useSearchParams();
  const quizId = typeof params.quiz === "string" ? params.quiz : String(params.quiz?.[0] ?? "");
  const submissionParam = searchParams.get("submission");

  const loadResult = useCallback(async () => {
    const numericQuizId = Number(quizId);
    const [assessmentPreview, submissions] = await Promise.all([
      getStudentAssessment(quizId, { preview: true }).catch(() => null),
      getStudentSubmissions(),
    ]);

    const allowedStatuses = new Set(["submitted", "graded", "auto_submitted"]);
    let targetSubmissionId: number | null = submissionParam && /^\d+$/.test(submissionParam)
      ? Number(submissionParam)
      : null;

    if (targetSubmissionId === null) {
      const matching = submissions.filter(
        (s) => s.assessment_id === numericQuizId && allowedStatuses.has(s.status),
      );
      const fallback = submissions.filter((s) => s.assessment_id === numericQuizId);
      targetSubmissionId = (matching[0] ?? fallback[0])?.submission_id ?? null;
    }

    let submissionDetail: StudentSubmissionDetail | null = null;
    if (targetSubmissionId !== null) {
      submissionDetail = await getStudentSubmissionDetail(targetSubmissionId);
    }

    return { assessmentPreview, submissionDetail };
  }, [quizId, submissionParam]);

  const resource = useStudentResource(loadResult);
  const [filter, setFilter] = useState<"semua" | "benar" | "salah" | "menunggu">("semua");
  const [page, setPage] = useState(1);
  const [isPrinting, setIsPrinting] = useState(false);

  useEffect(() => {
    const onBeforePrint = () => setIsPrinting(true);
    const onAfterPrint = () => setIsPrinting(false);
    window.addEventListener("beforeprint", onBeforePrint);
    window.addEventListener("afterprint", onAfterPrint);
    return () => {
      window.removeEventListener("beforeprint", onBeforePrint);
      window.removeEventListener("afterprint", onAfterPrint);
    };
  }, []);

  const handlePrintResult = () => {
    setIsPrinting(true);
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => {
        window.print();
      });
    });
  };

  if (resource.status === "loading") return <StudentLoading title="Memuat hasil asesmen..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Asesmen tidak ditemukan." />;

  const { assessmentPreview, submissionDetail } = resource.data;
  const assessment = assessmentPreview?.assessment ?? null;

  if (!submissionDetail) {
    return <StudentEmpty title="Hasil asesmen belum tersedia." description="Anda belum mengumpulkan asesmen ini." />;
  }

  const score = submissionDetail.score ?? null;
  const gradeHidden = submissionDetail.grade_visible === false || submissionDetail.kktp_status === "menunggu_publikasi";
  const teacherName = submissionDetail.teacher_name ?? null;
  const feedback = submissionDetail.feedback ?? null;
  const submittedAtText = submissionDetail.submitted_at
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(submissionDetail.submitted_at))
    : "—";

  const answers = submissionDetail.answers ?? [];
  const isSubmissionGraded = !gradeHidden && (score !== null || submissionDetail.status === "graded");
  const correctCount = answers.filter((a) => a.is_correct === true).length;
  const wrongCount = answers.filter((a) => a.is_correct === false).length;
  const unresolvedCount = answers.filter((a) => a.is_correct === null).length;
  const pendingCount = isSubmissionGraded ? 0 : unresolvedCount;
  const manualGradedCount = isSubmissionGraded ? unresolvedCount : 0;

  const indexedAnswers = answers.map((answer, index) => ({ answer, index }));
  const filteredAnswers = indexedAnswers.filter(({ answer }) => {
    if (filter === "benar") return answer.is_correct === true;
    if (filter === "salah") return answer.is_correct === false;
    if (filter === "menunggu") return answer.is_correct === null;
    return true;
  });

  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(filteredAnswers.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const visibleAnswers = isPrinting
    ? indexedAnswers
    : filteredAnswers.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const filterOptions: Array<["semua" | "benar" | "salah" | "menunggu", string]> = [
    ["semua", `Semua (${answers.length})`],
    ["benar", `Benar (${correctCount})`],
    ["salah", `Salah (${wrongCount})`],
    ...(unresolvedCount > 0
      ? [[
          "menunggu",
          gradeHidden
            ? `Belum Dipublikasikan (${unresolvedCount})`
            : isSubmissionGraded
              ? `Dinilai Guru (${manualGradedCount})`
              : `Menunggu Nilai (${pendingCount})`,
        ] as ["menunggu", string]]
      : []),
  ];

  function formatStudentAnswer(answer: StudentSubmissionDetail["answers"][number]): string {
    if (answer.selected_option_text) return answer.selected_option_text;
    if (answer.answer_text !== null && answer.answer_text !== "") {
      if (answer.question_type === "true_false") {
        const lower = answer.answer_text.toLowerCase();
        if (lower === "true" || lower === "1") return "Benar";
        if (lower === "false" || lower === "0") return "Salah";
      }
      return answer.answer_text;
    }
    if (answer.file_path) return answer.file_path.split("/").pop() ?? answer.file_path;
    return "Tidak dijawab";
  }

  return (
    <div className="es-qr">
      <Card className="es-qr-heading">
        <div className="es-qr-heading-copy">
          <h1>
            <span>Hasil &amp; Evaluasi:</span>
            {submissionDetail.assessment_title ?? assessment?.title ?? "Asesmen"}
          </h1>

          <div className="es-qr-heading-meta">
            <p>
              <Solar name="clock-circle" />
              <span>Dikumpulkan: {submittedAtText}</span>
            </p>

            <p>
              <Solar name="user-rounded" />
              <span>
                Guru Pengampu:{" "}
                <strong>{teacherName ?? "—"}</strong>
              </span>
            </p>
          </div>
        </div>

        <ButtonLink
          href={`/siswa/mata-pelajaran/${params.subject}`}
          variant="outline"
          className="es-qr-back"
        >
          <Solar name="arrow-left" />
          Kembali ke Mata Pelajaran
        </ButtonLink>
      </Card>

      <Card className="es-qr-score-card">
        <div className="es-qr-section-top">
          <h2>Ringkasan Nilai &amp; Kelulusan</h2>

          <button
            type="button"
            className="es-qr-print"
            onClick={handlePrintResult}
          >
            <Solar name="download" />
            Unduh Lembar Hasil (PDF)
          </button>
        </div>

        <div className="es-qr-score-panel">
          <div>
            <span className="es-qr-score-label">
              NILAI AKHIR ASESMEN
            </span>

            <p className="es-qr-score-number">
              <strong>{score ?? "—"}</strong>
              <span>/ 100</span>
            </p>
          </div>

          <span
            className={`es-qr-result-status ${
              score === null
                ? "is-neutral"
                : "is-passed"
            }`}
          >
            <Solar name="shield-check" />

            {gradeHidden
              ? "NILAI BELUM DIPUBLIKASIKAN"
              : score === null
                ? "MENUNGGU PENILAIAN"
                : "SUDAH DINILAI"}
          </span>
        </div>

        {gradeHidden && (
          <div style={{ marginTop: "var(--space-md)", padding: "var(--space-md)", borderRadius: "var(--radius-m)", background: "var(--es-soft, var(--color-background))" }}>
            <strong>Nilai belum dipublikasikan guru.</strong>
            <p style={{ margin: "var(--space-xs) 0 0" }}>Skor dan rincian penilaian akan tampil setelah guru mempublikasikan nilai asesmen ini.</p>
          </div>
        )}

        {feedback && (
          <div style={{ marginTop: "14px", padding: "12px 14px", borderRadius: "10px", background: "var(--es-soft, #f8fafc)" }}>
            <strong>Catatan Guru:</strong>
            <p style={{ margin: "4px 0 0" }}>{feedback}</p>
          </div>
        )}
      </Card>

      <div className="es-qr-stats">
        {[
          {
            label: "PERCOBAAN KE",
            value: String(submissionDetail.attempt_no ?? 1),
            suffix: assessment ? `/ ${assessment.maximum_attempt >= 999 ? "Bebas" : assessment.maximum_attempt}` : undefined,
            icon: "check-circle",
            tone: "green",
            hint: "Riwayat pengumpulan dari server",
          },
          {
            label: "JAWABAN BENAR",
            value: gradeHidden ? "—" : `${correctCount}`,
            suffix: `/ ${answers.length}`,
            icon: "clipboard-check",
            tone: "blue",
            hint: gradeHidden
              ? "Menunggu publikasi nilai guru"
              : wrongCount > 0
                ? `${wrongCount} salah${pendingCount > 0 ? `, ${pendingCount} menunggu nilai` : manualGradedCount > 0 ? `, ${manualGradedCount} dinilai guru` : ""}`
                : pendingCount > 0
                  ? `${pendingCount} menunggu penilaian guru`
                  : manualGradedCount > 0
                    ? `${manualGradedCount} soal dinilai guru`
                    : "Seluruh jawaban tercatat",
          },
        ].map((item) => (
          <Card className="es-qr-stat" key={item.label}>
            <div className="es-qr-stat-top">
              <span
                className={`es-qr-stat-icon es-qr-icon-${item.tone}`}
              >
                <Solar name={item.icon} />
              </span>

              <span className="es-qr-stat-label">
                {item.label}
              </span>
            </div>

            <div className="es-qr-stat-value">
              <strong>{item.value}</strong>
              {item.suffix && <span>{item.suffix}</span>}
            </div>

            <p>{item.hint}</p>
          </Card>
        ))}
      </div>

      {answers.length > 0 && (
        <>
          <Card className="es-qr-review-heading">
            <div>
              <h2>Rincian Jawaban &amp; Penilaian</h2>
              <p>Hasil koreksi per butir soal berdasarkan data pengumpulan Anda</p>
            </div>

            <div
              className="es-qr-filters"
              role="group"
              aria-label="Filter rincian jawaban"
            >
              {filterOptions.map(([value, label]) => (
                <button
                  type="button"
                  key={value}
                  className={filter === value ? "is-selected" : ""}
                  aria-pressed={filter === value}
                  onClick={() => {
                    setFilter(value);
                    setPage(1);
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </Card>

          <div className="es-qr-review-list">
            {visibleAnswers.map(({ answer, index }) => {
              const statusTone =
                answer.is_correct === true
                  ? "is-correct"
                  : answer.is_correct === false
                    ? "is-wrong"
                    : isSubmissionGraded && answer.points_awarded !== null && answer.points_awarded > 0
                      ? "is-correct"
                      : "is-neutral";
              const statusText =
                answer.is_correct === true
                  ? "BENAR"
                  : answer.is_correct === false
                    ? "SALAH"
                    : gradeHidden
                      ? "MENUNGGU PUBLIKASI"
                      : isSubmissionGraded
                        ? "DINILAI GURU"
                        : "MENUNGGU PENILAIAN";
              const pointsText =
                answer.points_awarded !== null
                  ? `Poin: ${answer.points_awarded} / ${answer.question_points}`
                  : `Bobot: ${answer.question_points} Poin`;

              return (
                <Card className="es-qr-review-card" key={answer.id}>
                  <div className="es-qr-review-top">
                    <div className="es-qr-review-number">
                      <span>{index + 1}</span>
                      <strong>Butir Soal No. {index + 1}</strong>
                      <small>{questionTypeLabel(answer.question_type)} · {pointsText}</small>
                    </div>
                    <span className={`es-qr-answer-status ${statusTone}`}>
                      {statusText}
                    </span>
                  </div>
                  <p className="es-qr-question">{answer.question_prompt}</p>
                  <div className="es-qr-options">
                    <div className={`es-qr-option ${statusTone}`}>
                      <span className="es-qr-option-copy">
                        <Solar
                          name={
                            answer.is_correct === true
                              ? "check-circle"
                              : answer.is_correct === false
                                ? "close-circle"
                                : "info-circle"
                          }
                        />
                        <span>
                          <strong>Jawaban Anda:</strong> {formatStudentAnswer(answer)}
                        </span>
                      </span>
                      {answer.file_url && (
                        <a
                          href={answer.file_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="es-qr-option-note"
                        >
                          Lihat Berkas
                        </a>
                      )}
                    </div>
                  </div>
                  {!gradeHidden && answer.explanation && (
                    <div className="es-qr-explanation">
                      <strong>Pembahasan</strong>
                      <p>{answer.explanation}</p>
                    </div>
                  )}
                </Card>
              );
            })}
            {visibleAnswers.length === 0 && (
              <Card>
                <p className="es-small">Tidak ada butir soal pada kategori filter ini.</p>
              </Card>
            )}
          </div>

          <Card className="es-qr-pagination">
            <p>
              Menampilkan {visibleAnswers.length} butir soal dari total{" "}
              {filteredAnswers.length} butir soal
            </p>

            <div>
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => setPage(currentPage - 1)}
              >
                Sebelumnya
              </button>

              <span>
                {currentPage} / {totalPages}
              </span>

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                Selanjutnya
              </button>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}

  
