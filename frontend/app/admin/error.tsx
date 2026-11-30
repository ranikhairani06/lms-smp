"use client";

import Link from "next/link";
import { ErrorState } from "@/components/lms/state";

export default function AdminError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <ErrorState
      title="Halaman gagal dimuat"
      description="Terjadi kesalahan saat memuat halaman administrator. Silakan coba lagi atau kembali ke beranda."
      action={
        <>
          <button type="button" className="btn btn-primary btn-m" onClick={retry}>
            Coba Lagi
          </button>
          <Link href="/admin" className="link">
            Kembali ke Beranda
          </Link>
        </>
      }
    />
  );
}
