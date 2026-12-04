"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import * as XLSX from "xlsx";
import AdminIcon from "@/app/admin/_components/AdminIcons";
import { Button, InfoBanner, PageHeading, Pagination, Panel, StatusBadge, adminStyles as s } from "@/app/admin/_components/AdminUI";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { EmptyState, ErrorState, LoadingState } from "@/components/lms/state";
import styles from "./page.module.css";

type AuditLog = {
  id: number;
  user_id?: number | null;
  role?: string | null;
  role_label?: string | null;
  user_role?: string | null;
  status?: string | null;
  status_label?: string | null;
  description?: string | null;
  user?: { id: number; name?: string | null; username?: string | null; role?: string | null } | null;
  event: string;
  entity_type?: string | null;
  entity_id?: number | null;
  detail?: string | Record<string, unknown> | null;
  created_at: string;
};
type AuditPage = { data: AuditLog[]; current_page: number; last_page: number; total: number; per_page: number };
type AuditFilterOption = { value: string; label: string };
type AuditFilterOptions = { roles: AuditFilterOption[]; statuses: AuditFilterOption[] };

const ROLE_OPTIONS: Array<{ value: "Super Admin" | "Guru" | "Orang Tua" | "Siswa"; label: string }> = [
  { value: "Super Admin", label: "Super Admin" },
  { value: "Guru", label: "Guru" },
  { value: "Orang Tua", label: "Orang Tua" },
  { value: "Siswa", label: "Siswa" },
];

function mapRoleLabel(rawRole?: unknown): "Super Admin" | "Guru" | "Orang Tua" | "Siswa" | null {
  if (typeof rawRole !== "string") return null;
  const normalized = rawRole.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!normalized) return null;
  if (normalized === "admin" || normalized === "super_admin" || normalized === "superadmin" || normalized === "administrator") return "Super Admin";
  if (normalized === "teacher" || normalized === "guru") return "Guru";
  if (normalized === "parent" || normalized === "orang_tua" || normalized === "orangtua" || normalized === "wali") return "Orang Tua";
  if (normalized === "student" || normalized === "siswa") return "Siswa";
  return null;
}

function extractDetailRole(detail: unknown): unknown {
  if (!detail) return null;
  if (typeof detail === "object" && !Array.isArray(detail)) {
    const obj = detail as Record<string, unknown>;
    return obj.role ?? obj.peran ?? null;
  }
  if (typeof detail === "string") {
    const trimmed = detail.trim();
    if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
      try {
        const parsed = JSON.parse(trimmed) as Record<string, unknown>;
        return parsed.role ?? parsed.peran ?? null;
      } catch {
        return null;
      }
    }
  }
  return null;
}

const EVENT_LABELS: Record<string, string> = {
  api_login: "Login ke sistem",
  login: "Login ke sistem",
  api_logout: "Logout dari sistem",
  logout: "Logout dari sistem",
  login_failed: "Percobaan login gagal",
  api_login_failed: "Percobaan login gagal",
  failed_login: "Percobaan login gagal",
  auth_failed: "Autentikasi gagal",
  password_changed: "Mengubah kata sandi",
  password_updated: "Mengubah kata sandi",
  student_password_reset: "Mereset kata sandi siswa",
  teacher_password_reset: "Mereset kata sandi guru",
  parent_password_reset: "Mereset kata sandi orang tua",
  academic_year_activated: "Mengaktifkan tahun ajaran",
  semester_activated: "Mengaktifkan semester",
  assessment_submitted: "Mengumpulkan tugas/ujian",
  exam_auto_submitted: "Pengumpulan ujian otomatis",
  students_imported: "Mengimpor data siswa",
};

const DETAIL_KEY_LABELS: Record<string, string> = {
  username: "Username",
  email: "Email",
  role: "Peran",
  reason: "Alasan",
  message: "Pesan",
  status: "Status",
  name: "Nama",
  ip: "IP",
  ip_address: "IP",
  device_name: "Perangkat",
  count: "Jumlah",
  total: "Total",
};

function formatEventLabel(event?: string | null): string {
  const key = typeof event === "string" ? event.trim() : "";
  if (!key) return "";
  const normalized = key.toLowerCase();
  if (EVENT_LABELS[normalized]) return EVENT_LABELS[normalized];
  const words = key.replace(/^api_/i, "").replace(/[_-]+/g, " ").trim();
  return words ? words.charAt(0).toUpperCase() + words.slice(1) : "";
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value.trim();
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (Array.isArray(value)) return value.map(formatDetailValue).filter(Boolean).join(", ");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([key, item]) => {
        const formatted = formatDetailValue(item);
        if (!formatted) return "";
        const label = DETAIL_KEY_LABELS[key.toLowerCase()] ?? key.replace(/[_-]+/g, " ").replace(/^./, (char) => char.toUpperCase());
        return `${label}: ${formatted}`;
      })
      .filter(Boolean)
      .join(", ");
  }
  return "";
}

function formatDetail(detail: unknown): string {
  if (detail === null || detail === undefined) return "";
  if (typeof detail === "string") {
    const trimmed = detail.trim();
    if (!trimmed) return "";
    if ((trimmed.startsWith("{") && trimmed.endsWith("}")) || (trimmed.startsWith("[") && trimmed.endsWith("]"))) {
      try {
        return formatDetailValue(JSON.parse(trimmed));
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }
  return formatDetailValue(detail);
}

function formatActivityDescription(row: AuditLog): string {
  if (typeof row.description === "string" && row.description.trim()) {
    return row.description.trim();
  }
  const eventLabel = formatEventLabel(row.event);
  const detailText = formatDetail(row.detail);
  if (eventLabel && detailText) {
    if (eventLabel.toLowerCase() === detailText.toLowerCase()) return eventLabel;
    return `${eventLabel} (${detailText})`;
  }
  return eventLabel || detailText || "—";
}

function normalizeAuditPage(value: unknown): AuditPage {
  const response = value && typeof value === "object" ? value as Record<string, unknown> : {};
  const nested = response.data && !Array.isArray(response.data) && typeof response.data === "object"
    ? response.data as Record<string, unknown>
    : response;
  const meta = nested.meta && typeof nested.meta === "object" ? nested.meta as Record<string, unknown> : {};
  const data = Array.isArray(nested.data) ? nested.data as AuditLog[] : Array.isArray(response.data) ? response.data as AuditLog[] : [];
  const numberOr = (candidate: unknown, fallback: number) => typeof candidate === "number" && Number.isFinite(candidate) ? candidate : fallback;
  return {
    data,
    current_page: numberOr(nested.current_page ?? meta.current_page, 1),
    last_page: Math.max(1, numberOr(nested.last_page ?? meta.last_page, 1)),
    total: numberOr(nested.total ?? meta.total, data.length),
    per_page: numberOr(nested.per_page ?? meta.per_page, 20),
  };
}

const ROLE_API_MAP: Record<string, string> = {
  "Super Admin": "admin",
  Guru: "teacher",
  "Orang Tua": "parent",
  Siswa: "student",
};

const STATUS_API_MAP: Record<string, string> = {
  Berhasil: "success",
  Gagal: "failed",
};

const dateRange = (range: string) => {
  const now = new Date();
  const to = now.toISOString().slice(0, 10);
  const fromDate = new Date(now);
  if (range === "7 Hari Terakhir") fromDate.setDate(now.getDate() - 6);
  else if (range === "30 Hari Terakhir") fromDate.setDate(now.getDate() - 29);
  else if (range === "Bulan Ini") fromDate.setDate(1);
  else return { from: "", to: "" };
  return { from: fromDate.toISOString().slice(0, 10), to };
};
const textOrDash = (value: unknown) => {
  if (value === null || value === undefined) return "—";
  if (typeof value === "string") return value.trim() || "—";
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try { return JSON.stringify(value) || "—"; }
  catch { return "—"; }
};
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "—";

export default function LaporanAktivitasPage() {
  const router = useRouter();
  const [result, setResult] = useState<AuditPage | null>(null);
  const [filterOptions, setFilterOptions] = useState<AuditFilterOptions | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  useAutoDismiss(exportError, () => setExportError(null));
  const [range, setRange] = useState("7 Hari Terakhir");
  const [role, setRole] = useState("Semua Peran");
  const [status, setStatus] = useState("Semua Status");
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ range: "7 Hari Terakhir", role: "Semua Peran", status: "Semua Status" });
  useEffect(() => {
    let active = true;
    void apiRequest<unknown>("admin/audit-logs/filters").then((response) => {
      if (!active || !response || typeof response !== "object") return;
      const envelope = response as { data?: unknown };
      const data = envelope.data && typeof envelope.data === "object" ? envelope.data as Record<string, unknown> : null;
      if (!data) return;
      const readOptions = (value: unknown): AuditFilterOption[] => Array.isArray(value)
        ? value.flatMap((item) => {
          if (!item || typeof item !== "object") return [];
          const option = item as Record<string, unknown>;
          return typeof option.value === "string" && typeof option.label === "string"
            ? [{ value: option.value, label: option.label }]
            : [];
        })
        : [];
      const roles = readOptions(data.roles);
      const statuses = readOptions(data.statuses);
      if (roles.length && statuses.length) setFilterOptions({ roles, statuses });
    }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const [exporting, setExporting] = useState(false);

  const buildFilterParams = useCallback(() => {
    const params = new URLSearchParams();
    const dates = dateRange(filters.range);
    if (dates.from) params.set("date_from", dates.from);
    if (dates.to) params.set("date_to", dates.to);
    const apiRole = ROLE_API_MAP[filters.role];
    if (apiRole) params.set("role", apiRole);
    const apiStatus = STATUS_API_MAP[filters.status];
    if (apiStatus) params.set("status", apiStatus);
    return params;
  }, [filters.range, filters.role, filters.status]);

  const load = useCallback(async (targetPage: number) => {
    setLoading(true); setError(null);
    const params = buildFilterParams();
    params.set("page", String(targetPage));
    params.set("per_page", "20");
    try { setResult(normalizeAuditPage(await apiRequest<unknown>(`admin/audit-logs?${params.toString()}`))); }
    catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) router.replace("/login?role=admin&reason=session-expired");
      setError(cause instanceof ApiError ? cause.message : "Data aktivitas belum dapat dimuat. Silakan coba lagi.");
      if (cause instanceof ApiError && cause.status === 404) setResult(null);
    } finally { setLoading(false); }
  }, [buildFilterParams, router]);
  useEffect(() => { void Promise.resolve().then(() => load(page)); }, [load, page]);

  const rows = useMemo(() => result?.data ?? [], [result]);
  const resolveRowRole = useCallback((row: AuditLog): string => {
    const direct = mapRoleLabel(row.user?.role ?? row.user_role ?? row.role ?? row.role_label ?? extractDetailRole(row.detail));
    if (direct) return direct;
    if (row.user?.username && /admin/i.test(row.user.username)) return "Super Admin";
    return "—";
  }, []);
  const deriveRowStatus = useCallback((row: AuditLog): "Berhasil" | "Gagal" => {
    const rawStatus = typeof row.status === "string" ? row.status.trim().toLowerCase() : "";
    if (rawStatus) {
      if (/(?:fail|error|denied|invalid|gagal)/i.test(rawStatus)) return "Gagal";
      if (/(?:success|ok|berhasil)/i.test(rawStatus)) return "Berhasil";
    }
    return /(?:fail|error|denied|invalid|gagal)/i.test(row.event || "") ? "Gagal" : "Berhasil";
  }, []);
  const filtered = rows;

  const exportLogs = async () => {
    if (exporting) return;
    setExportError(null);
    setExporting(true);
    try {
      const params = buildFilterParams();
      const query = params.toString();
      const response = await fetch(`/api/admin/audit-logs/export${query ? `?${query}` : ""}`, {
        credentials: "same-origin",
        cache: "no-store",
      });
      if (response.status === 401) {
        router.replace("/login?role=admin&reason=session-expired");
        return;
      }
      if (!response.ok) {
        const contentType = response.headers.get("content-type") || "";
        const body = contentType.includes("json") ? await response.json().catch(() => null) : null;
        setExportError(
          response.status === 403
            ? "Anda tidak memiliki izin untuk melakukan tindakan ini."
            : response.status === 404
              ? "Data yang diminta tidak ditemukan."
              : response.status >= 500
                ? "Server sedang mengalami gangguan. Silakan coba lagi."
                : body?.message || "Ekspor log aktivitas gagal. Silakan coba lagi.",
        );
        return;
      }
      const contentType = response.headers.get("content-type") || "";
      const disposition = response.headers.get("content-disposition") || "";
      const match = disposition.match(/filename\*?=(?:UTF-8'')?["']?([^"';]+)["']?/i);
      const rawName = match?.[1] ? decodeURIComponent(match[1]) : "laporan-aktivitas.xlsx";
      const xlsxName = rawName.replace(/\.csv$/i, ".xlsx");
      let blob: Blob;
      if (contentType.includes("spreadsheetml") || /\.xlsx$/i.test(rawName)) {
        blob = await response.blob();
      } else {
        const csvText = await response.text();
        const workbook = XLSX.read(csvText, { type: "string" });
        const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
        blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      }
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = xlsxName.endsWith(".xlsx") ? xlsxName : `${xlsxName}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError("Tidak dapat terhubung ke server. Silakan coba lagi.");
    } finally {
      setExporting(false);
    }
  };

  return <>
    <PageHeading breadcrumbs={["LMS", "Laporan", "Laporan Aktivitas"]} title="Laporan Aktivitas Pengguna" description="Riwayat aktivitas pengguna di sistem. Hanya dapat dilihat." variant="card" actions={<Button className={styles.exportButton} icon="table-linear" disabled={exporting} onClick={() => void exportLogs()}>{exporting ? "Mengekspor..." : "Ekspor Log (XLSX)"}</Button>} />
    {exportError && <InfoBanner tone="danger">{exportError}</InfoBanner>}
    <Panel className={styles.filterPanel}><div className={styles.filterGrid}>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="calendar-linear" size={12} /> Rentang Tanggal</span><span className={styles.selectWrap}><select className={styles.filterSelect} value={range} onChange={(event) => setRange(event.target.value)}><option>7 Hari Terakhir</option><option>30 Hari Terakhir</option><option>Bulan Ini</option><option>Semua Waktu</option></select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="users-group-rounded-linear" size={12} /> Peran Pengguna</span><span className={styles.selectWrap}><select className={styles.filterSelect} value={role} onChange={(event) => setRole(event.target.value)}><option value="Semua Peran">Semua Peran</option>{(filterOptions?.roles.map((item) => ({ value: item.value === "admin" ? "Super Admin" : item.label, label: item.value === "admin" ? "Super Admin" : item.label })) ?? ROLE_OPTIONS).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <label className={styles.filterItem}><span className={styles.filterLabel}><AdminIcon name="check-circle-linear" size={12} /> Status</span><span className={styles.selectWrap}><select className={styles.filterSelect} value={status} onChange={(event) => setStatus(event.target.value)}><option value="Semua Status">Semua Status</option>{(filterOptions?.statuses.map((item) => ({ value: item.label, label: item.label })) ?? [{ value: "Berhasil", label: "Berhasil" }, { value: "Gagal", label: "Gagal" }]).map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select><AdminIcon name="alt-arrow-down-linear" size={16} /></span></label>
      <div className={styles.filterActions}><Button className={styles.applyFilterButton} icon="slider-horizontal-linear" onClick={() => { setFilters({ range, role, status }); setPage(1); }}>Terapkan Filter</Button><Button className={styles.resetButton} variant="ghost" icon="refresh-linear" onClick={() => { setRange("7 Hari Terakhir"); setRole("Semua Peran"); setStatus("Semua Status"); setFilters({ range: "7 Hari Terakhir", role: "Semua Peran", status: "Semua Status" }); setPage(1); }}>Reset</Button></div>
    </div></Panel>
    {loading ? <LoadingState title="Memuat laporan aktivitas..." /> : error ? <ErrorState title={error} action={<Button variant="outline" onClick={() => void load(page)}>Coba Lagi</Button>} /> : !rows.length ? <EmptyState title="Belum ada aktivitas" description="Belum ada data aktivitas yang tersedia." /> : <Panel className={styles.activityTablePanel}>
      <div className={styles.activityTableTitle}><span className={styles.activityTitleIcon}><AdminIcon name="history-linear" size={20} /></span><h2>Tabel Riwayat Aktivitas</h2></div>
      {filtered.length === 0 ? <EmptyState title="Tidak ada aktivitas yang sesuai dengan filter yang dipilih." description="Ubah filter untuk melihat aktivitas lainnya." /> : <div className={`${s.tableWrap} ${styles.activityTableWrap}`}><table className={`${s.dataTable} ${styles.activityTable}`}>
        <thead><tr><th><span className={styles.timestampHeading}>Timestamp (WIB)</span></th><th>Pengguna &amp; Identitas</th><th>Peran</th><th>Deskripsi Aktivitas</th><th>Status</th></tr></thead>
        <tbody>{filtered.map((row) => { const name = row.user?.name || row.user?.username || "—"; const displayRole = resolveRowRole(row); const rowStatus = deriveRowStatus(row); const description = formatActivityDescription(row); return <tr key={row.id}>
          <td><span className={styles.activityTimestamp}><AdminIcon name="clock-circle-linear" size={13} /> {new Date(row.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })}</span></td>
          <td><div className={styles.activityIdentity}><span className={styles.activityAvatar} data-role={displayRole}>{initials(name)}</span><span className={styles.activityIdentityText}><span className={styles.activityName}>{name}</span><span className={s.tableSub}>{textOrDash(row.user?.username)}</span></span></div></td>
          <td><StatusBadge className={styles.roleBadge} tone={displayRole === "Super Admin" ? "primary" : displayRole === "Guru" ? "info" : displayRole === "Siswa" ? "success" : displayRole === "Orang Tua" ? "warning" : "neutral"}>{displayRole}</StatusBadge></td>
          <td><span className={styles.activityDescription} title={description}>{description}</span></td>
          <td><StatusBadge className={styles.activityStatus} tone={rowStatus === "Berhasil" ? "success" : "danger"}>{rowStatus}</StatusBadge></td>
        </tr>; })}</tbody>
      </table></div>}
      {result && <Pagination variant="directory" className={`${styles.activityPagination} ${s.masterDataPagination}`} controlsClassName={styles.activityPageControls} current={result.current_page} total={result.last_page} onChange={setPage} label={`Menampilkan ${result.data.length} dari ${result.total} log aktivitas`} emphasizeLabelNumbers />}
    </Panel>}
  </>;
}
