import Link from "next/link";
import { EmptyState } from "@/components/lms/state";

export default function ParentNotFound() {
  return (
    <EmptyState
      title="Halaman tidak ditemukan"
      description="Data atau mata pelajaran yang Anda buka tidak tersedia."
      action={
        <Link href="/orang-tua/hasil-belajar" className="btn btn-primary btn-m">
          Kembali ke Hasil Belajar
        </Link>
      }
    />
  );
}
