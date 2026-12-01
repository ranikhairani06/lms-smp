import { Solar } from "../../siswa/_components/icon";
import { ParentCard, ParentPageHeading } from "../parent-components";
import ParentChildSwitcher from "../parent-child-switcher";
import { requireUser } from "@/lib/backend";
import { initials } from "@/lib/auth-types";
import { EmptyState } from "@/components/lms/state";
import { getParentDashboard, parseStudentIdParam, studentClass, studentLearningStatus, studentName, studentNisn } from "../parent-api";
import ParentPhoneCard from "./parent-phone-card";

export default async function ParentProfilePage({
  searchParams,
}: {
  searchParams: Promise<{ student_id?: string | string[] }>;
}) {
  const user = await requireUser("parent");
  const studentId = parseStudentIdParam((await searchParams).student_id);
  const data = await getParentDashboard(studentId);
  const student = data.student;
  if (!student) {
    return (
      <EmptyState
        title="Belum ada siswa yang terhubung"
        description="Hubungi pihak sekolah untuk memeriksa tautan akun siswa."
      />
    );
  }
  const learningStatus = studentLearningStatus(student);
  return <>
    <ParentPageHeading title="Profil Orang Tua / Wali Murid" description="Informasi data anak terhubung, kontak WhatsApp, dan pusat layanan sekolah." />
    <ParentChildSwitcher childrenList={data.children} />
    <div className="parent-profile-grid">
      <ParentCard className="parent-about-card">
        <div className="parent-section-title parent-divided-heading"><h2>Siswa Terhubung</h2></div>
        <div className="parent-connected-student">
          <div className="parent-child-summary"><span className="parent-avatar">{initials(studentName(student))}</span><div><strong>{studentName(student)}</strong><p>{studentClass(student)}</p></div></div>
          <div className="parent-child-meta"><div><span>NISN SISWA</span><strong>{studentNisn(student)}</strong></div><div><span>STATUS BELAJAR</span><p className={learningStatus.tone === "positive" ? "is-positive" : learningStatus.tone === "low" ? "is-low" : undefined}>{learningStatus.label}</p></div></div>
        </div>
      </ParentCard>
      <ParentCard className="parent-profile-contact">
        <div className="parent-section-title parent-divided-heading"><h2>Kontak WhatsApp Orang Tua / Wali</h2></div>
        <ParentPhoneCard initialPhone={user.parent_profile?.phone ?? null} />
      </ParentCard>
      <ParentCard className="parent-profile-contact">
        <div className="parent-section-title parent-divided-heading"><h2>Pusat Layanan Sekolah</h2></div>
        <p>Bapak/Ibu membutuhkan bantuan teknis LMS, klarifikasi nilai, atau pembaruan berkas administrasi? Hubungi tim sekolah:</p>
        <div className="parent-service-item"><Solar name="buildings" /><div><strong>Layanan Administrasi</strong><p>Ruang Tata Usaha Sekolah</p></div></div>
      </ParentCard>
    </div>
  </>;
}
