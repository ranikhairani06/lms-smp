import { notFound } from "next/navigation";
import { requireUser } from "@/lib/backend";
import { subjects, type Subject } from "../_components/data";
import { SubjectList, SubjectSummary, MaterialList, AssessmentList } from "../_components/subjects";
import { MaterialEditor, AssessmentEditor } from "../_components/editors";
import { Submissions, Grading, AssessmentAnalysis } from "../_components/assessment-results";
import { ClassDetail, Gradebook, StudentProgress } from "../_components/classes";
import { ResultsExport, Notifications, TeacherActivities, TeacherProfile } from "../_components/account-screens";

function resolveSubject(id?: string): Subject | null {
  if (!id) return null;
  const legacy = subjects.find(value => value.id === id);
  if (legacy) return legacy;
  if (/^\d+$/.test(id)) {
    return { id, code: "—", name: "—", description: "", classes: [], students: 0, sessions: null, progress: null, target: null };
  }
  return null;
}

function resolveClassGroup(id?: string): string | null {
  if (!id) return null;
  let decoded = id;
  try { decoded = decodeURIComponent(id); } catch { return null; }
  const cleaned = decoded.trim();
  if (!cleaned || cleaned.length > 32 || !/^[a-z0-9 _-]+$/i.test(cleaned)) return null;
  return cleaned.toUpperCase();
}

export default async function TeacherRoute({ params, searchParams }: { params: Promise<{ path: string[] }>; searchParams: Promise<{ [key: string]: string | string[] | undefined }> }) {
  const [{ path }, query] = await Promise.all([params, searchParams]);
  const user = await requireUser("teacher");
  const [section, id, area, item, action, studentId] = path;
  const routeKey = path.join("/");
  if (path.length === 1) {
    if (section === "mata-pelajaran") return <SubjectList />;
    if (section === "hasil-belajar") return <ResultsExport />;
    if (section === "notifikasi") return <Notifications />;
    if (section === "profil") return <TeacherProfile user={user} />;
    if (section === "aktivitas") return <TeacherActivities />;
  }
  if (section === "mata-pelajaran") {
    const subject = resolveSubject(id);
    if (!subject) notFound();
    if (path.length === 2) return <SubjectSummary key={routeKey} subject={subject} teacher={user.name} />;
    if (area === "kelas") {
      const group = resolveClassGroup(item);
      if (!group) notFound();
      if (path.length === 4) return <ClassDetail key={routeKey} subject={subject} group={group} teacher={user.name} />;
      if (path.length === 5 && action === "nilai") return <Gradebook key={routeKey} subject={subject} group={group} />;
      if (path.length === 5 && action === "progres") return <StudentProgress key={routeKey} subject={subject} group={group} />;
    }
    if (area === "materi") {
      if (path.length === 3) return <MaterialList key={routeKey} subject={subject} />;
      if (item === "baru" && path.length === 4) return <MaterialEditor key={routeKey} subject={subject} />;
      if (action === "edit" && path.length === 5) return <MaterialEditor key={routeKey} subject={subject} editId={item} />;
    }
    if (area === "asesmen") {
      if (path.length === 3) return <AssessmentList key={routeKey} subject={subject} />;
      if (item === "baru" && path.length === 4) return <AssessmentEditor key={routeKey} subject={subject} kind={query.jenis === "tugas" ? "tugas" : "kuis"} />;
      if (action === "edit" && path.length === 5) return <AssessmentEditor key={routeKey} subject={subject} editId={item} />;
      if (item !== "baru" && action !== "edit") {
        if (action === "pengumpulan" && path.length === 5) return <Submissions key={routeKey} subject={subject} assessment={item} />;
        if (action === "analisis" && path.length === 5) return <AssessmentAnalysis key={routeKey} subject={subject} assessment={item} />;
        if (action === "nilai" && path.length === 6 && /^\d+$/.test(studentId)) return <Grading key={routeKey} subject={subject} assessment={item} studentId={studentId} fromAnalysis={query.from === "analisis"} />;
      }
    }
  }
  notFound();
}
