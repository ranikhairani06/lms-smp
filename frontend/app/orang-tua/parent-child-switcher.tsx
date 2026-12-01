"use client";

import { usePathname, useRouter } from "next/navigation";
import { Solar } from "../siswa/_components/icon";
import { ParentCard } from "./parent-components";
import { withStudentQuery, type ParentChildOption } from "./parent-types";

export default function ParentChildSwitcher({ childrenList }: { childrenList: ParentChildOption[] }) {
  const router = useRouter();
  const pathname = usePathname();

  if (childrenList.length <= 1) return null;

  return (
    <ParentCard>
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "var(--space-md)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)" }}>
          <Solar name="users-group-rounded" />
          <div>
            <strong>Pilih Anak Terhubung</strong>
            <p style={{ color: "var(--color-text-secondary)", fontSize: "var(--text-p12-size)", lineHeight: "var(--text-p12-line)" }}>
              Tampilkan perkembangan belajar dan nilai sesuai putra/putri yang dipilih.
            </p>
          </div>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-sm)" }} role="tablist" aria-label="Pilih anak">
          {childrenList.map((child) => {
            const active = child.isSelected;
            return (
              <button
                key={child.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={active ? "parent-button" : "parent-button parent-button-outline"}
                onClick={() => {
                  const basePath = pathname.startsWith("/orang-tua/hasil-belajar/") ? "/orang-tua/hasil-belajar" : pathname;
                  router.push(withStudentQuery(basePath, child.id));
                }}
              >
                <span>{child.name}</span>
                {child.className && <span style={{ opacity: 0.85 }}>({child.className})</span>}
              </button>
            );
          })}
        </div>
      </div>
    </ParentCard>
  );
}
