import type { Subject } from "./data";
import { apiRequest, formatFieldErrors } from "@/lib/api";

export type TeacherSection = {
  id: number;
  title: string;
  position?: number;
  materials?: TeacherMaterial[];
  assessments?: TeacherAssessment[];
};
export type TeacherMaterial = {
  id: number;
  title: string;
  description?: string | null;
  type: string;
  target_grade: number;
  target_classes?: string[] | null;
  is_published?: boolean;
  body?: string | null;
  file_path?: string | null;
  file_name?: string | null;
  original_name?: string | null;
  completed_students_count?: number;
  total_students_count?: number;
  created_at?: string;
};
export type TeacherQuestion = { id: number; type: string; prompt: string; points: number; position?: number; correct_answer?: string | boolean | null; explanation?: string | null; options?: { id?: number; text?: string; option_text?: string; is_correct?: boolean }[] };
export type TeacherAssessment = {
  id: number;
  title: string;
  assessment_type: "practice" | "midterm" | "final" | "daily_exam";
  target_grade: number;
  target_classes?: string[] | null;
  is_exam?: boolean;
  is_published: boolean;
  require_fullscreen?: boolean;
  anti_copy_paste?: boolean;
  allow_late_submission?: boolean;
  late_penalty_per_day?: number | null;
  grades_published?: boolean;
  grades_published_at?: string | null;
  duration_minutes: number;
  end_at: string;
  passing_score?: number | null;
  start_at?: string | null;
  description?: string | null;
  section_id?: number;
  material_id?: number | null;
  maximum_attempt?: number;
  show_explanation_after_submission?: boolean;
  shuffle_questions?: boolean;
  shuffle_options?: boolean;
  audience_students_count?: number | null;
  audience_class_room_names?: string[] | null;
  questions?: TeacherQuestion[];
  course?: { id?: number; name?: string };
};
export type TeacherAssessmentType = TeacherAssessment["assessment_type"];
export type TeacherAcademicYear = {
  id: number;
  name: string;
  start_year?: number | null;
  is_active?: boolean;
  courses_count?: number;
  semesters?: TeacherSemester[];
};
export type TeacherSemester = {
  id: number;
  semester_number?: number | null;
  name: string;
  start_date?: string | null;
  end_date?: string | null;
  is_active?: boolean;
};
export type TeacherAcademicYearsResponse = {
  active_academic_year_id?: number | null;
  active_semester?: TeacherSemester | null;
  academic_years: TeacherAcademicYear[];
};
export type TeacherActivityItem = {
  id: number;
  event: string;
  module: string;
  module_label?: string | null;
  status?: string | null;
  status_label?: string | null;
  description?: string | null;
  entity_type?: string | null;
  entity_id?: number | null;
  occurred_at?: string | null;
};
export type TeacherActivitiesResponse = {
  data: TeacherActivityItem[];
  meta?: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
};
export type TeacherClassRoom = {
  id: number;
  name: string;
  grade_level?: number | null;
  academic_year_id?: number | null;
};
export type TeacherSyllabus = {
  id?: number;
  course_id?: number;
  cp_code?: string | null;
  cp_description?: string | null;
  phase?: string | null;
};
export type TeacherLearningObjective = {
  id: number;
  course_id?: number;
  code: string;
  title: string;
  description?: string | null;
  jp_hours?: number | null;
  semester_number?: number | null;
  position?: number | null;
  status?: "planned" | "in_progress" | "completed" | string;
};
export type TeacherSyllabusResponse = {
  course_id: number;
  syllabus?: TeacherSyllabus | null;
  learning_objectives?: TeacherLearningObjective[];
};
export type TeacherSchedule = {
  id: number;
  course_id?: number;
  class_room_id?: number | null;
  day_of_week: number;
  day_name?: string | null;
  start_time: string;
  end_time: string;
  room_name?: string | null;
  notes?: string | null;
  course_name?: string | null;
  class_room_name?: string | null;
  subject_name?: string | null;
  subject_code?: string | null;
};
export type TeacherClassAgenda = {
  id: number;
  class_room_id?: number | null;
  course_id?: number | null;
  title: string;
  description?: string | null;
  scheduled_at: string;
  end_at?: string | null;
  agenda_type?: "learning" | "exam" | "assignment" | "event" | string;
  room_name?: string | null;
  status?: string | null;
};
export type TeacherClassSummary = {
  id: number;
  name: string;
  grade_level?: number | null;
  room_name?: string | null;
  homeroom_teacher?: { id?: number; nip?: string | null; name?: string | null } | null;
  students_count?: number;
  courses?: { id?: number; name?: string; subject_code?: string | null }[];
  schedules?: TeacherSchedule[];
  next_agenda?: TeacherClassAgenda | null;
};
export type TeacherGradeLedgerComponent = {
  key: string;
  label: string;
};
export type TeacherGradeLedgerComponentDetail = {
  component_key?: string;
  component_label?: string;
  score?: number | null;
  notes?: string | null;
};
export type TeacherGradeLedgerStudent = {
  student_id: number;
  attendance_number?: number | string | null;
  nisn?: string | null;
  name?: string | null;
  gender?: string | null;
  class_room_name?: string | null;
  components?: Record<string, number | null>;
  component_details?: Record<string, TeacherGradeLedgerComponentDetail>;
  average_score?: number | null;
  predicate?: string | null;
};
export type TeacherGradeLedger = {
  course_id: number;
  course_name?: string | null;
  class_room_name?: string | null;
  kktp?: number | null;
  components: (TeacherGradeLedgerComponent | string)[];
  students: TeacherGradeLedgerStudent[];
};
export type TeacherTroubledModule = {
  id?: number;
  type?: string;
  title: string;
  completion_percent?: number | null;
  average_score?: number | null;
  pass_rate_percent?: number | null;
  troubled_students_count?: number | null;
  reason?: string | null;
};
export type TeacherCourseDiagnostics = {
  total_students?: number;
  materials?: TeacherTroubledModule[];
  assessments?: TeacherTroubledModule[];
  troubled_modules?: TeacherTroubledModule[];
};
export type TeacherAssessmentQuestionDiagnostic = {
  question_id: number;
  position?: number | null;
  type?: string;
  prompt: string;
  points?: number;
  total_answered?: number;
  correct_count?: number;
  ungraded_count?: number;
  average_score?: number | null;
  mastery_percent?: number | null;
  difficulty_level?: string | null;
};
export type TeacherAssessmentDiagnostics = {
  assessment_id: number;
  title?: string | null;
  grades_published?: boolean;
  grades_published_at?: string | null;
  summary?: Record<string, unknown>;
  questions?: TeacherAssessmentQuestionDiagnostic[];
};
export type TeacherNotification = {
  id: number;
  type?: string | null;
  title: string;
  message?: string | null;
  body?: string | null;
  href?: string | null;
  data?: Record<string, unknown> | null;
  read_at?: string | null;
  is_read?: boolean;
  created_at?: string | null;
};
export type TeacherCourseClass = {
  course_id: number;
  class_room_id?: number | null;
  class_room_name?: string | null;
  room_name?: string | null;
  homeroom_teacher?: { id?: number; nip?: string | null; name?: string | null } | null;
  students_count?: number;
};
export type TeacherCourse = {
  id: number;
  course_ids?: number[];
  name: string;
  description?: string | null;
  class_room_id?: number | null;
  class_room_ids?: number[];
  class_room_names?: string | null;
  class_room?: TeacherClassRoom | null;
  class_rooms?: TeacherClassRoom[];
  course_classes?: TeacherCourseClass[];
  teaching_assignment?: { id?: number; subject?: { id: number; code?: string; name?: string } | null } | null;
  academic_year?: TeacherAcademicYear | null;
  target_grade?: number | null;
  is_active?: boolean;
  students_count?: number;
  materials_count?: number;
  material_progress_percent?: number | null;
  last_updated_at?: string | null;
  syllabus?: TeacherSyllabus | null;
  learning_objectives?: TeacherLearningObjective[];
  teaching_schedules?: TeacherSchedule[];
  sections?: TeacherSection[];
};
export type TeacherCoursesResponse = {
  data?: TeacherCourse[];
  academic_year?: TeacherAcademicYear | null;
  semester?: TeacherSemester | null;
};
export type TeacherScheduledExam = {
  id: number;
  title: string;
  description?: string | null;
  assessment_type?: string;
  is_exam?: boolean;
  is_published?: boolean;
  target_grade?: number | null;
  duration_minutes?: number | null;
  start_at?: string | null;
  end_at?: string | null;
  status?: "upcoming" | "ongoing" | "ended" | "draft" | string;
  status_label?: string | null;
  questions_count?: number;
  course_id?: number | null;
  course_name?: string | null;
  section_id?: number | null;
  section_title?: string | null;
  subject?: { id: number; code?: string; name?: string } | null;
  class_room?: TeacherClassRoom | null;
  class_rooms?: TeacherClassRoom[];
  class_room_names?: string | null;
};
export type TeacherDashboardData = {
  courses?: TeacherCourse[];
  scheduled_exams?: TeacherScheduledExam[];
  need_grading?: unknown;
  alerts?: unknown[] | { submissions_need_grading?: number };
  academic_year?: TeacherAcademicYear | null;
  semester?: TeacherSemester | null;
};
export type TeacherSubmissionAnswer = {
  id: number;
  submission_id?: number;
  question_id: number;
  answer_text?: string | null;
  file_path?: string | null;
  file_url?: string | null;
  is_correct?: boolean | null;
  points_awarded?: number | null;
  question?: TeacherQuestion | null;
};
export type TeacherRubricScore = {
  question_id?: number;
  criteria?: string;
  score?: number;
  max_score?: number;
  comment?: string;
};
export type TeacherSubmission = {
  id: number;
  status?: "in_progress" | "submitted" | "graded" | "auto_submitted" | string;
  created_at?: string;
  submitted_at?: string | null;
  score?: number | null;
  feedback?: string | null;
  is_draft_grade?: boolean;
  rubric_scores?: TeacherRubricScore[] | null;
  kktp_status?: "tuntas" | "belum_tuntas" | "belum_dinilai" | "tidak_ada_kktp" | string;
  student?: {
    id: number;
    nisn?: string;
    attendance_number?: number | string | null;
    gender?: string | null;
    user?: { name?: string };
    class_room?: { id?: number; name?: string } | null;
  };
  assessment?: TeacherAssessment & { section?: { course?: TeacherCourse } };
  course?: TeacherCourse;
  answers?: TeacherSubmissionAnswer[];
};
export type TeacherCourseProgressStudent = {
  student_id: number;
  name: string | null;
  nisn: string | null;
  class_room: string | null;
  materials_completed: number;
  progress_percent: number;
  submissions_count: number;
  attempts_count?: number;
  graded_count: number;
  assessment_progress_percent?: number;
};
export type TeacherCourseProgress = {
  course_id: number;
  course_name: string;
  materials_total: number;
  assessments_total: number;
  students: TeacherCourseProgressStudent[];
};
export type TeacherGradeReportClassRecap = {
  class_room_id: number | null;
  class_room_name: string;
  grade_level: number | null;
  total_submissions: number;
  graded_count: number;
  draft_count?: number;
  pending_grading_count: number;
  average_score: number | null;
  highest_score: number | null;
  lowest_score: number | null;
  passed_count: number;
  failed_count: number;
  pass_rate_percent: number | null;
};
export type TeacherGradeReportRow = {
  submission_id: number;
  student_id: number;
  student_name: string | null;
  nisn: string | null;
  class_room_id: number | null;
  class_room_name: string;
  grade_level: number | null;
  academic_year_id: number | null;
  academic_year_name: string | null;
  subject_id: number | null;
  subject_name: string | null;
  course_id: number | null;
  owner_course_id?: number | null;
  course_name: string | null;
  teacher_id: number | null;
  teacher_name: string | null;
  assessment_id: number | null;
  assessment_title: string | null;
  assessment_type: string | null;
  attempt_no: number | null;
  submitted_at: string | null;
  score: number | null;
  is_draft_grade?: boolean;
  kktp: number | null;
  kktp_status: string;
  is_passed: boolean | null;
  status: string;
  feedback: string | null;
};
export type TeacherGradeReport = {
  summary: {
    total_submissions: number;
    graded_count: number;
    draft_count?: number;
    passed_count: number;
    failed_count: number;
  };
  recap_by_class: TeacherGradeReportClassRecap[];
  submissions: TeacherGradeReportRow[];
};

export function submissionClassName(submission: TeacherSubmission) {
  return submission.student?.class_room?.name?.replace(/^Kelas\s+/i, "") || "";
}

export function submissionStudentName(submission: TeacherSubmission) {
  return submission.student?.user?.name || "—";
}

export function submissionStudentNumber(submission: TeacherSubmission) {
  return submission.student?.nisn || "—";
}

const roman = (grade: string) => ({ "7": "vii", "8": "viii", "9": "ix" }[grade] || "");
function normalized(value: string) { return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim(); }

// Existing URLs may use either numeric course IDs (preferred, dynamic) or legacy friendly slugs.
export function courseForSubject(courses: TeacherCourse[], subject: Subject) {
  if (/^\d+$/.test(subject.id)) {
    const numericId = Number(subject.id);
    return courses.find(course => course.id === numericId || courseAllIds(course).includes(numericId));
  }
  const match = subject.id.match(/^(.*)-(7|8|9)$/);
  if (!match) return undefined;
  const [, subjectSlug, grade] = match;
  const terms = subjectSlug.split("-").filter(Boolean);
  const romanGrade = roman(grade);
  const matches = courses.filter(course => {
    const name = normalized(course.name);
    const hasSubject = terms.every(term => name.includes(term));
    const hasGrade = new RegExp(`(^| )(${grade}|${romanGrade})( |$)`, "i").test(name);
    return hasSubject && hasGrade;
  });
  return matches.length === 1 ? matches[0] : undefined;
}

export function gradeFromSubject(subject: Subject) {
  const match = subject.id.match(/-(7|8|9)$/);
  return match ? Number(match[1]) : undefined;
}

export function gradeFromCourseOrSubject(course: TeacherCourse | null | undefined, subject: Subject): number | undefined {
  if (course?.target_grade && [7, 8, 9].includes(Number(course.target_grade))) return Number(course.target_grade);
  if (course?.class_room?.grade_level && [7, 8, 9].includes(Number(course.class_room.grade_level))) return Number(course.class_room.grade_level);
  const firstRoomGrade = Array.isArray(course?.class_rooms)
    ? course.class_rooms.find(room => room?.grade_level && [7, 8, 9].includes(Number(room.grade_level)))?.grade_level
    : undefined;
  if (firstRoomGrade) return Number(firstRoomGrade);
  if (course?.name) {
    const match = normalized(course.name).match(/(^| )(7|8|9|vii|viii|ix)( |$)/i);
    if (match) {
      const token = match[2].toLowerCase();
      if (token === "7" || token === "vii") return 7;
      if (token === "8" || token === "viii") return 8;
      if (token === "9" || token === "ix") return 9;
    }
  }
  return gradeFromSubject(subject);
}

export function formatSemesterName(semester?: { name?: string | null } | null) {
  const raw = semester?.name?.trim();
  if (!raw) return "Semester —";
  return /^semester\b/i.test(raw) ? raw : `Semester ${raw}`;
}

export function formatAcademicPeriod(academicYear?: { name?: string | null } | null, semester?: { name?: string | null } | null) {
  const yearLabel = academicYear?.name?.trim() ? `Tahun Ajaran ${academicYear.name.trim()}` : "Tahun Ajaran —";
  return `${yearLabel} • ${formatSemesterName(semester)}`;
}

export function normalizeClassLabel(name?: unknown) {
  return typeof name === "string" ? name.replace(/^Kelas\s+/i, "").trim() : "";
}

export function courseClassNames(course?: TeacherCourse | null): string[] {
  if (!course) return [];
  if (Array.isArray(course.class_rooms) && course.class_rooms.length > 0) {
    const names = [...new Set(course.class_rooms.map(room => normalizeClassLabel(room?.name)).filter(Boolean))];
    if (names.length > 0) return names;
  }
  if (typeof course.class_room_names === "string" && course.class_room_names.trim()) {
    const names = [...new Set(course.class_room_names.split(",").map(part => normalizeClassLabel(part)).filter(Boolean))];
    if (names.length > 0) return names;
  }
  if (Array.isArray(course.course_classes) && course.course_classes.length > 0) {
    const names = [...new Set(course.course_classes.map(item => normalizeClassLabel(item?.class_room_name)).filter(Boolean))];
    if (names.length > 0) return names;
  }
  const single = normalizeClassLabel(course.class_room?.name);
  return single ? [single] : [];
}

export function courseSingleClassName(course?: TeacherCourse | null): string {
  return normalizeClassLabel(course?.class_room?.name) || courseClassNames(course)[0] || "";
}

export function courseClassName(course?: TeacherCourse | null) {
  const names = courseClassNames(course);
  return names.length > 0 ? names.join(", ") : "";
}

export function courseClassRoomIds(course?: TeacherCourse | null): number[] {
  if (!course) return [];
  if (Array.isArray(course.class_room_ids) && course.class_room_ids.length > 0) {
    const ids = [...new Set(course.class_room_ids.filter((id): id is number => typeof id === "number"))];
    if (ids.length > 0) return ids;
  }
  if (Array.isArray(course.class_rooms) && course.class_rooms.length > 0) {
    const ids = [...new Set(course.class_rooms.map(room => room?.id).filter((id): id is number => typeof id === "number"))];
    if (ids.length > 0) return ids;
  }
  if (Array.isArray(course.course_classes) && course.course_classes.length > 0) {
    const ids = [...new Set(course.course_classes.map(item => item?.class_room_id).filter((id): id is number => typeof id === "number"))];
    if (ids.length > 0) return ids;
  }
  const single = course.class_room?.id ?? course.class_room_id;
  return typeof single === "number" ? [single] : [];
}

export function courseAllIds(course?: TeacherCourse | null): number[] {
  if (!course) return [];
  if (Array.isArray(course.course_ids) && course.course_ids.length > 0) {
    const ids = [...new Set(course.course_ids.filter((id): id is number => typeof id === "number"))];
    if (ids.length > 0) return ids;
  }
  if (Array.isArray(course.course_classes) && course.course_classes.length > 0) {
    const ids = [...new Set(course.course_classes.map(item => item?.course_id).filter((id): id is number => typeof id === "number"))];
    if (ids.length > 0) return ids;
  }
  return typeof course.id === "number" ? [course.id] : [];
}

export function courseHasClass(course: TeacherCourse | null | undefined, className: string): boolean {
  const target = normalizeClassLabel(className);
  return Boolean(target) && courseClassNames(course).includes(target);
}

export function courseStudentsCountForClass(course: TeacherCourse | null | undefined, className: string): number | undefined {
  if (!course) return undefined;
  const target = normalizeClassLabel(className);
  if (!target) return undefined;
  const matched = Array.isArray(course.course_classes)
    ? course.course_classes.find(item => normalizeClassLabel(item?.class_room_name) === target)
    : undefined;
  if (matched && typeof matched.students_count === "number") return matched.students_count;
  if (normalizeClassLabel(course.class_room?.name) === target && typeof course.students_count === "number") {
    return course.students_count;
  }
  return undefined;
}

export function collectCourseClassStudentCounts(courses: (TeacherCourse | null | undefined)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  courses.forEach(course => {
    if (!course) return;
    if (Array.isArray(course.course_classes) && course.course_classes.length > 0) {
      course.course_classes.forEach(item => {
        const name = normalizeClassLabel(item?.class_room_name);
        if (name && typeof item?.students_count === "number") {
          counts[name] = Math.max(counts[name] || 0, item.students_count);
        }
      });
    } else {
      const name = courseSingleClassName(course);
      if (name && typeof course.students_count === "number") {
        counts[name] = Math.max(counts[name] || 0, course.students_count);
      }
    }
  });
  return counts;
}

export function subjectFromCourse(course: TeacherCourse): Subject {
  return {
    id: String(course.id),
    code: course.teaching_assignment?.subject?.code || "—",
    name: course.name,
    description: course.description || "",
    classes: courseClassNames(course),
    students: course.students_count ?? 0,
    sessions: null,
    progress: typeof course.material_progress_percent === "number" ? Math.round(course.material_progress_percent) : null,
    target: null,
  };
}

export function unwrapData<T>(response: unknown): T {
  return response && typeof response === "object" && "data" in response
    ? (response as { data: T }).data
    : response as T;
}

export function fieldErrorMessage(errors: Record<string, string[]>) {
  return formatFieldErrors(errors) ?? "";
}

const courseSectionIds = new Map<number, number>();
const courseSectionRequests = new Map<number, Promise<number>>();

export async function ensureTeacherCourseSection(courseId: number, courseName: string, sections: TeacherSection[]) {
  if (sections.length >= 1) {
    courseSectionIds.set(courseId, sections[0].id);
    return sections[0].id;
  }
  const savedId = courseSectionIds.get(courseId);
  if (savedId) return savedId;
  const pendingRequest = courseSectionRequests.get(courseId);
  if (pendingRequest) return pendingRequest;
  const title = courseName.trim().slice(0, 255);
  if (!title) throw new Error("Nama mata pelajaran belum tersedia sehingga bagian materi belum dapat dibuat.");
  const request = apiRequest<{ data?: { id?: number } }>(`teacher/courses/${courseId}/sections`, {
    method: "POST",
    body: JSON.stringify({ title }),
  }).then(response => {
    const id = response?.data?.id;
    if (!id) throw new Error("Bagian materi belum dapat dibuat.");
    courseSectionIds.set(courseId, id);
    return id;
  }).finally(() => {
    courseSectionRequests.delete(courseId);
  });
  courseSectionRequests.set(courseId, request);
  return request;
}

const assessmentTypeByUiLabel: Record<string, TeacherAssessmentType> = {
  Latihan: "practice",
  Kuis: "daily_exam",
  Tugas: "practice",
  "Tugas & Kuis Campuran": "practice",
  UTS: "midterm",
  UAS: "final",
  "Ujian Harian": "daily_exam",
};

export function assessmentTypeForUiLabel(label: string) {
  return assessmentTypeByUiLabel[label];
}

export function formatMaterialFileLabel(material: Pick<TeacherMaterial, "type" | "file_path" | "file_name" | "original_name">): string {
  const explicitName = material.original_name?.trim() || material.file_name?.trim();
  if (explicitName) return explicitName;
  if (!material.file_path) {
    return material.type === "text" ? "Materi Teks" : material.type.toUpperCase();
  }
  const baseName = material.file_path.split(/[\\/]/).pop()?.split("?")[0] || "";
  const extMatch = baseName.match(/\.([a-z0-9]+)$/i);
  const ext = extMatch ? extMatch[1].toUpperCase() : "";
  const isHashedFilename = /^[A-Za-z0-9]{28,}\.[a-z0-9]+$/i.test(baseName);
  if (baseName && !isHashedFilename) return baseName;
  if (ext === "PDF" || material.type === "pdf") return "Dokumen PDF";
  if (material.type === "video") return ext ? `Video (${ext})` : "Video";
  if (material.type === "audio") return ext ? `Audio (${ext})` : "Audio";
  if (["JPG", "JPEG", "PNG", "GIF", "WEBP"].includes(ext)) return `Gambar (${ext})`;
  return ext ? `Berkas (${ext})` : "Berkas Digital";
}

export function displayDate(value?: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

export type TeacherGradesExportFilterValue = string | number | (string | number)[] | undefined;

async function downloadTeacherBinaryExcel(urlPath: string, fallbackFilename: string, fallbackErrorMessage: string) {
  const response = await fetch(urlPath, {
    method: "GET",
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string } | null;
    throw new Error(payload?.message || fallbackErrorMessage);
  }
  const blob = await response.blob();
  const disposition = response.headers.get("content-disposition") || "";
  const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
  const filename = match?.[1] ? decodeURIComponent(match[1]) : fallbackFilename;
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function downloadTeacherGradesExport(filters: Record<string, TeacherGradesExportFilterValue> = {}, fallbackFilename = "rekap_nilai.xlsx") {
  const query = new URLSearchParams();
  Object.entries(filters).forEach(([key, value]) => {
    if (Array.isArray(value)) {
      const paramKey = key.endsWith("[]") ? key : `${key}[]`;
      value.forEach(item => {
        if (item !== undefined && item !== null && String(item) !== "") query.append(paramKey, String(item));
      });
    } else if (value !== undefined && value !== null && String(value) !== "") {
      query.set(key, String(value));
    }
  });
  const suffix = query.toString() ? `?${query.toString()}` : "";
  await downloadTeacherBinaryExcel(`/api/teacher/grades/export${suffix}`, fallbackFilename, "Rekap nilai Excel belum dapat diunduh.");
}

export async function downloadTeacherGradeLedgerExport(courseId: number, fallbackFilename = "buku_nilai.xlsx") {
  await downloadTeacherBinaryExcel(`/api/teacher/courses/${courseId}/grade-ledger/export`, fallbackFilename, "Buku nilai Excel belum dapat diunduh.");
}

export async function downloadTeacherSchedulesExport(fallbackFilename = "rekap_jadwal_mengajar.xlsx") {
  await downloadTeacherBinaryExcel("/api/teacher/schedules/export", fallbackFilename, "Rekap jadwal mengajar Excel belum dapat diunduh.");
}
