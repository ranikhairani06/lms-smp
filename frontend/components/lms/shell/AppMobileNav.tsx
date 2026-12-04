"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import type { AppNavigationItem } from "./types";
import styles from "./AppShell.module.css";

export default function AppMobileNav({ items, label = "Navigasi mobile", columns = 6, className = "" }: { items: AppNavigationItem[]; label?: string; columns?: 4 | 5 | 6; className?: string }) {
  const pathname = usePathname();
  const [openMenu, setOpenMenu] = useState<string | null>(null);

  useEffect(() => setOpenMenu(null), [pathname]);

  const activeMenu = items.find((item) => item.href === openMenu && item.children?.length);

  return (
    <>
      {activeMenu && (
        <div className={styles.mobileActionMenu} role="group" aria-label={`${activeMenu.label}: submenu`}>
          {activeMenu.children?.map((child) => (
            <Link
              key={child.href}
              href={child.href}
              className={`${styles.mobileActionItem} ${child.active ? styles.mobileActionItemActive : ""}`}
              aria-current={child.active ? "page" : undefined}
              onClick={() => setOpenMenu(null)}
            >
              <span>{child.label}</span>
              <span className={styles.mobileActionIcon}>{child.icon}</span>
            </Link>
          ))}
          <button type="button" className={styles.mobileActionClose} onClick={() => setOpenMenu(null)} aria-label="Tutup submenu">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
          </button>
        </div>
      )}
      <nav className={`${styles.bottomNav} ${styles[`bottomNav${columns}`]} ${className}`} aria-label={label}>
        {items.map((item) => item.children?.length ? (
          <button
            key={item.href}
            type="button"
            className={`${styles.bottomNavButton} ${item.active || openMenu === item.href ? styles.bottomNavActive : ""}`}
            aria-expanded={openMenu === item.href}
            aria-label={`${item.label}, ${openMenu === item.href ? "tutup" : "buka submenu"}`}
            onClick={() => setOpenMenu((current) => current === item.href ? null : item.href)}
          >
            {item.icon}
            <span>{item.label}</span>
          </button>
        ) : (
          <Link key={item.href} href={item.href} className={item.active ? styles.bottomNavActive : ""} aria-current={item.active ? "page" : undefined}>
            {item.icon}
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </>
  );
}
