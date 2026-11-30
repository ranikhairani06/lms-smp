"use client";

import Link from "next/link";
import { ErrorState } from "@/components/lms/state";

export default function TeacherError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
  return (
    <ErrorState
      title="Halaman gagal dimuat"
      description="Terjadi kesalahan saat memuat halaman guru. Silakan coba lagi atau kembali ke beranda."
      action={
        <>
          <button type="button" className="tg-button tg-button-primary" onClick={retry}>
            Coba Lagi
          </button>
          <Link href="/guru" className="tg-button tg-button-outline">
            Kembali ke Beranda
          </Link>
        </>
      }
    />
  );
}
