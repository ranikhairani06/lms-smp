import Link from "next/link";
import { EmptyState } from "@/components/lms/state";

export default function AdminNotFound() {
  return (
    <EmptyState
      title="Halaman tidak ditemukan"
      description="Periksa kembali alamat halaman administrator yang Anda tuju."
      action={
        <Link href="/admin" className="btn btn-primary btn-m">
          Kembali ke Beranda
        </Link>
      }
    />
  );
}
