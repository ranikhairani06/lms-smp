"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMemo, useState } from "react";
import { EmptyState, ErrorState, LoadingState } from "@/components/lms/state";
import { useAdminResource } from "@/app/admin/_components/useAdminApi";
import {
  Button,
  PageHeading,
  Pagination,
  SearchField,
  StatCard,
  StatusBadge,
  TableEmpty,
  adminStyles as s,
} from "@/app/admin/_components/AdminUI";

type ApiTeacher = {
  id: number;
  employee_no?: string | null;
  user?: { id?: number; name?: string | null } | null;
};

type ApiYear = {
  id: number;
  name: string;
  is_deleted?: boolean;
};

type ApiClass = {
  id: number;
  name: string;
  grade_level: number;
  academic_year_id: number;
  homeroom_teacher_id?: number | null;
  homeroom_teacher?: ApiTeacher | null;
  academic_year?: ApiYear | null;
  students_count: number;
  active_students_count?: number;
  capacity?: number | null;
  is_active: boolean;
};

type ApiStudent = {
  id: number;
  nisn: string;
  class_room_id: number | null;
  is_logged_in?: boolean;
  last_login_at?: string | null;
  last_activity_at?: string | null;
  user?: {
    id?: number;
    name?: string;
    is_active?: boolean;
    must_change_password?: boolean;
  };
  class_room?: { id: number; name: string; grade_level?: number } | null;
};

const gradeLevelLabel = (gradeLevel?: number) =>
  gradeLevel === 7 ? "Kelas VII" : gradeLevel === 8 ? "Kelas VIII" : gradeLevel === 9 ? "Kelas IX" : "—";

const formatLastActivity = (value?: string | null) => {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const datePart = new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
  const timePart = new Intl.DateTimeFormat("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Jakarta",
  }).format(date).replace(".", ":");
  return `${datePart}, ${timePart}`;
};

export default function RombelDetailPage() {
  const params = useParams();
  const rawId = typeof params.id === "string" ? params.id : String(params.id?.[0] ?? "");
  const rombelId = Number(rawId);

  const classResource = useAdminResource<ApiClass[]>("classes");
  const studentResource = useAdminResource<ApiStudent[]>("students");
  const yearResource = useAdminResource<ApiYear[]>("academic-years");
  const teacherResource = useAdminResource<ApiTeacher[]>("teachers");

  const [keyword, setKeyword] = useState("");
  const [page, setPage] = useState(1);

  const rombel = useMemo(
    () => (classResource.data ?? []).find((item) => item.id === rombelId) ?? null,
    [classResource.data, rombelId],
  );

  const rombelYear = useMemo(() => {
    if (!rombel) return null;
    return rombel.academic_year ?? (yearResource.data ?? []).find((y) => y.id === rombel.academic_year_id) ?? null;
  }, [rombel, yearResource.data]);

  const homeroomTeacher = useMemo(() => {
    if (!rombel) return null;
    return rombel.homeroom_teacher ?? (teacherResource.data ?? []).find((t) => t.id === rombel.homeroom_teacher_id) ?? null;
  }, [rombel, teacherResource.data]);

  const classStudents = useMemo(() => {
    if (!Number.isFinite(rombelId)) return [];
    return (studentResource.data ?? [])
      .filter((item) => item.class_room_id === rombelId || item.class_room?.id === rombelId)
      .map((item) => ({
        id: item.id,
        nisn: item.nisn,
        name: item.user?.name ?? "—",
        status: item.user?.is_active === false ? "Terkunci" : item.user?.must_change_password ? "Belum Ganti Password" : "Aktif",
        isLoggedIn: Boolean(item.is_logged_in),
        activity: formatLastActivity(item.last_activity_at ?? item.last_login_at),
      }));
  }, [studentResource.data, rombelId]);

  const filtered = useMemo(
    () => classStudents.filter((student) => `${student.name} ${student.nisn}`.toLowerCase().includes(keyword.toLowerCase())),
    [classStudents, keyword],
  );

  const pageSize = 10;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);

  const loading = classResource.loading || studentResource.loading || yearResource.loading || teacherResource.loading;
  const error = classResource.error ?? studentResource.error ?? yearResource.error ?? teacherResource.error;

  const reloadAll = async () => {
    await Promise.all([classResource.reload(), studentResource.reload(), yearResource.reload(), teacherResource.reload()]);
  };

  const rombelTitle = rombel ? (rombel.name.toLowerCase().startsWith("kelas") ? rombel.name : `Kelas ${rombel.name}`) : "Detail Rombongan Belajar";
  const activeLoginCount = classStudents.filter((item) => item.isLoggedIn).length;
  const pendingPasswordCount = classStudents.filter((item) => item.status === "Belum Ganti Password").length;

  return (
    <>
      <PageHeading
        breadcrumbs={["LMS", "Master Data", "Rombongan Belajar", rombelTitle]}
        title={`Daftar Siswa — ${rombelTitle}`}
        description={
          rombel
            ? `${gradeLevelLabel(rombel.grade_level)} • Tahun Ajaran ${rombelYear?.name ?? "—"}${homeroomTeacher?.user?.name ? ` • Wali Kelas: ${homeroomTeacher.user.name}` : ""}`
            : "Daftar peserta didik yang terdaftar pada rombongan belajar."
        }
        actions={
          <div className={s.headingActions}>
            <Link href="/admin" className={`${s.button} ${s.button_outline}`}>
              Kembali ke Dashboard
            </Link>
            <Link href="/admin/master-data/rombel" className={`${s.button} ${s.button_primary}`}>
              Semua Rombel
            </Link>
          </div>
        }
      />

      {loading && <LoadingState title="Memuat daftar siswa rombel..." />}
      {error && (
        <ErrorState
          title={error}
          action={
            <Button variant="outline" onClick={() => void reloadAll()}>
              Coba Lagi
            </Button>
          }
        />
      )}

      {!loading && !error && !rombel && (
        <EmptyState
          title="Rombongan belajar tidak ditemukan"
          description="Data rombel yang Anda cari tidak tersedia atau telah dihapus."
          action={
            <Link href="/admin/master-data/rombel" className={`${s.button} ${s.button_outline}`}>
              Kembali ke Rombongan Belajar
            </Link>
          }
        />
      )}

      {!loading && !error && rombel && (
        <>
          <div className={`${s.statGridThree} ${s.adminStatRow}`}>
            <StatCard
              label="Total Siswa di Rombel"
              value={rombel.capacity !== null && rombel.capacity !== undefined ? `${classStudents.length}/${rombel.capacity} Siswa` : `${classStudents.length} Siswa`}
              icon="users-group-rounded-linear"
              tone="primary"
              compact
            />
            <StatCard
              label="Siswa Aktif Login"
              value={`${activeLoginCount} Siswa`}
              icon="user-check-linear"
              tone="success"
              compact
            />
            <StatCard
              label="Belum Ganti Password"
              value={`${pendingPasswordCount} Siswa`}
              icon="lock-keyhole-linear"
              tone="warning"
              compact
            />
          </div>

          <div className={s.toolbar}>
            <SearchField
              value={keyword}
              onChange={(value) => {
                setKeyword(value);
                setPage(1);
              }}
              placeholder="Cari nama siswa atau NISN..."
            />
          </div>

          <div className={s.tableWrap}>
            <table className={`${s.dataTable} ${s.studentDataTable}`}>
              <thead>
                <tr>
                  <th>NISN</th>
                  <th>Nama Siswa</th>
                  <th>Status Akun LMS</th>
                  <th>Aktivitas Terakhir</th>
                </tr>
              </thead>
              <tbody>
                {pageRows.map((student) => (
                  <tr key={student.id}>
                    <td>{student.nisn}</td>
                    <td>
                      <span className={s.tableStrong}>{student.name}</span>
                    </td>
                    <td>
                      <StatusBadge
                        className={s.studentStatusPill}
                        tone={student.status === "Aktif" ? "info" : student.status === "Terkunci" || student.status === "Nonaktif" ? "danger" : "neutral"}
                      >
                        {student.status}
                      </StatusBadge>
                    </td>
                    <td>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-xs)" }}>
                        {student.isLoggedIn && (
                          <span
                            title="Sedang login"
                            aria-label="Sedang login"
                            style={{
                              width: "8px",
                              height: "8px",
                              borderRadius: "var(--radius-circle)",
                              backgroundColor: "var(--color-success)",
                              flexShrink: 0,
                            }}
                          />
                        )}
                        <span>{student.activity}</span>
                      </span>
                    </td>
                  </tr>
                ))}
                {filtered.length === 0 && (
                  <TableEmpty
                    colSpan={4}
                    label={
                      classStudents.length === 0
                        ? "Belum ada siswa yang terdaftar pada rombongan belajar ini."
                        : "Siswa tidak ditemukan."
                    }
                  />
                )}
              </tbody>
            </table>
            <Pagination
              className={s.studentPagination}
              variant="directory"
              current={currentPage}
              total={pageCount}
              onChange={setPage}
              label={`Menampilkan ${filtered.length ? (currentPage - 1) * pageSize + 1 : 0}-${Math.min(currentPage * pageSize, filtered.length)} dari ${filtered.length} siswa`}
              emphasizeLabelNumbers
            />
          </div>
        </>
      )}
    </>
  );
}
