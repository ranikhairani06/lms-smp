"use client";

import Link from "next/link";
import { Suspense, useState, type ReactNode } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import AppShell from "@/components/lms/shell/AppShell";
import shellStyles from "@/components/lms/shell/AppShell.module.css";
import type { AppNavigationItem } from "@/components/lms/shell/types";
import { Solar } from "../siswa/_components/icon";
import { initials, type AuthUser } from "@/lib/auth-types";
import AcademicPeriodSelector from "@/components/lms/AcademicPeriodSelector";
import LogoutConfirmModal from "@/components/lms/LogoutConfirmModal";

const menu = [
  { label: "Dashboard", icon: "home-2", href: "/orang-tua" },
  {
    label: "Progres Belajar",
    icon: "ranking",
    href: "/orang-tua/progres",
  },
  {
    label: "Hasil Belajar",
    icon: "document-text",
    href: "/orang-tua/hasil-belajar",
  },
  { label: "Profil", icon: "user-circle", href: "/orang-tua/profil" },
];

function ParentShellContent({ children, user, studentId }: { children: ReactNode; user: AuthUser; studentId: string | null }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const currentItem = pathname.includes("/hasil-belajar")
    ? menu[2]
    : pathname.includes("/progres")
      ? menu[1]
      : pathname.includes("/profil")
        ? menu[3]
        : menu[0];
  const currentTitle = currentItem.label;
  const studentName = user.parent_profile?.student?.user?.name || user.name;
  const currentSubject = pathname.includes("/hasil-belajar/")
    ? pathname.split("/").filter(Boolean).at(-1)?.split("-").map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(" ")
    : undefined;
  const withStudentParam = (href: string) => (studentId ? `${href}?student_id=${encodeURIComponent(studentId)}` : href);
  const navigation: AppNavigationItem[] = menu.map((item) => ({
    ...item,
    href: withStudentParam(item.href),
    icon: <Solar name={item.icon} />,
    active: currentItem.href === item.href,
  }));

  return (
    <>
      <a className="parent-skip" href="#parent-content">
        Lewati navigasi
      </a>

      <AppShell
        brand={{
          href: withStudentParam("/orang-tua"),
          icon: <Solar name="square-academic-cap" variant="bold-duotone" />,
          title: "EduSpace LMS",
          subtitle: "Portal Orang Tua",
        }}
        navigation={navigation}
        topbar={{
          title: currentTitle,
          rightSlot: <div className="parent-topbar-actions">
            <AcademicPeriodSelector role="parent" />
            <div className="parent-user-chip">
              <span className="parent-avatar">{initials(studentName)}</span>
              <span>
                <strong>{studentName}</strong>
                <small>Orang tua/wali</small>
              </span>
            </div>
          </div>,
        }}
        collapsed={collapsed}
        onToggleCollapse={() => setCollapsed((prev) => !prev)}
        menuIcon={<Solar name="hamburger-menu" />}
        footer={<>LMS SMP Terpadu · Sistem Administrasi &amp; Pembelajaran Terpadu</>}
        mobileNavigation={navigation}
        mobileNavigationLabel="Navigasi orang tua mobile"
        mobileNavigationBreakpoint="tablet"
        mobileNavigationColumns={4}
        navigationLabel="Navigasi orang tua"
        mainId="parent-content"
        logout={
          <button
            className="parent-logout"
            type="button"
            onClick={() => setLogoutOpen(true)}
          >
            <Solar name="logout-2" />
            <span className={shellStyles.logoutLabel}>Keluar</span>
          </button>
        }
        className="parent-app"
      >
        <nav className="parent-breadcrumb" aria-label="Breadcrumb">
          <Link href={withStudentParam("/orang-tua")}>LMS</Link>
          <Solar name="alt-arrow-right" />
          {currentSubject ? <><Link href={withStudentParam("/orang-tua/hasil-belajar")}>Hasil Belajar Siswa</Link><Solar name="alt-arrow-right" /><span aria-current="page">{currentSubject}</span></> : <span aria-current="page">{currentTitle}</span>}
        </nav>

        <div className="parent-page">{children}</div>
      </AppShell>

      <LogoutConfirmModal open={logoutOpen} portalName="orang tua" onClose={() => setLogoutOpen(false)} />
    </>
  );
}

function ParentShellWithSearchParams({ children, user }: { children: ReactNode; user: AuthUser }) {
  const searchParams = useSearchParams();
  const rawStudentId = searchParams.get("student_id");
  const studentId = rawStudentId && /^\d+$/.test(rawStudentId) ? rawStudentId : null;
  return <ParentShellContent user={user} studentId={studentId}>{children}</ParentShellContent>;
}

export default function ParentShell({ children, user }: { children: ReactNode; user: AuthUser }) {
  return (
    <Suspense fallback={<ParentShellContent user={user} studentId={null}>{children}</ParentShellContent>}>
      <ParentShellWithSearchParams user={user}>{children}</ParentShellWithSearchParams>
    </Suspense>
  );
}
