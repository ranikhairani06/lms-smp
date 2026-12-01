"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, Heading, Badge, Stats, Action, Button, Dialog, Notice } from "./ui";
import { subjectUrl } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherAcademicYears, useTeacherMutation, useTeacherResource } from "./useTeacherApi";
import { courseAllIds, courseClassName, courseClassRoomIds, courseSingleClassName, courseStudentsCountForClass, displayDate, formatAcademicPeriod, normalizeClassLabel, unwrapData, type TeacherAssessment, type TeacherCourse, type TeacherDashboardData, type TeacherGradeReport, type TeacherScheduledExam, type TeacherSubmission } from "./teacher-api";
import { apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";

export default function Dashboard({ name }: { name: string }) {
  const academicYearsRes = useTeacherAcademicYears();
  const [selectedYearId, setSelectedYearId] = useState<number | null>(null);
  const yearQuery = selectedYearId ? `?academic_year_id=${selectedYearId}` : "";
  const dashboard = useTeacherResource<TeacherDashboardData>(`dashboard${yearQuery}`);
  const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const [fetchedCourseDetails, setFetchedCourseDetails] = useState<TeacherCourse[]>([]);
  const [detailsRefresh, setDetailsRefresh] = useState(0);
  const [closing, setClosing] = useState<{ id: number; assessment: TeacherAssessment } | null>(null);
  const [message, setMessage] = useState("");
  useAutoDismiss(message, () => setMessage(""));
  const closeMutation = useTeacherMutation("PUT", "assessments/0", async () => {
    setMessage("Asesmen berhasil ditutup.");
    setClosing(null);
    setDetailsRefresh(n => n + 1);
    await dashboard.reload();
  });

  const repCourseIdsKey = [...new Set((dashboard.data?.courses || []).filter(course => !Array.isArray(course.sections)).map(course => course.id).filter(Boolean))].sort((a, b) => a - b).join(",");
  useEffect(() => {
    const idsToFetch = repCourseIdsKey ? repCourseIdsKey.split(",").map(Number).filter(Boolean) : [];
    if (!idsToFetch.length) return;
    let active = true;
    void Promise.all(
      idsToFetch.map(async id => unwrapData<TeacherCourse>(await apiRequest<unknown>(`teacher/courses/${id}`))),
    ).then(results => {
      if (active) setFetchedCourseDetails(results);
    }).catch(() => undefined);
    return () => { active = false; };
  }, [repCourseIdsKey, detailsRefresh]);

  const courses = dashboard.data?.courses || [];
  const fetchedById = new Map(fetchedCourseDetails.map(course => [course.id, course]));
  const courseDetails = courses.map(course => Array.isArray(course.sections) ? course : fetchedById.get(course.id)).filter((course): course is TeacherCourse => Boolean(course));
  const base = courses[0] ? subjectUrl(String(courses[0].id)) : "/guru/mata-pelajaran";
  const courseCount = dashboard.data?.courses?.length;
  const courseClassIds = new Set(courses.flatMap(course => courseClassRoomIds(course)));
  const reportClasses = (gradeReport.data?.recap_by_class || []).filter(recap => recap.class_room_name && recap.class_room_name !== "Tanpa Rombel");
  const classCount = courseClassIds.size > 0 ? courseClassIds.size : reportClasses.length > 0 ? reportClasses.length : undefined;
  const gradingCount = Array.isArray(dashboard.data?.need_grading)
    ? dashboard.data.need_grading.length
    : typeof dashboard.data?.need_grading === "number" ? dashboard.data.need_grading : undefined;

  const subjectPathForCourse = (course?: TeacherCourse) => {
    return course?.id ? subjectUrl(String(course.id)) : base;
  };

  const seenAssessmentIds = new Set<number>();
  const allAssessments = courseDetails.flatMap(course => {
    const summaryCourse = courses.find(item => item.id === course.id || courseAllIds(item).includes(course.id)) || course;
    const singleClass = courseSingleClassName(course);
    const fallbackStudentsCount = course.students_count ?? courseStudentsCountForClass(summaryCourse, singleClass) ?? summaryCourse.students_count ?? 0;
    const courseBase = subjectPathForCourse(course);
    return (course.sections || []).flatMap(section =>
      (section.assessments || []).flatMap(assessment => {
        if (seenAssessmentIds.has(assessment.id)) return [];
        seenAssessmentIds.add(assessment.id);
        const studentsCount = typeof assessment.audience_students_count === "number"
          ? assessment.audience_students_count
          : fallbackStudentsCount;
        return [{ assessment, course: summaryCourse, detailCourse: course, studentsCount, courseBase }];
      }),
    );
  });

  const submissionRows = submissions.data || [];
  const activeAssessments = allAssessments
    .filter(({ assessment }) => assessment.is_published)
    .slice(0, 5)
    .map(({ assessment, course, detailCourse, studentsCount, courseBase }) => {
      const submittedStudents = new Set(
        submissionRows
          .filter(item => item.assessment?.id === assessment.id && item.status !== "in_progress")
          .map(item => item.student?.id ?? item.id),
      );
      const count = submittedStudents.size;
      const percent = studentsCount > 0 ? Math.min(100, Math.round(count / studentsCount * 100)) : 0;
      const audienceClasses = Array.isArray(assessment.audience_class_room_names) && assessment.audience_class_room_names.length > 0
        ? assessment.audience_class_room_names.map(normalizeClassLabel).filter(Boolean).join(", ")
        : "";
      return {
        id: assessment.id,
        assessment,
        name: assessment.title,
        group: audienceClasses || courseSingleClassName(detailCourse) || courseClassName(course) || `K${assessment.target_grade}`,
        subject: course.teaching_assignment?.subject?.code ? `${course.teaching_assignment.subject.code} · ${course.name}` : course.name,
        percent,
        count: studentsCount > 0 ? `${count} / ${studentsCount} Siswa` : `${count} Pengumpulan`,
        deadline: displayDate(assessment.end_at),
        href: `${courseBase}/asesmen/${assessment.id}/pengumpulan`,
      };
    });

  const pendingMap = new Map<number, { id: number; title: string; files: number; href: string }>();
  submissionRows
    .filter(item => item.status !== "in_progress" && item.status !== "graded" && (item.status === "submitted" || item.status === "auto_submitted" || Boolean(item.is_draft_grade) || typeof item.score !== "number"))
    .forEach(item => {
      const assessmentId = item.assessment?.id;
      if (!assessmentId) return;
      const courseId = item.assessment?.course?.id;
      const course = item.course || item.assessment?.section?.course || courses.find(c => c.id === courseId || (typeof courseId === "number" && courseAllIds(c).includes(courseId)));
      const courseBase = subjectPathForCourse(course);
      const existing = pendingMap.get(assessmentId);
      if (existing) {
        existing.files += 1;
      } else {
        pendingMap.set(assessmentId, {
          id: assessmentId,
          title: item.assessment?.title || `Asesmen #${assessmentId}`,
          files: 1,
          href: `${courseBase}/asesmen/${assessmentId}/pengumpulan`,
        });
      }
    });
  const pendingAssessments = [...pendingMap.values()].slice(0, 5);

  const scheduledExams = Array.isArray(dashboard.data?.scheduled_exams) ? dashboard.data.scheduled_exams : [];
  const nextExam = scheduledExams[0];
  const otherScheduledExams = scheduledExams.slice(1, 4);

  const examStatusTone = (exam?: TeacherScheduledExam) => {
    const status = (exam?.status || "").toLowerCase();
    const label = (exam?.status_label || "").toLowerCase();
    if (status === "ongoing" || label === "berlangsung") return "success";
    if (status === "ended" || label === "selesai") return "muted";
    if (status === "draft" || label === "draft" || label === "draf") return "warning";
    return "info";
  };

  const examClassNames = (exam?: TeacherScheduledExam): string[] => {
    if (!exam) return [];
    if (Array.isArray(exam.class_rooms) && exam.class_rooms.length > 0) {
      const names = [...new Set(exam.class_rooms.map(room => normalizeClassLabel(room?.name)).filter(Boolean))];
      if (names.length > 0) return names;
    }
    if (typeof exam.class_room_names === "string" && exam.class_room_names.trim()) {
      const names = [...new Set(exam.class_room_names.split(",").map(part => normalizeClassLabel(part)).filter(Boolean))];
      if (names.length > 0) return names;
    }
    const single = normalizeClassLabel(exam.class_room?.name);
    if (single) return [single];
    return exam.target_grade ? [`Kelas ${exam.target_grade}`] : [];
  };
  const nextExamClasses = examClassNames(nextExam);
  const nextExamSubject = nextExam?.subject?.name || nextExam?.course_name || "";

  async function confirmCloseAssessment() {
    if (!closing) return;
    const { id, assessment } = closing;
    await closeMutation.run({
      title: assessment.title,
      description: assessment.description ?? null,
      assessment_type: assessment.assessment_type,
      target_grade: assessment.target_grade,
      target_classes: assessment.target_classes ?? null,
      is_exam: Boolean(assessment.is_exam),
      require_fullscreen: Boolean(assessment.require_fullscreen),
      anti_copy_paste: Boolean(assessment.anti_copy_paste),
      allow_late_submission: Boolean(assessment.allow_late_submission),
      late_penalty_per_day: assessment.late_penalty_per_day ?? 0,
      grades_published: Boolean(assessment.grades_published),
      show_explanation_after_submission: Boolean(assessment.show_explanation_after_submission),
      shuffle_questions: Boolean(assessment.shuffle_questions),
      shuffle_options: Boolean(assessment.shuffle_options),
      is_published: false,
      duration_minutes: assessment.duration_minutes,
      start_at: assessment.start_at ?? null,
      end_at: assessment.end_at,
      maximum_attempt: assessment.maximum_attempt ?? 1,
      passing_score: assessment.passing_score ?? null,
    }, `assessments/${id}`);
  }

  const hasPeriod = Boolean(dashboard.data?.academic_year || dashboard.data?.semester);
  const academicYears = academicYearsRes.data?.academic_years || [];
  const activeAcademicYearId = selectedYearId ?? dashboard.data?.academic_year?.id ?? academicYearsRes.data?.active_academic_year_id ?? undefined;

  return <div className="tg-dashboard">
    <Heading hero title={`Selamat datang, ${name}!`} description="Kelola pembelajaran dan asesmen siswa" action={<div className="tg-inline">
      {academicYears.length > 1 && (
        <select aria-label="Pilih Tahun Ajaran" value={activeAcademicYearId ?? ""} onChange={event => setSelectedYearId(event.target.value ? Number(event.target.value) : null)}>
          {academicYears.map(year => <option key={year.id} value={year.id}>{year.name}{year.is_active ? " (Aktif)" : ""}</option>)}
        </select>
      )}
      {hasPeriod && <Badge><Solar name="calendar" />{formatAcademicPeriod(dashboard.data?.academic_year, dashboard.data?.semester)}</Badge>}
    </div>} />

    <Stats items={[
      { label: "Mata Pelajaran Diampu", value: courseCount ?? "—", note: "", icon: "book-2" },
      { label: "Total Kelas Diampu", value: classCount ?? "—", note: "", icon: "users-group-rounded" },
      { label: "Perlu Dinilai", value: gradingCount ?? "—", note: "", icon: "clipboard-text", warning: true },
    ]} />

    {(dashboard.loading || dashboard.error || submissions.error || gradeReport.error || closeMutation.error || message) && (
      <Notice tone={dashboard.error || submissions.error || gradeReport.error || closeMutation.error ? "error" : "info"}>
        {dashboard.error || submissions.error || gradeReport.error || closeMutation.error || message || "Memuat data beranda..."}
      </Notice>
    )}

    <div className="tg-columns">
      <div className="tg-stack">
        <Card title="Asesmen & Kuis Aktif">
          {activeAssessments.map(item => <div className="tg-subcard tg-assessment" key={item.id}>
            <div className="tg-between tg-assessment-heading">
              <div className="tg-row tg-assessment-title">
                <span className="tg-class-tile">{item.group}</span>
                <div><h3>{item.name}</h3><p className="tg-small">{item.subject}</p></div>
              </div>
              <Badge tone="warning"><Solar name="clock-circle" />Batas: {item.deadline}</Badge>
            </div>
            <div className="tg-progress">
              <div className="tg-between tg-small"><span>Progres Pengumpulan</span><strong>{item.count}</strong></div>
              <div className="tg-track" role="progressbar" aria-label={`Progres pengumpulan ${item.name}`} aria-valuenow={item.percent} aria-valuemin={0} aria-valuemax={100}>
                <span style={{ width: `${item.percent}%` }} />
              </div>
            </div>
            <div className="tg-actions tg-assessment-actions">
              <Action href={item.href} secondary><Solar name="eye" />Pantau</Action>
              <Button tone="danger" onClick={() => setClosing({ id: item.id, assessment: item.assessment })}>Tutup</Button>
            </div>
          </div>)}
          {!activeAssessments.length && !dashboard.loading && <p className="tg-small">Belum ada asesmen atau kuis aktif.</p>}
        </Card>

        <Card title="Menunggu Penilaian">
          {pendingAssessments.map((item, index) => <div className="tg-subcard tg-pending" key={item.id}>
            <span className={`tg-pending-icon tg-pending-icon-${index}`}><Solar name={index === 0 ? "clipboard-check" : "pen-new-square"} /></span>
            <div className="tg-pending-copy"><h3>{item.title}</h3><p className="tg-small"><Solar name="document-text" />{item.files} berkas</p></div>
            <Action href={item.href}>Nilai Sekarang <Solar name="arrow-right" /></Action>
          </div>)}
          {!pendingAssessments.length && !submissions.loading && <p className="tg-small">Tidak ada pengumpulan yang menunggu penilaian.</p>}
        </Card>
      </div>

      <aside className="tg-stack">
        <Card title="Ujian Terjadwal" action={<Badge tone={nextExam ? examStatusTone(nextExam) : "muted"}>{nextExam?.status_label || "Terjadwal"}</Badge>}>
          {nextExam ? (
            <div className="tg-stack">
              <div className="tg-subcard tg-soft tg-exam">
                <h3><span className="tg-exam-icon"><Solar name="documents" /></span>{nextExam.title}</h3>
                {nextExamSubject && <p className="tg-small">{nextExamSubject}</p>}
                <p className="tg-small">
                  <span><Solar name="calendar" />{displayDate(nextExam.start_at || nextExam.end_at)}</span>
                  <span><Solar name="clock-circle" />Durasi: {typeof nextExam.duration_minutes === "number" ? `${nextExam.duration_minutes} menit` : "—"}</span>
                </p>
                <div className="tg-exam-classes">
                  <span>Rombongan Belajar Peserta:</span>
                  <div className="tg-inline" style={{ flexWrap: "wrap", gap: "var(--space-xs)" }}>
                    {nextExamClasses.length > 0 ? nextExamClasses.map(group => <Badge key={group}>{group}</Badge>) : "—"}
                  </div>
                </div>
              </div>
              {otherScheduledExams.length > 0 && (
                <div className="tg-stack">
                  {otherScheduledExams.map(exam => (
                    <Link key={exam.id} href={exam.course_id ? subjectUrl(String(exam.course_id)) : "/guru/mata-pelajaran"} className="tg-subcard tg-between">
                      <div>
                        <strong>{exam.title}</strong>
                        <p className="tg-small">{displayDate(exam.start_at || exam.end_at)}</p>
                      </div>
                      <Badge tone={examStatusTone(exam)}>{exam.status_label || "Terjadwal"}</Badge>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <p className="tg-small">{dashboard.loading ? "Memuat jadwal ujian..." : "Belum ada ujian terjadwal."}</p>
          )}
        </Card>
      </aside>
    </div>

    {closing && <Dialog title="Tutup asesmen ini?" onClose={() => setClosing(null)}><p>Asesmen <strong>{closing.assessment.title}</strong> akan diubah statusnya menjadi tidak diterbitkan (ditutup).</p><div className="tg-actions"><Button tone="outline" onClick={() => setClosing(null)}>Batal</Button><Button tone="danger" disabled={closeMutation.loading} onClick={() => void confirmCloseAssessment()}>{closeMutation.loading ? "Menutup..." : "Tutup Asesmen"}</Button></div></Dialog>}
  </div>;
}
