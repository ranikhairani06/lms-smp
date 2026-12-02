"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useState, type ReactNode } from "react";
import AppShell from "@/components/lms/shell/AppShell";
import shellStyles from "@/components/lms/shell/AppShell.module.css";
import type { AppNavigationItem } from "@/components/lms/shell/types";
import LogoutConfirmModal from "@/components/lms/LogoutConfirmModal";
import AcademicPeriodSelector from "@/components/lms/AcademicPeriodSelector";
import { initials, type AuthUser } from "@/lib/auth-types";
import { Solar } from "../../siswa/_components/icon";
import { subjects, subjectUrl, subjectClassUrl } from "./data";
import { courseAllIds, courseForSubject, type TeacherCourse, type TeacherSection, type TeacherSubmission } from "./teacher-api";
import { useTeacherResource } from "./useTeacherApi";

const menu = [
  { label: "Dashboard", href: "/guru", icon: "home-2" },
  { label: "Mata Pelajaran", href: "/guru/mata-pelajaran", icon: "book-2" },
  { label: "Hasil Pembelajaran", href: "/guru/hasil-belajar", icon: "chart-square" },
  { label: "Profil", href: "/guru/profil", icon: "user-circle" },
];

export default function TeacherShell({ user, children }: { user: AuthUser; children: ReactNode }) {
  const path = usePathname();
  const searchParams = useSearchParams();
  const dashboardRoute = path === "/guru";
  const activityRoute = path === "/guru/aktivitas";
  const [logout, setLogout] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const courses = useTeacherResource<TeacherCourse[]>("courses");
  const submissions = useTeacherResource<TeacherSubmission[]>("submissions");
  const active = menu.slice(1).find(item => path.startsWith(item.href)) || (activityRoute ? menu[3] : menu[0]);
  const title = activityRoute ? "Riwayat Aktivitas" : active.label;
  const parts = path.split("/").filter(Boolean);
  const crumbs = [{ label: "LMS", href: "/guru" }, { label: title, href: activityRoute ? path : active.href }];
  const subjectIdPart = parts[1] === "mata-pelajaran" ? parts[2] : undefined;
  const legacySubject = subjectIdPart ? subjects.find(item => item.id === subjectIdPart) : undefined;
  const dynamicCourse = subjectIdPart && /^\d+$/.test(subjectIdPart)
    ? (courses.data || []).find(course => String(course.id) === subjectIdPart || courseAllIds(course).includes(Number(subjectIdPart)))
    : legacySubject
      ? courseForSubject(courses.data || [], legacySubject)
      : undefined;
  const resolvedCourseId = dynamicCourse?.id ?? (subjectIdPart && /^\d+$/.test(subjectIdPart) ? Number(subjectIdPart) : undefined);
  const needCourseDetail = Boolean(resolvedCourseId && (parts[3] === "asesmen" || parts[3] === "materi") && parts[4] && parts[4] !== "baru");
  const courseDetail = useTeacherResource<TeacherCourse>(resolvedCourseId ? `courses/${resolvedCourseId}` : "courses/0", needCourseDetail);
  const detailSections = ((courseDetail.data?.sections || []) as TeacherSection[]);

  if (subjectIdPart && (legacySubject || /^\d+$/.test(subjectIdPart))) {
    const base = subjectUrl(subjectIdPart);
    crumbs.push({ label: dynamicCourse?.name || courseDetail.data?.name || legacySubject?.name || "—", href: base });
    if (parts[3] === "kelas" && parts[4]) {
      let decodedGroup = parts[4];
      try { decodedGroup = decodeURIComponent(parts[4]); } catch { /* ignore */ }
      const groupLabel = decodedGroup.trim().toUpperCase();
      crumbs.push({ label: `Kelas ${groupLabel}`, href: subjectClassUrl(subjectIdPart, groupLabel) });
      if (parts[5]) crumbs.push({ label: parts[5] === "nilai" ? "Buku Nilai" : "Progres Siswa", href: path });
    } else if (parts[3] === "materi") {
      crumbs.push({ label: "Daftar Materi", href: `${base}/materi` });
      if (parts[4] === "baru") {
        crumbs.push({ label: "Tambah Materi", href: path });
      } else if (parts[4]) {
        const materialTitle = detailSections.flatMap(section => section.materials || []).find(item => String(item.id) === parts[4])?.title;
        crumbs.push({ label: materialTitle || "Edit Materi", href: path });
      }
    } else if (parts[3] === "asesmen") {
      const isTaskForm = searchParams.get("jenis") === "tugas";
      crumbs.push({ label: "Daftar Tugas & Asesmen", href: `${base}/asesmen` });
      if (parts[4] === "baru") {
        crumbs.push({ label: isTaskForm ? "Tambah Tugas" : "Tambah Asesmen", href: path });
      } else if (parts[4]) {
        const assessmentTitle =
          detailSections.flatMap(section => section.assessments || []).find(item => String(item.id) === parts[4])?.title
          || submissions.data?.find(item => String(item.assessment?.id) === parts[4])?.assessment?.title;
        crumbs.push({ label: assessmentTitle || "Asesmen", href: path });
      }
    }
  }

  const navigation: AppNavigationItem[] = menu.map(item => ({
    ...item,
    icon: <Solar name={item.icon} />,
    active: active.href === item.href,
  }));
  const mobileNavigation: AppNavigationItem[] = navigation.map((item) => ({
    ...item,
    label: item.label === "Hasil Pembelajaran" ? "Hasil" : item.label === "Mata Pelajaran" ? "Mapel" : item.label,
  }));

  return <>
    <a className="tg-skip" href="#teacher-content">Lewati navigasi</a>
    <AppShell
      brand={{ href: "/guru", icon: <Image src="/brand/teacher-cap.png" alt="" width={40} height={40} />, title: "EduSpace LMS", subtitle: "Portal Guru" }}
      navigation={navigation}
      topbar={{
        title,
        rightSlot: <div className="tg-inline">
          <AcademicPeriodSelector role="teacher" />
          <Link href="/guru/profil" className="tg-user">
            <span className="tg-avatar">{initials(user.name)}</span>
            <span><strong>{user.name}</strong><small>{dashboardRoute ? `NIP: ${user.username}` : <>Guru {"\u00B7"} {user.username}</>}</small></span>
          </Link>
        </div>,
      }}
      footer={<>LMS SMP Terpadu · Sistem Administrasi &amp; Pembelajaran Terpadu</>}
      mobileNavigation={mobileNavigation}
      mobileNavigationColumns={4}
      showMobileLogout={false}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed((prev) => !prev)}
      menuIcon={<Solar name="hamburger-menu" />}
      navigationLabel="Navigasi guru"
      mobileNavigationLabel="Navigasi guru mobile"
      mobileNavigationMode="teacher"
      logout={<button className="tg-logout" type="button" onClick={() => setLogout(true)}><Solar name="logout-2" /><span className={shellStyles.logoutLabel}>Keluar</span></button>}
      className={`lms-theme teacher-app ${dashboardRoute ? "tg-dashboard-shell" : ""}`}
    >
      <nav className="tg-breadcrumb" aria-label="Breadcrumb">
        {crumbs.map((crumb, index) => <span className="tg-crumb" key={`${crumb.href}-${index}`}>
          {index > 0 && <Solar name="alt-arrow-right" />}
          <Link href={crumb.href} aria-current={index === crumbs.length - 1 ? "page" : undefined}>{crumb.label}</Link>
        </span>)}
      </nav>
      <div className="tg-page" id="teacher-content">{children}</div>
      <button className="tg-mobile-logout tg-logout" type="button" onClick={() => setLogout(true)}><Solar name="logout-2" />Keluar dari akun</button>
    </AppShell>
    <LogoutConfirmModal open={logout} portalName="guru" onClose={() => setLogout(false)} />
  </>;
}
