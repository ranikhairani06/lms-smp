"use client";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { Solar } from "./icon";
import {
  Attachment,
  AssessmentInstructions,
  Badge,
  ButtonLink,
  Card,
  Heading,
  Progress,
  Stats,
} from "./ui";
import { StudentEmpty, StudentError, StudentLoading } from "./api-state";
import { ApiError } from "@/lib/api";
import { useStudentResource } from "@/lib/useStudentResource";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { isAllowedUploadExtension, MAX_UPLOAD_FILE_SIZE_BYTES, MAX_UPLOAD_FILE_SIZE_LABEL, uploadAccept, uploadExtensionsLabel } from "@/lib/uploadLimits";
import {
  completeStudentMaterial,
  getCurrentStudentUser,
  getStudentAcademicYears,
  getStudentActivities,
  getStudentAssessment,
  getStudentCourse,
  getStudentCourseBySlug,
  getStudentCourses,
  getStudentDashboard,
  getStudentGradeReport,
  getStudentProfile,
  getStudentSubmissions,
  saveStudentProfiling,
  studentCourseSlug,
  submitStudentAssessment,
  updateStudentClass,
  type StudentCourse,
  type StudentCourseDetail,
  type StudentSubmissionRow,
} from "@/lib/student-api";
const base = "/siswa/mata-pelajaran";

function formatShortDate(value?: string | null) {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeZone: "Asia/Jakarta" }).format(parsed);
}

function formatDateTime(value?: string | null) {
  if (!value) return "Jadwal belum ditentukan";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "Jadwal belum ditentukan";
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(parsed);
}

function assessmentLabel(type?: string | null, isExam?: boolean) {
  if (type === "practice") return "TUGAS";
  if (type === "midterm") return "UTS";
  if (type === "final") return "UAS";
  if (type === "daily_exam" || isExam) return "Kuis";
  return "Asesmen";
}

function assessmentHref(courseSlug: string, assessment: { id: number; assessment_type?: string | null; is_exam?: boolean }) {
  return assessment.assessment_type === "practice" && !assessment.is_exam
    ? `${base}/${courseSlug}/tugas/${assessment.id}`
    : `${base}/${courseSlug}/kuis/${assessment.id}`;
}

function courseProgressPercent(course?: StudentCourseDetail | null): number {
  if (!course) return 0;
  if (typeof course.progress_percent === "number" && Number.isFinite(course.progress_percent)) {
    return Math.round(course.progress_percent);
  }
  const allMaterials = course.sections.flatMap((section) => section.materials);
  if (allMaterials.length === 0) return 0;
  const completedIds = new Set(course.completed_material_ids ?? []);
  const doneCount = allMaterials.filter((material) => material.is_completed || completedIds.has(material.id)).length;
  return Math.round((doneCount / allMaterials.length) * 100);
}

function latestSubmissionMap(submissions: StudentSubmissionRow[]) {
  const map = new Map<number, StudentSubmissionRow>();
  for (const row of submissions) {
    if (row.assessment_id !== null && !map.has(row.assessment_id)) {
      map.set(row.assessment_id, row);
    }
  }
  return map;
}

async function loadDashboardPage() {
  const [dashboard, user, submissions, gradeReport, academicYears] = await Promise.all([
    getStudentDashboard(),
    getCurrentStudentUser(),
    getStudentSubmissions().catch(() => [] as StudentSubmissionRow[]),
    getStudentGradeReport().catch(() => null),
    getStudentAcademicYears().catch(() => null),
  ]);
  const courseDetails = await Promise.all(dashboard.courses.map(async (course) => {
    try {
      return await getStudentCourse(course.id);
    } catch {
      return null;
    }
  }));
  const loadedCourses = courseDetails.filter((course): course is StudentCourseDetail => course !== null);
  return { dashboard, user, loadedCourses, submissions, gradeReport, academicYears };
}

async function loadStudentCourses() {
  const [coursesRes, submissions, gradeReport, academicYears] = await Promise.all([
    getStudentCourses(),
    getStudentSubmissions().catch(() => [] as StudentSubmissionRow[]),
    getStudentGradeReport().catch(() => null),
    getStudentAcademicYears().catch(() => null),
  ]);
  const courseDetails = await Promise.all(coursesRes.data.map(async (course) => {
    try {
      return await getStudentCourse(course.id);
    } catch {
      return null;
    }
  }));
  const detailById = new Map<number, StudentCourseDetail>();
  courseDetails.forEach((detail) => {
    if (detail) detailById.set(detail.id, detail);
  });
  return { ...coursesRes, detailById, submissions, gradeReport, academicYears };
}

async function loadStudentProfilePage() {
  const [profile, dashboard, user, academicYears] = await Promise.all([
    getStudentProfile(),
    getStudentDashboard(),
    getCurrentStudentUser(),
    getStudentAcademicYears().catch(() => null),
  ]);
  return { profile, dashboard, user, academicYears };
}

function SubjectCard({
  subject,
  detail,
  pendingAssessments,
  totalAssessments,
  teacherName,
}: {
  subject: StudentCourse;
  detail?: StudentCourseDetail;
  pendingAssessments: number;
  totalAssessments: number;
  teacherName?: string | null;
}) {
  const slug = studentCourseSlug(subject.name);
  const progress = detail ? courseProgressPercent(detail) : null;

  return (
    <Card className="es-mapel-card">
      <h2>{subject.name}</h2>

      <div className="es-mapel-info">
        <p>
          <Solar name="user-rounded" />
          <span>{teacherName || `Kelas ${subject.target_grade}`}</span>
        </p>

        <p>
          <Solar name="book" />
          <span>{detail ? `${detail.sections.flatMap((s) => s.materials).length} Modul Materi` : `Jenjang Kelas ${subject.target_grade}`}</span>
        </p>
      </div>

      <div className="es-mapel-progress">
        <div className="es-mapel-progress-label">
          <span>Progres Belajar</span>
          <strong>{progress !== null ? `${progress}%` : "—"}</strong>
        </div>

        <div
          className="es-mapel-progress-track"
          role="progressbar"
          aria-label={`Progres belajar ${subject.name}`}
          aria-valuenow={progress ?? 0}
          aria-valuemin={0}
          aria-valuemax={100}
        >
          <div style={{ width: `${progress ?? 0}%` }} />
        </div>
      </div>

      <div className="es-mapel-assessment">
        <Solar name="document-add" />

        <div>
          <span>STATUS ASESMEN</span>
          <p>
            {totalAssessments === 0
              ? "Belum ada tugas atau asesmen"
              : pendingAssessments > 0
                ? `${pendingAssessments} dari ${totalAssessments} tugas/asesmen belum dikumpulkan`
                : `Seluruh ${totalAssessments} tugas/asesmen sudah dikumpulkan`}
          </p>
        </div>
      </div>

      <ButtonLink
        href={`${base}/${slug}`}
        className="es-mapel-button"
      >
        Buka Mata Pelajaran
        <Solar name="arrow-right" />
      </ButtonLink>
    </Card>
  );
}
export function Dashboard() {
  const resource = useStudentResource(loadDashboardPage);
  if (resource.status === "loading") return <StudentLoading title="Memuat dashboard siswa..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Dashboard siswa belum memiliki data." />;
  const { dashboard, user, loadedCourses, submissions, gradeReport, academicYears } = resource.data;
  const className = dashboard.student.class_room?.name ?? "Belum ditetapkan";
  const eligibleCourses = dashboard.expected_grade === null ? [] : dashboard.courses.filter((course) => course.target_grade <= dashboard.expected_grade!);
  const detailById = new Map(loadedCourses.map((course) => [course.id, course]));
  const subMap = latestSubmissionMap(submissions);

  const dashboardAssessments = loadedCourses.flatMap((course) => course.sections.flatMap((section) => section.assessments.map((assessment) => ({
    ...assessment,
    courseName: course.name,
    sectionTitle: section.title,
    courseSlug: studentCourseSlug(course.name),
  }))));
  const dashboardMaterials = loadedCourses.flatMap((course) => {
    const completedIds = new Set(course.completed_material_ids ?? []);
    return course.sections.flatMap((section) => section.materials.map((material) => ({
      ...material,
      isCompleted: Boolean(material.is_completed || completedIds.has(material.id)),
      courseName: course.name,
      courseSlug: studentCourseSlug(course.name),
    })));
  });

  const totalMaterials = dashboardMaterials.length;
  const completedMaterials = dashboardMaterials.filter((m) => m.isCompleted).length;
  const remainingMaterials = Math.max(0, totalMaterials - completedMaterials);
  const overallProgress = totalMaterials > 0 ? Math.round((completedMaterials / totalMaterials) * 100) : 0;

  const submittedAssessmentIds = new Set(submissions.map((s) => s.assessment_id).filter((id): id is number => id !== null));
  const completedTasks = gradeReport?.summary.passed_count ?? submittedAssessmentIds.size;
  const ongoingTasks = dashboardAssessments.filter((a) => !submittedAssessmentIds.has(a.id)).length;
  const overallAverage = gradeReport?.summary.overall_average;

  const sortedLatestMaterials = [...dashboardMaterials].sort((a, b) => (b.created_at || "").localeCompare(a.created_at || "") || b.id - a.id);
  const latestMaterial = sortedLatestMaterials[0];

  const upcomingExam = [...dashboardAssessments]
    .filter((a) => a.is_exam || a.assessment_type === "midterm" || a.assessment_type === "final" || a.assessment_type === "daily_exam")
    .filter((a) => !submittedAssessmentIds.has(a.id))
    .sort((a, b) => (a.end_at || "9999").localeCompare(b.end_at || "9999"))[0];

  const activeAssessments = [...dashboardAssessments]
    .sort((a, b) => {
      const aDone = submittedAssessmentIds.has(a.id) ? 1 : 0;
      const bDone = submittedAssessmentIds.has(b.id) ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      return (a.end_at || "9999").localeCompare(b.end_at || "9999");
    });

  const activeYearLabel = academicYears?.active_year?.name ? `Tahun Ajaran ${academicYears.active_year.name}` : "Progres Belajar Aktif";

  return (
    <div className="es-dashboard">
      <Card className="es-student-heading">
      <div className="es-student-heading-copy">
        <h1>Halo, {user.name}!</h1>

        <div className="es-student-info">
          <div>
            <Solar name="user-id" />
            <p>
              NISN: <strong>{dashboard.student.nisn}</strong>
            </p>
          </div>

          <div>
            <Solar name="square-academic-cap" />
            <p>
              Kelas: <strong>{className}</strong>
            </p>
          </div>
        </div>
      </div>

  <div className="es-student-heading-badges">
    <span className="es-student-status">
      <Solar name="check-circle" />
      {dashboard.student.is_active ? "Siswa Aktif" : "Tidak Aktif"}
    </span>
  </div>
</Card>
     <div className="es-hero es-exam-banner">
        <div className="es-exam-date">
          <span>{dashboard.class_update_required ? "KELAS" : upcomingExam ? assessmentLabel(upcomingExam.assessment_type, upcomingExam.is_exam) : "ASESMEN"}</span>
          <strong>{dashboard.class_update_required ? "Perbarui" : upcomingExam?.end_at ? formatShortDate(upcomingExam.end_at) : "—"}</strong>
          <small>{dashboard.class_update_required ? "Rombel perlu dipilih" : upcomingExam ? upcomingExam.courseName : "Belum ada ujian terjadwal"}</small>
        </div>

        <div className="es-exam-copy">
          <h2>{dashboard.class_update_required ? "Data kelas perlu diperbarui" : upcomingExam ? upcomingExam.title : "Tidak ada ujian mendesak saat ini"}</h2>
          <p>
            {dashboard.class_update_required
              ? "Kelas yang ditetapkan berbeda dari tingkat kelas yang diharapkan. Perbarui rombongan belajar Anda di halaman Profil."
              : upcomingExam
                ? `Batas waktu: ${formatDateTime(upcomingExam.end_at)} · ${upcomingExam.sectionTitle}`
                : "Pantau daftar mata pelajaran untuk melihat materi dan tugas terbaru."}
          </p>
        </div>

        <ButtonLink
          href={dashboard.class_update_required ? "/siswa/profil" : upcomingExam ? assessmentHref(upcomingExam.courseSlug, upcomingExam) : "/siswa/mata-pelajaran"}
          variant="secondary"
          className="es-exam-button"
        >
          {dashboard.class_update_required ? "Perbarui Kelas" : upcomingExam ? "Buka Asesmen" : "Lihat Mata Pelajaran"}
        </ButtonLink>
      </div>
     <Card
        className="es-semester-progress"
        title={`Progres Belajar — ${activeYearLabel}`}
        subtitle="Pantau pencapaian penyelesaian modul dan hasil asesmen Anda"
      >
        <div
          className="es-semester-progress-track"
          role="progressbar"
          aria-label="Progres belajar siswa"
          aria-valuenow={overallProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuetext={`${overallProgress}%`}
        >
          <div
            className="es-semester-progress-fill"
            style={{ width: `${overallProgress}%` }}
          />

          <span
            className="es-semester-progress-value"
            style={{ left: `${Math.min(92, Math.max(4, overallProgress))}%` }}
          >
            {totalMaterials > 0 ? `${overallProgress}%` : "0%"}
          </span>
        </div>

        <div className="es-semester-stats">
          {[
            {
              value: String(completedTasks),
              label: "Tugas Tuntas",
              icon: "medal-ribbons-star",
              tone: "green",
            },
            {
              value: String(ongoingTasks),
              label: "Tugas Berjalan",
              icon: "clipboard-text",
              tone: "amber",
            },
            {
              value: String(completedMaterials),
              label: "Modul Tuntas",
              icon: "book",
              tone: "blue",
            },
            {
              value: String(remainingMaterials),
              label: "Modul Berjalan",
              icon: "refresh",
              tone: "blue",
            },
            {
              value: typeof overallAverage === "number" ? overallAverage.toFixed(1) : "—",
              label: "Rata-rata Nilai",
              icon: "medal-star",
              tone: "amber",
            },
          ].map((item) => (
            <div className="es-semester-stat" key={item.label}>
              <span
                className={`es-semester-stat-icon es-semester-icon-${item.tone}`}
              >
                <Solar name={item.icon} />
              </span>

              <div className="es-semester-stat-copy">
                <strong>{item.value}</strong>
                <span>{item.label}</span>
              </div>
            </div>
          ))}
        </div>
      </Card>
      <div className="es-columns es-dashboard-columns">
        <div className="es-stack">
          <Card
            className="es-current-subjects"
            title="Mata Pelajaran Sedang Dipelajari"
            subtitle="Lanjutkan materi dan tuntaskan asesmen formatif"
            action={
              <Link
                className="es-current-subjects-link"
                href="/siswa/mata-pelajaran"
              >
                Lihat Semua {eligibleCourses.length} Mapel
                <Solar name="alt-arrow-right" />
              </Link>
            }
          >
            <div className="es-current-subjects-list">
              {eligibleCourses.slice(0, 2).map((course) => {
                const slug = studentCourseSlug(course.name);
                const detail = detailById.get(course.id);
                const completedIds = new Set(detail?.completed_material_ids ?? []);
                const courseMats = detail?.sections.flatMap((s) => s.materials) ?? [];
                const nextMaterial = courseMats.find((m) => !(m.is_completed || completedIds.has(m.id))) ?? courseMats[0];
                const icon = /ipa|sains|alam/i.test(course.name) ? "dna" : /matematika/i.test(course.name) ? "calculator" : "book-bookmark";
                return <article className="es-current-subject" key={course.id}>
                <div className="es-current-subject-label">
                  <span className="es-current-subject-icon">
                    <Solar name={icon} />
                  </span>
                  <span className="es-current-subject-badge">
                    {course.name}
                  </span>
                </div>

                <div className="es-current-subject-copy">
                  <h3>{course.name} Kelas {dashboard.expected_grade ?? course.target_grade}</h3>
                </div>

                <div className="es-current-subject-next">
                  <Solar name="arrow-right" />
                  <p>
                    Selanjutnya: <strong>{nextMaterial ? nextMaterial.title : "Belum ada modul materi."}</strong>
                  </p>
                </div>

                <ButtonLink
                  href={nextMaterial ? `${base}/${slug}/materi/${nextMaterial.id}` : `${base}/${slug}`}
                  className="es-current-subject-button"
                >
                  Buka Modul {course.name}
                  <Solar name="arrow-right" />
                </ButtonLink>
              </article>;
              })}
            </div>
          </Card>
          <Card
            title="Materi Baru Ditambahkan"
            subtitle="Bahan ajar dan modul terbaru dari guru mata pelajaran"
            className="es-new-material"
          >
            <div className="es-new-material-row">
              <span className="es-pdf-icon">
                <Solar name="file-text" />
              </span>

              <div className="es-new-material-copy">
                <h3>{latestMaterial?.title ?? "Belum ada materi terbaru"}</h3>
                <p>{latestMaterial ? `${latestMaterial.type.toUpperCase()} · ${latestMaterial.courseName}` : "Buka mata pelajaran untuk melihat materi."}</p>
              </div>

              <ButtonLink
                href={latestMaterial ? `${base}/${latestMaterial.courseSlug}/materi/${latestMaterial.id}` : "/siswa/mata-pelajaran"}
                variant="outline"
                className="es-open-module"
              >
                Buka Modul
              </ButtonLink>
            </div>
          </Card>
        </div>
        <div className="es-stack">
          <Card
            title="Asesmen & Tugas Aktif"
            className="es-active-assessments"
            action={
              <span className="es-assessments-count">
                {dashboardAssessments.length} ASESMEN TERSEDIA
              </span>
            }
          >
            <div className="es-assessments-list">
              {activeAssessments.slice(0, 2).map((item) => {
                const isTask = item.assessment_type === "practice" && !item.is_exam;
                const submitted = subMap.get(item.id);
                return (
                  <article className="es-assessment-item" key={item.id}>
                    <div className="es-assessment-type-row">
                      <span className={`es-assessment-type ${isTask ? "es-assessment-type-task" : "es-assessment-type-quiz"}`}>
                        {assessmentLabel(item.assessment_type, item.is_exam)}
                      </span>
                      {submitted && <Badge tone="success">Sudah Dikumpulkan</Badge>}
                    </div>

                    <div className="es-assessment-copy">
                      <h3>{item.title}</h3>
                      <p>{`${item.courseName} · ${item.sectionTitle}`}</p>
                    </div>

                    <div className="es-assessment-footer">
                      <span className={`es-assessment-deadline ${!submitted ? "es-assessment-urgent" : ""}`}>
                        <Solar name={isTask ? "upload" : "clock-circle"} />
                        <span>{formatDateTime(item.end_at)}</span>
                      </span>

                      <ButtonLink
                        href={assessmentHref(item.courseSlug, item)}
                        className="es-assessment-action"
                      >
                        {isTask ? "Buka Tugas" : "Buka Asesmen"}
                      </ButtonLink>
                    </div>
                  </article>
                );
              })}
              {activeAssessments.length === 0 && (
                <p className="es-small">Belum ada tugas atau asesmen aktif pada mata pelajaran Anda.</p>
              )}
            </div>
          </Card>
        </div>
      </div>
     </div>
  );
}

export function Subjects() {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState("highest");
  const resource = useStudentResource(loadStudentCourses, (data) => data.data.length === 0);
  if (resource.status === "loading") return <StudentLoading title="Memuat mata pelajaran..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Daftar mata pelajaran belum tersedia." />;

  const { detailById, submissions, gradeReport, academicYears } = resource.data;
  const subjects = resource.data.expected_grade === null ? [] : resource.data.data.filter((course) => course.target_grade <= resource.data.expected_grade!);
  if (subjects.length === 0) return <StudentEmpty title="Mata pelajaran yang dapat diakses belum tersedia." description="Tingkat kelas belum diketahui atau API belum mengembalikan mata pelajaran yang sesuai." />;

  const submittedIds = new Set(submissions.map((s) => s.assessment_id).filter((id): id is number => id !== null));
  const teacherByCourseId = new Map<number, string>();
  submissions.forEach((s) => {
    if (s.course_id !== null && s.teacher_name && !teacherByCourseId.has(s.course_id)) {
      teacherByCourseId.set(s.course_id, s.teacher_name);
    }
  });

  const enriched = subjects.map((course) => {
    const detail = detailById.get(course.id);
    const progress = detail ? courseProgressPercent(detail) : 0;
    const courseAssessments = detail?.sections.flatMap((s) => s.assessments) ?? [];
    const pendingAssessments = courseAssessments.filter((a) => !submittedIds.has(a.id)).length;
    return {
      course,
      detail,
      progress,
      pendingAssessments,
      totalAssessments: courseAssessments.length,
      teacherName: teacherByCourseId.get(course.id) ?? null,
    };
  });

  const avgProgress = enriched.length > 0
    ? Math.round(enriched.reduce((sum, item) => sum + item.progress, 0) / enriched.length)
    : null;
  const totalPendingAssessments = enriched.reduce((sum, item) => sum + item.pendingAssessments, 0);
  const overallAverage = gradeReport?.summary.overall_average;

  const filtered = enriched
    .filter((item) => item.course.name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      if (sort === "highest") return b.progress - a.progress || a.course.name.localeCompare(b.course.name);
      if (sort === "lowest") return a.progress - b.progress || a.course.name.localeCompare(b.course.name);
      return a.course.name.localeCompare(b.course.name);
    });

  return (
    <>
      <Card className="es-subjects-heading">
        <div>
          <h1>Mata Pelajaran Tersedia</h1>

          <div className="es-subjects-heading-info">
            <div>
              <Solar name="document-text" />
              <span>{academicYears?.active_year?.name ? `Tahun Ajaran ${academicYears.active_year.name}` : "Tahun Ajaran Aktif"}</span>
            </div>
          </div>
        </div>
      </Card>
      <div className="es-subjects-summary">
        {[
          {
            label: "TOTAL MAPEL TERDAFTAR",
            value: `${subjects.length} Mapel`,
            icon: "book",
          },
          {
            label: "RATA-RATA PROGRES BELAJAR",
            value: avgProgress !== null ? `${avgProgress}%` : "—",
            icon: "book-bookmark",
            hint: "Berdasarkan penyelesaian modul materi",
          },
          {
            label: "TUGAS & ASESMEN MENUNGGU",
            value: `${totalPendingAssessments} Item`,
            icon: "clipboard-text",
            hint: totalPendingAssessments > 0 ? "Belum dikumpulkan" : "Semua tugas sudah dikumpulkan",
            tone: "orange",
          },
          {
            label: "RATA-RATA NILAI FORMATIF",
            value: typeof overallAverage === "number" ? overallAverage.toFixed(1) : "—",
            suffix: "/ 100",
            icon: "medal-star",
            hint: gradeReport?.summary.graded_count ? `Dari ${gradeReport.summary.graded_count} nilai tercatat` : "Belum ada nilai tercatat",
            tone: "green",
          },
        ].map((item) => (
          <Card className="es-subject-stat-card" key={item.label}>
            <div className="es-subject-stat-top">
              <span className="es-subject-stat-icon">
                <Solar name={item.icon} />
              </span>

              <span className="es-subject-stat-label">
                {item.label}
              </span>
            </div>

            <div className="es-subject-stat-number">
              <strong>{item.value}</strong>
              {item.suffix && <span>{item.suffix}</span>}
            </div>

            {item.hint && (
              <p
                className={`es-subject-stat-hint ${
                  item.tone ? `es-subject-hint-${item.tone}` : ""
                }`}
              >
                {item.hint}
              </p>
            )}
          </Card>
        ))}
      </div>
      <div className="es-toolbar es-subjects-toolbar">
      <label className="es-search es-subjects-search">
        <Solar name="magnifier" />
        <input
          aria-label="Cari mata pelajaran"
          placeholder="Cari Mata Pelajaran..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>

      <div className="es-subjects-toolbar-actions">
        <div className="es-subjects-sort">
          <select
            aria-label="Urutkan mata pelajaran"
            value={sort}
            onChange={(e) => setSort(e.target.value)}
          >
            <option value="highest">Progres Tertinggi</option>
            <option value="lowest">Progres Terendah</option>
            <option value="name">Nama A–Z</option>
          </select>

          <Solar name="alt-arrow-down" />
        </div>
      </div>
  </div>
      <div className="es-course-grid">
        {filtered.map((item) => (
          <SubjectCard
            subject={item.course}
            detail={item.detail}
            pendingAssessments={item.pendingAssessments}
            totalAssessments={item.totalAssessments}
            teacherName={item.teacherName}
            key={item.course.id}
          />
        ))}
      </div>
      {!filtered.length && (
        <Card>
          <p>Tidak ada mata pelajaran yang sesuai pencarian.</p>
        </Card>
      )}
    </>
  );
}
export function SubjectDetail() {
  const params = useParams();
  const slug = typeof params.subject === "string" ? params.subject : String(params.subject?.[0] ?? "");
  const loadCourse = useCallback(async () => {
    const [course, submissions, gradeReport, materialActivities] = await Promise.all([
      getStudentCourseBySlug(slug),
      getStudentSubmissions().catch(() => [] as StudentSubmissionRow[]),
      getStudentGradeReport().catch(() => null),
      getStudentActivities("material").catch(() => []),
    ]);
    return { course, submissions, gradeReport, materialActivities };
  }, [slug]);
  const resource = useStudentResource(loadCourse, (data) => data.course.sections.length === 0);
  const query = useSearchParams();
  const [tab, setTab] = useState(query.get("tab") || "ringkasan");
  const [search, setSearch] = useState("");
  const [materialSectionFilter, setMaterialSectionFilter] = useState("all");
  const [materialView, setMaterialView] = useState("grid");
  const [assessmentTypeFilter, setAssessmentTypeFilter] = useState("all");
  const [assessmentView, setAssessmentView] = useState("grid");
  const [nowMs] = useState(() => Date.now());
  if (resource.status === "loading") return <StudentLoading title="Memuat detail mata pelajaran..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Mata pelajaran belum memiliki data." />;
  const { course, submissions, gradeReport, materialActivities } = resource.data;
  const subject = { id: studentCourseSlug(course.name), name: course.name };
  const b = `${base}/${subject.id}`;

  const completedIds = new Set(course.completed_material_ids ?? []);
  const completedAtByMaterialId = new Map<number, string>();
  materialActivities.forEach((act) => {
    if (act.material_id && act.occurred_at && !completedAtByMaterialId.has(act.material_id)) {
      completedAtByMaterialId.set(act.material_id, act.occurred_at);
    }
  });

  const materialItems = course.sections.flatMap((section) => section.materials.map((material) => {
    const isDone = Boolean(material.is_completed || completedIds.has(material.id));
    const completedAt = completedAtByMaterialId.get(material.id);
    return {
      ...material,
      category: section.title,
      release: material.created_at ? formatShortDate(material.created_at) : "—",
      status: isDone ? "done" : "active",
      completed: completedAt ? formatShortDate(completedAt) : isDone ? "Sudah selesai" : undefined,
      lastRead: undefined as string | undefined,
      attachment: material.file_path ? material.file_path.split("/").pop() : undefined,
    };
  }));
  const assessments = course.sections.flatMap((section) => section.assessments.map((assessment) => ({ ...assessment, sectionTitle: section.title })));
  const subMap = latestSubmissionMap(submissions);
  const courseSubmissions = submissions.filter((s) => s.course_id === course.id);
  const teacherName = courseSubmissions.find((s) => s.teacher_name)?.teacher_name ?? null;

  const progress = courseProgressPercent(course);
  const completedMaterialsCount = materialItems.filter((m) => m.status === "done").length;
  const remainingMaterialsCount = Math.max(0, materialItems.length - completedMaterialsCount);
  const currentMaterial = materialItems.find((m) => m.status !== "done") ?? materialItems[0];

  const sortedAssessments = [...assessments].sort((a, bItem) => {
    const aSub = subMap.has(a.id) ? 1 : 0;
    const bSub = subMap.has(bItem.id) ? 1 : 0;
    if (aSub !== bSub) return aSub - bSub;
    return (a.end_at || "9999").localeCompare(bItem.end_at || "9999");
  });
  const upcomingAssessment = sortedAssessments[0];
  const pendingAssessmentsCount = assessments.filter((a) => !subMap.has(a.id)).length;

  const subjectGradeEntry = gradeReport?.by_academic_year
    .flatMap((y) => y.subjects)
    .find((s) => s.course_id === course.id || (s.course_name && s.course_name.toLowerCase() === course.name.toLowerCase()));

  const onTimeStats = (() => {
    let checked = 0;
    let onTime = 0;
    assessments.forEach((a) => {
      const sub = subMap.get(a.id);
      if (sub?.submitted_at && a.end_at) {
        checked += 1;
        if (new Date(sub.submitted_at).getTime() <= new Date(a.end_at).getTime()) onTime += 1;
      }
    });
    return checked > 0 ? { percent: Math.round((onTime / checked) * 100), onTime, checked } : null;
  })();

  const upcomingDeadlines = assessments
    .filter((a) => Boolean(a.end_at))
    .sort((a, bItem) => (a.end_at || "").localeCompare(bItem.end_at || ""))
    .slice(0, 4);

  const filteredMaterials = materialItems.filter((item) =>
    item.title.toLowerCase().includes(search.toLowerCase()) &&
    (materialSectionFilter === "all" || item.category === materialSectionFilter),
  );

  const filteredAssessments = assessments.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(search.toLowerCase());
    if (!matchesSearch) return false;
    if (assessmentTypeFilter === "all") return true;
    if (assessmentTypeFilter === "task") return item.assessment_type === "practice" && !item.is_exam;
    if (assessmentTypeFilter === "quiz") return item.assessment_type !== "practice" || item.is_exam;
    return true;
  });

  return (
    <>
      <Card className="es-subject-detail-heading">
        <div className="es-subject-detail-heading-copy">
          <h1>{subject.name} Kelas {course.target_grade}</h1>
          <p>{course.description || `Mata pelajaran ${subject.name} jenjang kelas ${course.target_grade}.`}</p>
        </div>

        <ButtonLink
          variant="outline"
          href={base}
          className="es-subject-detail-back"
        >
          <Solar name="arrow-left" />
          Kembali ke Mata Pelajaran
        </ButtonLink>
      </Card>
     {tab === "ringkasan" ? (
  <div className="es-detail-summary">
    {[
      {
        label: "GURU PENGAMPU",
        icon: "user-rounded",
        secondLine: undefined,
        value: teacherName ?? "—",
        hint: teacherName ? "Guru mata pelajaran" : "Informasi pengampu belum tersedia",
      },
      {
        label: "KELAS",
        icon: "home-2",
        secondLine: undefined,
        value: `Kelas ${course.target_grade}`,
        hint: `${materialItems.length} modul · ${assessments.length} asesmen`,
      },
      {
        label: "PROGRES BELAJAR",
        icon: "book-2",
        secondLine: undefined,
        value: `${progress}%`,
        hint: `${completedMaterialsCount} dari ${materialItems.length} modul selesai`,
      },
      {
        label: "RATA-RATA NILAI",
        icon: "clipboard-check",
        value: typeof subjectGradeEntry?.average_score === "number" ? subjectGradeEntry.average_score.toFixed(1) : "—",
        suffix: typeof subjectGradeEntry?.average_score === "number" ? "/ 100" : undefined,
        hint: subjectGradeEntry?.items?.length ? `Dari ${subjectGradeEntry.items.length} pengumpulan` : "Belum ada nilai tercatat",
      },
    ].map((item) => (
      <Card className="es-detail-stat" key={item.label}>
        <div className="es-detail-stat-top">
          <span className="es-detail-stat-icon">
            <Solar name={item.icon} />
          </span>

          <span className="es-detail-stat-label">
            {item.label}
          </span>
        </div>

        <div className="es-detail-stat-value">
          <strong>
            {item.value}
            {item.secondLine && (
              <>
                <br />
                {item.secondLine}
              </>
            )}
          </strong>

          {item.suffix && <span>{item.suffix}</span>}
        </div>

        <p className="es-detail-stat-hint">{item.hint}</p>
      </Card>
    ))}
  </div>
) : (
  tab === "materi" ? (
  <div className="es-material-summary">
    {[
      {
        label: "PROGRES MATERI",
        value: `${progress}%`,
        icon: "book-2",
        secondLine: undefined,
        hint: `${completedMaterialsCount} dari ${materialItems.length} modul tuntas`,
      },
      {
        label: "DISELESAIKAN",
        value: `${completedMaterialsCount} Modul`,
        icon: "check-circle",
        secondLine: undefined,
        hint: "Materi yang sudah ditandai selesai",
      },
      {
        label: "BELUM SELESAI",
        value: `${remainingMaterialsCount} Modul`,
        icon: "document",
        secondLine: undefined,
        hint: "Materi yang masih dapat dipelajari",
      },
      {
        label: "TOTAL MODUL",
        value: `${materialItems.length} Modul`,
        icon: "book-bookmark",
        secondLine: undefined,
        hint: `Tersebar pada ${course.sections.length} bab/bagian`,
      },
    ].map((item) => (
      <Card className="es-material-stat" key={item.label}>
        <div className="es-material-stat-top">
          <span className="es-material-stat-icon">
            <Solar name={item.icon} />
          </span>

          <span className="es-material-stat-label">
            {item.label}
          </span>
        </div>

        <strong className="es-material-stat-value">
          {item.value}
          {item.secondLine && (
            <>
              <br />
              {item.secondLine}
            </>
          )}
        </strong>

        <p className="es-material-stat-hint">{item.hint}</p>
      </Card>
    ))}
  </div>
) : (
  <div className="es-assessment-summary">
  {[
    {
      label: "TUGAS & ASESMEN MENUNGGU",
      value: `${pendingAssessmentsCount} Item`,
      icon: "clipboard-text",
      suffix: undefined,
      hint: `Dari total ${assessments.length} tugas & asesmen`,
      tone: "orange",
    },
    {
      label: "RATA-RATA NILAI FORMATIF",
      value: typeof subjectGradeEntry?.average_score === "number" ? subjectGradeEntry.average_score.toFixed(1) : "—",
      icon: "medal-star",
      suffix: typeof subjectGradeEntry?.average_score === "number" ? "/ 100" : undefined,
      hint: subjectGradeEntry?.items?.length ? `Dari ${subjectGradeEntry.items.length} pengumpulan` : "Belum ada nilai tercatat",
      tone: "green",
    },
    {
      label: "DISIPLIN WAKTU",
      value: onTimeStats ? `${onTimeStats.percent}%` : "—",
      icon: "clock-circle",
      hint: onTimeStats ? `${onTimeStats.onTime} dari ${onTimeStats.checked} tepat waktu` : "Belum ada pengumpulan bertenggat",
      tone: "neutral",
    },
  ].map((item) => (
    <Card className="es-assessment-stat" key={item.label}>
      <div className="es-assessment-stat-top">
        <span className="es-assessment-stat-icon">
          <Solar name={item.icon} />
        </span>

        <span className="es-assessment-stat-label">
          {item.label}
        </span>
      </div>

      <div className="es-assessment-stat-value">
        <strong>{item.value}</strong>
        {item.suffix && <span>{item.suffix}</span>}
      </div>

      <p
        className={`es-assessment-stat-hint es-assessment-stat-hint-${item.tone}`}
      >
        {item.hint}
      </p>
    </Card>
  ))}
</div>
)
)}
      <div
        className="es-tabs"
        role="tablist"
        aria-label="Bagian mata pelajaran"
      >
        {[
          ["ringkasan", "Ringkasan Mapel"],
          ["materi", "Daftar Materi"],
          ["asesmen", "Daftar Tugas & Asesmen"],
        ].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => {
              setTab(id);
              setSearch("");
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === "ringkasan" ? (
        <div className="es-columns">
          <div className="es-stack">
           <Card className="es-detail-learning-progress">
            <div className="es-detail-learning-copy">
              <h2>Progres Belajar {subject.name}</h2>
            <p>{completedMaterialsCount} dari {materialItems.length} modul materi telah diselesaikan.</p>
            </div>

            <div className="es-detail-learning-meter">
              <div
                className="es-detail-learning-track"
                role="progressbar"
                aria-label={`Progres belajar ${subject.name}`}
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuetext={`${progress}%`}
              >
                <div style={{ width: `${progress}%` }} />
              </div>

              <strong>{progress}%</strong>
            </div>
          </Card>
            <Card
              className="es-current-module"
              title="Materi yang Sedang Dipelajari"
              subtitle="Lanjutkan modul pembelajaran Anda"
            >
              <div className="es-current-module-copy">
                <span className="es-current-module-badge">{currentMaterial ? currentMaterial.category : "MATERI"}</span>

                <h3>
                  {currentMaterial?.title ?? "Belum ada materi tersedia."}
                </h3>

                <p>
                  {currentMaterial?.body ?? "Buka modul untuk melihat isi pembelajaran."}
                </p>
              </div>

              {currentMaterial?.file_path && (
                <div className="es-module-attachments">
                  <h4>BERKAS LAMPIRAN &amp; BAHAN AJAR</h4>

                  <div className="es-module-files">
                    <div className="es-module-file">
                      <span className="es-module-file-icon es-module-file-pdf">
                        <Solar name="file-text" />
                      </span>

                      <div className="es-module-file-copy">
                        <strong>{currentMaterial.file_path.split("/").pop() ?? currentMaterial.title}</strong>
                        <span>{currentMaterial.type.toUpperCase()}</span>
                      </div>

                      <a
                        href={currentMaterial.file_url ?? currentMaterial.file_path}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        aria-label={`Unduh ${currentMaterial.title}`}
                      >
                        <Solar name="download" />
                      </a>
                    </div>
                  </div>
                </div>
              )}

              <ButtonLink
                href={currentMaterial ? `${b}/materi/${currentMaterial.id}` : `${b}?tab=materi`}
                className="es-current-module-button"
              >
                {currentMaterial ? "Lanjutkan Belajar" : "Lihat Daftar Materi"}
                <Solar name="arrow-right" />
              </ButtonLink>
            </Card>
            <Card
            className="es-subject-syllabus"
            title="Silabus Pembelajaran"
            subtitle="Daftar bab dan progres penyelesaian modul"
          >
            <div className="es-syllabus-list">
              {course.sections.map((section) => {
                const sectionMats = section.materials;
                const doneInSection = sectionMats.filter((m) => m.is_completed || completedIds.has(m.id)).length;
                const sectionStatus = sectionMats.length > 0 && doneInSection === sectionMats.length ? "done" : "active";
                const item = {
                  title: section.title,
                  description: `${doneInSection} dari ${sectionMats.length} modul selesai · ${section.assessments.length} asesmen`,
                  status: sectionStatus,
                };
                const materialId = section.materials[0]?.id;
                const content = (
                  <>
                    <div className="es-syllabus-copy">
                      <h3>{item.title}</h3>
                      <p>{item.description}</p>
                    </div>

                    {item.status === "done" ? (
                      <span className="es-syllabus-status es-syllabus-status-done">
                        TUNTAS
                      </span>
                    ) : (
                      <span className="es-syllabus-status es-syllabus-status-active">
                        BERJALAN
                      </span>
                    )}
                  </>
                );

                return (
                  <div
                    className={`es-syllabus-item es-syllabus-item-${item.status}`}
                    key={section.id}
                  >
                    <span className="es-syllabus-marker">
                      {item.status === "done" ? (
                        <Solar name="check-circle" />
                      ) : (
                        <span className="es-syllabus-active-dot" />
                      )}
                    </span>

                    <Link
                      href={materialId ? `${b}/materi/${materialId}` : `${b}?tab=materi`}
                      className="es-syllabus-chapter"
                    >
                      {content}
                    </Link>
                  </div>
                );
              })}
            </div>
          </Card>
          </div>
          <div className="es-stack">
            <Card
              className="es-upcoming-assessment"
              title="Tugas & Asesmen Mendatang"
            >
              <div className="es-upcoming-task">
                <span className="es-upcoming-task-badge">
                  <Solar name="info-circle" />
                  {upcomingAssessment?.end_at ? `Tenggat ${formatShortDate(upcomingAssessment.end_at)}` : "Belum ada jadwal tenggat"}
                </span>

                <div className="es-upcoming-task-copy">
                  <h3>
                    {upcomingAssessment?.title ?? "Belum ada asesmen yang tersedia."}
                  </h3>

                  {upcomingAssessment?.description ? <AssessmentInstructions content={upcomingAssessment.description} /> : <p>Tidak ada instruksi tambahan.</p>}
                </div>

                <div className="es-upcoming-task-deadline">
                  <Solar name="clock-circle" />
                  <span>{formatDateTime(upcomingAssessment?.end_at)}</span>
                </div>

                <ButtonLink
                  href={upcomingAssessment ? assessmentHref(subject.id, upcomingAssessment) : `${b}?tab=asesmen`}
                  className="es-upcoming-task-button"
                >
                  {upcomingAssessment?.assessment_type === "practice" && !upcomingAssessment?.is_exam ? "Buka Halaman Tugas" : "Buka Halaman Asesmen"}
                  <Solar name="arrow-right" />
                </ButtonLink>
              </div>
            </Card>
            <Card
            className="es-learning-statistics"
            title={`Statistik Belajar ${subject.name}`}
          >
            <div className="es-learning-score">
              <div className="es-learning-score-top">
                <span>RATA-RATA NILAI FORMATIF</span>
                <span className="es-learning-score-badge">
                  {typeof subjectGradeEntry?.average_score === "number" ? "Nilai Tercatat" : "Belum Ada Nilai"}
                </span>
              </div>

              <div className="es-learning-score-value">
                <strong>{typeof subjectGradeEntry?.average_score === "number" ? subjectGradeEntry.average_score.toFixed(1) : "—"}</strong>
                <span>/ 100</span>
              </div>
            </div>

            <div className="es-learning-score-details">
              {[
                { label: "Rata-rata Kuis & Ujian", value: typeof subjectGradeEntry?.exams_average === "number" ? subjectGradeEntry.exams_average.toFixed(1) : "—" },
                { label: "Rata-rata Tugas", value: typeof subjectGradeEntry?.tasks_average === "number" ? subjectGradeEntry.tasks_average.toFixed(1) : "—" },
                { label: "Total Pengumpulan", value: String(subjectGradeEntry?.items?.length ?? courseSubmissions.length) },
              ].map((item) => (
                <div className="es-learning-score-row" key={item.label}>
                  <span>{item.label}</span>
                  <strong>{item.value}</strong>
                </div>
              ))}
            </div>
          </Card>
          </div>
        </div>
      ) : (
        <>
          {tab === "materi" ? (
            <div className="es-material-toolbar">
              <label className="es-material-search">
                <Solar name="magnifier" />
                <input
                  aria-label="Cari nama modul"
                  placeholder="Cari nama modul..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>

              <div className="es-material-toolbar-actions">
                <div className="es-material-category">
                  <select aria-label="Filter bab modul" value={materialSectionFilter} onChange={(e) => setMaterialSectionFilter(e.target.value)}>
                    <option value="all">Semua Bab</option>
                    {course.sections.map((sec) => (
                      <option key={sec.id} value={sec.title}>{sec.title}</option>
                    ))}
                  </select>
                  <Solar name="alt-arrow-down" />
                </div>

                <div className="es-material-view">
                  <button
                    type="button"
                    className={materialView === "grid" ? "is-selected" : ""}
                    aria-label="Tampilan kartu"
                    aria-pressed={materialView === "grid"}
                    onClick={() => setMaterialView("grid")}
                  >
                    <Solar name="widget-2" />
                  </button>

                  <button
                    type="button"
                    className={materialView === "list" ? "is-selected" : ""}
                    aria-label="Tampilan daftar"
                    aria-pressed={materialView === "list"}
                    onClick={() => setMaterialView("list")}
                  >
                    <Solar name="list" />
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="es-material-toolbar">
            <label className="es-material-search">
              <Solar name="magnifier" />

              <input
                aria-label="Cari nama tugas dan asesmen"
                placeholder="Cari nama tugas & asesmen..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </label>

            <div className="es-material-toolbar-actions">
              <div className="es-material-category">
                <select aria-label="Kategori tugas dan asesmen" value={assessmentTypeFilter} onChange={(e) => setAssessmentTypeFilter(e.target.value)}>
                  <option value="all">Semua Kategori</option>
                  <option value="task">Tugas</option>
                  <option value="quiz">Kuis &amp; Ujian</option>
                </select>

                <Solar name="alt-arrow-down" />
              </div>

              <div className="es-material-view">
                <button
                  type="button"
                  className={assessmentView === "grid" ? "is-selected" : ""}
                  aria-label="Tampilan kartu"
                  aria-pressed={assessmentView === "grid"}
                  onClick={() => setAssessmentView("grid")}
                >
                  <Solar name="widget-2" />
                </button>

                <button
                  type="button"
                  className={assessmentView === "list" ? "is-selected" : ""}
                  aria-label="Tampilan daftar"
                  aria-pressed={assessmentView === "list"}
                  onClick={() => setAssessmentView("list")}
                >
                  <Solar name="list" />
                </button>
              </div>
            </div>
          </div>
          )}

          {tab === "materi" ? (
            <div className="es-material-list">
            {filteredMaterials
              .map((item) => (
                <Card
                  key={item.id}
                  className={`es-material-item es-material-item-${item.status}`}
                >
                  <span className="es-material-item-icon">
                    <Solar
                      name={
                        item.status === "done"
                          ? "check-read"
                          : "play"
                      }
                    />
                  </span>

                  <div className="es-material-item-copy">
                    <p className="es-material-item-category">
                      {item.category}
                    </p>

                    <h3>{item.title}</h3>

                    <div className="es-material-item-meta">
                      <span>
                        <Solar name="calendar" />
                        Rilis: {item.release}
                      </span>

                      {item.completed && (
                        <span className="es-material-item-completed">
                          <Solar name="check-circle" />
                          Diselesaikan: {item.completed}
                        </span>
                      )}

                      {item.attachment && (
                        <span>
                          <Solar name="file-text" />
                          {item.attachment}
                        </span>
                      )}
                    </div>
                  </div>

                  <ButtonLink
                    href={`${b}/materi/${item.id}`}
                    variant={item.status === "active" ? "primary" : "outline"}
                    className="es-material-item-button"
                  >
                    {item.status === "active" ? (
                      <>
                        Lihat Detail Modul
                        <Solar name="arrow-right" />
                      </>
                    ) : (
                      <>
                        <Solar name="eye" />
                        Buka Ulang Materi
                      </>
                    )}
                  </ButtonLink>
                </Card>
              ))}

            {filteredMaterials.length === 0 && (
              <Card>
                <p>Tidak ada modul yang sesuai pencarian.</p>
              </Card>
            )}
          </div>
          ) : (
            <div className="es-assessment-content">
            <div className="es-assessment-top-grid">
              <Card className="es-priority-task">
                {(() => {
                  const upcomingSub = upcomingAssessment ? subMap.get(upcomingAssessment.id) : undefined;
                  return (
                    <>
                      <div className="es-priority-task-header">
                        <span className="es-task-pill es-task-pill-red">
                          <Solar name="info-circle" />
                          {upcomingAssessment ? assessmentLabel(upcomingAssessment.assessment_type, upcomingAssessment.is_exam) : "Asesmen"}
                        </span>

                        <span className="es-task-pill es-task-pill-yellow">
                          {upcomingAssessment?.end_at ? `Tenggat: ${formatDateTime(upcomingAssessment.end_at)}` : "Belum ada tenggat"}
                        </span>
                      </div>

                      <div className="es-priority-task-body">
                        <div>
                          <span className="es-task-topic">{upcomingAssessment?.sectionTitle ?? course.name}</span>

                          <h2>{upcomingAssessment?.title ?? "Belum ada tugas atau asesmen"}</h2>

                          {upcomingAssessment?.description ? <AssessmentInstructions className="es-priority-task-description" content={upcomingAssessment.description} /> : <p className="es-priority-task-description">Tidak ada instruksi tambahan.</p>}
                        </div>

                        <div className="es-priority-task-footer">
                          <div className="es-task-info-grid">
                            <div className="es-task-info-box">
                              <span className="es-task-info-icon">
                                <Solar name="clock-circle" />
                              </span>

                              <div>
                                <span>Durasi &amp; Percobaan</span>
                                <p>
                                  <strong>
                                    {upcomingAssessment
                                      ? `${upcomingAssessment.duration_minutes ? `${upcomingAssessment.duration_minutes} Menit` : "Fleksibel"} · Maks. ${upcomingAssessment.maximum_attempt}x`
                                      : "—"}
                                  </strong>
                                </p>
                              </div>
                            </div>

                            <div className="es-task-info-box es-task-info-status">
                              <span className="es-task-info-icon">
                                <Solar name="info-circle" />
                              </span>

                              <div>
                                <span>Status Pengumpulan</span>
                                <p>
                                  {upcomingSub
                                    ? typeof upcomingSub.score === "number"
                                      ? `Sudah Dinilai (${upcomingSub.score})`
                                      : "Sudah Dikumpulkan"
                                    : "Belum Dikumpulkan"}
                                </p>
                              </div>
                            </div>
                          </div>

                          <ButtonLink
                            href={upcomingAssessment ? assessmentHref(subject.id, upcomingAssessment) : `${b}?tab=asesmen`}
                            className="es-task-primary-button"
                          >
                            {upcomingAssessment?.assessment_type === "practice" && !upcomingAssessment?.is_exam ? "Buka Tugas" : "Buka Asesmen"}
                            <Solar name="arrow-right" />
                          </ButtonLink>
                        </div>
                      </div>
                    </>
                  );
                })()}
              </Card>

              <Card className="es-week-deadlines">
                <div className="es-week-deadlines-heading">
                  <h2>Jadwal Tenggat Mapel Ini</h2>
                  <p>Daftar batas pengumpulan tugas &amp; asesmen terdekat</p>
                </div>

                <div className="es-week-events">
                  {upcomingDeadlines.length > 0 ? upcomingDeadlines.map((item) => {
                    const submitted = subMap.has(item.id);
                    const isUrgent = !submitted && item.end_at && (new Date(item.end_at).getTime() - nowMs < 48 * 60 * 60 * 1000);
                    return (
                      <Link
                        href={assessmentHref(subject.id, item)}
                        className={`es-week-event ${isUrgent ? "is-urgent" : ""}`}
                        key={item.id}
                      >
                        <div className="es-week-event-top">
                          <span>{formatDateTime(item.end_at)}</span>
                          <span className="es-week-event-subject">
                            {submitted ? "Dikumpulkan" : assessmentLabel(item.assessment_type, item.is_exam)}
                          </span>
                        </div>

                        <h3>{item.title}</h3>
                      </Link>
                    );
                  }) : (
                    <p className="es-small">Belum ada jadwal tenggat untuk mata pelajaran ini.</p>
                  )}
                </div>
              </Card>
            </div>

            <div className="es-assessment-row-list">
              {filteredAssessments.map((assessment) => {
                const sub = subMap.get(assessment.id);
                const isTask = assessment.assessment_type === "practice" && !assessment.is_exam;
                const status = sub ? "done" : "pending";
                const badge = sub
                  ? typeof sub.score === "number"
                    ? `Dinilai · Skor ${sub.score}`
                    : "Sudah Dikumpulkan"
                  : "Belum Dikumpulkan";
                return {
                  id: assessment.id,
                  status,
                  badge,
                  metaLabel: sub?.submitted_at ? "Dikumpulkan:" : "Tenggat:",
                  metaValue: sub?.submitted_at ? formatDateTime(sub.submitted_at) : formatDateTime(assessment.end_at),
                  title: assessment.title,
                  topic: `${assessmentLabel(assessment.assessment_type, assessment.is_exam)} · ${assessment.sectionTitle}`,
                  button: sub && !isTask ? "Lihat Hasil" : isTask ? "Buka Tugas" : "Buka Asesmen",
                  href: sub && !isTask ? `${b}/kuis/${assessment.id}/hasil` : assessmentHref(subject.id, assessment),
                  icon: "arrow-right",
                };
              })
                .map((item) => (
                  <Card
                    key={item.id}
                    className={`es-assessment-row es-assessment-row-${item.status}`}
                  >
                    <div className="es-assessment-row-header">
                      <span
                        className={`es-task-pill es-task-pill-${item.status}`}
                      >
                        {item.badge}
                      </span>

                      <div className="es-assessment-row-meta">
                        <span>{item.metaLabel}</span>

                        <strong>{item.metaValue}</strong>
                      </div>
                    </div>

                    <div className="es-assessment-row-body">
                      <div className="es-assessment-row-copy">
                        <h3>{item.title}</h3>
                        <p>{item.topic}</p>

                      </div>

                      <ButtonLink
                        href={item.href}
                        className="es-task-primary-button"
                      >
                        {item.button}
                        <Solar name={item.icon} />
                      </ButtonLink>
                    </div>
                  </Card>
                ))}
              {filteredAssessments.length === 0 && (
                <Card>
                  <p>Tidak ada tugas atau asesmen yang sesuai pencarian.</p>
                </Card>
              )}
            </div>
          </div>
          )}
        </>
      )}
    </>
  );
}
export function Material() {
  const params = useParams();
  const slug = typeof params.subject === "string" ? params.subject : String(params.subject?.[0] ?? "");
  const materialId = typeof params.material === "string" ? Number(params.material) : Number(params.material?.[0]);
  const loadMaterial = useCallback(async () => {
    const course = await getStudentCourseBySlug(slug);
    const allMaterials = course.sections.flatMap((section) => section.materials.map((material) => ({ ...material, sectionTitle: section.title })));
    const index = allMaterials.findIndex((item) => item.id === materialId);
    const material = allMaterials[index];
    if (!material) throw new ApiError("Materi tidak ditemukan.", 404);
    const section = course.sections.find((item) => item.id === material.section_id);
    return { course, material, section, allMaterials, materialIndex: index };
  }, [slug, materialId]);
  const resource = useStudentResource(loadMaterial);
  const [finished, setFinished] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState("");
  useAutoDismiss(actionError, () => setActionError(""));
  if (resource.status === "loading") return <StudentLoading title="Memuat materi..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Materi belum tersedia." />;
  const { course, material, section, allMaterials, materialIndex } = resource.data;
  const completedIds = new Set(course.completed_material_ids ?? []);
  const isCompleted = Boolean(finished || material.is_completed || completedIds.has(material.id));
  const b = `${base}/${studentCourseSlug(course.name)}`;
  const relatedAssessment = section?.assessments[0];
  const previousMaterial = allMaterials[materialIndex - 1];
  const previousCompleted = Boolean(previousMaterial && (previousMaterial.is_completed || completedIds.has(previousMaterial.id)));
  const nextMaterial = allMaterials[materialIndex + 1];
  const resolvedFileUrl = material.file_url ?? material.file_path ?? null;
  async function markCompleted() {
    if (isCompleted || saving) return;
    setSaving(true);
    setActionError("");
    try {
      await completeStudentMaterial(material.id);
      setFinished(true);
    } catch {
      setActionError("Materi belum dapat ditandai selesai. Silakan coba lagi.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="es-material-detail">
      <Card className="es-material-detail-heading">
        <div className="es-material-detail-heading-top">
          <div className="es-material-detail-heading-copy">
            <h1>{material.title}</h1>

            <p>
              <Solar name="user-rounded" />
              <span>
                Guru: <strong>Informasi tidak tersedia dari API.</strong>
              </span>
            </p>

            <p>
              <Solar name="calendar" />
              <span>
                Bagian: <strong>{material.sectionTitle}</strong>
              </span>
            </p>
          </div>

          <div className="es-material-detail-heading-actions">
            <button
              type="button"
              className="es-md-button es-md-button-primary"
              disabled={isCompleted || saving}
              onClick={() => void markCompleted()}
            >
              <Solar name="check-circle" />
              {isCompleted ? "Sudah Selesai" : saving ? "Menyimpan..." : "Tandai Sudah Selesai"}
            </button>

            <ButtonLink
              href={`${b}?tab=materi`}
              variant="outline"
              className="es-md-button es-md-button-outline"
            >
              <Solar name="arrow-left" />
              Kembali ke Sebelumnya
            </ButtonLink>
          </div>
        </div>
        {actionError && <p role="alert">{actionError}</p>}

        <div className="es-material-detail-resources">
          {[
            { icon: "videocamera", label: "Informasi video tidak tersedia dari API" },
            { icon: "book-2", label: material.body ? "Konten bacaan tersedia" : "Konten bacaan tidak tersedia" },
            { icon: "link", label: material.file_path ? "1 Berkas Lampiran" : "Berkas lampiran tidak tersedia" },
            { icon: "pen-new-square", label: relatedAssessment ? "1 Asesmen tersedia" : "Asesmen tidak tersedia" },
          ].map((item) => (
            <div key={item.label}>
              <span>
                <Solar name={item.icon} />
              </span>
              <strong>{item.label}</strong>
            </div>
          ))}
        </div>
      </Card>

      <div className="es-material-detail-columns">
        <div className="es-material-detail-main">
          {material.type === "video" && resolvedFileUrl && (
            <Card className="es-md-video-card">
              <div className="es-md-section-heading">
                <h2>Video Pembelajaran</h2>
              </div>
              <video controls src={resolvedFileUrl} style={{ width: "100%", borderRadius: "12px", background: "#000" }} />
            </Card>
          )}

          <Card className="es-md-reading-card">
            <div className="es-md-section-heading">
              <h2>Bahan Bacaan &amp; Catatan Belajar</h2>
            </div>

            <div className="es-md-reading-copy">
              <h3>{material.title}</h3>
              <p>{material.body ?? "Konten bacaan belum tersedia dari API."}</p>
            </div>
          </Card>

          <Card className="es-md-files-card">
            <div className="es-md-section-heading">
              <h2>Berkas Lampiran &amp; Unduhan Belajar</h2>
              <p>Materi penunjang resmi yang disiapkan oleh pengampu</p>
            </div>

            <div className="es-md-file-list">
              {material.file_path ? [{ name: material.file_path.split("/").pop() ?? material.title, size: material.type, tone: "red" }].map((file) => (
                <div className="es-md-file" key={file.name}>
                  <span
                    className={`es-md-file-icon es-md-file-icon-${file.tone}`}
                  >
                    <Solar name="file-text" />
                  </span>

                  <div className="es-md-file-copy">
                    <strong>{file.name}</strong>
                    <span>{file.size}</span>
                  </div>

                  <a
                    href={resolvedFileUrl ?? "#"}
                    target="_blank"
                    rel="noopener noreferrer"
                    download
                    className="es-md-file-download"
                  >
                    Unduh
                  </a>
                </div>
              )) : <p>Berkas lampiran belum tersedia dari API.</p>}
            </div>
          </Card>
        </div>

        <div className="es-material-detail-aside">
          <Card className="es-md-quiz-card">
            <h2>{relatedAssessment?.title ?? "Asesmen tidak tersedia"}</h2>

          <div className="es-md-quiz-info">
            <p>
              <span>
                <Solar name="clock-circle" />
                Batas Waktu:
              </span>
              <strong>{relatedAssessment?.end_at ? new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(relatedAssessment.end_at)) : "Jadwal tidak tersedia"}</strong>
            </p>

            <p>
              <span>
                <Solar name="target" />
                Nilai KKM Minimal:
              </span>
              <strong>{relatedAssessment?.passing_score ?? "—"} Poin</strong>
            </p>
          </div>

            <ButtonLink
              href={relatedAssessment ? assessmentHref(studentCourseSlug(course.name), relatedAssessment) : `${b}?tab=asesmen`}
              className="es-md-quiz-button"
            >
              {relatedAssessment ? "Mulai Asesmen" : "Lihat Asesmen"}
              <Solar name="arrow-right" />
            </ButtonLink>
          </Card>

          <Card className="es-md-navigation-card">
            <div className="es-md-section-heading">
              <h2>Navigasi Topik Bab</h2>
            </div>

            <Link
              href={previousMaterial ? `${b}/materi/${previousMaterial.id}` : `${b}?tab=materi`}
              className="es-md-navigation-item"
            >
              <span className="es-md-navigation-direction">
                <Solar name="arrow-left" />
                Materi Sebelumnya
              </span>

              <strong>
                {previousMaterial?.title ?? "Materi sebelumnya tidak tersedia"}
              </strong>

              <span className="es-md-navigation-done">
                {previousMaterial ? (previousCompleted ? "Sudah Selesai" : "Belum Selesai") : ""}
              </span>
            </Link>

            <Link
              href={nextMaterial ? `${b}/materi/${nextMaterial.id}` : `${b}?tab=materi`}
              className="es-md-navigation-item"
            >
              <span className="es-md-navigation-direction es-md-navigation-next">
                Materi Selanjutnya
                <Solar name="arrow-right" />
              </span>

              <strong>
                {nextMaterial?.title ?? "Materi selanjutnya tidak tersedia"}
              </strong>
            </Link>
          </Card>
        </div>
      </div>
    </div>
  );
}
export function Assignment() {
  const params = useParams();
  const subjectSlug = typeof params.subject === "string" ? params.subject : String(params.subject?.[0] ?? "");
  const assignmentId = typeof params.assignment === "string" ? params.assignment : String(params.assignment?.[0] ?? "");
  const loadAssignment = useCallback(async () => {
    const [course, submissions] = await Promise.all([
      getStudentCourseBySlug(subjectSlug),
      getStudentSubmissions().catch(() => [] as StudentSubmissionRow[]),
    ]);
    const assessment = course.sections
      .flatMap((section) => section.assessments.map((item) => ({ ...item, sectionTitle: section.title })))
      .find((item) => String(item.id) === assignmentId);
    if (!assessment) throw new ApiError("Tugas tidak ditemukan.", 404);
    const detail = await getStudentAssessment(assessment.id).catch(() => null);
    return { course, assessment, detail, submissions };
  }, [assignmentId, subjectSlug]);
  const resource = useStudentResource(loadAssignment);
  const b = `${base}/${subjectSlug}`;

  const [file, setFile] = useState<File | null>(null);
  const [textAnswers, setTextAnswers] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [message, setMessage] = useState("");
  useAutoDismiss(error, () => setError(""));
  useAutoDismiss(message, () => setMessage(""));

  if (resource.status === "loading") return <StudentLoading title="Memuat tugas..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Tugas tidak tersedia." />;
  const { course, assessment, detail, submissions } = resource.data;
  const latestSub = submissions.find((s) => s.assessment_id === assessment.id);
  const questions = detail?.assessment.questions ?? [];
  const fileQuestion = questions.find((q) => q.type === "file_upload");
  const essayQuestions = questions.filter((q) => q.type === "essay");
  const hasObjectiveQuestions = questions.some((q) => q.type === "multiple_choice" || q.type === "true_false");
  const canAttempt = detail ? detail.can_attempt : !latestSub;

  function selectFile(selected?: File) {
    if (!selected) return;

    if (
      !isAllowedUploadExtension(selected.name, "studentAssessment") ||
      selected.size > MAX_UPLOAD_FILE_SIZE_BYTES
    ) {
      setError(`Gunakan ${uploadExtensionsLabel("studentAssessment")} maksimal ${MAX_UPLOAD_FILE_SIZE_LABEL}.`);
      return;
    }

    setFile(selected);
    setError("");
    setMessage("");
  }

  function previewFile() {
    if (!file) return;

    const url = URL.createObjectURL(file);
    window.open(url, "_blank", "noopener,noreferrer");
    window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (submitting) return;
    if (fileQuestion && !file) {
      setError("Pilih berkas tugas terlebih dahulu.");
      return;
    }
    if (!fileQuestion && essayQuestions.length > 0 && essayQuestions.every((q) => !(textAnswers[q.id] || "").trim())) {
      setError("Tuliskan jawaban tugas terlebih dahulu.");
      return;
    }
    if (!agreed) {
      setError("Centang pernyataan pengerjaan mandiri terlebih dahulu.");
      return;
    }
    setSubmitting(true);
    setError("");
    setMessage("");
    try {
      const answersPayload: Record<number, string | number> = {};
      essayQuestions.forEach((q) => {
        const val = (textAnswers[q.id] || "").trim();
        if (val) answersPayload[q.id] = val;
      });
      const filesPayload: Record<number, File> = {};
      if (fileQuestion && file) {
        filesPayload[fileQuestion.id] = file;
      }
      await submitStudentAssessment(assessment.id, answersPayload, filesPayload);
      setMessage("Tugas berhasil dikumpulkan.");
      setFile(null);
      resource.retry();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Tugas gagal dikumpulkan. Silakan coba lagi.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="es-ad">
      <Card className="es-ad-heading">
        <div className="es-ad-heading-copy">
          <span className="es-ad-deadline-badge">
            <Solar name="clock-circle" />
            {assessment.end_at ? `Tenggat ${formatDateTime(assessment.end_at)}` : "Tenggat belum ditentukan"}
          </span>

          <h1>{assessment.title}</h1>

          <div className="es-ad-description-copy">
            <Solar name="calendar" />
            <p>{course.name} · {assessment.sectionTitle}</p>
          </div>
        </div>

        <ButtonLink
          href={`${b}?tab=asesmen`}
          variant="outline"
          className="es-ad-back"
        >
          <Solar name="alt-arrow-left" />
          Kembali ke {course.name}
        </ButtonLink>
      </Card>

      <div className="es-ad-columns">
        <div className="es-ad-main">
          <Card className="es-ad-description">
            <h2>Deskripsi &amp; Instruksi Pengerjaan</h2>
            {assessment.description ? (
              <AssessmentInstructions content={assessment.description} />
            ) : (
              <p>Tidak ada instruksi tambahan dari guru.</p>
            )}
          </Card>

          {hasObjectiveQuestions ? (
            <Card className="es-ad-upload-card">
              <h2>Pengerjaan Soal Tugas</h2>
              <p className="es-small">Tugas ini berisi soal pilihan ganda / benar-salah. Buka halaman pengerjaan untuk menjawab seluruh butir soal.</p>
              <div className="es-ad-form-actions">
                <ButtonLink href={`${b}/kuis/${assessment.id}`} className="es-ad-submit">
                  Kerjakan Tugas
                  <Solar name="alt-arrow-right" />
                </ButtonLink>
              </div>
            </Card>
          ) : (
            <Card className="es-ad-upload-card">
              <h2>Formulir Pengumpulan Tugas</h2>

              <form className="es-ad-form" onSubmit={(event) => void handleSubmit(event)}>
                {essayQuestions.map((question, idx) => (
                  <div key={question.id} style={{ display: "flex", flexDirection: "column", gap: "8px", marginBottom: "16px" }}>
                    <label htmlFor={`task-q-${question.id}`} style={{ fontWeight: 600 }}>
                      {idx + 1}. {question.prompt} ({question.points} Poin)
                    </label>
                    <textarea
                      id={`task-q-${question.id}`}
                      rows={4}
                      value={textAnswers[question.id] ?? ""}
                      onChange={(e) => setTextAnswers((prev) => ({ ...prev, [question.id]: e.target.value }))}
                      placeholder="Tuliskan jawaban Anda di sini..."
                      style={{ width: "100%", padding: "12px", borderRadius: "10px", border: "1px solid var(--es-border, #d9e2ec)" }}
                    />
                  </div>
                ))}

                {fileQuestion && (
                  <>
                    <p style={{ fontWeight: 600, marginBottom: "8px" }}>{fileQuestion.prompt}</p>
                    <label
                      className="es-ad-dropzone"
                      onDragOver={(event) => event.preventDefault()}
                      onDrop={(event) => {
                        event.preventDefault();
                        selectFile(event.dataTransfer.files[0]);
                      }}
                    >
                      <input
                        type="file"
                        accept={uploadAccept("studentAssessment")}
                        onChange={(event) => {
                          selectFile(event.target.files?.[0]);
                          event.target.value = "";
                        }}
                      />

                      <span className="es-ad-upload-icon">
                        <Solar name="upload" />
                      </span>

                      <strong>
                        Tarik &amp; lepas berkas tugas Anda di sini, atau{" "}
                        <span>jelajahi komputer</span>
                      </strong>

                      <p>Format diterima: {uploadExtensionsLabel("studentAssessment")}</p>

                      <div className="es-ad-formats">
                        <span>PDF</span>
                        <span>PNG</span>
                        <span>JPG</span>
                        <span className="is-limit">Maks {MAX_UPLOAD_FILE_SIZE_LABEL}</span>
                      </div>
                    </label>

                    <div className="es-ad-attached">
                      <h3>BERKAS TERLAMPIR SAAT INI</h3>

                      {file ? (
                        <div className="es-ad-student-file">
                          <span className="es-ad-file-icon is-blue">
                            <Solar name="file-text" />
                          </span>

                          <div className="es-ad-file-copy">
                            <strong>{file.name}</strong>
                            <span>{(file.size / (1024 * 1024)).toFixed(2)} MB · Siap dikirim</span>
                          </div>

                          <button type="button" className="es-ad-preview" onClick={previewFile}>
                            <Solar name="eye" />
                            Pratinjau
                          </button>

                          <button
                            type="button"
                            className="es-ad-remove"
                            aria-label="Hapus berkas terlampir"
                            onClick={() => {
                              setFile(null);
                              setMessage("");
                            }}
                          >
                            <Solar name="trash-bin-trash" />
                          </button>
                        </div>
                      ) : (
                        <p className="es-ad-no-file">Belum ada berkas yang dipilih.</p>
                      )}
                    </div>
                  </>
                )}

                <label className="es-ad-declaration">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(event) => setAgreed(event.target.checked)}
                  />

                  <span>
                    Saya menyatakan bahwa tugas ini dikerjakan secara mandiri dan bebas dari kecurangan akademik.
                  </span>
                </label>

                {error && (
                  <p className="es-ad-error" role="alert">
                    {error}
                  </p>
                )}

                {message && (
                  <p className="es-ad-message" role="status">
                    {message}
                  </p>
                )}

                <div className="es-ad-form-actions">
                  <button
                    type="submit"
                    className="es-ad-submit"
                    disabled={submitting || !canAttempt}
                  >
                    {submitting ? "Mengirim..." : !canAttempt ? "Batas Pengumpulan Tercapai" : "Kirim Tugas Sekarang"}
                    <Solar name="alt-arrow-right" />
                  </button>
                </div>
              </form>
            </Card>
          )}
        </div>

        <aside className="es-ad-aside">
          <Card className="es-ad-status-card">
            <div className="es-ad-status-top">
              <h2>Status Tugas</h2>

              <span className="es-ad-status-badge">
                {latestSub
                  ? typeof latestSub.score === "number"
                    ? `Dinilai (${latestSub.score})`
                    : "Sudah Dikumpulkan"
                  : "Belum Dikumpulkan"}
              </span>
            </div>

            <div className="es-ad-countdown">
              <span>BATAS WAKTU PENGERJAAN</span>
              <p>{formatDateTime(assessment.end_at)}</p>
            </div>

            {latestSub?.submitted_at && (
              <div className="es-ad-countdown" style={{ marginTop: "12px" }}>
                <span>WAKTU PENGUMPULAN TERAKHIR</span>
                <p>{formatDateTime(latestSub.submitted_at)}</p>
              </div>
            )}

            {latestSub?.feedback && (
              <div className="es-ad-countdown" style={{ marginTop: "12px" }}>
                <span>CATATAN GURU</span>
                <p>{latestSub.feedback}</p>
              </div>
            )}
          </Card>
        </aside>
      </div>
    </div>
  );
}
export function LearningProgress() {
  const [search, setSearch] = useState("");
  const [activity, setActivity] = useState("all");
  const resource = useStudentResource(loadStudentCourses, (data) => data.data.length === 0);
  if (resource.status === "loading") return <StudentLoading title="Memuat progres pembelajaran..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Mata pelajaran belum tersedia." />;

  const { data: courseList, detailById, submissions, gradeReport, academicYears } = resource.data;
  const submittedIds = new Set(submissions.map((s) => s.assessment_id).filter((id): id is number => id !== null));

  const teacherByCourseId = new Map<number, string>();
  submissions.forEach((s) => {
    if (s.course_id !== null && s.teacher_name && !teacherByCourseId.has(s.course_id)) {
      teacherByCourseId.set(s.course_id, s.teacher_name);
    }
  });

  const subjectGradeByCourseId = new Map<number, number>();
  gradeReport?.by_academic_year.forEach((y) => {
    y.subjects.forEach((s) => {
      if (s.course_id !== null && typeof s.average_score === "number") {
        subjectGradeByCourseId.set(s.course_id, s.average_score);
      }
    });
  });

  const courses = courseList.map((course) => {
    const detail = detailById.get(course.id);
    const completedIds = new Set(detail?.completed_material_ids ?? []);
    const mats = detail?.sections.flatMap((s) => s.materials) ?? [];
    const doneMats = mats.filter((m) => m.is_completed || completedIds.has(m.id)).length;

    const courseAssessments = detail?.sections.flatMap((s) => s.assessments) ?? [];
    const doneAssessments = courseAssessments.filter((a) => submittedIds.has(a.id)).length;
    const progress = detail ? courseProgressPercent(detail) : 0;
    const avgScore = subjectGradeByCourseId.get(course.id);

    return {
      id: studentCourseSlug(course.name),
      name: course.name,
      teacher: teacherByCourseId.get(course.id) ?? `Jenjang Kelas ${course.target_grade}`,
      score: typeof avgScore === "number" ? avgScore.toFixed(1) : "—",
      scoreNum: typeof avgScore === "number" ? avgScore : null,
      progress,
      totalMats: mats.length,
      doneMats,
      materials: `${doneMats} / ${mats.length} Modul Selesai`,
      assessments: `${doneAssessments} / ${courseAssessments.length} Asesmen Selesai`,
      complete: courseAssessments.length > 0 && doneAssessments === courseAssessments.length,
    };
  });

  const totalMaterialsAll = courses.reduce((sum, item) => sum + item.totalMats, 0);
  const completedMaterialsAll = courses.reduce((sum, item) => sum + item.doneMats, 0);

  const overallProgress = totalMaterialsAll > 0 ? Math.round((completedMaterialsAll / totalMaterialsAll) * 100) : 0;
  const overallAverage = gradeReport?.summary.overall_average;
  const passedCount = gradeReport?.summary.passed_count ?? submittedIds.size;

  const summary = [
    { label: "Progres Keseluruhan", value: `${overallProgress}%`, suffix: "", icon: "document-text", tone: "blue", hint: `${completedMaterialsAll} dari ${totalMaterialsAll} modul diselesaikan` },
    { label: "Materi Selesai", value: String(completedMaterialsAll), suffix: `/ ${totalMaterialsAll}`, icon: "documents", tone: "blue", hint: "Akumulasi seluruh mata pelajaran" },
    { label: "Asesmen Tuntas", value: String(passedCount), suffix: "", icon: "check-circle", tone: "green", hint: `${gradeReport?.summary.total_submissions ?? submissions.length} total pengumpulan` },
    { label: "Rata-rata Nilai", value: typeof overallAverage === "number" ? overallAverage.toFixed(1) : "—", suffix: typeof overallAverage === "number" ? "/ 100" : "", icon: "cup", tone: "yellow", hint: gradeReport?.summary.graded_count ? `Dari ${gradeReport.summary.graded_count} nilai dinilai` : "Belum ada nilai dinilai" },
  ];

  const rows = submissions.map((sub) => {
    const isTask = sub.assessment_type === "practice";
    const courseSlug = sub.course_name ? studentCourseSlug(sub.course_name) : String(sub.course_id ?? "");
    const statusLabel = sub.kktp_status === "tuntas"
      ? "Tuntas"
      : sub.kktp_status === "belum_tuntas"
        ? "Belum Tuntas"
        : typeof sub.score === "number"
          ? "Dinilai"
          : "Menunggu Nilai";
    return {
      id: sub.submission_id,
      type: isTask ? "assignment" : "quiz",
      title: sub.assessment_title ?? "Asesmen",
      date: formatShortDate(sub.submitted_at),
      subject: sub.subject_name ?? sub.course_name ?? "—",
      score: sub.score,
      kktp: sub.kktp,
      statusLabel,
      href: sub.assessment_id && courseSlug
        ? (isTask ? `${base}/${courseSlug}/tugas/${sub.assessment_id}` : `${base}/${courseSlug}/kuis/${sub.assessment_id}/hasil`)
        : base,
      action: isTask ? "Lihat Tugas" : "Lihat Hasil",
    };
  });

  const filtered = rows.filter((row) => {
    const matchesSearch = `${row.title} ${row.subject}`
      .toLowerCase()
      .includes(search.toLowerCase());

    return (
      matchesSearch &&
      (activity === "all" || row.type === activity)
    );
  });

  return (
    <div className="es-lp">
      <Card className="es-lp-heading">
        <div>
          <h1>Progres Pembelajaran</h1>
          <p>
            Pantau perkembangan pembelajaran dan hasil belajarmu.
          </p>
        </div>

        <span className="es-lp-semester">
          <Solar name="document-text" />
          {academicYears?.active_year?.name ? `Tahun Ajaran ${academicYears.active_year.name}` : "Tahun Ajaran Aktif"}
        </span>
      </Card>

      <div className="es-lp-summary">
        {summary.map((item) => (
          <Card className="es-lp-stat" key={item.label}>
            <div className="es-lp-stat-top">
              <span
                className={`es-lp-stat-icon es-lp-${item.tone}`}
              >
                <Solar name={item.icon} />
              </span>

              <div className="es-lp-stat-copy">
                <h2>{item.label}</h2>
                <p>
                  <strong>{item.value}</strong>
                  {item.suffix && <span>{item.suffix}</span>}
                </p>
              </div>
            </div>

            <div className="es-lp-stat-hint">
              {item.hint}
            </div>
          </Card>
        ))}
      </div>

      <div className="es-lp-courses">
        {courses.map((course) => (
          <Card className="es-lp-course" key={course.id}>
            <div className="es-lp-course-heading">
              <div>
                <h2>{course.name}</h2>
                <p>{course.teacher}</p>
              </div>

              <span
                className={`es-lp-score ${
                  course.scoreNum !== null && course.scoreNum < 80
                    ? "es-lp-score-yellow"
                    : ""
                }`}
              >
                {course.score} Rata-rata
              </span>
            </div>

            <div className="es-lp-progress">
              <div className="es-lp-progress-label">
                <span>Penguasaan Materi</span>
                <strong>{course.progress}%</strong>
              </div>

              <div className="es-lp-track">
                <span
                  style={{ width: `${course.progress}%` }}
                />
              </div>
            </div>

           <div className="es-lp-course-counts">
              <span>
                <Solar name="notebook" />
                {course.materials}
              </span>

              <span
                className={
                  course.complete ? "es-lp-count-complete" : ""
                }
              >
                <Solar
                  name={
                    course.complete
                      ? "check-circle"
                      : "clipboard-check"
                  }
                />
                {course.assessments}
              </span>
            </div>

            <Link
              className="es-lp-course-link"
              href={`${base}/${course.id}`}
            >
              Buka Rincian Mapel
              <Solar name="arrow-right" />
            </Link>
          </Card>
        ))}
      </div>

      <Card className="es-lp-results">
        <div className="es-lp-results-heading">
          <h2>Nilai Tugas &amp; Asesmen</h2>

          <div className="es-lp-results-actions">
            <label className="es-lp-search">
              <Solar name="magnifier" />
              <input
                aria-label="Cari aktivitas atau materi"
                placeholder="Cari aktivitas atau materi..."
                value={search}
                onChange={(event) =>
                  setSearch(event.target.value)
                }
              />
            </label>

            <div className="es-lp-filter">
              <select
                aria-label="Filter aktivitas"
                value={activity}
                onChange={(event) =>
                  setActivity(event.target.value)
                }
              >
                <option value="all">Semua Aktivitas</option>
                <option value="assignment">Tugas</option>
                <option value="quiz">Kuis &amp; Ujian</option>
              </select>
              <Solar name="alt-arrow-down" />
            </div>
          </div>
        </div>

        <div className="es-lp-table-wrap">
          <table className="es-lp-table">
            <thead>
              <tr>
                <th>No</th>
                <th>Aktivitas &amp; Materi</th>
                <th>Mata Pelajaran</th>
                <th>Skor</th>
                <th>Status &amp; Aksi</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((row, index) => (
                <tr key={row.id}>
                  <td>{index + 1}</td>

                  <td>
                    <div className="es-lp-activity">
                      <span
                        className={`es-lp-activity-icon ${
                          row.type === "quiz"
                            ? "es-lp-yellow"
                            : "es-lp-blue"
                        }`}
                      >
                        <Solar
                          name={
                            row.type === "assignment"
                              ? "document-text"
                              : "clipboard-text"
                          }
                          variant={
                            row.type === "assignment" ? "bold" : "linear"
                          }
                        />
                      </span>

                      <div>
                        <strong>{row.title}</strong>
                        <p>Diserahkan: {row.date}</p>
                      </div>
                    </div>
                  </td>

                  <td>{row.subject}</td>

                  <td>
                    <div className="es-lp-result-score">
                      <strong>{row.score !== null ? row.score : "—"}</strong>
                      {row.kktp !== null && <span>KKTP: {row.kktp}</span>}
                    </div>
                  </td>

                  <td>
                    <div className="es-lp-status-action">
                      <span>{row.statusLabel}</span>
                      <Link href={row.href}>
                        {row.action}
                        <Solar name="arrow-right" />
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={5}>
                    Belum ada riwayat nilai tugas atau asesmen.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="es-lp-results-footer">
          <span>
            Menampilkan {filtered.length} dari {rows.length} entri
          </span>
        </div>
      </Card>
    </div>
  );
}
async function loadMaterialHistoryPage() {
  const [activities, coursesRes, academicYears] = await Promise.all([
    getStudentActivities("material").catch(() => []),
    getStudentCourses().catch(() => ({ data: [], expected_grade: null })),
    getStudentAcademicYears().catch(() => null),
  ]);
  return { activities, courses: coursesRes.data, academicYears };
}

function MaterialHistory({
  onOpenAssessments,
}: {
  onOpenAssessments: () => void;
}) {
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const resource = useStudentResource(loadMaterialHistoryPage);

  if (resource.status === "loading") return <StudentLoading title="Memuat riwayat materi..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Belum ada riwayat materi." />;

  const { activities, courses, academicYears } = resource.data;
  const activeClassLabel = academicYears?.current_class?.name ?? "Aktif";
  const rows = activities.map((act, index) => {
    const courseName = act.description || courses.find((c) => c.id === act.course_id)?.name || "Mata Pelajaran";
    const subjectId = studentCourseSlug(courseName);
    const title = act.title.replace(/^Menyelesaikan materi:\s*/i, "");
    const occurredMs = act.occurred_at ? new Date(act.occurred_at).getTime() : 0;
    return {
      id: `${act.material_id ?? index}-${act.occurred_at ?? index}`,
      subjectId,
      subject: courseName,
      title,
      date: formatShortDate(act.occurred_at),
      time: act.time ? `${act.time.slice(0, 5)} WIB` : "",
      order: Number.isFinite(occurredMs) ? occurredMs : 0,
      href: act.material_id ? `${base}/${subjectId}/materi/${act.material_id}` : `${base}/${subjectId}`,
    };
  });

  const subjectOptions = Array.from(new Map(rows.map((r) => [r.subjectId, r.subject])).entries());

  const filtered = rows
    .filter((row) => {
      const matchesSearch = `${row.title} ${row.subject}`
        .toLowerCase()
        .includes(search.toLowerCase());
      const matchesSubject = subjectFilter === "all" || row.subjectId === subjectFilter;
      return matchesSearch && matchesSubject;
    })
    .sort((a, b) => (sort === "oldest" ? a.order - b.order : b.order - a.order));

  return (
    <div className="es-mh">
      <div className="es-mh-heading">
        <h1>Riwayat Penyelesaian Materi Pembelajaran</h1>
        <p>
          Daftar modul materi yang telah Anda selesaikan pada seluruh mata pelajaran.
        </p>
      </div>

      <div className="es-mh-tabs">
        <button type="button" className="is-active">
          Riwayat Materi
        </button>
        <button type="button" onClick={onOpenAssessments}>
          Riwayat Asesmen &amp; Ujian
        </button>
      </div>

      <div className="es-mh-summary">
        {[
          {
            label: "MODUL SELESAI",
            value: String(rows.length),
            icon: "check-circle",
            tone: "green",
          },
          {
            label: "MAPEL DIPELAJARI",
            value: String(subjectOptions.length),
            icon: "documents",
            tone: "blue",
          },
          {
            label: "KELAS AKTIF",
            value: activeClassLabel,
            icon: "archive",
            tone: "gray",
          },
        ].map((item) => (
          <Card className="es-mh-stat" key={item.label}>
            <div className="es-mh-stat-top">
              <span
                className={`es-mh-stat-icon es-mh-${item.tone}`}
              >
                <Solar name={item.icon} />
              </span>
              <h2>{item.label}</h2>
            </div>
            <strong>{item.value}</strong>
          </Card>
        ))}
      </div>

      <div className="es-mh-toolbar">
        <label className="es-mh-search">
          <Solar name="magnifier" />
          <input
            aria-label="Cari materi"
            placeholder="Cari judul materi atau mata pelajaran..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <div className="es-mh-filters">
          <label>
            <select
              aria-label="Filter mata pelajaran"
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            >
              <option value="all">Semua Mata Pelajaran</option>
              {subjectOptions.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <Solar name="alt-arrow-down" />
          </label>

          <label>
            <select
              aria-label="Urutkan riwayat"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="newest">Diselesaikan Terbaru</option>
              <option value="oldest">Diselesaikan Terlama</option>
            </select>
            <Solar name="alt-arrow-down" />
          </label>
        </div>
      </div>

      <Card className="es-mh-table-card">
        <div className="es-mh-table-wrap">
          <table className="es-mh-table">
            <thead>
              <tr>
                <th>Status</th>
                <th>Mata Pelajaran</th>
                <th>Judul Materi / Modul</th>
                <th>Waktu Selesai</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((row) => (
                <tr key={row.id}>
                  <td>
                    <span className="es-mh-level">Selesai</span>
                  </td>

                  <td>
                    <strong>{row.subject}</strong>
                  </td>

                  <td>
                    <strong>{row.title}</strong>
                  </td>

                  <td>
                    <strong>{row.date}</strong>
                    {row.time && <p>{row.time}</p>}
                  </td>

                  <td>
                    <Link className="es-mh-open" href={row.href}>
                      Buka Materi
                      <Solar name="arrow-right" />
                    </Link>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={5}>
                    Belum ada riwayat materi yang diselesaikan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="es-mh-footer">
          <span>
            Menampilkan {filtered.length} dari {rows.length} materi selesai
          </span>
        </div>
      </Card>
    </div>
  );
}

async function loadAssessmentHistoryPage() {
  const [submissions, gradeReport, academicYears] = await Promise.all([
    getStudentSubmissions().catch(() => [] as StudentSubmissionRow[]),
    getStudentGradeReport().catch(() => null),
    getStudentAcademicYears().catch(() => null),
  ]);
  return { submissions, gradeReport, academicYears };
}

function AssessmentHistory({
  onOpenMaterials,
}: {
  onOpenMaterials: () => void;
}) {
  const [search, setSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [sort, setSort] = useState("newest");
  const resource = useStudentResource(loadAssessmentHistoryPage);

  if (resource.status === "loading") return <StudentLoading title="Memuat riwayat asesmen..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Belum ada riwayat asesmen." />;

  const { submissions, gradeReport, academicYears } = resource.data;
  const activeYearId = academicYears?.active_year?.id ?? null;

  const rows = submissions.map((sub) => {
    const subjectName = sub.subject_name ?? sub.course_name ?? "Mata Pelajaran";
    const subjectId = studentCourseSlug(subjectName);
    const isTask = sub.assessment_type === "practice";
    const isExam = sub.assessment_type === "midterm" || sub.assessment_type === "final";
    const rowType = isTask ? "assignment" : isExam ? "exam" : "quiz";
    const archived = activeYearId !== null && sub.academic_year_id !== null && sub.academic_year_id !== activeYearId;
    const occurredMs = sub.submitted_at ? new Date(sub.submitted_at).getTime() : 0;
    const courseSlug = sub.course_name ? studentCourseSlug(sub.course_name) : subjectId;
    const statusLabel = sub.kktp_status === "tuntas"
      ? "Tuntas"
      : sub.kktp_status === "belum_tuntas"
        ? "Belum Tuntas"
        : typeof sub.score === "number"
          ? "Dinilai"
          : "Menunggu Nilai";
    return {
      id: sub.submission_id,
      subjectId,
      subject: subjectName,
      title: sub.assessment_title ?? "Asesmen",
      classLabel: sub.class_room_name ? `Kelas ${sub.class_room_name}` : sub.grade_level ? `Kelas ${sub.grade_level}` : "—",
      date: formatShortDate(sub.submitted_at),
      time: sub.submitted_at ? new Intl.DateTimeFormat("id-ID", { timeStyle: "short", timeZone: "Asia/Jakarta" }).format(new Date(sub.submitted_at)) + " WIB" : "",
      score: sub.score,
      kktp: sub.kktp,
      statusLabel,
      archived,
      type: rowType,
      order: Number.isFinite(occurredMs) ? occurredMs : 0,
      href: sub.assessment_id
        ? (isTask ? `${base}/${courseSlug}/tugas/${sub.assessment_id}` : `${base}/${courseSlug}/kuis/${sub.assessment_id}/hasil`)
        : base,
    };
  });

  const subjectOptions = Array.from(new Map(rows.map((r) => [r.subjectId, r.subject])).entries());

  const filtered = rows
    .filter((row) => {
      const matchesSearch = `${row.title} ${row.subject}`
        .toLowerCase()
        .includes(search.toLowerCase());
      return (
        matchesSearch &&
        (subjectFilter === "all" || row.subjectId === subjectFilter) &&
        (typeFilter === "all" || row.type === typeFilter)
      );
    })
    .sort((a, b) => (sort === "oldest" ? a.order - b.order : b.order - a.order));

  const passedCount = gradeReport?.summary.passed_count ?? rows.filter((r) => r.statusLabel === "Tuntas").length;
  const overallAverage = gradeReport?.summary.overall_average;

  return (
    <div className="es-mh es-ah">
      <div className="es-mh-heading">
        <h1>Riwayat &amp; Arsip Nilai Asesmen</h1>
        <p>
          Daftar seluruh tugas, kuis, dan ujian yang pernah Anda kumpulkan beserta nilainya.
        </p>
      </div>

      <div className="es-mh-tabs">
        <button type="button" onClick={onOpenMaterials}>
          Riwayat Materi
        </button>
        <button type="button" className="is-active">
          Riwayat Asesmen &amp; Ujian
        </button>
      </div>

      <div className="es-mh-summary">
        <Card className="es-mh-stat es-ah-stat">
          <div className="es-mh-stat-top">
            <span className="es-mh-stat-icon es-mh-green">
              <Solar name="clipboard-check" />
            </span>
            <h2>TOTAL ASESMEN TUNTAS</h2>
          </div>

          <div className="es-ah-stat-value">
            <strong>{passedCount}</strong>
          </div>

          <div className="es-ah-stat-hint">
            Dari {gradeReport?.summary.graded_count ?? rows.length} asesmen tercatat
          </div>
        </Card>

        <Card className="es-mh-stat es-ah-stat">
          <div className="es-mh-stat-top">
            <span className="es-mh-stat-icon es-mh-green">
              <Solar name="star" />
            </span>
            <h2>RATA-RATA NILAI FORMATIF</h2>
          </div>

          <div className="es-ah-stat-value">
            <strong>{typeof overallAverage === "number" ? overallAverage.toFixed(1) : "—"}</strong>
            <span>/ 100</span>
          </div>

          <div className="es-ah-stat-hint">
            Akumulasi seluruh nilai yang sudah dinilai
          </div>
        </Card>

        <Card className="es-mh-stat es-ah-stat">
          <div className="es-mh-stat-top">
            <span className="es-mh-stat-icon es-mh-yellow">
              <Solar name="clock-circle" />
            </span>
            <h2>TOTAL PENGUMPULAN</h2>
          </div>

          <div className="es-ah-stat-value">
            <strong>{rows.length}</strong>
          </div>

          <div className="es-ah-stat-hint">
            Tugas, kuis, dan ujian yang telah dikumpulkan
          </div>
        </Card>
      </div>

      <div className="es-mh-toolbar">
        <label className="es-mh-search">
          <Solar name="magnifier" />
          <input
            aria-label="Cari asesmen"
            placeholder="Cari judul asesmen atau kuis..."
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>

        <div className="es-mh-filters">
          <label>
            <select
              aria-label="Filter mata pelajaran"
              value={subjectFilter}
              onChange={(event) => setSubjectFilter(event.target.value)}
            >
              <option value="all">Semua Mata Pelajaran</option>
              {subjectOptions.map(([id, name]) => (
                <option key={id} value={id}>{name}</option>
              ))}
            </select>
            <Solar name="alt-arrow-down" />
          </label>

          <label>
            <select
              aria-label="Filter tipe asesmen"
              value={typeFilter}
              onChange={(event) => setTypeFilter(event.target.value)}
            >
              <option value="all">Semua Tipe</option>
              <option value="quiz">Kuis / Ujian Harian</option>
              <option value="assignment">Tugas</option>
              <option value="exam">UTS / UAS</option>
            </select>
            <Solar name="alt-arrow-down" />
          </label>

          <label>
            <select
              aria-label="Urutkan asesmen"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              <option value="newest">Terbaru</option>
              <option value="oldest">Terlama</option>
            </select>
            <Solar name="alt-arrow-down" />
          </label>
        </div>
      </div>

      <Card className="es-mh-table-card">
        <div className="es-mh-table-wrap">
          <table className="es-mh-table es-ah-table">
            <thead>
              <tr>
                <th>Jenjang / Rombel</th>
                <th>Judul Asesmen &amp; Mapel</th>
                <th>Tanggal Selesai</th>
                <th>Skor</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {filtered.map((row) => (
                <tr
                  key={row.id}
                  className={row.archived ? "is-archived" : ""}
                >
                  <td>
                    <span
                      className={`es-mh-level ${
                        row.archived ? "is-archive" : ""
                      }`}
                    >
                      {row.classLabel}
                    </span>
                  </td>

                  <td>
                    <strong>{row.title}</strong>
                    <p className="es-ah-subject">{row.subject}</p>
                  </td>

                  <td>
                    <div className="es-ah-date">{row.date}</div>
                    {row.time && <p>{row.time}</p>}
                  </td>

                  <td>
                    <div className="es-ah-score">
                      <strong>{row.score !== null ? row.score : "—"}</strong>
                      {row.score !== null && <span>/ 100</span>}
                    </div>
                    {row.kktp !== null && <p>KKTP: {row.kktp}</p>}
                  </td>

                  <td className="es-ah-status-cell">
                    <span
                      className={`es-mh-level ${
                        row.archived ? "is-archive" : ""
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </td>

                  <td>
                    <Link
                      className={`es-mh-open ${row.archived ? "is-outline" : ""}`}
                      href={row.href}
                    >
                      {row.type === "assignment" ? "Buka Tugas" : "Buka Hasil"}
                      <Solar name="arrow-right" />
                    </Link>
                  </td>
                </tr>
              ))}

              {!filtered.length && (
                <tr>
                  <td colSpan={6}>
                    Belum ada riwayat asesmen yang dikumpulkan.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="es-mh-footer">
          <span>
            Menampilkan {filtered.length} dari {rows.length} asesmen tersimpan
          </span>
        </div>
      </Card>
    </div>
  );
}
export function History() {
  const [tab, setTab] = useState("materi");

  return tab === "materi" ? (
    <MaterialHistory
      onOpenAssessments={() => setTab("nilai")}
    />
  ) : (
    <AssessmentHistory
      onOpenMaterials={() => setTab("materi")}
    />
  );
}
export function Profile() {
  const resource = useStudentResource(loadStudentProfilePage);
  const [selectedClassId, setSelectedClassId] = useState<string>("");
  const [savingClass, setSavingClass] = useState(false);
  const [classNotice, setClassNotice] = useState("");
  const [classError, setClassError] = useState("");
  const [profilingAnswers, setProfilingAnswers] = useState<Record<number, number> | null>(null);
  const [savingProfiling, setSavingProfiling] = useState(false);
  const [profilingNotice, setProfilingNotice] = useState("");
  const [profilingError, setProfilingError] = useState("");
  useAutoDismiss(classNotice, () => setClassNotice(""));
  useAutoDismiss(classError, () => setClassError(""));
  useAutoDismiss(profilingNotice, () => setProfilingNotice(""));
  useAutoDismiss(profilingError, () => setProfilingError(""));

  if (resource.status === "loading") return <StudentLoading title="Memuat profil siswa..." />;
  if (resource.status === "error") return <StudentError resource={resource} />;
  if (resource.status === "empty") return <StudentEmpty title="Profil siswa belum tersedia." />;
  const { profile, dashboard, user, academicYears } = resource.data;
  const studentRecord = dashboard.student;
  const className = studentRecord.class_room?.name ?? "Belum ditetapkan";
  const birthDate = studentRecord.birth_date ? new Date(studentRecord.birth_date) : null;
  const birthDateLabel = birthDate && Number.isFinite(birthDate.getTime())
    ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "Asia/Jakarta" }).format(birthDate)
    : "—";

  const activeYearName = academicYears?.active_year?.name ?? "—";
  const currentClassValue = selectedClassId || (studentRecord.class_room_id ? String(studentRecord.class_room_id) : "");

  const initialProfiling: Record<number, number> = {};
  if (profile.saved_answers) {
    Object.entries(profile.saved_answers).forEach(([qId, val]) => {
      initialProfiling[Number(qId)] = Number(val);
    });
  }
  const activeProfiling = profilingAnswers ?? initialProfiling;

  const identity = [
    ["Nama Lengkap", user.name],
    ["Tanggal Lahir", birthDateLabel],
    ["NISN", studentRecord.nisn],
  ];

  const academic = [
    ["Tahun Ajaran Aktif", activeYearName],
    ["Tingkat & Kelas", `Kelas ${className}`],
    ["Angkatan", String(studentRecord.cohort_year)],
    ["Status Keaktifan", studentRecord.is_active ? "Aktif" : "Tidak aktif"],
  ];

  async function handleSaveClass(event: React.FormEvent) {
    event.preventDefault();
    const numericId = Number(currentClassValue);
    if (!numericId || savingClass) return;
    setSavingClass(true);
    setClassError("");
    setClassNotice("");
    try {
      await updateStudentClass(numericId);
      setClassNotice("Rombongan belajar berhasil diperbarui.");
      resource.retry();
    } catch (cause) {
      setClassError(cause instanceof Error ? cause.message : "Gagal memperbarui rombel.");
    } finally {
      setSavingClass(false);
    }
  }

  async function handleSaveProfiling(event: React.FormEvent) {
    event.preventDefault();
    if (savingProfiling) return;
    if (Object.keys(activeProfiling).length === 0) {
      setProfilingError("Isi minimal satu pertanyaan profiling terlebih dahulu.");
      return;
    }
    setSavingProfiling(true);
    setProfilingError("");
    setProfilingNotice("");
    try {
      await saveStudentProfiling(activeProfiling);
      setProfilingNotice("Profiling belajar berhasil disimpan.");
      resource.retry();
    } catch (cause) {
      setProfilingError(cause instanceof Error ? cause.message : "Gagal menyimpan profiling belajar.");
    } finally {
      setSavingProfiling(false);
    }
  }

  return (
    <div className="es-sp">
      <div className="es-sp-heading">
        <h1>Profil Siswa &amp; Akun</h1>
        <p>
          Informasi data pokok peserta didik, pemilihan rombongan belajar, profiling belajar, dan keamanan akun.
        </p>
      </div>

      <Card className="es-sp-profile">
        <div className="es-sp-profile-main">
          <div className="es-sp-photo">
            <span>{user.name.trim().split(/\s+/).slice(0, 2).map((name) => name[0]).join("").toUpperCase()}</span>
          </div>

          <div className="es-sp-profile-copy">
            <h2>{user.name}</h2>

            <span className="es-sp-nisn">
              NISN: {studentRecord.nisn}
            </span>

            <span className="es-sp-class">
              Rombongan Belajar: Kelas {className}
            </span>
          </div>
        </div>

        <div className="es-sp-profile-status" style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <span>
            <Solar name="check-circle" />
            {studentRecord.is_active ? "Siswa Aktif" : "Tidak Aktif"}
          </span>
          <ButtonLink href="/password-update" variant="outline">
            Ubah Kata Sandi
          </ButtonLink>
        </div>
      </Card>

      <div className="es-sp-columns">
        <Card className="es-sp-identity">
          <div className="es-sp-section-heading">
            <span className="es-sp-heading-icon">
              <Solar name="user-id" />
            </span>
            <h2>Informasi Identitas Peserta Didik</h2>
          </div>

          <div className="es-sp-fields">
            {identity.map(([label, value]) => (
              <div className="es-sp-field" key={label}>
                <span>{label}</span>

                <div className="es-sp-field-value">
                  <span>{value}</span>
                </div>
              </div>
            ))}
          </div>

          <div className="es-sp-notice">
            <Solar name="shield-check" variant="bold" />
            <p>
              Jika terdapat kesalahan data pokok, ajukan perbaikan data melalui Bagian Tata Usaha.
            </p>
          </div>
        </Card>

        <Card className="es-sp-academic">
          <div className="es-sp-section-heading">
            <span className="es-sp-heading-icon">
              <Solar name="square-academic-cap" />
            </span>
            <h2>Status Rombel &amp; Akademik</h2>
          </div>

          <div className="es-sp-academic-list">
            {academic.map(([label, value]) => (
              <div className="es-sp-academic-row" key={label}>
                <span>{label}</span>
                <strong
                  className={
                    label === "Tingkat & Kelas"
                      ? "is-blue"
                      : label === "Status Keaktifan"
                        ? "is-green"
                        : ""
                  }
                >
                  {value}
                </strong>
              </div>
            ))}
          </div>

          {profile.classes.length > 0 && (
            <form onSubmit={(event) => void handleSaveClass(event)} style={{ marginTop: "16px", display: "flex", flexDirection: "column", gap: "10px" }}>
              <label htmlFor="student-class-select" style={{ fontWeight: 600, fontSize: "14px" }}>
                Perbarui Rombongan Belajar
              </label>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <select
                  id="student-class-select"
                  value={currentClassValue}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  style={{ flex: 1, minWidth: "160px", padding: "10px 12px", borderRadius: "10px", border: "1px solid var(--es-border, #d9e2ec)" }}
                >
                  <option value="">Pilih Rombel...</option>
                  {profile.classes.map((cls) => (
                    <option key={cls.id} value={cls.id}>Kelas {cls.name}</option>
                  ))}
                </select>
                <button type="submit" className="es-button" disabled={savingClass || !currentClassValue}>
                  {savingClass ? "Menyimpan..." : "Simpan Rombel"}
                </button>
              </div>
              {classError && <p role="alert" style={{ color: "#dc2626", fontSize: "13px" }}>{classError}</p>}
              {classNotice && <p role="status" style={{ color: "#15803d", fontSize: "13px" }}>{classNotice}</p>}
            </form>
          )}
        </Card>
      </div>

      {profile.questions.length > 0 && (
        <Card className="es-sp-identity">
          <div className="es-sp-section-heading">
            <span className="es-sp-heading-icon">
              <Solar name="book-2" />
            </span>
            <h2>Profiling Belajar &amp; Rekomendasi</h2>
          </div>

          {profile.recommendations.length > 0 && (
            <div style={{ marginBottom: "16px", display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              <strong style={{ fontSize: "14px" }}>Rekomendasi Topik:</strong>
              {profile.recommendations.map((rec) => (
                <Badge key={rec} tone="info">{rec}</Badge>
              ))}
            </div>
          )}

          <form onSubmit={(event) => void handleSaveProfiling(event)} style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
            {profile.questions.map((question, idx) => (
              <div key={question.id} style={{ display: "flex", flexDirection: "column", gap: "6px", paddingBottom: "10px", borderBottom: "1px solid var(--es-border, #e2e8f0)" }}>
                <span style={{ fontWeight: 500 }}>{idx + 1}. {question.prompt}</span>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {[1, 2, 3, 4, 5].map((scale) => (
                    <label key={scale} style={{ display: "inline-flex", alignItems: "center", gap: "4px", cursor: "pointer", padding: "4px 10px", borderRadius: "8px", border: "1px solid var(--es-border, #cbd5e1)" }}>
                      <input
                        type="radio"
                        name={`profiling-${question.id}`}
                        checked={activeProfiling[question.id] === scale}
                        onChange={() => setProfilingAnswers({ ...activeProfiling, [question.id]: scale })}
                      />
                      <span>{scale}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {profilingError && <p role="alert" style={{ color: "#dc2626", fontSize: "13px" }}>{profilingError}</p>}
            {profilingNotice && <p role="status" style={{ color: "#15803d", fontSize: "13px" }}>{profilingNotice}</p>}
            <div>
              <button type="submit" className="es-button" disabled={savingProfiling}>
                {savingProfiling ? "Menyimpan..." : "Simpan Profiling"}
              </button>
            </div>
          </form>
        </Card>
      )}
    </div>
  );
}
