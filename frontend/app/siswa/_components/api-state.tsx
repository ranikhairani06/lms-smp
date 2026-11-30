"use client";

import Link from "next/link";
import { ErrorState, EmptyState, LoadingState } from "@/components/lms/state";

type ResourceState = { status: string; message?: string; statusCode?: number; retry?: () => void };

export function StudentLoading({ title = "Memuat data siswa..." }: { title?: string }) {
  return <LoadingState title={title} />;
}

export function StudentError({ resource }: { resource: ResourceState }) {
  const title = resource.statusCode === 404 ? "Data tidak ditemukan" :
    resource.statusCode === 403 ? "Akses ditolak" :
      resource.statusCode === 401 ? "Sesi telah berakhir" : "Data belum dapat dimuat";
  const action = resource.statusCode === 401 ? (
    <Link href="/login?role=student&reason=session-expired" className="es-button">Masuk Kembali</Link>
  ) : resource.retry ? (
    <button type="button" className="es-button" onClick={resource.retry}>Coba Lagi</button>
  ) : undefined;
  return (
    <ErrorState
      title={title}
      description={resource.message}
      action={action}
    />
  );
}

export function StudentEmpty({ title, description }: { title: string; description?: string }) {
  return <EmptyState title={title} description={description} />;
}
