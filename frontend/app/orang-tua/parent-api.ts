import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { BackendError, backendRequest, requireUser, sessionToken } from "@/lib/backend";
import type { ParentChildOption } from "./parent-types";

const SELECTED_SEMESTER_COOKIE = "lms_selected_semester_id";

export { parseStudentIdParam, withStudentQuery, type ParentChildOption } from "./parent-types";

type RecordValue = Record<string, unknown>;

export type ParentCourseProgressRow = {
  courseId: number | null;
  courseName: string;
  slug: string;
  teacherName: string | null;
  academicYearName: string | null;
  materialsTotal: number;
  materialsCompleted: number;
  progressPercent: number;
};

export type ParentSubmissionRow = {
  id: string;
  assessmentId: number;
  courseId: number | null;
  courseName: string;
  slug: string;
  teacherName: string | null;
  academicYearName: string | null;
  assessmentName: string;
  assessmentType: string;
  passingScore: number | null;
  score: number | null;
  gradeVisible: boolean;
  status: string | null;
  submittedAt: string | null;
  assessmentEndAt: string | null;
  kktpStatus: string | null;
};

export type ParentAvailableAssessment = {
  id: number;
  courseName: string;
  slug: string;
  assessmentName: string;
  assessmentType: string;
  endAt: string | null;
};

export type ParentSubjectSummary = {
  slug: string;
  name: string;
  teacher: string;
  kktp: number | null;
  task: number | null;
  taskCount: number;
  assessment: number | null;
  assessmentCount: number;
  formative: number | null;
  formativeCount: number;
  uts: number | null;
  utsCount: number;
  final: number | null;
  finalCount: number;
  average: number | null;
  status: string;
  submissionCount: number;
  scoredCount: number;
};

export type ParentSelectedSemester = {
  id: number;
  academicYearId: number | null;
  semesterNumber: number | null;
  name: string;
  isActive: boolean;
};

export type ParentDashboardData = {
  student: RecordValue | null;
  children: ParentChildOption[];
  academicYearName: string | null;
  selectedSemester: ParentSelectedSemester | null;
  courseProgress: ParentCourseProgressRow[];
  submissions: ParentSubmissionRow[];
  availableAssessments: ParentAvailableAssessment[];
  alerts: string[];
  pendingGrading: number;
};

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function record(value: unknown): RecordValue {
  return isRecord(value) ? value : {};
}

export function text(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function number(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export function display(value: string | number | null | undefined): string {
  return value === null || value === undefined || value === "" ? "—" : String(value);
}

export function formatScore(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "—";
  const rounded = Math.round(value * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatShortDate(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "Asia/Jakarta",
  }).format(parsed);
}

export function formatDateTime(value: string | null | undefined): string {
  if (!value) return "—";
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(parsed);
}

export function studentName(student: RecordValue | null): string {
  if (!student) return "—";
  return text(record(student.user).name) ?? text(student.name) ?? "—";
}

export function studentNisn(student: RecordValue | null): string {
  return text(student?.nisn) ?? "—";
}

export function studentClass(student: RecordValue | null): string {
  return text(record(student?.class_room).name) ?? "—";
}

export function studentAcademicYear(
  student: RecordValue | null,
  courseProgress: ParentCourseProgressRow[],
  submissions: ParentSubmissionRow[],
  academicYearName?: string | null,
): string {
  const fromSelected = text(academicYearName);
  if (fromSelected) return fromSelected;
  const fromClass = text(record(record(student?.class_room).academic_year).name);
  if (fromClass) return fromClass;
  const fromCourse = courseProgress.find((item) => item.academicYearName)?.academicYearName;
  if (fromCourse) return fromCourse;
  const fromSubmission = submissions.find((item) => item.academicYearName)?.academicYearName;
  if (fromSubmission) return fromSubmission;
  return "—";
}

export function studentLearningStatus(student: RecordValue | null): {
  label: string;
  tone: "positive" | "low" | "neutral";
} {
  if (!student) return { label: "—", tone: "neutral" };
  if (student.is_graduated === true) return { label: "Lulus", tone: "positive" };
  if (student.is_active === false) return { label: "Tidak Aktif", tone: "low" };
  if (student.is_active === true) return { label: "Aktif Belajar", tone: "positive" };
  return { label: "—", tone: "neutral" };
}

function slugify(value: string) {
  return value.normalize("NFKD").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export function assessmentCategory(type: string) {
  if (type === "practice") return "Tugas";
  if (type === "daily_exam") return "Formatif";
  if (type === "midterm") return "UTS";
  if (type === "final") return "UAS";
  return "—";
}

export const getParentDashboard = cache(async function getParentDashboardData(studentId?: number | null): Promise<ParentDashboardData> {
  await requireUser("parent");
  const token = await sessionToken();
  if (!token) redirect("/login?role=parent&reason=session-expired");

  try {
    const cookieStore = await cookies();
    const rawSemesterId = cookieStore.get(SELECTED_SEMESTER_COOKIE)?.value;
    const params = new URLSearchParams();
    if (typeof studentId === "number" && Number.isFinite(studentId) && studentId > 0) {
      params.set("student_id", String(studentId));
    }
    if (rawSemesterId && /^\d+$/.test(rawSemesterId)) {
      params.set("selected_semester_id", rawSemesterId);
    }
    const query = params.toString() ? `?${params.toString()}` : "";
    const response = await backendRequest<{ data?: RecordValue }>(`parent/dashboard${query}`, {}, token);
    const data = record(response.data);
    const student = isRecord(data.student) ? data.student : null;
    const childrenList: ParentChildOption[] = (Array.isArray(data.children) ? data.children : []).flatMap((value) => {
      if (!isRecord(value)) return [];
      const id = number(value.id);
      const name = text(value.name);
      if (id === null || !name) return [];
      return [{
        id,
        name,
        nisn: text(value.nisn) ?? "—",
        className: text(record(value.class_room).name),
        relation: text(value.relation),
        isPrimary: value.is_primary === true,
        isSelected: value.is_selected === true,
      }];
    });

    const courseProgress = (Array.isArray(data.course_progress) ? data.course_progress : []).flatMap((value) => {
      if (!isRecord(value)) return [];
      const course = record(value.course);
      const courseName = text(course.name);
      if (!courseName) return [];
      const materialsTotal = number(value.materials_total) ?? 0;
      const materialsCompleted = number(value.materials_completed) ?? 0;
      const progressPercent = number(value.progress_percent)
        ?? (materialsTotal > 0 ? Math.round((materialsCompleted / materialsTotal) * 10000) / 100 : 0);
      return [{
        courseId: number(course.id),
        courseName,
        slug: slugify(courseName),
        teacherName: text(record(record(course.teacher).user).name),
        academicYearName: text(record(course.academic_year).name),
        materialsTotal,
        materialsCompleted,
        progressPercent,
      }];
    });

    const submissions = (Array.isArray(data.submissions) ? data.submissions : []).flatMap((value, index) => {
      if (!isRecord(value)) return [];
      const assessment = record(value.assessment);
      const section = record(assessment.section);
      const course = isRecord(value.course) ? value.course : record(section.course);
      const courseName = text(course.name);
      const assessmentName = text(assessment.title);
      const assessmentType = text(assessment.assessment_type);
      if (!courseName || !assessmentName || !assessmentType) return [];
      const gradeVisible = value.grade_visible !== false;
      const score = gradeVisible ? number(value.score) : null;
      const passingScore = number(assessment.passing_score);
      const explicitKktp = text(value.kktp_status);
      const kktpStatus = !gradeVisible
        ? "menunggu_publikasi"
        : explicitKktp
          ?? (score !== null && passingScore !== null
            ? (score >= passingScore ? "tuntas" : "belum_tuntas")
            : null);

      return [{
        id: String(value.id ?? index),
        assessmentId: number(assessment.id) ?? 0,
        courseId: number(course.id),
        courseName,
        slug: slugify(courseName),
        teacherName: text(record(record(course.teacher).user).name),
        academicYearName: text(record(course.academic_year).name),
        assessmentName,
        assessmentType,
        passingScore,
        score,
        gradeVisible,
        status: text(value.status),
        submittedAt: text(value.submitted_at) ?? text(value.updated_at) ?? text(value.created_at),
        assessmentEndAt: text(assessment.end_at),
        kktpStatus,
      }];
    });

    const availableAssessments: ParentAvailableAssessment[] = (Array.isArray(data.available_assessments) ? data.available_assessments : []).flatMap((value) => {
      if (!isRecord(value)) return [];
      const assessment = value;
      const course = record(record(assessment.section).course);
      const courseName = text(course.name);
      const assessmentName = text(assessment.title);
      const assessmentType = text(assessment.assessment_type);
      const id = number(assessment.id);
      if (id === null || !courseName || !assessmentName || !assessmentType) return [];
      return [{ id, courseName, slug: slugify(courseName), assessmentName, assessmentType, endAt: text(assessment.end_at) }];
    });

    const rawAlerts = data.alerts;
    const alerts = Array.isArray(rawAlerts)
      ? rawAlerts.filter((alert): alert is string => typeof alert === "string" && Boolean(alert.trim()))
      : [];
    const pendingGrading = isRecord(rawAlerts)
      ? (number(rawAlerts.pending_grading) ?? 0)
      : submissions.filter((item) => item.status === "submitted").length;

    const rawSelectedSemester = isRecord(data.selected_semester) ? data.selected_semester : null;
    const selectedSemesterId = number(rawSelectedSemester?.id);
    const selectedSemesterName = text(rawSelectedSemester?.name);
    const selectedSemester: ParentSelectedSemester | null = selectedSemesterId !== null && selectedSemesterName
      ? {
          id: selectedSemesterId,
          academicYearId: number(rawSelectedSemester?.academic_year_id),
          semesterNumber: number(rawSelectedSemester?.semester_number),
          name: selectedSemesterName,
          isActive: rawSelectedSemester?.is_active === true,
        }
      : null;

    return {
      student,
      children: childrenList,
      academicYearName: text(record(data.academic_year).name),
      selectedSemester,
      courseProgress,
      submissions,
      availableAssessments,
      alerts,
      pendingGrading,
    };
  } catch (error) {
    if (error && typeof error === "object" && "digest" in error && typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) {
      throw error;
    }
    if (error instanceof BackendError && error.status === 401) {
      redirect("/login?role=parent&reason=session-expired");
    }
    if (error instanceof BackendError) {
      if (error.status === 403) throw new BackendError("Anda tidak memiliki izin untuk melihat data ini.", 403);
      if (error.status === 404) throw new BackendError("Data orang tua belum ditemukan.", 404);
      if (error.status === 422) throw new BackendError("Permintaan data tidak dapat diproses.", 422);
      if (error.status >= 500) throw new BackendError("Server sedang mengalami gangguan. Silakan coba lagi.", error.status);
    }
    throw new BackendError("Data belum dapat dimuat. Silakan coba lagi.", 500);
  }
});

export function parentSubjects(
  submissions: ParentSubmissionRow[],
  courseProgress: ParentCourseProgressRow[] = [],
): ParentSubjectSummary[] {
  const grouped = new Map<string, { name: string; teacher: string | null; entries: ParentSubmissionRow[] }>();

  courseProgress.forEach((course) => {
    if (!grouped.has(course.slug)) {
      grouped.set(course.slug, {
        name: course.courseName,
        teacher: course.teacherName,
        entries: [],
      });
    }
  });

  submissions.forEach((submission) => {
    const existing = grouped.get(submission.slug);
    if (existing) {
      existing.entries.push(submission);
      if (!existing.teacher && submission.teacherName) existing.teacher = submission.teacherName;
    } else {
      grouped.set(submission.slug, {
        name: submission.courseName,
        teacher: submission.teacherName,
        entries: [submission],
      });
    }
  });

  return [...grouped.entries()].map(([slug, group]) => {
    const entries = group.entries;
    const scoredBy = (category: string) =>
      entries
        .filter((entry) => entry.assessmentType === category && entry.score !== null)
        .map((entry) => entry.score as number);
    const average = (values: number[]) =>
      values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;

    const taskScores = scoredBy("practice");
    const assessmentScores = entries
      .filter((entry) => entry.assessmentType !== "practice" && entry.score !== null)
      .map((entry) => entry.score as number);
    const formativeScores = scoredBy("daily_exam");
    const utsScores = scoredBy("midterm");
    const finalScores = scoredBy("final");
    const taskAvg = average(taskScores);
    const assessmentAvg = average(assessmentScores);
    const componentAverages = [taskAvg, assessmentAvg].filter((value): value is number => value !== null);
    const allScores = entries.map((entry) => entry.score).filter((score): score is number => score !== null);
    const subjectAverage = componentAverages.length > 0 ? average(componentAverages) : average(allScores);

    const kktpValues = [...new Set(entries.map((entry) => entry.passingScore).filter((value): value is number => value !== null))];
    const kktp = kktpValues.length === 1 ? kktpValues[0] : null;
    const hasUnpublished = entries.some((entry) => !entry.gradeVisible || entry.kktpStatus === "menunggu_publikasi");

    let status = "Belum ada penilaian";
    if (subjectAverage !== null && kktp !== null) {
      status = subjectAverage >= kktp ? "Tuntas" : "Perlu Perhatian";
    } else if (allScores.length > 0) {
      status = "Tersedia";
    } else if (hasUnpublished) {
      status = "Belum dipublikasikan";
    } else if (entries.length > 0) {
      status = "Belum dinilai";
    }

    return {
      slug,
      name: group.name,
      teacher: group.teacher ?? "—",
      kktp,
      task: taskAvg,
      taskCount: taskScores.length,
      assessment: assessmentAvg,
      assessmentCount: assessmentScores.length,
      formative: average(formativeScores),
      formativeCount: formativeScores.length,
      uts: average(utsScores),
      utsCount: utsScores.length,
      final: average(finalScores),
      finalCount: finalScores.length,
      average: subjectAverage,
      status,
      submissionCount: entries.length,
      scoredCount: allScores.length,
    };
  });
}

export function resolveCommonKktp(subjects: ParentSubjectSummary[]): number | null {
  const values = [...new Set(subjects.map((item) => item.kktp).filter((value): value is number => value !== null))];
  return values.length === 1 ? values[0] : null;
}

export function selectUpcomingSubmissions(submissions: ParentSubmissionRow[]): ParentSubmissionRow[] {
  const now = Date.now();
  return submissions.filter((item) => {
    if (item.status === "in_progress") return true;
    if (!item.assessmentEndAt) return false;
    const endTime = Date.parse(item.assessmentEndAt);
    return !Number.isNaN(endTime) && endTime > now && item.status === null;
  });
}
