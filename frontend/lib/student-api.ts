import { ApiError, apiRequest } from "@/lib/api";
import type { AuthUser } from "@/lib/auth-types";

export type StudentClass = {
  id: number;
  name: string;
  grade_level: number;
  is_active: boolean;
  academic_year_id?: number | null;
};

export type StudentRecord = {
  id: number;
  nisn: string;
  birth_date: string | null;
  cohort_year: number;
  class_room_id: number | null;
  is_active: boolean;
  is_graduated: boolean;
  class_room: StudentClass | null;
};

export type StudentCourseTeacher = {
  id: number;
  user_id: number;
  user?: {
    id: number;
    name: string;
  } | null;
};

export type StudentCourseClassRoom = {
  id: number;
  name: string;
  grade_level: number;
};

export type StudentSemester = {
  id: number;
  academic_year_id: number;
  name: string;
  semester_number: number;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
};

export type StudentCourse = {
  id: number;
  teacher_id: number | null;
  name: string;
  description: string | null;
  target_grade: number;
  is_active: boolean;
  teacher?: StudentCourseTeacher | null;
  class_room?: StudentCourseClassRoom | null;
  materials_count?: number;
  completed_materials_count?: number;
  assessments_count?: number;
  progress_percent?: number;
  sections?: StudentSection[];
};

export type StudentSection = {
  id: number;
  title: string;
  position: number;
  materials: StudentMaterial[];
  assessments: StudentAssessmentSummary[];
};

export type StudentMaterial = {
  id: number;
  section_id: number;
  title: string;
  type: string;
  body: string | null;
  file_path: string | null;
  file_url?: string | null;
  target_grade: number;
  is_completed?: boolean;
  created_at?: string | null;
};

export type StudentAssessmentSummary = {
  id: number;
  section_id: number;
  title: string;
  description: string | null;
  assessment_type?: "practice" | "daily_exam" | "midterm" | "final" | string;
  target_grade: number;
  is_exam: boolean;
  require_fullscreen?: boolean;
  anti_copy_paste?: boolean;
  duration_minutes: number | null;
  start_at: string | null;
  end_at: string | null;
  maximum_attempt: number;
  passing_score: number | null;
  show_explanation_after_submission?: boolean;
  shuffle_questions?: boolean;
  shuffle_options?: boolean;
};

export type StudentQuestionOption = {
  id: number;
  question_id: number;
  option_text: string;
  is_correct?: boolean;
};

export type StudentQuestion = {
  id: number;
  assessment_id: number;
  type: string;
  prompt: string;
  points: number;
  position: number;
  explanation?: string | null;
  options: StudentQuestionOption[];
};

export type StudentAssessment = StudentAssessmentSummary & {
  questions: StudentQuestion[];
};

export type StudentExamSession = {
  id: number;
  assessment_id: number;
  student_id: number;
  started_at: string;
  expires_at: string;
  submitted_at: string | null;
  status: string;
};

export type StudentDashboard = {
  student: StudentRecord;
  expected_grade: number | null;
  class_update_required: boolean;
  active_semester?: StudentSemester | null;
  courses: StudentCourse[];
};

export type StudentCoursesResponse = {
  data: StudentCourse[];
  expected_grade: number | null;
};

export type StudentCourseDetail = StudentCourse & {
  sections: StudentSection[];
  completed_material_ids?: number[];
  progress_percent?: number;
  is_read_only?: boolean;
  academic_year_id?: number | null;
  class_room_id?: number | null;
};

export type StudentAssessmentResponse = {
  assessment: StudentAssessment;
  can_attempt: boolean;
  exam_session: StudentExamSession | null;
  remaining_seconds: number | null;
  draft_answers?: Record<string, string | number> | null;
};

export type StudentProfileData = {
  classes: StudentClass[];
  questions: Array<{ id: number; code: string; prompt: string; material_keyword: string | null }>;
  saved_answers?: Record<string, number>;
  recommendations: string[];
};

export type StudentSubmission = {
  id: number;
  assessment_id: number;
  student_id: number;
  attempt_no: number;
  submitted_at: string;
  score: number | null;
  status: string;
  feedback: string | null;
  grade_visible?: boolean;
  grades_published?: boolean;
};

export type StudentSubmissionRow = {
  submission_id: number;
  student_id: number;
  student_name: string | null;
  nisn: string | null;
  class_room_id: number | null;
  class_room_name: string | null;
  grade_level: number | null;
  academic_year_id: number | null;
  academic_year_name: string | null;
  subject_id: number | null;
  subject_name: string | null;
  course_id: number | null;
  course_name: string | null;
  teacher_id: number | null;
  teacher_name: string | null;
  assessment_id: number | null;
  assessment_title: string | null;
  assessment_type: string | null;
  attempt_no: number | null;
  submitted_at: string | null;
  score: number | null;
  kktp: number | null;
  kktp_status: string | null;
  is_passed: boolean | null;
  status: string;
  feedback: string | null;
  grade_visible?: boolean;
  grades_published?: boolean;
};

export type StudentSubmissionAnswer = {
  id: number;
  question_id: number;
  question_type: string;
  question_prompt: string;
  question_points: number;
  answer_text: string | null;
  selected_option_text: string | null;
  file_path: string | null;
  file_url: string | null;
  is_correct: boolean | null;
  points_awarded: number | null;
  explanation?: string | null;
};

export type StudentSubmissionDetail = StudentSubmissionRow & {
  answers: StudentSubmissionAnswer[];
};

export type StudentGradeReportSubject = {
  subject_id: number | null;
  subject_name: string | null;
  course_id: number | null;
  course_name: string | null;
  tasks: StudentSubmissionRow[];
  exams: StudentSubmissionRow[];
  tasks_average: number | null;
  exams_average: number | null;
  average_score: number | null;
  final_score: number | null;
  items: StudentSubmissionRow[];
};

export type StudentGradeReport = {
  summary: {
    total_submissions: number;
    graded_count: number;
    overall_average: number | null;
    passed_count: number;
    failed_count: number;
  };
  by_academic_year: Array<{
    academic_year_id: number | null;
    academic_year_name: string;
    average_score: number | null;
    subjects: StudentGradeReportSubject[];
  }>;
};

export type StudentActivityItem = {
  type: "auth" | "material" | "assessment" | string;
  event: string;
  title: string;
  description: string | null;
  course_id?: number | null;
  material_id?: number | null;
  assessment_id?: number | null;
  submission_id?: number | null;
  score?: number | null;
  status?: string | null;
  grade_visible?: boolean;
  grades_published?: boolean;
  occurred_at: string | null;
  date: string | null;
  time: string | null;
};

export type StudentAcademicYearItem = {
  id: number;
  name: string;
  start_year: number | null;
  is_active: boolean;
  expected_grade: number | null;
  class_room: { id: number; name: string; grade_level: number | null } | null;
};

export type StudentAcademicYearsData = {
  active_year: { id: number; name: string; start_year?: number | null; is_active?: boolean } | null;
  active_semester?: StudentSemester | null;
  current_class: StudentClass | null;
  academic_years: StudentAcademicYearItem[];
};

export async function getCurrentStudentUser(): Promise<AuthUser> {
  const response = await apiRequest<{ user: AuthUser }>("me");
  if (!response?.user || response.user.role !== "student") {
    throw new ApiError("Data akun siswa tidak dapat diproses.", 502);
  }
  return response.user;
}

type DataEnvelope<T> = { data: T };

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function required<T>(value: unknown, check: (input: unknown) => input is T, label: string): T {
  if (!check(value)) throw new ApiError(`Data ${label} tidak dapat diproses.`, 502);
  return value;
}

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function toFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

function isNumeric(value: unknown): boolean {
  return toFiniteNumber(value) !== null;
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function isNullableString(value: unknown): value is string | null {
  return value === null || isString(value);
}

function isOptionalNullableString(value: unknown): value is string | null | undefined {
  return value === undefined || isNullableString(value);
}

function isStudentClass(value: unknown): value is StudentClass {
  return isRecord(value) && isNumber(value.id) && isString(value.name) && isNumber(value.grade_level) && typeof value.is_active === "boolean";
}

function isStudentRecord(value: unknown): value is StudentRecord {
  return isRecord(value) && isNumber(value.id) && isString(value.nisn) && isNullableString(value.birth_date) &&
    isNumber(value.cohort_year) && (value.class_room_id === null || isNumber(value.class_room_id)) &&
    typeof value.is_active === "boolean" && typeof value.is_graduated === "boolean" &&
    (value.class_room === null || isStudentClass(value.class_room));
}

function isCourse(value: unknown): value is StudentCourse {
  return isRecord(value) && isNumber(value.id) && (value.teacher_id === null || isNumber(value.teacher_id)) &&
    isString(value.name) && isNullableString(value.description) && isNumber(value.target_grade) && typeof value.is_active === "boolean";
}

function isMaterial(value: unknown): value is StudentMaterial {
  return isRecord(value) && isNumber(value.id) && isNumber(value.section_id) && isString(value.title) &&
    isString(value.type) && isNullableString(value.body) && isNullableString(value.file_path) && isNumber(value.target_grade);
}

function isAssessmentSummary(value: unknown): value is StudentAssessmentSummary {
  return isRecord(value) && isNumber(value.id) && isNumber(value.section_id) && isString(value.title) &&
    isOptionalNullableString(value.description) && isNumber(value.target_grade) && typeof value.is_exam === "boolean" &&
    (value.require_fullscreen === undefined || typeof value.require_fullscreen === "boolean") &&
    (value.anti_copy_paste === undefined || typeof value.anti_copy_paste === "boolean") &&
    (value.duration_minutes === null || value.duration_minutes === undefined || isNumeric(value.duration_minutes)) &&
    isOptionalNullableString(value.start_at) &&
    isOptionalNullableString(value.end_at) && isNumeric(value.maximum_attempt) &&
    (value.passing_score === null || value.passing_score === undefined || isNumeric(value.passing_score)) &&
    (value.show_explanation_after_submission === undefined || typeof value.show_explanation_after_submission === "boolean") &&
    (value.shuffle_questions === undefined || typeof value.shuffle_questions === "boolean") &&
    (value.shuffle_options === undefined || typeof value.shuffle_options === "boolean");
}

function isSection(value: unknown): value is StudentSection {
  return isRecord(value) && isNumber(value.id) && isString(value.title) && isNumber(value.position) &&
    Array.isArray(value.materials) && value.materials.every(isMaterial) &&
    Array.isArray(value.assessments) && value.assessments.every(isAssessmentSummary);
}

function unwrap<T>(response: unknown, check: (value: unknown) => value is T, label: string): T {
  if (!isRecord(response) || !("data" in response)) throw new ApiError(`Data ${label} tidak dapat diproses.`, 502);
  return required(response.data, check, label);
}

export async function getStudentDashboard(): Promise<StudentDashboard> {
  return unwrap(await apiRequest<DataEnvelope<unknown>>("student/dashboard"), (value): value is StudentDashboard =>
    isRecord(value) && isStudentRecord(value.student) &&
    (value.expected_grade === null || isNumber(value.expected_grade)) && typeof value.class_update_required === "boolean" &&
    Array.isArray(value.courses) && value.courses.every(isCourse), "beranda siswa");
}

export async function getStudentCourses(): Promise<StudentCoursesResponse> {
  const response = await apiRequest<unknown>("student/courses");
  if (!isRecord(response) || !Array.isArray(response.data) || !response.data.every(isCourse) ||
    !(response.expected_grade === null || isNumber(response.expected_grade))) {
    throw new ApiError("Daftar mata pelajaran tidak dapat diproses.", 502);
  }
  return response as StudentCoursesResponse;
}

export async function getStudentCourse(courseId: number | string): Promise<StudentCourseDetail> {
  const course = unwrap(await apiRequest<DataEnvelope<unknown>>(`student/courses/${encodeURIComponent(String(courseId))}`), (value): value is StudentCourseDetail =>
    isCourse(value) && Array.isArray(value.sections) && value.sections.every(isSection), "detail mata pelajaran");

  return {
    ...course,
    sections: course.sections.map((section) => ({
      ...section,
      assessments: section.assessments.map((assessment) => normalizeAssessmentSummary(assessment)),
    })),
  };
}

function isQuestionOption(value: unknown): value is StudentQuestionOption {
  return isRecord(value) && isNumber(value.id) && isNumber(value.question_id) && isString(value.option_text);
}

function isQuestion(value: unknown): value is StudentQuestion {
  return isRecord(value) && isNumber(value.id) && isNumber(value.assessment_id) && isString(value.type) &&
    isString(value.prompt) && isNumeric(value.points) && isNumeric(value.position) &&
    isOptionalNullableString(value.explanation) &&
    Array.isArray(value.options) && value.options.every(isQuestionOption);
}

function isAssessment(value: unknown): value is StudentAssessment {
  if (!isAssessmentSummary(value)) return false;
  const questions = (value as Record<string, unknown>).questions;
  return Array.isArray(questions) && questions.every(isQuestion);
}

function isExamSession(value: unknown): value is StudentExamSession {
  return isRecord(value) && isNumber(value.id) && isNumber(value.assessment_id) && isNumber(value.student_id) &&
    isString(value.started_at) && isString(value.expires_at) && isOptionalNullableString(value.submitted_at) && isString(value.status);
}

function normalizeAssessmentSummary<T extends StudentAssessmentSummary>(assessment: T): T {
  return {
    ...assessment,
    description: assessment.description ?? null,
    start_at: assessment.start_at ?? null,
    end_at: assessment.end_at ?? null,
    duration_minutes: assessment.duration_minutes === null || assessment.duration_minutes === undefined
      ? null
      : (toFiniteNumber(assessment.duration_minutes) ?? null),
    maximum_attempt: toFiniteNumber(assessment.maximum_attempt) ?? 1,
    passing_score: assessment.passing_score === null || assessment.passing_score === undefined
      ? null
      : (toFiniteNumber(assessment.passing_score) ?? null),
  };
}

export async function getStudentAssessment(
  assessmentId: number | string,
  options?: { preview?: boolean },
): Promise<StudentAssessmentResponse> {
  const suffix = options?.preview ? "?preview=1" : "";
  const data = unwrap(await apiRequest<DataEnvelope<unknown>>(`student/assessments/${encodeURIComponent(String(assessmentId))}${suffix}`), (value): value is StudentAssessmentResponse =>
    isRecord(value) && isAssessment(value.assessment) && typeof value.can_attempt === "boolean" &&
    (value.exam_session === null || isExamSession(value.exam_session)) &&
    (value.remaining_seconds === null || isNumber(value.remaining_seconds)), "asesmen");

  return {
    ...data,
    assessment: {
      ...normalizeAssessmentSummary(data.assessment),
      questions: data.assessment.questions.map((question) => ({
        ...question,
        points: toFiniteNumber(question.points) ?? 0,
        position: toFiniteNumber(question.position) ?? 0,
      })),
    },
    exam_session: data.exam_session
      ? { ...data.exam_session, submitted_at: data.exam_session.submitted_at ?? null }
      : null,
  };
}

export async function completeStudentMaterial(materialId: number): Promise<void> {
  await apiRequest(`student/materials/${materialId}/complete`, { method: "POST", body: JSON.stringify({}) });
}

export async function enrollStudentCourse(courseId: number): Promise<void> {
  await apiRequest(`student/courses/${courseId}/enroll`, { method: "POST", body: JSON.stringify({}) });
}

export async function submitStudentAssessment(
  assessmentId: number,
  answers: Record<number, string | number>,
  files?: Record<number, File>,
): Promise<StudentSubmission> {
  const hasFiles = Boolean(files && Object.keys(files).length > 0);
  let body: BodyInit;
  if (hasFiles) {
    const formData = new FormData();
    Object.entries(answers).forEach(([questionId, value]) => {
      if (value !== undefined && value !== null && String(value) !== "") {
        formData.append(`answers[${questionId}]`, String(value));
      }
    });
    Object.entries(files || {}).forEach(([questionId, file]) => {
      if (file) formData.append(`files[${questionId}]`, file);
    });
    body = formData;
  } else {
    body = JSON.stringify({ answers });
  }
  const submission = unwrap(await apiRequest<DataEnvelope<unknown>>(`student/assessments/${assessmentId}/submit`, {
    method: "POST",
    body,
  }), (value): value is StudentSubmission => isRecord(value) && isNumber(value.id) && isNumber(value.assessment_id) &&
    isNumber(value.student_id) && isNumber(value.attempt_no) && isString(value.submitted_at) &&
    (value.score === null || value.score === undefined || isNumeric(value.score)) && isString(value.status) &&
    isOptionalNullableString(value.feedback), "hasil asesmen");

  return {
    ...submission,
    score: submission.score === null || submission.score === undefined ? null : (toFiniteNumber(submission.score) ?? null),
    feedback: submission.feedback ?? null,
  };
}

export async function getStudentSubmissions(): Promise<StudentSubmissionRow[]> {
  const response = await apiRequest<DataEnvelope<unknown>>("student/submissions");
  if (!isRecord(response) || !Array.isArray(response.data)) {
    throw new ApiError("Data pengumpulan siswa tidak dapat diproses.", 502);
  }
  return response.data as StudentSubmissionRow[];
}

export async function getStudentSubmissionDetail(submissionId: number | string): Promise<StudentSubmissionDetail> {
  const response = await apiRequest<DataEnvelope<unknown>>(`student/submissions/${encodeURIComponent(String(submissionId))}`);
  if (!isRecord(response) || !isRecord(response.data) || !Array.isArray(response.data.answers)) {
    throw new ApiError("Rincian hasil asesmen tidak dapat diproses.", 502);
  }
  return response.data as StudentSubmissionDetail;
}

export function studentMaterialFileUrl(
  material: Pick<StudentMaterial, "id" | "file_path" | "file_url">,
): string | null {
  if (!material.file_path && !material.file_url) return null;
  if (material.file_path && /^https?:\/\//i.test(material.file_path)) {
    return material.file_url ?? material.file_path;
  }
  return `/api/student/materials/${encodeURIComponent(String(material.id))}/file`;
}

export async function getStudentGradeReport(filters?: { academic_year_id?: number; subject_id?: number }): Promise<StudentGradeReport> {
  const query = new URLSearchParams();
  if (filters?.academic_year_id) query.set("academic_year_id", String(filters.academic_year_id));
  if (filters?.subject_id) query.set("subject_id", String(filters.subject_id));
  const suffix = query.toString() ? `?${query.toString()}` : "";
  const response = await apiRequest<DataEnvelope<unknown>>(`student/grades/report${suffix}`);
  if (!isRecord(response) || !isRecord(response.data)) {
    throw new ApiError("Laporan nilai siswa tidak dapat diproses.", 502);
  }
  return response.data as StudentGradeReport;
}

export async function getStudentActivities(type?: "auth" | "material" | "assessment"): Promise<StudentActivityItem[]> {
  const suffix = type ? `?type=${encodeURIComponent(type)}` : "";
  const response = await apiRequest<DataEnvelope<unknown>>(`student/activities${suffix}`);
  if (!isRecord(response) || !Array.isArray(response.data)) {
    throw new ApiError("Riwayat aktivitas siswa tidak dapat diproses.", 502);
  }
  return response.data as StudentActivityItem[];
}

export async function getStudentAcademicYears(): Promise<StudentAcademicYearsData> {
  const response = await apiRequest<DataEnvelope<unknown>>("student/academic-years");
  if (!isRecord(response) || !isRecord(response.data)) {
    throw new ApiError("Data tahun ajaran siswa tidak dapat diproses.", 502);
  }
  return response.data as StudentAcademicYearsData;
}

export async function saveStudentAssessmentDraft(
  assessmentId: number,
  answers: Record<number, string | number>,
  options?: { keepalive?: boolean },
): Promise<void> {
  await apiRequest(`student/assessments/${assessmentId}/draft`, {
    method: "PUT",
    body: JSON.stringify({ answers }),
    keepalive: options?.keepalive,
  });
}

export async function logStudentExamActivity(examSessionId: number, event: string, detail?: string): Promise<void> {
  await apiRequest(`student/exam-sessions/${examSessionId}/logs`, {
    method: "POST",
    body: JSON.stringify({ event, ...(detail ? { detail } : {}) }),
  });
}

export async function getStudentProfile(): Promise<StudentProfileData> {
  return unwrap(await apiRequest<DataEnvelope<unknown>>("student/profile"), (value): value is StudentProfileData =>
    isRecord(value) && Array.isArray(value.classes) && value.classes.every(isStudentClass) &&
    Array.isArray(value.questions) && value.questions.every((question) => isRecord(question) && isNumber(question.id) &&
      isString(question.code) && isString(question.prompt) && isNullableString(question.material_keyword)) &&
    Array.isArray(value.recommendations) && value.recommendations.every(isString), "profil siswa");
}

export async function updateStudentClass(classRoomId: number) {
  return apiRequest<DataEnvelope<StudentRecord>>("student/profile/class", {
    method: "PUT",
    body: JSON.stringify({ class_room_id: classRoomId }),
  });
}

export async function saveStudentProfiling(answers: Record<number, number>) {
  return apiRequest("student/profile/profiling", {
    method: "PUT",
    body: JSON.stringify({ answers }),
  });
}

export function studentCourseSlug(name: string): string {
  const normalized = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("id-ID");
  if (normalized.includes("ilmu pengetahuan alam")) return "ipa";
  return normalized.replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function getStudentCourseBySlug(slug: string): Promise<StudentCourseDetail> {
  const { data: courses } = await getStudentCourses();
  const course = courses.find((item) => studentCourseSlug(item.name) === slug || String(item.id) === slug);
  if (!course) throw new ApiError("Mata pelajaran tidak ditemukan.", 404);
  return getStudentCourse(course.id);
}
