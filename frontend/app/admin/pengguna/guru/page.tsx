"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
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
import { Button, InfoBanner, ManagementHeaderActions, TableEmpty, adminStyles as s } from "@/app/admin/_components/AdminUI";
import { ErrorState, LoadingState } from "@/components/lms/state";
import { ApiError, apiRequest } from "@/lib/api";
import {
  isAllowedUploadExtension,
  maxUploadBytes,
  maxUploadLabel,
  uploadAccept,
  uploadExtensionsLabel,
} from "@/lib/uploadLimits";
import { useAdminMutation, useAdminResource } from "@/app/admin/_components/useAdminApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";

type TeacherDirectoryItem = { name: string; nip: string; subject: string; status: string };
type ImportFailure = { row?: number; errors?: string[] };
type ApiTeachingAssignment = {
  teacher_id?: number;
  subject?: { id?: number; name?: string | null } | null;
};
type ApiTeacher = {
  id: number;
  user_id?: number;
  employee_no: string;
  phone?: string | null;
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
};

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

const getTeacherSearchText = (teacher: TeacherDirectoryItem) => `${teacher.name} ${teacher.nip} ${teacher.subject}`;
const matchesTeacherCategory = (teacher: TeacherDirectoryItem, category: string) => {
  if (category === "Semua Kategori") return true;
  if (category === "Terkunci") return teacher.status === "Nonaktif" || teacher.status === "Terkunci";
  return teacher.status === category;
};

const subjectTones: Record<string, "primary" | "info" | "success" | "warning" | "neutral"> = {
  Informatika: "primary",
  Matematika: "info",
  "IPA Terpadu": "success",
  "Bahasa Indonesia": "warning",
  "Pendidikan Agama": "warning",
  "Bahasa Inggris": "primary",
  PJOK: "neutral",
};

export default function GuruPage() {
  const router = useRouter();
  const csvInputRef = useRef<HTMLInputElement>(null);
  const teacherResource = useAdminResource<ApiTeacher[]>("teachers");
  const [apiMessage, setApiMessage] = useState("");
  useAutoDismiss(apiMessage, () => setApiMessage(""));
  const [apiMessageTone, setApiMessageTone] = useState<"success" | "warning" | "danger">("success");
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [importFailures, setImportFailures] = useState<ImportFailure[]>([]);
  const [importSuccess, setImportSuccess] = useState("");
  useAutoDismiss(importSuccess, () => setImportSuccess(""));
  const [editingTeacher, setEditingTeacher] = useState<ApiTeacher | null>(null);
  const [resetTarget, setResetTarget] = useState<{ id: number; name: string; nip: string } | null>(null);
  const [deleteTeacher, setDeleteTeacher] = useState<ApiTeacher | null>(null);
  const [lockTarget, setLockTarget] = useState<{ userId: number; name: string; nip: string; isLocked: boolean } | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState("");
  const [subjectsByTeacherId, setSubjectsByTeacherId] = useState<Record<number, string[]>>({});

  useEffect(() => {
    let active = true;
    void apiRequest<unknown>("admin/teaching-assignments")
      .catch(() => null)
      .then((assignmentsRes) => {
        if (!active) return;
        if (assignmentsRes && typeof assignmentsRes === "object") {
          const root = assignmentsRes as { data?: unknown };
          const list = Array.isArray(assignmentsRes)
            ? assignmentsRes
            : Array.isArray(root.data)
              ? root.data
              : [];
          const subjectMap: Record<number, string[]> = {};
          for (const entry of list) {
            if (!entry || typeof entry !== "object") continue;
            const item = entry as ApiTeachingAssignment;
            const subjectName = item.subject?.name?.trim();
            if (typeof item.teacher_id === "number" && subjectName) {
              const current = subjectMap[item.teacher_id] ?? [];
              if (!current.includes(subjectName)) subjectMap[item.teacher_id] = [...current, subjectName];
            }
          }
          setSubjectsByTeacherId(subjectMap);
        }
      });
    return () => { active = false; };
  }, []);

  const teacherRows = (teacherResource.data ?? []).map((item) => {
    const uid = item.user?.id ?? item.user_id ?? null;
    const rawActivity = item.last_activity_at ?? item.last_login_at ?? item.user?.last_activity_at ?? item.user?.last_login_at;
    const assignedSubjects = subjectsByTeacherId[item.id] ?? [];
    const isLocked = item.is_locked === true || item.user?.is_active === false;
    return {
      id: item.id,
      userId: typeof uid === "number" ? uid : null,
      isLocked,
      name: item.user?.name ?? "—",
      nip: item.employee_no,
      subject: assignedSubjects.length > 0 ? assignedSubjects.join(", ") : "—",
      primarySubject: assignedSubjects[0] ?? "—",
      task: "-",
      status: isLocked ? "Terkunci" : item.user?.must_change_password ? "Belum Ganti Password" : "Aktif",
      activity: formatLastActivity(rawActivity),
      is_logged_in: item.is_logged_in === true,
      email: item.user?.email ?? "",
      phone: item.phone ?? "",
    };
  });
  const [modal, setModal] = useState(false);
  const [form, setForm] = useState({ name: "", employee_no: "", email: "", phone: "", password: "", password_confirmation: "" });
  const [touched, setTouched] = useState<Partial<Record<"name" | "employee_no" | "email" | "phone" | "password" | "password_confirmation", boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [page, setPage] = useState(1);
  const refreshTeachers = async () => { await teacherResource.reload(); };
  const createTeacher = useAdminMutation("POST", "teachers", async () => { setApiMessageTone("success"); setApiMessage("Data guru berhasil ditambahkan."); setModal(false); await refreshTeachers(); }, refreshTeachers);
  const updateTeacher = useAdminMutation("PUT", `teachers/${editingTeacher?.id ?? "0"}`, async () => { setApiMessageTone("success"); setApiMessage("Data guru berhasil diperbarui."); setModal(false); await refreshTeachers(); }, refreshTeachers);
  const resetTeacherPassword = useAdminMutation("POST", `teachers/${resetTarget?.id ?? "0"}/reset-password`, async () => { setApiMessageTone("success"); setApiMessage(`Kata sandi ${resetTarget?.name ?? "guru"} direset ke password awal. Guru wajib menggantinya saat login berikutnya.`); setResetTarget(null); await refreshTeachers(); }, refreshTeachers);
  const removeTeacher = useAdminMutation("DELETE", `teachers/${deleteTeacher?.id ?? "0"}`, async () => { setApiMessage("Data guru berhasil dihapus."); setApiMessageTone("success"); setDeleteTeacher(null); await refreshTeachers(); }, refreshTeachers);
  const { keyword, setKeyword, category, setCategory, filtered } = useAdminDirectoryFilter({
    items: teacherRows,
    getSearchText: getTeacherSearchText,
    matchesCategory: matchesTeacherCategory,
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
  const isEditing = Boolean(editingTeacher);
  const nameIsValid = form.name.trim().length > 0 && form.name.trim().length <= 255;
  const employeeNoIsValid = form.employee_no.trim().length > 0 && form.employee_no.trim().length <= 100;
  const emailIsValid = form.email.trim().length > 0 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim());
  const trimmedPhone = form.phone.trim();
  const normalizedPhone = trimmedPhone.replace(/[\s()-]/g, "");
  const phoneIsValid = !trimmedPhone || (/^\+?\d{8,15}$/.test(normalizedPhone) && trimmedPhone.length <= 50);
  const passwordIsValid = isEditing || form.password.length >= 8;
  const passwordConfirmationIsValid = isEditing || (form.password_confirmation.length > 0 && form.password_confirmation === form.password);
  const fieldErrors = {
    name: !form.name.trim() ? "Nama lengkap wajib diisi." : form.name.trim().length > 255 ? "Nama lengkap maksimal 255 karakter." : "",
    employee_no: !form.employee_no.trim() ? "NIP / Nomor Pegawai wajib diisi." : form.employee_no.trim().length > 100 ? "NIP / Nomor Pegawai maksimal 100 karakter." : "",
    email: !form.email.trim() ? "Email wajib diisi." : emailIsValid ? "" : "Masukkan alamat email yang valid.",
    phone: phoneIsValid ? "" : "Nomor telepon harus terdiri dari 8–15 angka.",
    password: isEditing ? "" : !form.password ? "Kata sandi wajib diisi." : form.password.length < 8 ? "Kata sandi minimal 8 karakter." : "",
    password_confirmation: isEditing ? "" : !form.password_confirmation ? "Konfirmasi kata sandi wajib diisi." : form.password_confirmation !== form.password ? "Konfirmasi kata sandi tidak cocok." : "",
  };
  const shouldShowError = (field: keyof typeof fieldErrors) => submitAttempted || Boolean(touched[field]);
  const errorCount = Object.values(fieldErrors).filter(Boolean).length;
  const displayedErrorCount = (Object.keys(fieldErrors) as (keyof typeof fieldErrors)[]).filter((field) => shouldShowError(field) && Boolean(fieldErrors[field])).length;
  const remoteErrors = submitAttempted ? (isEditing ? updateTeacher.fieldErrors : createTeacher.fieldErrors) : {};
  const remoteError = (field: keyof typeof fieldErrors) => remoteErrors[field]?.[0];
  const modalError = submitAttempted ? (isEditing ? updateTeacher.error : createTeacher.error) : null;
  const isSubmitting = isEditing ? updateTeacher.loading : createTeacher.loading;
  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitAttempted(true);
    if (errorCount > 0) return;
    const payload: Record<string, string | null> = {
      name: form.name.trim(),
      email: form.email.trim(),
      employee_no: form.employee_no.trim(),
      phone: trimmedPhone ? normalizedPhone : null,
    };
    if (!editingTeacher) {
      payload.password = form.password;
      payload.password_confirmation = form.password_confirmation;
    }
    const result = editingTeacher ? await updateTeacher.run(payload) : await createTeacher.run(payload);
    if (result) {
      setEditingTeacher(null);
    }
  };
  const statistics: ManagementStat[] = [
    { label: "Total Guru", value: String(teacherRows.length), icon: "users-group-rounded-linear", tone: "primary" },
  ];
  const pageRows = filtered.slice((page - 1) * 7, page * 7);

  const importTeachers = async (file: File | null) => {
    setImportError("");
    setImportFailures([]);
    setImportSuccess("");
    if (!file) return;
    if (!isAllowedUploadExtension(file.name, "adminTeacherImport")) {
      setImportError(`Format berkas tidak didukung. Gunakan berkas ${uploadExtensionsLabel("adminTeacherImport")}.`);
      return;
    }
    if (file.size === 0) {
      setImportError("Berkas impor kosong. Pilih berkas yang berisi data guru.");
      return;
    }
    if (file.size > maxUploadBytes("adminTeacherImport")) {
      setImportError(`Ukuran berkas melebihi batas maksimal ${maxUploadLabel("adminTeacherImport")}.`);
      return;
    }

    setImportBusy(true);
    const payload = new FormData();
    payload.append("file", file);
    try {
      const result = await apiRequest<{ message?: string; imported?: number }>("admin/teachers/import", {
        method: "POST",
        body: payload,
      });
      const countText = typeof result.imported === "number" ? ` (${result.imported} guru ditambahkan)` : "";
      setImportSuccess(`${result.message ?? "Impor berhasil."}${countText}`);
      await refreshTeachers();
    } catch (error) {
      if (error instanceof ApiError) {
        const details = error.details as { failures?: ImportFailure[]; message?: string } | undefined;
        const failures = Array.isArray(details?.failures) ? details.failures : [];
        setImportFailures(failures);
        setImportError(details?.message || error.message);
        if (error.status === 404) await refreshTeachers();
        if (error.status === 401) router.replace("/login?role=admin&reason=session-expired");
      } else {
        setImportError("Impor data guru gagal. Silakan coba lagi.");
      }
    } finally {
      setImportBusy(false);
    }
  };

  const toggleTeacherLock = async () => {
    if (!lockTarget) return;
    setLockBusy(true);
    setLockError("");
    try {
      const nextLocked = !lockTarget.isLocked;
      await apiRequest(`admin/users/${lockTarget.userId}/lock`, {
        method: "PUT",
        body: JSON.stringify({ locked: nextLocked }),
      });
      setApiMessageTone("success");
      setApiMessage(nextLocked ? `Akun ${lockTarget.name} berhasil dikunci.` : `Kunci akun ${lockTarget.name} berhasil dibuka.`);
      setLockTarget(null);
      await refreshTeachers();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) router.replace("/login?role=admin&reason=session-expired");
        if (error.status === 404) await refreshTeachers();
        setLockError(error.message);
      } else {
        setLockError("Status kunci akun belum dapat diperbarui. Silakan coba lagi.");
      }
    } finally {
      setLockBusy(false);
    }
  };

  return (
    <div className={s.teacherManagementPage}>
      <PageHeading breadcrumbs={["LMS", "Manajemen Pengguna", "Manajemen Guru"]} title="Manajemen Guru" description="Direktori staf pendidik, pembagian tugas mengajar, dan kredensial akun guru SMP Terpadu."
        actions={<ManagementHeaderActions onImport={() => csvInputRef.current?.click()} onAdd={() => { createTeacher.reset(); updateTeacher.reset(); setEditingTeacher(null); setForm({ name: "", employee_no: "", email: "", phone: "", password: "", password_confirmation: "" }); setTouched({}); setSubmitAttempted(false); setModal(true); }} addLabel="Tambah Guru Baru" importing={importBusy} />} />
      {/* Bagian tampilan: pemilih CSV/XLSX serta hasil impor guru. */}
      <input
        ref={csvInputRef}
        type="file"
        accept={uploadAccept("adminTeacherImport")}
        hidden
        onChange={(event) => {
          const input = event.currentTarget;
          const file = input.files?.[0] ?? null;
          input.value = "";
          void importTeachers(file);
        }}
        aria-label="Pilih berkas CSV atau Excel guru"
      />
      {importSuccess && <InfoBanner tone="success">{importSuccess}</InfoBanner>}
      {importError && (
        <InfoBanner tone="danger">
          <strong>{importError}</strong>
          {importFailures.length > 0 && (
            <ul style={{ margin: "var(--space-xs) 0 0", paddingLeft: "var(--space-md)" }}>
              {importFailures.map((failure, index) => (
                <li key={`${failure.row ?? "row"}-${index}`}>
                  Baris {failure.row ?? "?"}: {(failure.errors ?? []).join(", ") || "Data tidak valid."}
                </li>
              ))}
            </ul>
          )}
        </InfoBanner>
      )}
      {apiMessage && <InfoBanner tone={apiMessageTone}>{apiMessage}</InfoBanner>}
      {teacherResource.loading && <LoadingState title="Memuat data guru..." />}
      {teacherResource.error && <ErrorState title={teacherResource.error} action={<Button variant="outline" onClick={() => void refreshTeachers()}>Coba Lagi</Button>} />}
      {/* Bagian tampilan: statistik guru. */}
      <div className={`${s.statGridThree} ${s.adminStatRow}`}>
        {statistics.map((item) => <ManagementStatCard key={item.label} item={item} />)}
      </div>
      {/* Bagian tampilan: filter direktori guru. */}
      <ManagementToolbar
        keyword={keyword}
        onKeywordChange={changeKeyword}
        searchPlaceholder="Cari nama guru, NIP, atau mata pelajaran..."
        category={category}
        onCategoryChange={changeCategory}
        categoryOptions={["Semua Kategori", "Aktif", "Terkunci", "Belum Ganti Password"]}
      />
      {/* Bagian tampilan: tabel guru, mata pelajaran, status, dan aktivitas terakhir. */}
      <ManagementTable className={s.teacherTableWrap} tableClassName={`${s.dataTable} ${s.teacherTable} ${s.directoryTable}`} footer={<Pagination variant="directory" current={page} total={Math.max(1, Math.ceil(filtered.length / 7))} onChange={setPage} label={`Menampilkan ${filtered.length ? (page - 1) * 7 + 1 : 0}-${Math.min(page * 7, filtered.length)} dari ${filtered.length} guru`} />}>
          <thead><tr><th>Nama Guru</th><th>NIP</th><th>Mata Pelajaran</th><th>Status &amp; Kredensial</th><th>Aktivitas Terakhir</th><th>Aksi</th></tr></thead>
          <tbody>{pageRows.map((teacher) => {
            const subjectTone = subjectTones[teacher.primarySubject] ?? "primary";
            const statusTone = teacher.status.startsWith("Aktif") ? "primary" : teacher.status.startsWith("Terkunci") ? "danger" : "warning";
            const statusClass = statusTone === "primary" ? s.teacherStatusActive : statusTone === "danger" ? s.teacherStatusError : s.teacherStatusWarning;

            return <tr key={teacher.nip}>
            <td><span className={`${s.tableStrong} ${s.teacherName}`}>{teacher.name}</span></td><td className={s.teacherNip}>{teacher.nip}</td>
            <td><StatusBadge tone={subjectTone} className={s.teacherBadge}>{teacher.subject}</StatusBadge></td>
            <td><StatusBadge tone={statusTone} className={`${s.teacherBadge} ${s.directoryBadge} ${s.directoryStatusBadge} ${s.teacherStatus} ${statusClass}`}>{teacher.status}</StatusBadge></td>
            <td className={s.teacherActivity}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-xs)" }}>
                {teacher.is_logged_in && (
                  <span
                    title="Sedang login"
                    aria-label="Sedang login"
                    style={{ width: 8, height: 8, borderRadius: "var(--radius-circle)", backgroundColor: "var(--color-success)", flexShrink: 0 }}
                  />
                )}
                <span>{teacher.activity}</span>
              </span>
            </td>
            <td><ManagementActionButtons><button type="button" className={s.teacherActionButton} title="Edit" aria-label={`Edit ${teacher.name}`} onClick={() => { createTeacher.reset(); updateTeacher.reset(); setEditingTeacher({ id: teacher.id, employee_no: teacher.nip, phone: teacher.phone, user: { name: teacher.name, email: teacher.email } }); setForm({ name: teacher.name, employee_no: teacher.nip, email: teacher.email, phone: teacher.phone, password: "", password_confirmation: "" }); setTouched({}); setSubmitAttempted(false); setModal(true); }}>Edit</button>{teacher.userId !== null && <button type="button" className={s.teacherActionButton} title={teacher.isLocked ? "Buka Kunci Akun" : "Kunci Akun"} aria-label={teacher.isLocked ? `Buka kunci ${teacher.name}` : `Kunci ${teacher.name}`} onClick={() => { setLockError(""); setLockTarget({ userId: teacher.userId as number, name: teacher.name, nip: teacher.nip, isLocked: teacher.isLocked }); }}><AdminIcon name={teacher.isLocked ? "lock-unlocked-linear" : "lock-linear"} size={14} />{teacher.isLocked ? "Buka Kunci" : "Kunci"}</button>}{teacher.userId !== null && <button type="button" className={s.teacherActionButton} title="Reset kata sandi" aria-label={`Reset kata sandi ${teacher.name}`} onClick={() => { resetTeacherPassword.reset(); setResetTarget({ id: teacher.id, name: teacher.name, nip: teacher.nip }); }}>Reset Sandi</button>}<button type="button" className={s.teacherActionButton} title="Hapus" aria-label={`Hapus ${teacher.name}`} disabled={removeTeacher.loading} onClick={() => { removeTeacher.reset(); setDeleteTeacher({ id: teacher.id, employee_no: teacher.nip, user: { name: teacher.name, email: teacher.email } }); }}><AdminIcon name="trash-bin-trash-linear" size={14} />Hapus</button></ManagementActionButtons></td>
          </tr>;
          })}{filtered.length === 0 && <TableEmpty colSpan={6} />}</tbody>
      </ManagementTable>

      {/* Bagian tampilan: modal tambah dan edit akun guru sesuai kontrak backend. */}
      {modal && <Modal className={s.teacherModal} title={isEditing ? "Edit Guru" : "Tambah Guru"} subtitle={isEditing ? "Perbarui informasi akun dan data guru." : "Daftarkan akun guru baru ke sistem portal LMS."} onClose={() => setModal(false)} footer={<>{displayedErrorCount > 0 && <div style={{ display: "flex", alignItems: "center", gap: "var(--space-sm)", maxWidth: "220px", color: "var(--color-error)", fontSize: "var(--text-l12-size)", lineHeight: "var(--text-l12-line)" }}><AdminIcon name="danger-triangle-linear" size={16} />Perbaiki {displayedErrorCount} kolom yang tidak valid sebelum melanjutkan.</div>}<span className={s.teacherModalFooterSpacer} /><div className={s.teacherModalFooterActions}><Button variant="outline" className={s.teacherCancelButton} onClick={() => setModal(false)} disabled={isSubmitting}>Batal</Button><Button type="submit" form="teacher-form" icon="diskette-linear" disabled={displayedErrorCount > 0 || isSubmitting}>{isSubmitting ? "Menyimpan..." : isEditing ? "Simpan Perubahan" : "Simpan Guru"}</Button></div></>}>
        <form id="teacher-form" onSubmit={handleSubmit} noValidate>
          {modalError && <InfoBanner tone="danger">{modalError}</InfoBanner>}
          <div className={`${s.formGrid} ${s.teacherFormGrid}`}>
            <Field className={s.teacherModalField} label="Nama Lengkap & Gelar" value={form.name} onChange={(value) => setForm({ ...form, name: value })} onBlur={() => setTouched((current) => ({ ...current, name: true }))} error={remoteError("name") ?? (shouldShowError("name") ? fieldErrors.name : undefined)} required valid={nameIsValid} placeholder="Contoh: Budi Santoso, S.Pd." maxLength={255} />
            <Field className={s.teacherModalField} label="NIP / Nomor Pegawai" value={form.employee_no} onChange={(value) => setForm({ ...form, employee_no: value })} onBlur={() => setTouched((current) => ({ ...current, employee_no: true }))} error={remoteError("employee_no") ?? (shouldShowError("employee_no") ? fieldErrors.employee_no : undefined)} required valid={employeeNoIsValid} placeholder="Masukkan NIP atau nomor pegawai" maxLength={100} />
            <div className={s.teacherEmailContact}>
              <Field className={s.teacherModalField} label="Email" value={form.email} onChange={(value) => setForm({ ...form, email: value })} onBlur={() => setTouched((current) => ({ ...current, email: true }))} error={remoteError("email") ?? (shouldShowError("email") ? fieldErrors.email : undefined)} required valid={emailIsValid} placeholder="nama@smp.sch.id" type="email" />
              <Field className={s.teacherModalField} label="Nomor Telepon" value={form.phone} onChange={(value) => setForm({ ...form, phone: value.replace(/[^\d+\-\s()]/g, "").slice(0, 50) })} onBlur={() => setTouched((current) => ({ ...current, phone: true }))} error={remoteError("phone") ?? (shouldShowError("phone") ? fieldErrors.phone : undefined)} valid={trimmedPhone.length > 0 ? phoneIsValid : undefined} placeholder="08xxxxxxxxxx (opsional)" type="tel" inputMode="tel" maxLength={50} />
            </div>
            {!isEditing && <div className={s.teacherEmailContact}>
              <Field className={s.teacherModalField} label="Kata Sandi" value={form.password} onChange={(value) => setForm({ ...form, password: value })} onBlur={() => setTouched((current) => ({ ...current, password: true }))} error={remoteError("password") ?? (shouldShowError("password") ? fieldErrors.password : undefined)} required valid={passwordIsValid} placeholder="Minimal 8 karakter" type="password" />
              <Field className={s.teacherModalField} label="Konfirmasi Kata Sandi" value={form.password_confirmation} onChange={(value) => setForm({ ...form, password_confirmation: value })} onBlur={() => setTouched((current) => ({ ...current, password_confirmation: true }))} error={remoteError("password_confirmation") ?? (shouldShowError("password_confirmation") ? fieldErrors.password_confirmation : undefined)} required valid={passwordConfirmationIsValid} placeholder="Ulangi kata sandi" type="password" />
            </div>}
          </div>
        </form>
      </Modal>}
      {lockTarget && <Modal title={lockTarget.isLocked ? `Buka kunci akun ${lockTarget.name}?` : `Kunci akun ${lockTarget.name}?`} subtitle={`NIP: ${lockTarget.nip}`} onClose={() => { if (!lockBusy) setLockTarget(null); }} footer={<><Button variant="outline" disabled={lockBusy} onClick={() => setLockTarget(null)}>Batal</Button><Button variant={lockTarget.isLocked ? "primary" : "danger"} disabled={lockBusy} onClick={() => { void toggleTeacherLock(); }}>{lockBusy ? "Memproses..." : lockTarget.isLocked ? "Ya, Buka Kunci" : "Ya, Kunci Akun"}</Button></>}>
        <InfoBanner tone={lockTarget.isLocked ? "info" : "warning"}>
          {lockTarget.isLocked
            ? "Akun guru akan diaktifkan kembali sehingga dapat masuk ke portal LMS."
            : "Mengunci akun akan mencabut semua sesi aktif dan menolak login guru hingga kunci dibuka."}
        </InfoBanner>
        {lockError && <InfoBanner tone="danger">{lockError}</InfoBanner>}
      </Modal>}
      {resetTarget && <Modal title={`Reset kata sandi ${resetTarget.name}?`} subtitle={`NIP: ${resetTarget.nip}`} onClose={() => { if (!resetTeacherPassword.loading) setResetTarget(null); }} footer={<><Button variant="outline" disabled={resetTeacherPassword.loading} onClick={() => setResetTarget(null)}>Batal</Button><Button variant="danger" disabled={resetTeacherPassword.loading} onClick={() => { void resetTeacherPassword.run(); }}>{resetTeacherPassword.loading ? "Memproses..." : "Ya, Reset Sandi"}</Button></>}>
        <InfoBanner tone="warning">Kata sandi dikembalikan ke password awal guru dan wajib diganti saat login berikutnya.</InfoBanner>
        {resetTeacherPassword.error && <InfoBanner tone="danger">{resetTeacherPassword.error}</InfoBanner>}
      </Modal>}
      {deleteTeacher && <Modal title="Hapus data guru & staf?" subtitle={deleteTeacher.user?.name ?? deleteTeacher.employee_no} onClose={() => { if (!removeTeacher.loading) setDeleteTeacher(null); }} footer={<><Button variant="outline" disabled={removeTeacher.loading} onClick={() => setDeleteTeacher(null)}>Batal</Button><Button variant="danger" disabled={removeTeacher.loading} onClick={() => { void removeTeacher.run(); }}>{removeTeacher.loading ? "Menghapus..." : "Ya, Hapus"}</Button></>}>
        <p className={s.pageDescription}>Data guru &amp; staf “{deleteTeacher.user?.name ?? deleteTeacher.employee_no}” akan dihapus.</p>
        {removeTeacher.error && <InfoBanner tone="danger">{removeTeacher.error}</InfoBanner>}
      </Modal>}
    </div>
  );
}
