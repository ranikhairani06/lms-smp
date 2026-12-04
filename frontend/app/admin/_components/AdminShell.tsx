"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState } from "react";
import type { ReactNode } from "react";
import { initials, type AuthUser } from "@/lib/auth-types";
import { useNotifications } from "@/lib/useNotifications";
import LogoutConfirmModal from "@/components/lms/LogoutConfirmModal";
import AcademicPeriodSelector from "@/components/lms/AcademicPeriodSelector";
import AppShell from "@/components/lms/shell/AppShell";
import shellStyles from "@/components/lms/shell/AppShell.module.css";
import type { AppNavigationItem } from "@/components/lms/shell/types";
import AdminIcon from "./AdminIcons";
import s from "./AdminUI.module.css";

const userLinks = [
  { label: "Peserta Didik", href: "/admin/pengguna/siswa" },
  { label: "Guru", href: "/admin/pengguna/guru" },
  { label: "Orang Tua (Wali)", href: "/admin/pengguna/orang-tua" },
];
const masterLinks = [
  { label: "Tahun Ajaran & Semester", href: "/admin/master-data/tahun-ajaran" },
  { label: "Rombongan Belajar", href: "/admin/master-data/rombel" },
  { label: "Mata Pelajaran", href: "/admin/master-data/mapel" },
  { label: "Penugasan Guru", href: "/admin/master-data/penugasan" },
];
const reportLinks = [
  { label: "Laporan Aktivitas", href: "/admin/laporan/aktivitas" },
  { label: "Laporan Nilai", href: "/admin/laporan/nilai" },
];

export default function AdminShell({ children, user }: { children: ReactNode; user: AuthUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const notificationRef = useRef<HTMLDivElement>(null);
  const notif = useNotifications(notificationRef, 8);
  const inUsers = pathname.startsWith("/admin/pengguna");
  const inMaster = pathname.startsWith("/admin/master-data");
  const inReports = pathname.startsWith("/admin/laporan");
  const currentTitle = pathname === "/admin" ? "Dashboard" : inUsers ? "Manajemen Pengguna" : inMaster ? "Master Data" : inReports ? "Laporan" : "Profil";

  const navigation: AppNavigationItem[] = [
    { label: "Dashboard", href: "/admin", icon: <AdminIcon name="home-2-linear" size={24} />, active: pathname === "/admin" },
    {
      label: "Manajemen Pengguna",
      href: "/admin/pengguna/siswa",
      icon: <AdminIcon name="users-group-rounded-linear" size={24} />,
      active: inUsers,
      children: inUsers ? userLinks.map((item) => ({ ...item, active: pathname === item.href })) : undefined,
    },
    {
      label: "Master Data",
      href: "/admin/master-data/tahun-ajaran",
      icon: <AdminIcon name="book-bookmark-linear" size={24} />,
      active: inMaster,
      children: inMaster ? masterLinks.map((item) => ({ ...item, active: pathname === item.href || pathname.startsWith(`${item.href}/`) })) : undefined,
    },
    {
      label: "Laporan",
      href: "/admin/laporan/aktivitas",
      icon: <AdminIcon name="smartphone-linear" size={24} />,
      active: inReports,
      children: inReports ? reportLinks.map((item) => ({ ...item, active: pathname === item.href })) : undefined,
    },
    { label: "Profil", href: "/admin/profil", icon: <AdminIcon name="user-circle-linear" size={24} />, active: pathname === "/admin/profil" },
  ];

  const mobileNavigation: AppNavigationItem[] = [
    { label: "Beranda", href: "/admin", icon: <AdminIcon name="home-2-linear" size={18} />, active: pathname === "/admin" },
    {
      label: "Pengguna",
      href: "/admin/pengguna/siswa",
      icon: <AdminIcon name="users-group-rounded-linear" size={18} />,
      active: inUsers,
      children: userLinks.map((item, index) => ({
        ...item,
        active: pathname === item.href || pathname.startsWith(`${item.href}/`),
        icon: <AdminIcon name={["square-academic-cap-linear", "user-check-linear", "users-group-rounded-linear"][index]} size={19} />,
      })),
    },
    {
      label: "Master",
      href: "/admin/master-data/tahun-ajaran",
      icon: <AdminIcon name="book-2-linear" size={18} />,
      active: inMaster,
      children: masterLinks.map((item, index) => ({
        ...item,
        active: pathname === item.href || pathname.startsWith(`${item.href}/`),
        icon: <AdminIcon name={["calendar-linear", "users-group-rounded-linear", "book-bookmark-linear", "user-check-linear"][index]} size={19} />,
      })),
    },
    {
      label: "Laporan",
      href: "/admin/laporan/aktivitas",
      icon: <AdminIcon name="chart-square-linear" size={18} />,
      active: inReports,
      children: reportLinks.map((item, index) => ({
        ...item,
        active: pathname === item.href,
        icon: <AdminIcon name={["smartphone-linear", "chart-square-linear"][index]} size={19} />,
      })),
    },
    { label: "Profil", href: "/admin/profil", icon: <AdminIcon name="user-circle-linear" size={18} />, active: pathname === "/admin/profil" },
  ];

  const rightSlot = (
    <div className={s.adminTopbarContent}>
      <AcademicPeriodSelector role="admin" />
      <div className={s.notificationWrap} ref={notificationRef}>
        <button
          type="button"
          className={s.notificationButton}
          aria-label="Notifikasi"
          aria-expanded={notif.open}
          onClick={notif.toggleOpen}
        >
          <AdminIcon name="bell-linear" size={19} />
          {notif.unreadCount > 0 && <span>{notif.unreadCount > 99 ? "99+" : notif.unreadCount}</span>}
        </button>
        {notif.open && (
          <div className={s.notificationPopover}>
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
            {notif.loading && <p>Memuat notifikasi...</p>}
            {!notif.loading && notif.error && <p>{notif.error}</p>}
            {!notif.loading && !notif.error && notif.items.length === 0 && <p>Belum ada notifikasi.</p>}
            {!notif.loading && !notif.error && notif.items.map((item) => {
              const content = (
                <>
                  <span style={{ display: "block", fontWeight: item.is_read ? 400 : 600, color: "var(--color-text-primary)" }}>
                    {item.title}
                  </span>
                  {item.message}
                </>
              );
              return item.href ? (
                <p key={item.id}>
                  <Link
                    href={item.href}
                    onClick={() => {
                      void notif.markRead(item);
                      notif.setOpen(false);
                    }}
                    style={{ color: "inherit", textDecoration: "none", display: "block" }}
                  >
                    {content}
                  </Link>
                </p>
              ) : (
                <p
                  key={item.id}
                  onClick={() => {
                    if (!item.is_read) void notif.markRead(item);
                    else router.refresh();
                  }}
                  style={{ cursor: item.is_read ? "default" : "pointer" }}
                >
                  {content}
                </p>
              );
            })}
          </div>
        )}
      </div>
      <span className={s.avatarSmall}>{initials(user.name)}</span>
      <strong className={s.adminName}>{user.name}</strong>
    </div>
  );

  return (
    <>
      <AppShell
        brand={{
          href: "/admin",
          icon: <AdminIcon name="square-academic-cap-bold-duotone" size={24} />,
          title: "EduSpace LMS",
          subtitle: "Portal Admin",
        }}
        navigation={navigation}
        topbar={{ title: currentTitle, rightSlot }}
        footer={<>LMS SMP Terpadu &bull; Sistem Administrasi &amp; Pembelajaran Terpadu</>}
        mobileNavigation={mobileNavigation}
        mobileNavigationColumns={5}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((collapsed) => !collapsed)}
        menuIcon={<AdminIcon name="hamburger-menu-linear" size={19} />}
        navigationLabel="Navigasi administrator"
        mobileNavigationLabel="Navigasi admin mobile"
        mainClassName={s.mainArea}
        className={s.adminShell}
        logout={
          <button type="button" onClick={() => setLogoutOpen(true)}>
            <AdminIcon name="logout-2-linear" size={24} />
            <span className={shellStyles.logoutLabel}>Logout</span>
          </button>
        }
      >
        {children}
      </AppShell>
      <LogoutConfirmModal open={logoutOpen} portalName="admin" onClose={() => setLogoutOpen(false)} />
    </>
  );
}
