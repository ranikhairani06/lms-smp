"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import AdminIcon from "@/app/admin/_components/AdminIcons";
import useAdminDirectoryFilter from "@/app/admin/_components/useAdminDirectoryFilter";
import {
  ManagementActionButtons,
  ManagementFormField as Field,
  ManagementModal as Modal,
  ManagementPageHeader as PageHeading,
  ManagementPagination as Pagination,
  ManagementStatCard,
  ManagementStatusBadge as StatusBadge,
  ManagementTable,
  ManagementToolbar,
  type ManagementStat,
} from "@/app/admin/pengguna/_components/ManagementComponents";
import { AdminTableIconButton, Button, InfoBanner, TableEmpty, adminStyles as s } from "@/app/admin/_components/AdminUI";
import { ErrorState, LoadingState } from "@/components/lms/state";
import { ApiError, apiRequest } from "@/lib/api";
import { useAdminMutation, useAdminResource } from "@/app/admin/_components/useAdminApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";

type ParentDirectoryItem = {
  id: number;
  userId: number | null;
  isLocked: boolean;
  name: string;
  child: string;
  allChildrenText: string;
  additionalChildren: number;
  phone: string;
  status: string;
  access: string;
  rawAccess: string | null;
  is_logged_in?: boolean;
  address: string;
  email: string;
};

type ApiStudent = {
  id: number;
  nisn: string;
  class_room_id?: number | null;
  user?: { name?: string };
  class_room?: { id?: number; name?: string } | null;
};
type ApiClassRoom = {
  id: number;
  name?: string;
  homeroom_teacher?: { user?: { name?: string | null } | null } | null;
};
type ApiParent = {
  id: number;
  user_id?: number;
  student_id?: number;
  phone?: string | null;
  address?: string | null;
  relation?: string | null;
  student_ids?: number[];
  children_count?: number;
  additional_children_count?: number;
  is_locked?: boolean;
  is_logged_in?: boolean;
  last_login_at?: string | null;
  last_activity_at?: string | null;
  user?: {
    id?: number;
    name?: string;
    email?: string | null;
    is_active?: boolean;
    must_change_password?: boolean;
    last_login_at?: string | null;
    last_activity_at?: string | null;
  };
  student?: ApiStudent | null;
  students?: ApiStudent[];
};

const RELATION_OPTIONS = ["Ayah Kandung", "Ibu Kandung", "Wali Murid"] as const;
const MAX_LINKED_CHILDREN = 10;

function normalizeRelation(value?: string | null): string {
  const trimmed = value?.trim() ?? "";
  if (!trimmed) return "Ayah Kandung";
  const lower = trimmed.toLowerCase();
  if (lower === "ayah" || lower === "ayah kandung") return "Ayah Kandung";
  if (lower === "ibu" || lower === "ibu kandung") return "Ibu Kandung";
  if (lower === "wali" || lower === "wali murid") return "Wali Murid";
  return RELATION_OPTIONS.includes(trimmed as (typeof RELATION_OPTIONS)[number]) ? trimmed : "Ayah Kandung";
}

function formatStudentLabel(student: ApiStudent): string {
  return `${student.user?.name ?? "—"} • ${student.class_room?.name?.replace(/^Kelas\s+/i, "") ?? "—"}`;
}

const formatLastAccess = (value?: string | null) => {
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

const getParentSearchText = (parent: ParentDirectoryItem) => `${parent.name} ${parent.child} ${parent.allChildrenText} ${parent.phone}`;
const matchesParentCategory = (parent: ParentDirectoryItem, category: string) => {
  if (category === "Semua Kategori") return true;
  if (category === "Terkunci") return parent.status === "Nonaktif" || parent.status === "Terkunci";
  return parent.status === category;
};

export default function OrangTuaPage() {
  const router = useRouter();
  const parentResource = useAdminResource<ApiParent[]>("parents");
  const studentResource = useAdminResource<ApiStudent[]>("students");
  const [apiError, setApiError] = useState("");
  const [apiSuccess, setApiSuccess] = useState("");
  useAutoDismiss(apiSuccess, () => setApiSuccess(""));
  const [editingParent, setEditingParent] = useState<ApiParent | null>(null);
  const [deleteParent, setDeleteParent] = useState<ApiParent | null>(null);
  const [lockTarget, setLockTarget] = useState<{ userId: number; name: string; child: string; isLocked: boolean } | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState("");
  const [homeroomByClassId, setHomeroomByClassId] = useState<Record<number, string>>({});

  useEffect(() => {
    let active = true;
    void apiRequest<unknown>("admin/classes")
      .catch(() => null)
      .then((classesRes) => {
        if (!active) return;
        if (classesRes && typeof classesRes === "object") {
          const root = classesRes as { data?: unknown };
          const list = Array.isArray(classesRes)
            ? classesRes
            : Array.isArray(root.data)
              ? root.data
              : [];
          const homeroomMap: Record<number, string> = {};
          for (const entry of list) {
            if (!entry || typeof entry !== "object") continue;
            const room = entry as ApiClassRoom;
            const teacherName = room.homeroom_teacher?.user?.name?.trim();
            if (typeof room.id === "number" && teacherName) {
              homeroomMap[room.id] = teacherName;
            }
          }
          setHomeroomByClassId(homeroomMap);
        }
      });
    return () => { active = false; };
  }, []);

  const parentRows: ParentDirectoryItem[] = (parentResource.data ?? []).map((item) => {
    const child = item.student;
    const uid = item.user?.id ?? item.user_id ?? null;
    const rawAccess = item.last_activity_at ?? item.last_login_at ?? item.user?.last_activity_at ?? item.user?.last_login_at ?? null;
    const isLocked = item.is_locked === true || item.user?.is_active === false;
    const linkedStudents = item.students ?? (child ? [child] : []);
    const additionalChildren = item.additional_children_count
      ?? (linkedStudents.length > 1 ? linkedStudents.length - 1 : 0);
    return {
      id: item.id,
      userId: typeof uid === "number" ? uid : null,
      isLocked,
      name: item.user?.name ?? "—",
      child: child ? formatStudentLabel(child) : "—",
      allChildrenText: linkedStudents.map((st) => `${st.user?.name ?? ""} ${st.nisn ?? ""}`).join(" "),
      additionalChildren,
      phone: item.phone ?? "—",
      status: isLocked ? "Terkunci" : item.user?.must_change_password ? "Belum Ganti Password" : "Aktif",
      access: formatLastAccess(rawAccess),
      rawAccess,
      is_logged_in: item.is_logged_in === true,
      address: item.address ?? "",
      email: item.user?.email ?? "",
    };
  });
  const [modal, setModal] = useState(false);
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ name: "", relation: "Ayah Kandung", phone: "", email: "", address: "", student: "" });
  const [primaryStudentId, setPrimaryStudentId] = useState<number | null>(null);
  const [additionalStudentIds, setAdditionalStudentIds] = useState<number[]>([]);
  const [showExtraPicker, setShowExtraPicker] = useState(false);
  const [extraStudentQuery, setExtraStudentQuery] = useState("");
  const [touched, setTouched] = useState<Partial<Record<"name" | "relation" | "phone" | "email" | "address" | "student", boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);

  const allStudents = studentResource.data ?? [];
  const selectedStudent = allStudents.find((item) =>
    (primaryStudentId !== null && item.id === primaryStudentId)
    || formatStudentLabel(item) === form.student
    || item.nisn === form.student,
  ) ?? (editingParent?.student && primaryStudentId === editingParent.student.id ? editingParent.student : undefined);

  const emailIsValid = !form.email.trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const phoneIsValid = /^\d{8,15}$/.test(form.phone);
  const isEditing = Boolean(editingParent);
  const fieldErrors = {
    name: form.name.trim() ? "" : "Nama lengkap wajib diisi.",
    relation: RELATION_OPTIONS.includes(form.relation as (typeof RELATION_OPTIONS)[number]) ? "" : "Pilih hubungan dengan siswa.",
    phone: !form.phone || phoneIsValid ? "" : "Nomor WhatsApp / HP harus terdiri dari 8–15 angka.",
    email: emailIsValid ? "" : "Masukkan alamat email yang valid.",
    address: "",
    student: selectedStudent ? "" : "Pilih siswa yang akan dihubungkan dengan akun ini.",
  };
  const shouldShowError = (field: keyof typeof fieldErrors) => submitAttempted || Boolean(touched[field]);
  const errorCount = Object.values(fieldErrors).filter(Boolean).length;
  const displayedErrorCount = (Object.keys(fieldErrors) as (keyof typeof fieldErrors)[]).filter((field) => shouldShowError(field) && Boolean(fieldErrors[field])).length;
  const refreshParents = async () => { await parentResource.reload(); };
  const createParent = useAdminMutation("POST", "parents", async () => { setApiSuccess("Akun orang tua berhasil ditambahkan."); setModal(false); await refreshParents(); }, refreshParents);
  const updateParent = useAdminMutation("PUT", `parents/${editingParent?.id ?? "0"}`, async () => { setApiSuccess("Akun orang tua berhasil diperbarui."); setModal(false); await refreshParents(); }, refreshParents);
  const removeParent = useAdminMutation("DELETE", `parents/${deleteParent?.id ?? "0"}`, async () => { setApiSuccess("Akun orang tua berhasil dihapus."); setDeleteParent(null); await refreshParents(); }, refreshParents);
  const activeFieldErrors = isEditing ? updateParent.fieldErrors : createParent.fieldErrors;
  const firstStudentIdsServerError = Object.entries(activeFieldErrors).find(([key]) => key === "student_ids" || key.startsWith("student_ids."))?.[1]?.[0];

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitAttempted(true);
    setApiError("");
    if (errorCount > 0) return;
    if (!selectedStudent) {
      setApiError("Pilih siswa yang akan dihubungkan dengan akun ini.");
      return;
    }
    const studentIds = [
      selectedStudent.id,
      ...additionalStudentIds.filter((id) => id !== selectedStudent.id),
    ].slice(0, MAX_LINKED_CHILDREN);
    const payload = {
      name: form.name.trim(),
      student_id: selectedStudent.id,
      student_ids: studentIds,
      relation: form.relation,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
    };
    const result = editingParent ? await updateParent.run(payload) : await createParent.run(payload);
    if (result) {
      setApiError("");
      setEditingParent(null);
    }
  };

  const toggleParentLock = async () => {
    if (!lockTarget) return;
    setLockBusy(true);
    setLockError("");
    try {
      const nextLocked = !lockTarget.isLocked;
      await apiRequest(`admin/users/${lockTarget.userId}/lock`, {
        method: "PUT",
        body: JSON.stringify({ locked: nextLocked }),
      });
      setApiSuccess(nextLocked ? `Akun ${lockTarget.name} berhasil dikunci.` : `Kunci akun ${lockTarget.name} berhasil dibuka.`);
      setLockTarget(null);
      await refreshParents();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) router.replace("/login?role=admin&reason=session-expired");
        if (error.status === 404) await refreshParents();
        setLockError(error.message);
      } else {
        setLockError("Status kunci akun belum dapat diperbarui. Silakan coba lagi.");
      }
    } finally {
      setLockBusy(false);
    }
  };
  const { keyword, setKeyword, category, setCategory, filtered } = useAdminDirectoryFilter({
    items: parentRows,
    getSearchText: getParentSearchText,
    matchesCategory: matchesParentCategory,
    initialCategory: "Semua Kategori",
  });
  const changeKeyword = (value: string) => {
    setKeyword(value);
    setPage(1);
  };
  const changeCategory = (value: string) => {
    setCategory(value);
    setPage(1);
  };
  const nowMonth = new Date().toISOString().slice(0, 7);
  const activeThisMonthCount = parentRows.filter((row) => row.rawAccess && row.rawAccess.slice(0, 7) === nowMonth).length;
  const statistics: ManagementStat[] = [
    { label: "Total Akun Orang Tua / Wali", value: String(parentRows.length), icon: "users-group-rounded-linear", tone: "primary" },
    { label: "Akun Aktif Bulan Ini", value: parentRows.some((row) => row.rawAccess) ? String(activeThisMonthCount) : "—", icon: "check-circle-linear", tone: "success" },
  ];
  const pageRows = filtered.slice((page - 1) * 7, page * 7);
  const selectedClassId = selectedStudent?.class_room?.id ?? selectedStudent?.class_room_id;
  const selectedHomeroomTeacher = typeof selectedClassId === "number" ? (homeroomByClassId[selectedClassId] ?? "—") : "—";

  const linkedAdditionalStudents = additionalStudentIds
    .map((id) => allStudents.find((st) => st.id === id) ?? editingParent?.students?.find((st) => st.id === id))
    .filter((st): st is ApiStudent => Boolean(st));

  const totalLinkedChildren = (selectedStudent ? 1 : 0) + linkedAdditionalStudents.length;

  const primarySearchTrimmed = form.student.trim().toLowerCase();
  const primarySuggestions = !primarySearchTrimmed || (selectedStudent && formatStudentLabel(selectedStudent).toLowerCase() === primarySearchTrimmed)
    ? []
    : allStudents
      .filter((item) => `${item.user?.name ?? ""} ${item.nisn} ${item.class_room?.name ?? ""}`.toLowerCase().includes(primarySearchTrimmed))
      .slice(0, 6);

  const extraSearchTrimmed = extraStudentQuery.trim().toLowerCase();
  const excludedIds = new Set<number>([
    ...(selectedStudent ? [selectedStudent.id] : []),
    ...additionalStudentIds,
  ]);
  const extraSuggestions = allStudents
    .filter((item) => !excludedIds.has(item.id))
    .filter((item) => !extraSearchTrimmed || `${item.user?.name ?? ""} ${item.nisn} ${item.class_room?.name ?? ""}`.toLowerCase().includes(extraSearchTrimmed))
    .slice(0, 6);

  const openEditParentModal = (parent: ParentDirectoryItem) => {
    const selected = parentResource.data?.find((item) => item.id === parent.id);
    if (!selected) return;
    createParent.reset();
    updateParent.reset();
    setApiError("");
    setEditingParent(selected);
    const primaryId = selected.student?.id ?? selected.student_id ?? null;
    const rawIds = selected.student_ids ?? selected.students?.map((st) => st.id) ?? [];
    const extraIds = rawIds.filter((id) => id !== primaryId);
    const primaryLabel = selected.student
      ? formatStudentLabel(selected.student)
      : (() => {
        const matched = allStudents.find((st) => st.id === primaryId);
        return matched ? formatStudentLabel(matched) : "";
      })();
    setPrimaryStudentId(primaryId);
    setAdditionalStudentIds(extraIds);
    setShowExtraPicker(false);
    setExtraStudentQuery("");
    setForm({
      name: selected.user?.name ?? parent.name,
      relation: normalizeRelation(selected.relation),
      phone: selected.phone ?? "",
      email: selected.user?.email ?? "",
      address: selected.address ?? "",
      student: primaryLabel,
    });
    setApiSuccess("");
    setTouched({});
    setSubmitAttempted(false);
    setModal(true);
  };

  return (
    <div className={s.parentManagementPage}>
      <PageHeading breadcrumbs={["LMS", "Manajemen Pengguna", "Manajemen Orang Tua (Wali)"]} title="Manajemen Orang Tua (Wali Murid)" description="Pengelolaan data akun wali murid terverifikasi, penautan akun siswa, dan nomor kontak darurat." />
      {apiError && <InfoBanner tone="danger">{apiError}</InfoBanner>}
      {apiSuccess && <InfoBanner tone="success">{apiSuccess}</InfoBanner>}
      {(createParent.error || updateParent.error) && !apiError && <InfoBanner tone="danger">{createParent.error ?? updateParent.error}</InfoBanner>}
      {(parentResource.loading || studentResource.loading) && <LoadingState title="Memuat data orang tua/wali..." />}
      {(parentResource.error || studentResource.error) && <ErrorState title={parentResource.error ?? studentResource.error ?? "Data belum dapat dimuat."} action={<Button variant="outline" onClick={() => void Promise.all([refreshParents(), studentResource.reload()])}>Coba Lagi</Button>} />}
      {/* Bagian tampilan: ringkasan akun orang tua dan aktivitas akun. */}
      <div className={`${s.statGridThree} ${s.adminStatRow}`}>
        {statistics.map((item) => <ManagementStatCard key={item.label} item={item} />)}
      </div>
      {/* Bagian tampilan: pencarian akun wali dan filter status akun. */}
      <ManagementToolbar
        keyword={keyword}
        onKeywordChange={changeKeyword}
        searchPlaceholder="Cari nomor HP atau nama siswa..."
        category={category}
        onCategoryChange={changeCategory}
        categoryOptions={["Semua Kategori", "Aktif", "Terkunci", "Belum Ganti Password"]}
      />
      {/* Bagian tampilan: direktori akun wali dan daftar siswa yang tertaut. */}
      <ManagementTable className={s.parentTableWrap} tableClassName={`${s.dataTable} ${s.directoryTable} ${s.parentTable}`} footer={<Pagination className={s.parentPagination} variant="directory" current={page} total={Math.max(1, Math.ceil(filtered.length / 7))} onChange={setPage} label={`Menampilkan ${filtered.length ? (page - 1) * 7 + 1 : 0}-${Math.min(page * 7, filtered.length)} dari ${filtered.length} orang tua/wali`} />}>
          <thead><tr><th>Siswa Terhubung &amp; Kelas</th><th>Nomor HP</th><th>Status Akun</th><th>Terakhir Akses</th><th>Aksi</th></tr></thead>
          <tbody>{pageRows.map((parent) => <tr key={parent.id}>
            <td><div className={s.parentChildren}><StatusBadge tone="primary" className={s.directoryBadge}><AdminIcon name="graduation-cap-linear" size={12} /> {parent.child}</StatusBadge>{parent.additionalChildren > 0 && <span className={s.parentAdditionalChildren}>+{parent.additionalChildren} anak <AdminIcon name="info-circle-linear" size={12} /></span>}</div></td>
            <td>{parent.phone}</td>
            <td><StatusBadge tone={parent.status === "Aktif" ? "success" : parent.status === "Terkunci" || parent.status === "Nonaktif" ? "danger" : "warning"} className={`${s.directoryBadge} ${s.directoryStatusBadge}`}>{parent.status}</StatusBadge></td>
            <td>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-xs)" }}>
                {parent.is_logged_in && (
                  <span
                    title="Sedang login"
                    aria-label="Sedang login"
                    style={{ width: 8, height: 8, borderRadius: "var(--radius-circle)", backgroundColor: "var(--color-success)", flexShrink: 0 }}
                  />
                )}
                <span>{parent.access}</span>
              </span>
            </td>
            <td><ManagementActionButtons><AdminTableIconButton icon="pen-linear" title="Edit" ariaLabel={`Edit ${parent.name}`} onClick={() => openEditParentModal(parent)} />{typeof parent.userId === "number" && <AdminTableIconButton icon={parent.isLocked ? "lock-unlocked-linear" : "lock-linear"} title={parent.isLocked ? "Buka kunci akun" : "Kunci akun"} ariaLabel={parent.isLocked ? `Buka kunci ${parent.name}` : `Kunci ${parent.name}`} onClick={() => { setLockError(""); setLockTarget({ userId: parent.userId as number, name: parent.name, child: parent.child, isLocked: parent.isLocked }); }} />}<AdminTableIconButton icon="trash-bin-trash-linear" title="Hapus" ariaLabel={`Hapus ${parent.name}`} disabled={removeParent.loading} onClick={() => { removeParent.reset(); setDeleteParent({ id: parent.id, user: { name: parent.name } }); }} /></ManagementActionButtons></td>
          </tr>)}{filtered.length === 0 && <TableEmpty colSpan={5} />}</tbody>
      </ManagementTable>

      {/* Bagian tampilan: modal tambah atau edit akun wali murid beserta penautan multi-anak. */}
      {modal && <Modal title={editingParent ? "Edit Akun Orang Tua / Wali" : "Tambah Orang Tua / Wali"} subtitle={editingParent ? `Perbarui profil, kontak, dan anak tertaut untuk wali ${editingParent.user?.name ?? editingParent.student?.user?.name ?? "siswa"}.` : "Registrasi akun wali murid dan tautkan dengan data peserta didik aktif."} onClose={() => { createParent.reset(); updateParent.reset(); setApiError(""); setModal(false); }} footer={<>{displayedErrorCount > 0 && <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)", maxWidth: "220px", color: "var(--color-error)", fontSize: "var(--text-l12-size)", lineHeight: "var(--text-l12-line)" }}><AdminIcon name="danger-triangle-linear" size={16} />Perbaiki {displayedErrorCount} kolom yang tidak valid sebelum melanjutkan.</div>}<div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)", marginLeft: "auto" }}><Button variant="outline" onClick={() => { createParent.reset(); updateParent.reset(); setApiError(""); setModal(false); }}>Batal</Button><Button type="submit" form="parent-form" icon="diskette-linear" disabled={displayedErrorCount > 0 || updateParent.loading || createParent.loading}>{editingParent ? (updateParent.loading ? "Menyimpan..." : "Simpan Perubahan") : (createParent.loading ? "Menyimpan..." : "Simpan Akun Orang Tua")}</Button></div></>}>
        <form id="parent-form" onSubmit={handleSubmit} noValidate>
          {(apiError || createParent.error || updateParent.error) && (
            <InfoBanner tone="danger">{apiError || createParent.error || updateParent.error}</InfoBanner>
          )}
          <div className={s.formGrid}>
            <div className={s.formFull}>
              <Field
                label="Nama Lengkap Orang Tua / Wali"
                value={form.name}
                onChange={(value) => setForm({ ...form, name: value })}
                onBlur={() => setTouched((current) => ({ ...current, name: true }))}
                error={activeFieldErrors.name?.[0] ?? (shouldShowError("name") ? fieldErrors.name : undefined)}
                required
                placeholder="Nama lengkap beserta gelar (jika ada)"
              />
            </div>
            <div className={s.formFull}>
              <div
                className={`${s.formField} ${(shouldShowError("relation") && fieldErrors.relation) || activeFieldErrors.relation?.[0] ? s.formFieldInvalid : ""}`}
                role="radiogroup"
                aria-label="Hubungan dengan Siswa"
                aria-invalid={(shouldShowError("relation") && Boolean(fieldErrors.relation)) || Boolean(activeFieldErrors.relation?.[0])}
              >
                <span>Hubungan dengan Siswa</span>
                <div className={s.choiceRow}>
                  {RELATION_OPTIONS.map((item) => (
                    <label className={`${s.choicePill} ${form.relation === item ? s.choicePillSelected : ""}`} key={item}>
                      <input
                        type="radio"
                        name="relation"
                        checked={form.relation === item}
                        onBlur={() => setTouched((current) => ({ ...current, relation: true }))}
                        onChange={() => setForm({ ...form, relation: item })}
                      />
                      {item}
                    </label>
                  ))}
                </div>
                {(activeFieldErrors.relation?.[0] || (shouldShowError("relation") && fieldErrors.relation)) && (
                  <small className={s.fieldError} role="alert">
                    <AdminIcon name="danger-triangle-linear" size={14} />
                    {activeFieldErrors.relation?.[0] ?? fieldErrors.relation}
                  </small>
                )}
              </div>
            </div>
            <Field
              label="Nomor WhatsApp / HP Aktif"
              value={form.phone}
              onChange={(value) => setForm({ ...form, phone: value.replace(/\D/g, "").slice(0, 15) })}
              onBlur={() => setTouched((current) => ({ ...current, phone: true }))}
              error={activeFieldErrors.phone?.[0] ?? (shouldShowError("phone") ? fieldErrors.phone : undefined)}
              placeholder="08xxxxxxxxxx"
              inputMode="numeric"
              maxLength={15}
              hint={isEditing ? "Kosongkan jika ingin diisi langsung oleh orang tua pada halaman Profil Orang Tua." : undefined}
            />
            <Field
              label="Alamat Email"
              value={form.email}
              onChange={(value) => setForm({ ...form, email: value })}
              onBlur={() => setTouched((current) => ({ ...current, email: true }))}
              error={activeFieldErrors.email?.[0] ?? (shouldShowError("email") ? fieldErrors.email : undefined)}
              placeholder="nama@email.com (opsional)"
              type="email"
            />
            <div className={s.formFull}>
              <Field
                label="Alamat Domisili"
                value={form.address}
                onChange={(value) => setForm({ ...form, address: value })}
                onBlur={() => setTouched((current) => ({ ...current, address: true }))}
                error={activeFieldErrors.address?.[0] ?? (shouldShowError("address") ? fieldErrors.address : undefined)}
                placeholder="Alamat lengkap sesuai domisili (opsional)"
              />
            </div>
          </div>

          <div className={s.formSectionTitle}>
            <span>Siswa Tertaut (Student Linking) *</span>
            <StatusBadge tone="primary">{totalLinkedChildren} Siswa Terpilih</StatusBadge>
          </div>
          <div className={(shouldShowError("student") && fieldErrors.student) || activeFieldErrors.student_id?.[0] ? s.formFieldInvalid : ""}>
            <label className={s.searchField}>
              <AdminIcon name="magnifer-linear" size={16} />
              <input
                aria-label="Siswa tertaut utama"
                aria-invalid={(shouldShowError("student") && Boolean(fieldErrors.student)) || Boolean(activeFieldErrors.student_id?.[0])}
                aria-describedby={(shouldShowError("student") && fieldErrors.student) || activeFieldErrors.student_id?.[0] ? "parent-student-error" : undefined}
                value={form.student}
                onBlur={() => setTouched((current) => ({ ...current, student: true }))}
                onChange={(e) => {
                  setPrimaryStudentId(null);
                  setForm({ ...form, student: e.target.value });
                }}
                placeholder="Ketik NISN atau nama siswa untuk menautkan anak utama..."
              />
            </label>
            {primarySuggestions.length > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)", marginTop: "var(--space-xs)" }}>
                {primarySuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={s.choicePill}
                    onClick={() => {
                      setPrimaryStudentId(item.id);
                      setAdditionalStudentIds((prev) => prev.filter((id) => id !== item.id));
                      setForm({ ...form, student: formatStudentLabel(item) });
                      setTouched((current) => ({ ...current, student: true }));
                    }}
                  >
                    {formatStudentLabel(item)} ({item.nisn})
                  </button>
                ))}
              </div>
            )}
            {((shouldShowError("student") && fieldErrors.student) || activeFieldErrors.student_id?.[0]) && (
              <small id="parent-student-error" className={s.fieldError} role="alert">
                <AdminIcon name="danger-triangle-linear" size={14} />
                {activeFieldErrors.student_id?.[0] ?? fieldErrors.student}
              </small>
            )}
          </div>

          <div className={s.linkedStudent} style={{ marginTop: "var(--space-sm)" }}>
            <span className={s.initialAvatar}>{selectedStudent?.user?.name?.slice(0, 2).toUpperCase() ?? "—"}</span>
            <div style={{ flex: 1 }}>
              <strong>
                {selectedStudent?.user?.name ?? "—"} <StatusBadge tone="success">Siswa Terhubung Utama</StatusBadge>
              </strong>
              <small>
                NISN: {selectedStudent?.nisn ?? "—"} • Kelas {selectedStudent?.class_room?.name?.replace(/^Kelas\s+/i, "") ?? "—"}
              </small>
              <small>Wali Kelas: {selectedHomeroomTeacher}</small>
            </div>
            {selectedStudent && (
              <button
                type="button"
                className={s.iconButton}
                aria-label="Hapus tautan anak utama"
                onClick={() => {
                  setPrimaryStudentId(null);
                  setForm({ ...form, student: "" });
                  setTouched((current) => ({ ...current, student: true }));
                }}
              >
                <AdminIcon name="close-linear" size={14} />
              </button>
            )}
          </div>

          {linkedAdditionalStudents.map((childItem) => (
            <div className={s.linkedStudent} style={{ marginTop: "var(--space-xs)" }} key={childItem.id}>
              <span className={s.initialAvatar}>{childItem.user?.name?.slice(0, 2).toUpperCase() ?? "—"}</span>
              <div style={{ flex: 1 }}>
                <strong>
                  {childItem.user?.name ?? "—"} <StatusBadge tone="info">Anak Tambahan</StatusBadge>
                </strong>
                <small>
                  NISN: {childItem.nisn} • Kelas {childItem.class_room?.name?.replace(/^Kelas\s+/i, "") ?? "—"}
                </small>
              </div>
              <button
                type="button"
                className={s.iconButton}
                aria-label={`Hapus tautan ${childItem.user?.name ?? "siswa"}`}
                onClick={() => setAdditionalStudentIds((prev) => prev.filter((id) => id !== childItem.id))}
              >
                <AdminIcon name="close-linear" size={14} />
              </button>
            </div>
          ))}

          {firstStudentIdsServerError && (
            <small className={s.fieldError} role="alert" style={{ marginTop: "var(--space-xs)" }}>
              <AdminIcon name="danger-triangle-linear" size={14} />
              {firstStudentIdsServerError}
            </small>
          )}

          {totalLinkedChildren < MAX_LINKED_CHILDREN && (
            <button
              type="button"
              className={s.textLink}
              onClick={() => setShowExtraPicker((open) => !open)}
              style={{ marginTop: "var(--space-md)", width: "100%", padding: "var(--space-sm)", border: "1px dashed var(--color-primary-light)", borderRadius: "var(--radius-s)" }}
            >
              {showExtraPicker ? "Tutup Pencarian Anak Tambahan" : "+ Tautkan Anak / Siswa Lain (Multi-Child Support)"}
            </button>
          )}

          {showExtraPicker && totalLinkedChildren < MAX_LINKED_CHILDREN && (
            <div style={{ marginTop: "var(--space-sm)" }}>
              <label className={s.searchField}>
                <AdminIcon name="magnifer-linear" size={16} />
                <input
                  aria-label="Cari siswa tambahan"
                  value={extraStudentQuery}
                  onChange={(e) => setExtraStudentQuery(e.target.value)}
                  placeholder="Cari nama atau NISN siswa tambahan..."
                />
              </label>
              <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-xs)", marginTop: "var(--space-xs)" }}>
                {extraSuggestions.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    className={s.choicePill}
                    onClick={() => {
                      setAdditionalStudentIds((prev) =>
                        prev.includes(item.id) || totalLinkedChildren >= MAX_LINKED_CHILDREN ? prev : [...prev, item.id],
                      );
                      setExtraStudentQuery("");
                    }}
                  >
                    + {formatStudentLabel(item)} ({item.nisn})
                  </button>
                ))}
                {extraSuggestions.length === 0 && (
                  <span className={s.choiceEmpty}>Tidak ada siswa lain yang cocok.</span>
                )}
              </div>
            </div>
          )}

          <div className={s.successLine} style={{ marginTop: "var(--space-md)" }}>
            <AdminIcon name="check-circle-linear" size={15} /> Data terhubung dengan {totalLinkedChildren} peserta didik aktif
          </div>
        </form>
      </Modal>}
      {lockTarget && (
        <Modal
          title={lockTarget.isLocked ? `Buka kunci akun ${lockTarget.name}?` : `Kunci akun ${lockTarget.name}?`}
          subtitle={lockTarget.child}
          onClose={() => { if (!lockBusy) setLockTarget(null); }}
          footer={
            <>
              <Button variant="outline" disabled={lockBusy} onClick={() => setLockTarget(null)}>Batal</Button>
              <Button variant={lockTarget.isLocked ? "primary" : "danger"} disabled={lockBusy} onClick={() => { void toggleParentLock(); }}>
                {lockBusy ? "Memproses..." : lockTarget.isLocked ? "Ya, Buka Kunci" : "Ya, Kunci Akun"}
              </Button>
            </>
          }
        >
          <InfoBanner tone={lockTarget.isLocked ? "info" : "warning"}>
            {lockTarget.isLocked
              ? "Akun orang tua akan diaktifkan kembali sehingga dapat masuk ke portal LMS."
              : "Mengunci akun akan mencabut semua sesi aktif dan menolak login orang tua hingga kunci dibuka."}
          </InfoBanner>
          {lockError && <InfoBanner tone="danger">{lockError}</InfoBanner>}
        </Modal>
      )}
      {deleteParent && <Modal title="Hapus akun orang tua/wali?" subtitle={deleteParent.user?.name ?? ""} onClose={() => { if (!removeParent.loading) setDeleteParent(null); }} footer={<><Button variant="outline" disabled={removeParent.loading} onClick={() => setDeleteParent(null)}>Batal</Button><Button variant="danger" disabled={removeParent.loading} onClick={() => { void removeParent.run(); }}>{removeParent.loading ? "Menghapus..." : "Ya, Hapus"}</Button></>}>
        <p className={s.pageDescription}>Akun orang tua/wali <strong>{deleteParent.user?.name}</strong> akan dihapus.</p>
        {removeParent.error && <InfoBanner tone="danger">{removeParent.error}</InfoBanner>}
      </Modal>}
    </div>
  );
}
