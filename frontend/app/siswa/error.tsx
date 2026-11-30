"use client";

import Link from "next/link";
import { ErrorState } from "@/components/lms/state";

export default function StudentErrorPage({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <ErrorState
      title="Halaman gagal dimuat"
      description="Terjadi kesalahan saat memuat halaman siswa. Silakan coba lagi atau kembali ke beranda."
      action={
        <>
          <button type="button" className="es-button" onClick={retry}>
            Coba Lagi
          </button>
          <Link href="/siswa" className="link">
            Kembali ke Beranda
          </Link>
        </>
      }
    />
  );
}
