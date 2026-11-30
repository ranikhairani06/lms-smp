import Link from "next/link";
import { EmptyState } from "@/components/lms/state";

export default function StudentNotFound() {
  return (
    <EmptyState
      title="Halaman tidak ditemukan"
      description="Periksa kembali alamat halaman siswa yang Anda tuju."
      action={
        <Link href="/siswa" className="es-button">
          Kembali ke Beranda
        </Link>
      }
    />
  );
}
