"use client";

import Link from "next/link";
import { Card, Heading, Badge, Stats, Action, Notice } from "./ui";
import { subjectUrl } from "./data";
import { Solar } from "../../siswa/_components/icon";
import { useTeacherResource } from "./useTeacherApi";
import { courseAllIds, courseClassRoomIds, displayDate, formatAcademicPeriod, normalizeClassLabel, type TeacherCourse, type TeacherDashboardData, type TeacherGradeReport, type TeacherScheduledExam, type TeacherSubmission } from "./teacher-api";

export default function Dashboard({ name }: { name: string }) {
  const dashboard = useTeacherResource<TeacherDashboardData>("dashboard");
  const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const gradeReport = useTeacherResource<TeacherGradeReport>("grades/report");
  const courses = dashboard.data?.courses || [];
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

  const submissionRows = submissions.data || [];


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

  const hasPeriod = Boolean(dashboard.data?.academic_year || dashboard.data?.semester);

  return <div className="tg-dashboard">
    <Heading hero title={`Selamat datang, ${name}!`} description="Kelola pembelajaran dan asesmen siswa" action={hasPeriod ? <Badge><Solar name="calendar" />{formatAcademicPeriod(dashboard.data?.academic_year, dashboard.data?.semester)}</Badge> : undefined} />

    <Stats items={[
      { label: "Mata Pelajaran Diampu", value: courseCount ?? "—", note: "", icon: "book-2" },
      { label: "Total Kelas Diampu", value: classCount ?? "—", note: "", icon: "users-group-rounded" },
      { label: "Perlu Dinilai", value: gradingCount ?? "—", note: "", icon: "clipboard-text", warning: true },
    ]} />

    {(dashboard.loading || dashboard.error || submissions.error || gradeReport.error) && (
      <Notice tone={dashboard.error || submissions.error || gradeReport.error ? "error" : "info"}>
        {dashboard.error || submissions.error || gradeReport.error || "Memuat data beranda..."}
      </Notice>
    )}

    <div className="tg-columns">
      <div className="tg-stack">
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
                    <Link key={exam.id} href={exam.course_id ? subjectUrl(String(exam.course_id)) : "/guru/mata-pelajaran"} className="tg-subcard tg-dashboard-scheduled-exam">
                      <div className="tg-dashboard-scheduled-exam-copy">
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

  </div>;
}
