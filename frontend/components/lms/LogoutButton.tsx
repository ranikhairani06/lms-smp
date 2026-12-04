"use client";

import { useState } from "react";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { clearSelectedSemester } from "@/lib/semester";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";

export default function LogoutButton({ className, children }: { className?: string; children?: ReactNode }) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  useAutoDismiss(error, () => setError(""));
  async function logout() {
    setPending(true);
    setError("");
    try {
      await apiRequest("auth/logout", { method: "POST" });
      clearSelectedSemester();
      router.replace("/login");
      router.refresh();
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        clearSelectedSemester();
        router.replace("/login");
        router.refresh();
        return;
      }
      setError(error instanceof ApiError ? error.message : "Gagal keluar. Silakan coba lagi.");
      setPending(false);
    }
  }
  return <div>
    <button type="button" className={className} disabled={pending} onClick={logout}>
      {pending ? "Sedang keluar..." : children ?? "Keluar"}
    </button>
    {error && <p role="alert" style={{ color: "var(--color-error, #dc2626)", fontSize: "0.875rem", marginTop: "0.375rem" }}>{error}</p>}
  </div>;
}
