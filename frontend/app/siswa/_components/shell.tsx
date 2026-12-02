"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import AppShell from "@/components/lms/shell/AppShell";
import shellStyles from "@/components/lms/shell/AppShell.module.css";
import type { AppNavigationItem } from "@/components/lms/shell/types";
import LogoutConfirmModal from "@/components/lms/LogoutConfirmModal";
import AcademicPeriodSelector from "@/components/lms/AcademicPeriodSelector";
import { initials, type AuthUser } from "@/lib/auth-types";
import { getStudentCourseBySlug, studentCourseSlug, type StudentCourseDetail } from "@/lib/student-api";
import { type NotificationItem } from "@/lib/notifications-api";
import { useNotifications } from "@/lib/useNotifications";
import { Solar } from "./icon";

const menus = [
  { href: "/siswa", label: "Dashboard", icon: "home-2" },
  { href: "/siswa/mata-pelajaran", label: "Mata Pelajaran", icon: "book-bookmark" },
  { href: "/siswa/progres", label: "Progress Pembelajaran", icon: "ranking" },
  { href: "/siswa/riwayat", label: "Riwayat", icon: "clock-circle" },
  { href: "/siswa/profil", label: "Profil", icon: "user-circle" },
];

function formatSlugLabel(slug: string) {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    // Biarkan slug mentah jika gagal didekode
  }
  return decoded
    .replace(/-/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function resolveStudentNotificationHref(item: NotificationItem): string {
  if (typeof item.href === "string" && item.href.startsWith("/")) return item.href;
  const courseName = typeof item.data?.course_name === "string" ? item.data.course_name : "";
  const assessmentId = item.data?.assessment_id;
  const assessmentType = item.data?.assessment_type;
  if (courseName && (typeof assessmentId === "number" || typeof assessmentId === "string")) {
    const slug = studentCourseSlug(courseName);
    const kind = assessmentType === "practice" ? "tugas" : "kuis";
    return `/siswa/mata-pelajaran/${slug}/${kind}/${assessmentId}`;
  }
  if (courseName) {
    return `/siswa/mata-pelajaran/${studentCourseSlug(courseName)}`;
  }
  return "/siswa/mata-pelajaran";
}

export default function Shell({ children, user }: { children: ReactNode; user: AuthUser }) {
  const displayName = user.name;
  const path = usePathname();
  const notificationRef = useRef<HTMLDivElement>(null);
  const notif = useNotifications(notificationRef, 8);
  const [logout, setLogout] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [courseMap, setCourseMap] = useState<Record<string, StudentCourseDetail>>({});

  const segments = path.split("/").filter(Boolean);
  const subjectSlug = segments[1] === "mata-pelajaran" ? segments[2] : undefined;
  const subType = segments[1] === "mata-pelajaran" ? segments[3] : undefined;
  const subId = segments[1] === "mata-pelajaran" ? segments[4] : undefined;
  const subAction = segments[1] === "mata-pelajaran" ? segments[5] : undefined;
  const cachedCourse = subjectSlug ? courseMap[subjectSlug] : undefined;

  useEffect(() => {
    if (!subjectSlug || cachedCourse) return;
    let active = true;
    void getStudentCourseBySlug(subjectSlug)
      .then((course) => {
        if (!active) return;
        setCourseMap((prev) => (prev[subjectSlug] ? prev : { ...prev, [subjectSlug]: course }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [subjectSlug, cachedCourse]);
  const active = menus.find((item) =>
    item.href === "/siswa" ? path === item.href : path.startsWith(item.href),
  ) || menus[1];
  const navigation: AppNavigationItem[] = menus.map((item) => ({
    ...item,
    icon: <Solar name={item.icon} />,
    active: item === active,
  }));
  const mobileNavigation = navigation.map((item) => ({
    ...item,
    label: item.href === "/siswa/progres" ? "Progres" : item.label,
  }));

  const subjectLabel = cachedCourse?.name || (subjectSlug ? formatSlugLabel(subjectSlug) : "");
  const subjectHref = subjectSlug ? `/siswa/mata-pelajaran/${subjectSlug}` : active.href;
  const matchedMaterial = subType === "materi" && subId && cachedCourse
    ? cachedCourse.sections.flatMap((section) => section.materials).find((m) => String(m.id) === subId)
    : undefined;
  const matchedAssessment = (subType === "tugas" || subType === "kuis") && subId && cachedCourse
    ? cachedCourse.sections.flatMap((section) => section.assessments).find((a) => String(a.id) === subId)
    : undefined;

  const breadcrumbs: Array<{ label: string; href?: string }> = [
    { label: "LMS", href: "/siswa" },
    { label: active.label, href: active.href },
  ];
  if (subjectSlug) {
    breadcrumbs.push({ label: subjectLabel, href: subjectHref });
    if (subType === "tugas") {
      breadcrumbs.push({ label: "Detail Tugas", href: `${subjectHref}?tab=asesmen` });
      if (subId) breadcrumbs.push({ label: matchedAssessment?.title || "Tugas" });
    } else if (subType === "materi") {
      breadcrumbs.push({ label: "Detail Materi", href: `${subjectHref}?tab=materi` });
      if (subId) breadcrumbs.push({ label: matchedMaterial?.title || "Materi" });
    } else if (subType === "kuis") {
      breadcrumbs.push({ label: "Kuis & Asesmen", href: `${subjectHref}?tab=asesmen` });
      if (subId) {
        breadcrumbs.push({
          label: matchedAssessment?.title || "Kuis",
          href: subAction ? `${subjectHref}/kuis/${subId}` : undefined,
        });
      }
      if (subAction === "kerjakan") breadcrumbs.push({ label: "Kerjakan" });
      else if (subAction === "hasil") breadcrumbs.push({ label: "Hasil & Evaluasi" });
    }
  }

  return (
    <AppShell
      brand={{
        href: "/siswa",
        icon: <Solar name="square-academic-cap" variant="bold-duotone" />,
        title: "EduSpace LMS",
        subtitle: "Portal Siswa",
      }}
      navigation={navigation}
      topbar={{
        title: active.label,
        rightSlot: <div className="es-top-actions">
          <AcademicPeriodSelector role="student" />
          <div className="es-notification-wrap" ref={notificationRef}>
            <button
              className="es-icon-button"
              type="button"
              aria-label="Notifikasi"
              aria-expanded={notif.open}
              onClick={notif.toggleOpen}
            >
              <Solar name="bell" />
              {notif.unreadCount > 0 && <span className="es-dot" aria-hidden="true" />}
            </button>
            {notif.open && (
              <div className="es-dropdown">
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "var(--space-sm)" }}>
                  <strong>Notifikasi</strong>
                  {notif.unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={() => void notif.markAllRead()}
                      style={{
                        border: 0,
                        background: "transparent",
                        color: "var(--color-primary)",
                        fontSize: "var(--text-l12-size)",
                        lineHeight: "var(--text-l12-line)",
                        cursor: "pointer",
                        padding: 0,
                      }}
                    >
                      Tandai dibaca
                    </button>
                  )}
                </div>
                {notif.loading && <span>Memuat notifikasi...</span>}
                {!notif.loading && notif.error && <span>{notif.error}</span>}
                {!notif.loading && !notif.error && notif.items.length === 0 && (
                  <Link
                    onClick={() => notif.setOpen(false)}
                    href="/siswa/mata-pelajaran"
                  >
                    Belum ada notifikasi baru. Lihat tugas dan asesmen pada halaman Mata Pelajaran.
                  </Link>
                )}
                {!notif.loading && !notif.error && notif.items.map((item) => (
                  <Link
                    key={item.id}
                    href={resolveStudentNotificationHref(item)}
                    onClick={() => {
                      void notif.markRead(item);
                      notif.setOpen(false);
                    }}
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: "var(--space-xs)",
                      fontWeight: item.is_read ? 400 : 600,
                    }}
                  >
                    <span>{item.title}</span>
                    <small style={{ color: "var(--color-text-secondary)", fontWeight: 400 }}>{item.message}</small>
                  </Link>
                ))}
              </div>
            )}
          </div>
          <Link href="/siswa/profil" className="es-user-chip">
            <span className="es-avatar">{initials(displayName)}</span>
            <span>
              <strong>{displayName}</strong>
              <small>{user.student?.class_room?.name ?? "Kelas belum ditetapkan"}</small>
            </span>
          </Link>
        </div>,
      }}
      footer={<>LMS SMP Terpadu · Sistem Administrasi &amp; Pembelajaran Terpadu</>}
      collapsed={collapsed}
      onToggleCollapse={() => setCollapsed((prev) => !prev)}
      menuIcon={<Solar name="hamburger-menu" />}
      mobileNavigation={mobileNavigation}
      mobileNavigationBreakpoint="narrow"
      mobileNavigationPresentation="bar"
      mobileNavigationColumns={5}
      mobileNavigationLabel="Navigasi siswa mobile"
      navigationLabel="Navigasi siswa"
      logout={
        <button className="es-logout" type="button" onClick={() => setLogout(true)}>
          <Solar name="logout-2" />
          <span className={shellStyles.logoutLabel}>Logout</span>
        </button>
      }
      className="student-app"
    >
      <a className="es-skip" href="#student-content">Lewati navigasi</a>
      <nav className="es-breadcrumb" aria-label="Breadcrumb">
        {breadcrumbs.map((crumb, index) => (
          <span key={`${crumb.label}-${index}`} style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-sm)" }}>
            {index > 0 && <Solar name="alt-arrow-right" />}
            {crumb.href && index < breadcrumbs.length - 1 ? (
              <Link href={crumb.href}>{crumb.label}</Link>
            ) : (
              <span aria-current={index === breadcrumbs.length - 1 ? "page" : undefined}>{crumb.label}</span>
            )}
          </span>
        ))}
      </nav>
      <div className="es-page" id="student-content">{children}</div>
      <LogoutConfirmModal open={logout} portalName="siswa" onClose={() => setLogout(false)} />
    </AppShell>
  );
}
