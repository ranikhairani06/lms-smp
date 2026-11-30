"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import AppShell from "@/components/lms/shell/AppShell";
import shellStyles from "@/components/lms/shell/AppShell.module.css";
import type { AppNavigationItem } from "@/components/lms/shell/types";
import LogoutButton from "@/components/lms/LogoutButton";
import { apiRequest } from "@/lib/api";
import { initials, type AuthUser } from "@/lib/auth-types";
import { Solar } from "../../siswa/_components/icon";
import { Dialog } from "./ui";
import { subjects, subjectUrl, subjectClassUrl } from "./data";
import { courseAllIds, courseForSubject, type TeacherCourse, type TeacherSubmission } from "./teacher-api";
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
  const notificationRoute = path === "/guru/notifikasi";
  const [logout, setLogout] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [unreadNotificationCount, setUnreadNotificationCount] = useState(0);
  const notificationCourses = useTeacherResource<TeacherCourse[]>("courses");
  const notificationSubmissions = useTeacherResource<TeacherSubmission[]>("submissions");
  useEffect(() => {
    let active = true;
    const fetchUnread = async () => {
      try {
        const res = await apiRequest<{ unread_count?: number; count?: number; data?: { unread_count?: number; count?: number } }>("notifications/unread-count");
        if (!active) return;
        const count = res?.unread_count ?? res?.count ?? res?.data?.unread_count ?? res?.data?.count ?? 0;
        setUnreadNotificationCount(typeof count === "number" ? count : 0);
      } catch {
        // Ignore transient unread count errors in shell
      }
    };
    void fetchUnread();
    const handler = () => { void fetchUnread(); };
    window.addEventListener("teacher-notifications-updated", handler);
    return () => {
      active = false;
      window.removeEventListener("teacher-notifications-updated", handler);
    };
  }, [path]);
  const active = menu.slice(1).find(item => path.startsWith(item.href)) || menu[0];
  const title = notificationRoute ? "Notifikasi" : active.label;
  const parts = path.split("/").filter(Boolean);
  const crumbs = [{ label: "LMS", href: "/guru" }, { label: title, href: notificationRoute ? path : active.href }];
  const subjectIdPart = parts[1] === "mata-pelajaran" ? parts[2] : undefined;
  const legacySubject = subjectIdPart ? subjects.find(item => item.id === subjectIdPart) : undefined;
  const dynamicCourse = subjectIdPart && /^\d+$/.test(subjectIdPart)
    ? (notificationCourses.data || []).find(course => String(course.id) === subjectIdPart || courseAllIds(course).includes(Number(subjectIdPart)))
    : legacySubject
      ? courseForSubject(notificationCourses.data || [], legacySubject)
      : undefined;
  if (subjectIdPart && (legacySubject || /^\d+$/.test(subjectIdPart))) {
    const base = subjectUrl(subjectIdPart);
    crumbs.push({ label: dynamicCourse?.name || legacySubject?.name || "—", href: base });
    if (parts[3] === "kelas" && parts[4]) {
      let decodedGroup = parts[4];
      try { decodedGroup = decodeURIComponent(parts[4]); } catch { /* ignore */ }
      const groupLabel = decodedGroup.trim().toUpperCase();
      crumbs.push({ label: `Kelas ${groupLabel}`, href: subjectClassUrl(subjectIdPart, groupLabel) });
      if (parts[5]) crumbs.push({ label: parts[5] === "nilai" ? "Buku Nilai" : "Progres Siswa", href: path });
    } else {
      const newAssessmentRoute = parts[3] === "asesmen" && parts[4] === "baru";
      const isTaskForm = searchParams.get("jenis") === "tugas";
      const manualGradingRoute = parts[3] === "asesmen" && parts[5] === "nilai" && Boolean(parts[6]);
      if (parts[3] && !newAssessmentRoute && !manualGradingRoute) crumbs.push({ label: parts[3] === "materi" ? "Daftar Materi" : "Daftar Tugas & Asesmen", href: `${base}/${parts[3]}` });
      if (manualGradingRoute) {
        const assessmentTitle = notificationSubmissions.data?.find(item => String(item.assessment?.id) === parts[4])?.assessment?.title;
        crumbs.push({ label: assessmentTitle || "—", href: `${base}/asesmen/${parts[4]}/pengumpulan` });
      }
      if (parts[4] && !manualGradingRoute) crumbs.push({ label: newAssessmentRoute ? (isTaskForm ? "Tambah Tugas" : "Tambah Asesmen") : parts[4] === "baru" ? "Tambah Baru" : parts[3] === "materi" ? "Edit Materi" : parts[5] === "edit" ? (isTaskForm ? "Edit Tugas" : "Edit Asesmen") : parts[5] === "pengumpulan" ? "Pengumpulan" : parts[5] === "analisis" ? "Analisis Hasil" : "Penilaian", href: path });
      if (manualGradingRoute) crumbs.push({ label: "Nilai Asesmen Manual", href: path });
    }
  }

  const navigation: AppNavigationItem[] = menu.map(item => ({
    ...item,
    icon: <Solar name={item.icon} />,
    active: !notificationRoute && active.href === item.href,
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
          <Link className={`tg-icon-button ${dashboardRoute ? "tg-notification" : ""}`} href="/guru/notifikasi" aria-label="Notifikasi guru">
            <Solar name="bell" />
            {/* TODO-DATA: jumlah notifikasi contoh mengikuti desain Figma. */}
            {unreadNotificationCount > 0 && (dashboardRoute ? <span className="tg-notification-count">{unreadNotificationCount}</span> : <span className="tg-dot" />)}
          </Link>
          <Link href="/guru/profil" className="tg-user">
            <span className="tg-avatar">{initials(user.name)}</span>
            <span><strong>{user.name}</strong><small>{dashboardRoute ? `NIP: ${user.username}` : <>Guru {"\u00B7"} {user.username}</>}</small></span>
          </Link>
        </div>,
      }}
      footer={<>LMS SMP Terpadu · Sistem Administrasi &amp; Pembelajaran Terpadu</>}
      mobileNavigation={mobileNavigation}
      showMobileLogout={false}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed((prev) => !prev)}
      menuIcon={<Solar name="hamburger-menu" />}
      navigationLabel="Navigasi guru"
      mobileNavigationLabel="Navigasi guru mobile"
      mobileNavigationMode="teacher"
      logout={<button className="tg-logout" onClick={() => setLogout(true)}><Solar name="logout-2" /><span className={shellStyles.logoutLabel}>Keluar</span></button>}
      className={`lms-theme teacher-app ${dashboardRoute ? "tg-dashboard-shell" : ""}`}
    >
      <nav className="tg-breadcrumb" aria-label="Breadcrumb">
        {crumbs.map((crumb, index) => <span className="tg-crumb" key={`${crumb.href}-${index}`}>
          {index > 0 && <Solar name="alt-arrow-right" />}
          <Link href={crumb.href} aria-current={index === crumbs.length - 1 ? "page" : undefined}>{crumb.label}</Link>
        </span>)}
      </nav>
      <div className="tg-page" id="teacher-content">{children}</div>
      <button className="tg-mobile-logout tg-logout" onClick={() => setLogout(true)}><Solar name="logout-2" />Keluar dari akun</button>
    </AppShell>
    {logout && <Dialog title="Keluar dari EduSpace?" onClose={() => setLogout(false)}><p>Anda dapat masuk kembali dengan akun guru.</p><div className="tg-actions"><button className="tg-button tg-button-outline" onClick={() => setLogout(false)}>Batal</button><LogoutButton className="tg-button tg-button-primary" /></div></Dialog>}
  </>;
}
