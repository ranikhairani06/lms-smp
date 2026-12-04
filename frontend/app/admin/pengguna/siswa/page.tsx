"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { FormEvent } from "react";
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
import {
  AdminTableIconButton,
  Button,
  InfoBanner,
  ManagementHeaderActions,
  TableEmpty,
  adminStyles as s
} from "@/app/admin/_components/AdminUI";
import { ErrorState, LoadingState } from "@/components/lms/state";
import { ApiError, apiRequest } from "@/lib/api";
import { isAllowedUploadExtension, MAX_UPLOAD_FILE_SIZE_BYTES, MAX_UPLOAD_FILE_SIZE_LABEL, uploadAccept, uploadExtensionsLabel } from "@/lib/uploadLimits";
import { useAdminMutation, useAdminResource } from "@/app/admin/_components/useAdminApi";
import { useAutoDismiss } from "@/lib/useAutoDismiss";



type Student = {
  id?: number;
  userId?: number | null;
  isLocked?: boolean;
  nisn: string;
  name: string;
  rombel: string;
  gender: string;
  status: string;
  activity: string;
  is_logged_in?: boolean;
  last_login_at?: string | null;
  last_activity_at?: string | null;
  birthdate?: string;
  mustChangePassword?: boolean;
};
const emptyStudent: Student = { nisn: "", name: "\u2014", rombel: "\u2014", gender: "\u2014", status: "", activity: "\u2014" };
type RombelData = { id?: number; code: string; filled: number; capacity: number | null; grade_level?: number };
type FormFieldKey = "name" | "nisn" | "birthdate" | "gender" | "rombel";
type ApiStudentSummary = {
  total_students?: number;
  active_login_students?: number;
  must_change_password_students?: number;
  locked_students?: number;
};
type ApiStudent = {
  id: number;
  user_id?: number;
  nisn: string;
  gender?: "L" | "P" | null;
  birth_date: string;
  cohort_year: number;
  class_room_id: number | null;
  is_deleted?: boolean;
  is_locked?: boolean;
  is_logged_in?: boolean;
  last_login_at?: string | null;
  last_activity_at?: string | null;
  user?: {
    id?: number;
    name?: string;
    username?: string;
    role?: string;
    is_active?: boolean;
    must_change_password?: boolean;
  };
  class_room?: { id: number; name: string; grade_level?: number } | null;
};
type ApiStudentsResponse = {
  data: ApiStudent[];
  summary?: ApiStudentSummary;
};
type ApiClass = {
  id: number;
  name: string;
  grade_level: number;
  students_count: number;
  active_students_count?: number;
  capacity?: number | null;
  is_active: boolean;
};
const getStudentSearchText = (student: Student) => `${student.name} ${student.nisn}`;
const matchesStudentCategory = (student: Student, category: string) => {
  if (category === "Semua Kategori") return true;
  if (category === "Aktif Login") return student.is_logged_in === true;
  if (category === "Terkunci") return student.status === "Nonaktif" || student.status === "Terkunci";
  return student.status === category;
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

const formatRombel = (rombel: Pick<RombelData, "code">) => `Kelas ${rombel.code}`;

const formatBirthdateInput = (value: string) => {
  const digits = value.replace(/\D/g, "").slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
};

const parseBirthdateInput = (value: string): { iso: string; defaultPassword: string } | null => {
  const match = value.trim().match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return null;
  const [, dayStr, monthStr, yearStr] = match;
  const day = Number(dayStr);
  const month = Number(monthStr);
  const year = Number(yearStr);
  const currentYear = new Date().getFullYear();
  if (year < 1900 || year > currentYear || month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (check.getUTCFullYear() !== year || check.getUTCMonth() !== month - 1 || check.getUTCDate() !== day) return null;
  const today = new Date();
  const todayUtc = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  if (check.getTime() > todayUtc) return null;
  return {
    iso: `${yearStr}-${monthStr}-${dayStr}`,
    defaultPassword: `${dayStr}${monthStr}${yearStr}`,
  };
};

const extractIsoBirthdate = (value?: string | null) => {
  if (!value) return "";
  const isoMatch = value.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${year}-${month}-${day}`;
};

const formatApiBirthdateToDisplay = (value?: string | null) => {
  if (!value) return "";
  const isoMatch = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${day}/${month}/${year}`;
};

export default function SiswaPage() {
  const router = useRouter();
  const csvInputRef = useRef<HTMLInputElement>(null);
  const studentResource = useAdminResource<ApiStudent[], ApiStudentsResponse>("students");
  const classResource = useAdminResource<ApiClass[]>("classes");
  const [studentsError, setStudentsError] = useState("");
  const [studentsSuccess, setStudentsSuccess] = useState("");
  const [importBusy, setImportBusy] = useState(false);
  const [importError, setImportError] = useState("");
  const [importSuccess, setImportSuccess] = useState("");
  useAutoDismiss(studentsSuccess, () => setStudentsSuccess(""));
  useAutoDismiss(studentsError, () => setStudentsError(""));
  useAutoDismiss(importSuccess, () => setImportSuccess(""));
  useAutoDismiss(importError, () => setImportError(""));
  const rawStudents = studentResource.data ?? [];
  const studentSummary = studentResource.raw?.summary;
  const students: Student[] = rawStudents.map((item) => {
    const uid = item.user?.id ?? item.user_id ?? null;
    const isLocked = item.is_locked === true || item.user?.is_active === false;
    return {
      id: item.id,
      userId: typeof uid === "number" ? uid : null,
      isLocked,
      nisn: item.nisn,
      name: item.user?.name ?? "—",
      rombel: item.class_room?.name?.replace(/^Kelas\s+/i, "") ?? "—",
      gender: item.gender === "L" ? "Laki-laki" : item.gender === "P" ? "Perempuan" : "—",
      status: isLocked ? "Terkunci" : item.user?.must_change_password ? "Belum Ganti Password" : "Aktif",
      activity: formatLastActivity(item.last_activity_at ?? item.last_login_at),
      is_logged_in: item.is_logged_in,
      last_login_at: item.last_login_at ?? null,
      last_activity_at: item.last_activity_at ?? null,
      birthdate: item.birth_date,
      mustChangePassword: item.user?.must_change_password === true,
    };
  });
  const rombelData: RombelData[] = (classResource.data ?? []).map((item) => ({
    id: item.id,
    code: item.name.replace(/^Kelas\s+/i, ""),
    filled: item.active_students_count ?? item.students_count,
    capacity: item.capacity ?? null,
    grade_level: item.grade_level,
  }));
  const [modal, setModal] = useState<"add" | "edit" | "reset" | null>(null);
  const [selected, setSelected] = useState<Student>(emptyStudent);
  const [deleteSelected, setDeleteSelected] = useState<Student | null>(null);
  const [lockTarget, setLockTarget] = useState<{ userId: number; name: string; nisn: string; isLocked: boolean } | null>(null);
  const [lockBusy, setLockBusy] = useState(false);
  const [lockError, setLockError] = useState("");
  useAutoDismiss(lockError, () => setLockError(""));
  const [page, setPage] = useState(1);
  const [form, setForm] = useState({ name: "", nisn: "", birthdate: "", gender: "Laki-laki", rombel: "" });
  const [touched, setTouched] = useState<Partial<Record<FormFieldKey, boolean>>>({});
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [verified, setVerified] = useState(false);
  const [syncingPassword, setSyncingPassword] = useState(false);
  const refreshData = async () => { await Promise.all([studentResource.reload(), classResource.reload()]); };
  const createStudent = useAdminMutation("POST", "students", async () => { setStudentsSuccess("Data siswa berhasil disimpan."); setModal(null); await refreshData(); }, refreshData);
  const updateStudent = useAdminMutation("PUT", `students/${selected.id ?? "0"}`, undefined, refreshData);
  const resetStudentPassword = useAdminMutation("POST", `students/${selected.id ?? "0"}/reset-password`, async () => { setStudentsSuccess("Kata sandi siswa berhasil direset."); setModal(null); await refreshData(); }, refreshData);
  const deleteStudent = useAdminMutation("DELETE", `students/${deleteSelected?.id ?? "0"}`, async () => { setStudentsSuccess("Data siswa berhasil dihapus."); setDeleteSelected(null); await refreshData(); }, refreshData);
  const { keyword, setKeyword, category, setCategory, filtered } = useAdminDirectoryFilter({
    items: students,
    getSearchText: getStudentSearchText,
    matchesCategory: matchesStudentCategory,
    initialCategory: "Semua Kategori",
  });
  const pageRows = filtered.slice((page - 1) * 7, page * 7);
  const changeKeyword = (value: string) => {
    setKeyword(value);
    setPage(1);
  };
  const changeCategory = (value: string) => {
    setCategory(value);
    setPage(1);
  };
  const importStudents = async (file: File | null) => {
    setImportError("");
    setImportSuccess("");
    if (!file) return;
    if (!isAllowedUploadExtension(file.name, "adminStudentImport")) {
      setImportError(`Format berkas tidak didukung. Gunakan berkas ${uploadExtensionsLabel("adminStudentImport")}.`);
      return;
    }
    if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
      setImportError(`Ukuran berkas melebihi ${MAX_UPLOAD_FILE_SIZE_LABEL}.`);
      return;
    }
    setImportBusy(true);
    const payload = new FormData();
    payload.append("file", file);
    try {
      const result = await apiRequest<{ message?: string; imported?: number }>("admin/students/import", { method: "POST", body: payload });
      setImportSuccess(result.message ?? `${result.imported ?? 0} siswa berhasil diimpor.`);
      await refreshData();
    } catch (error) {
      if (error instanceof ApiError) {
        const details = error.details as { failures?: Array<{ row?: number; errors?: string[] }> } | undefined;
        const failures = details?.failures ?? [];
        if (failures.length) setImportError(`${error.message} ${failures.slice(0, 3).map((failure) => `Baris ${failure.row ?? "?"}: ${(failure.errors ?? []).join(", ")}`).join("; ")}`);
        else setImportError(error.message);
        if (error.status === 404) await refreshData();
        if (error.status === 401) router.replace("/login?role=admin&reason=session-expired");
      } else setImportError("Impor data siswa gagal. Silakan coba lagi.");
    } finally {
      setImportBusy(false);
    }
  };

  const selectedRombel = rombelData.find((rombel) => formatRombel(rombel) === form.rombel);
  const selectedRombelCode = selectedRombel?.code ?? "";
  const duplicateStudent = form.nisn.length === 10
    ? students.find((student) => student.nisn === form.nisn && !(modal === "edit" && student.nisn === selected.nisn))
    : undefined;
  const editingCurrentFullRombel = modal === "edit" && selected.rombel === selectedRombelCode;
  const selectedRombelIsFull = Boolean(selectedRombel && selectedRombel.capacity !== null && selectedRombel.filled >= selectedRombel.capacity);
  const rombelIsFull = selectedRombelIsFull && !editingCurrentFullRombel;
  const parsedBirthdate = parseBirthdateInput(form.birthdate);
  const fieldErrors: Record<FormFieldKey, string> = {
    name: form.name.trim() ? "" : "Nama lengkap wajib diisi.",
    nisn: !form.nisn ? "NISN wajib diisi." : form.nisn.length !== 10 ? "NISN harus terdiri dari 10 digit angka." : duplicateStudent ? `NISN ${form.nisn} sudah terdaftar atas nama ${duplicateStudent.name}. Masukkan NISN yang valid.` : "",
    birthdate: !form.birthdate.trim()
      ? "Tanggal lahir wajib diisi untuk membuat kata sandi bawaan siswa."
      : !parsedBirthdate
        ? "Gunakan format tanggal lahir DD/MM/YYYY dengan 4 digit tahun yang valid (contoh: 22/10/2012)."
        : "",
    gender: form.gender ? "" : "Pilih jenis kelamin.",
    rombel: !selectedRombel ? "Pilih rombongan belajar." : rombelIsFull ? "Rombongan belajar ini sudah penuh." : "",
  };
  const errorCount = Object.values(fieldErrors).filter(Boolean).length;
  const shouldShowError = (field: FormFieldKey) => submitAttempted || Boolean(touched[field]);
  const displayedErrorCount = (Object.keys(fieldErrors) as FormFieldKey[]).filter((field) => shouldShowError(field) && Boolean(fieldErrors[field])).length;
  const genderErrorShown = Boolean(fieldErrors.gender && shouldShowError("gender"));
  const rombelErrorShown = Boolean(fieldErrors.rombel && shouldShowError("rombel"));
  const requiredFieldsReady = Boolean(form.name.trim() && form.nisn.length === 10 && parsedBirthdate && selectedRombel && !rombelIsFull);
  const canSave = requiredFieldsReady && errorCount === 0;
  const serverErrors = modal === "edit" ? updateStudent.fieldErrors : createStudent.fieldErrors;
  const serverFieldError = (field: FormFieldKey) => {
    const key = field === "birthdate" ? "birth_date" : field === "rombel" ? "class_room_id" : field;
    return serverErrors[key]?.[0];
  };

  const openModal = (type: "add" | "edit" | "reset", student?: Student) => {
    createStudent.reset();
    updateStudent.reset();
    resetStudentPassword.reset();
    setStudentsError("");
    if (student) {
      setSelected(student);
      const studentRombel = rombelData.find((rombel) => rombel.code === student.rombel);
      setForm({
        name: student.name,
        nisn: student.nisn,
        birthdate: formatApiBirthdateToDisplay(student.birthdate),
        gender: student.gender === "Laki-laki" || student.gender === "Perempuan" ? student.gender : "",
        rombel: studentRombel ? formatRombel(studentRombel) : "",
      });
    } else {
      setSelected(emptyStudent);
      setForm({ name: "", nisn: "", birthdate: "", gender: "Laki-laki", rombel: "" });
    }
    setTouched({});
    setSubmitAttempted(false);
    setVerified(false);
    setModal(type);
  };

  const saveStudent = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitAttempted(true);
    if (!canSave || !selectedRombel || !parsedBirthdate) return;
    const payload = {
      name: form.name.trim(),
      nisn: form.nisn,
      gender: form.gender === "Perempuan" ? "P" : form.gender === "Laki-laki" ? "L" : null,
      birth_date: parsedBirthdate.iso,
      cohort_year: new Date().getFullYear() - Math.max(0, (selectedRombel.grade_level ?? 7) - 7),
      class_room_id: selectedRombel.id ?? null,
    };
    const saved = modal === "edit" ? await updateStudent.run(payload) : await createStudent.run(payload);
    if (!saved) return;
    setStudentsError("");
    if (modal === "edit") {
      const birthdateChanged = extractIsoBirthdate(selected.birthdate) !== parsedBirthdate.iso;
      const shouldSyncDefaultPassword = Boolean(selected.id && selected.mustChangePassword && birthdateChanged);
      if (shouldSyncDefaultPassword) {
        setSyncingPassword(true);
        try {
          await apiRequest(`admin/students/${selected.id}/reset-password`, { method: "POST" });
          setStudentsSuccess("Data siswa dan kata sandi awal berhasil diperbarui.");
        } catch {
          setStudentsSuccess("Data siswa diperbarui, tetapi kata sandi awal belum tersinkron. Gunakan tombol Reset Password.");
        } finally {
          setSyncingPassword(false);
        }
      } else {
        setStudentsSuccess("Data siswa berhasil diperbarui.");
      }
      setModal(null);
      await refreshData();
    }
  };

  const toggleStudentLock = async () => {
    if (!lockTarget) return;
    setLockBusy(true);
    setLockError("");
    try {
      const nextLocked = !lockTarget.isLocked;
      await apiRequest(`admin/users/${lockTarget.userId}/lock`, {
        method: "PUT",
        body: JSON.stringify({ locked: nextLocked }),
      });
      setStudentsSuccess(nextLocked ? `Akun ${lockTarget.name} berhasil dikunci.` : `Kunci akun ${lockTarget.name} berhasil dibuka.`);
      setLockTarget(null);
      await refreshData();
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.status === 401) router.replace("/login?role=admin&reason=session-expired");
        if (error.status === 404) await refreshData();
        setLockError(error.message);
      } else {
        setLockError("Status kunci akun belum dapat diperbarui. Silakan coba lagi.");
      }
    } finally {
      setLockBusy(false);
    }
  };

  const updateFormField = (field: FormFieldKey, value: string) => setForm((current) => ({ ...current, [field]: value }));

  const renderTextField = (field: "name" | "nisn" | "birthdate", label: string, placeholder: string, required = false, fullWidth = false, trailingIcon?: string, hint?: string) => {
    const error = fieldErrors[field] || serverFieldError(field);
    const showError = Boolean(error && (shouldShowError(field) || Boolean(serverFieldError(field))));
    const isValid = Boolean(form[field].trim() && !error);
    return (
      <Field
        key={field}
        label={label}
        value={form[field]}
        onChange={(value) => updateFormField(
          field,
          field === "nisn"
            ? value.replace(/\D/g, "").slice(0, 10)
            : field === "birthdate"
              ? formatBirthdateInput(value)
              : value,
        )}
        onBlur={() => setTouched((current) => ({ ...current, [field]: true }))}
        placeholder={placeholder}
        required={required}
        inputMode={field === "nisn" || field === "birthdate" ? "numeric" : undefined}
        maxLength={field === "nisn" ? 10 : field === "birthdate" ? 10 : undefined}
        hint={hint}
        error={showError ? error : undefined}
        valid={isValid}
        trailingIcon={trailingIcon}
        className={fullWidth ? s.formFull : ""}
      />
    );
  };

  const totalStudents = studentSummary?.total_students ?? rawStudents.length;
  const activeLoginStudents = studentSummary?.active_login_students ?? rawStudents.filter((item) => item.is_logged_in).length;
  const mustChangePasswordStudents = studentSummary?.must_change_password_students ?? rawStudents.filter((item) => item.user?.must_change_password).length;

  const statistics: ManagementStat[] = [
    { label: "Total Siswa Terdaftar", value: String(totalStudents), icon: "users-group-rounded-linear", tone: "primary" },
    { label: "Siswa Aktif Login", value: String(activeLoginStudents), icon: "user-check-linear", tone: "success" },
    { label: "Belum Ganti Password", value: String(mustChangePasswordStudents), icon: "lock-keyhole-linear", tone: "warning" },
  ];

  return (
    <>
      
      <PageHeading
        breadcrumbs={["LMS", "Manajemen Pengguna", "Manajemen Siswa"]}
        title="Manajemen Siswa"
        description="Pengelolaan basis data peserta didik, alokasi kelas rombel, status kredensial NISN, dan verifikasi akun portal siswa."
        actions={<ManagementHeaderActions onImport={() => csvInputRef.current?.click()} onAdd={() => openModal("add")} addLabel="Tambah Siswa" importing={importBusy} />}
      />

      {/* Bagian tampilan: pemilih CSV serta hasil impor siswa. */}
      <input ref={csvInputRef} type="file" accept={uploadAccept("adminStudentImport")} hidden onChange={(event) => { const input = event.currentTarget; const file = input.files?.[0] ?? null; input.value = ""; void importStudents(file); }} aria-label="Pilih berkas CSV siswa" />
      {importError && <InfoBanner tone="danger">{importError}</InfoBanner>}
      {importSuccess && <InfoBanner tone="success">{importSuccess}</InfoBanner>}
      {studentsError && <InfoBanner tone="danger">{studentsError}</InfoBanner>}
      {studentsSuccess && <InfoBanner tone="success">{studentsSuccess}</InfoBanner>}
      {(studentResource.error || classResource.error) && <ErrorState title={studentResource.error ?? classResource.error ?? "Data belum dapat dimuat."} action={<Button variant="outline" onClick={() => void refreshData()}>Coba Lagi</Button>} />}
      {(studentResource.loading || classResource.loading) && <LoadingState title="Memuat data siswa..." />}

      {/* Bagian tampilan: kartu ringkasan akun peserta didik. */}
      <div className={`${s.statGridThree} ${s.adminStatRow}`}>
        {statistics.map((item) => <ManagementStatCard key={item.label} item={item} variant="student" />)}
      </div>
      {/* Bagian tampilan: pencarian dan penyaringan direktori siswa. */}
      <ManagementToolbar keyword={keyword} onKeywordChange={changeKeyword} searchPlaceholder="Cari nama / NISN..." category={category} onCategoryChange={changeCategory} categoryOptions={["Semua Kategori", "Aktif Login", "Aktif", "Terkunci", "Belum Ganti Password"]} variant="student" />
      {/* Bagian tampilan: tabel peserta didik beserta aksi edit, reset kredensial, dan hapus. */}
      <ManagementTable variant="student" tableClassName={`${s.dataTable} ${s.studentDataTable}`} footer={<Pagination className={s.studentPagination} variant="directory" current={page} total={Math.max(1, Math.ceil(filtered.length / 7))} onChange={setPage} label={`Menampilkan ${filtered.length ? (page - 1) * 7 + 1 : 0}-${Math.min(page * 7, filtered.length)} dari ${filtered.length} siswa`} emphasizeLabelNumbers />}>
          <thead><tr><th>NISN</th><th>Nama Siswa</th><th>Rombel / Kelas</th><th>Status Akun LMS</th><th>Aktivitas Terakhir</th><th>Aksi</th></tr></thead>
          <tbody>
            {pageRows.map((student) => (
              <tr key={student.nisn}>
                <td>{student.nisn}</td><td><span className={s.tableStrong}>{student.name}</span></td><td><span className={s.levelTag}>{student.rombel}</span></td>
        <td><StatusBadge className={s.studentStatusPill} tone={student.status.startsWith("Aktif") ? "info" : student.status.startsWith("Terkunci") ? "danger" : student.status === "Belum Ganti Password" ? "warning" : "neutral"}>{student.status}</StatusBadge></td>
        <td>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            {student.is_logged_in && (
              <span
                title="Sedang login"
                aria-label="Sedang login"
                style={{ width: 8, height: 8, borderRadius: "50%", backgroundColor: "#16a34a", flexShrink: 0 }}
              />
            )}
            <span>{student.activity}</span>
          </span>
        </td>
                <td><ManagementActionButtons className={student.status.startsWith("Terkunci") ? s.studentLockedActions : s.studentRowActions}>
                  {student.status.startsWith("Terkunci") && <Button className={s.studentUnlockButton} onClick={() => openModal("reset", student)}>Buka Kunci</Button>}
                  <span className={s.studentIconActions}>
                    <AdminTableIconButton className={s.studentActionButton} icon="pen-linear" title="Edit" ariaLabel="Edit" onClick={() => openModal("edit", student)} />
                    <AdminTableIconButton className={s.studentActionButton} icon="lock-keyhole-linear" title="Reset kata sandi" ariaLabel="Reset kata sandi" onClick={() => openModal("reset", student)} />
                    {typeof student.userId === "number" && (
                      <AdminTableIconButton
                        className={s.studentActionButton}
                        icon={student.isLocked ? "lock-unlocked-linear" : "lock-linear"}
                        title={student.isLocked ? "Buka kunci akun" : "Kunci akun"}
                        ariaLabel={student.isLocked ? `Buka kunci ${student.name}` : `Kunci ${student.name}`}
                        onClick={() => {
                          setLockError("");
                          setLockTarget({ userId: student.userId as number, name: student.name, nisn: student.nisn, isLocked: Boolean(student.isLocked) });
                        }}
                      />
                    )}
                    <AdminTableIconButton className={s.studentActionButton} icon="trash-bin-trash-linear" title="Hapus" ariaLabel={`Hapus ${student.name}`} disabled={deleteStudent.loading} onClick={() => { deleteStudent.reset(); setDeleteSelected(student); }} />
                  </span>
                </ManagementActionButtons></td>
              </tr>
            ))}
            {filtered.length === 0 && <TableEmpty colSpan={6} />}
          </tbody>
      </ManagementTable>


      {/* Bagian tampilan: modal tambah atau edit siswa, termasuk aturan kredensial login awal. */}
      {(modal === "add" || modal === "edit") && <Modal
        title={modal === "add" ? "Tambah Siswa Baru" : "Edit Data Siswa"}
        subtitle="Daftarkan akun peserta didik baru ke sistem portal LMS."
        onClose={() => setModal(null)}
        width="wide"
        layout="studentForm"
        className={s.studentFormModal}
        footer={<>
          {displayedErrorCount > 0 && <div className={s.studentErrorSummary}><AdminIcon name="danger-triangle-linear" size={16} />Perbaiki {displayedErrorCount} kolom yang tidak valid sebelum melanjutkan.</div>}
          <div className={s.studentModalActions}>
            <Button variant="outline" className={s.studentCancelButton} onClick={() => setModal(null)}>Batal</Button>
            <Button type="submit" form="student-form" icon="diskette-linear" iconSize={14} disabled={displayedErrorCount > 0 || createStudent.loading || updateStudent.loading || syncingPassword}>Simpan Siswa</Button>
          </div>
        </>}
      >
        <form id="student-form" onSubmit={saveStudent}>
          {(studentsError || createStudent.error || updateStudent.error) && (
            <InfoBanner tone="danger">{studentsError || createStudent.error || updateStudent.error}</InfoBanner>
          )}
          <InfoBanner tone="primary"><strong>Kredensial Login Siswa:</strong><p>NISN dipakai sebagai username awal. Kata sandi awal = tanggal lahir siswa (DDMMYYYY, contoh: 22102012). Siswa wajib memperbarui sandi saat login perdana.</p></InfoBanner>
          <div className={`${s.formGrid} ${s.studentFormGrid}`}>
            {renderTextField("name", "Nama Lengkap", "Nama lengkap peserta didik", true, true)}
            {renderTextField("nisn", "NISN (Nomor Induk Siswa Nasional)", "Masukkan 10 digit NISN", true, true)}
            {renderTextField(
              "birthdate",
              "Tanggal Lahir",
              "DD/MM/YYYY (contoh: 22/10/2012)",
              true,
              false,
              "calendar-linear",
              parsedBirthdate
                ? modal === "edit" && !selected.mustChangePassword
                  ? "Siswa sudah mengganti kata sandi; mengubah tanggal lahir tidak mengubah kata sandi aktif."
                  : `Kata sandi awal: ${parsedBirthdate.defaultPassword} (DDMMYYYY)`
                : "Format: DD/MM/YYYY (contoh: 22/10/2012)",
            )}
            <div className={`${s.formField} ${s.studentGenderField} ${genderErrorShown ? s.formFieldInvalid : ""}`} role="radiogroup" aria-label="Jenis Kelamin" aria-invalid={genderErrorShown}>
              <span>Jenis Kelamin <b>*</b>{genderErrorShown && <AdminIcon name="danger-triangle-linear" size={14} />}</span>
              <div className={s.studentGenderOptions}>
                {["Laki-laki", "Perempuan"].map((gender) => {
                  const checked = form.gender === gender;
                  return <label className={`${s.studentGenderChoice} ${checked ? s.studentGenderSelected : ""}`} key={gender}>
                    <input type="radio" name="gender" value={gender} checked={checked} onChange={() => updateFormField("gender", gender)} onBlur={() => setTouched((current) => ({ ...current, gender: true }))} />
                    {gender}
                  </label>;
                })}
              </div>
              {genderErrorShown && <small className={s.fieldError} role="alert">{fieldErrors.gender}</small>}
            </div>
            <label className={`${s.formField} ${s.formFull} ${s.studentRombelField} ${rombelErrorShown ? s.formFieldInvalid : ""}`}>
              <span className={s.studentRombelHeader}>
                <span>Rombongan Belajar (Rombel) <b>*</b></span>
                {selectedRombel && <StatusBadge tone="warning" className={s.studentCapacityBadge}><AdminIcon name="chair-2-linear" size={13} />{selectedRombel.capacity === null ? `Kapasitas ${selectedRombel.filled}/— siswa` : selectedRombelIsFull ? `Kapasitas ${selectedRombel.filled}/${selectedRombel.capacity} siswa (Penuh)` : `Kapasitas ${selectedRombel.filled}/${selectedRombel.capacity} siswa (Sisa ${selectedRombel.capacity - selectedRombel.filled} kursi)`}</StatusBadge>}
              </span>
              <select value={form.rombel} onChange={(event) => { updateFormField("rombel", event.target.value); setTouched((current) => ({ ...current, rombel: true })); }} onBlur={() => setTouched((current) => ({ ...current, rombel: true }))} aria-invalid={rombelErrorShown}>
                <option value="" disabled>Pilih rombongan belajar</option>
                {rombelData.map((rombel) => {
                  const label = formatRombel(rombel);
                  const full = rombel.capacity !== null && rombel.filled >= rombel.capacity;
                  const canKeepCurrentClass = modal === "edit" && selected.rombel === rombel.code;
                  return <option key={rombel.code} value={label} disabled={full && !canKeepCurrentClass}>{label}{full ? " (Penuh)" : ""}</option>;
                })}
              </select>
              {rombelErrorShown && <small className={s.fieldError} role="alert">{fieldErrors.rombel}</small>}
            </label>
          </div>
        </form>
      </Modal>}

      {/* Bagian tampilan: konfirmasi reset sandi sesuai modal pada PDF. */}
      {modal === "reset" && <Modal title={`Reset kata sandi ${selected.name}?`} subtitle={`Peran: Siswa • Kelas ${selected.rombel}`} onClose={() => setModal(null)} footer={<><Button variant="outline" onClick={() => setModal(null)}>Batal</Button><Button variant="danger" disabled={!verified || resetStudentPassword.loading} onClick={() => { void resetStudentPassword.run(); }}>Ya, Reset Kata Sandi</Button></>}>
        <InfoBanner tone="warning">Kata sandi akan dikembalikan ke tanggal lahir siswa. Siswa diminta membuat kata sandi baru saat login berikutnya.</InfoBanner>
        <p className={s.pageDescription}>Nomor Induk (NISN): <strong>{selected.nisn}</strong></p>
        <label className={s.choicePill}><input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} /> Saya sudah memverifikasi identitas pengguna</label>
        <p className={s.pageDescription}>Verifikasi identitas siswa telah dilakukan oleh admin.</p>
        {resetStudentPassword.error && <InfoBanner tone="danger">{resetStudentPassword.error}</InfoBanner>}
      </Modal>}
      {lockTarget && <Modal title={lockTarget.isLocked ? `Buka kunci akun ${lockTarget.name}?` : `Kunci akun ${lockTarget.name}?`} subtitle={`NISN: ${lockTarget.nisn}`} onClose={() => { if (!lockBusy) setLockTarget(null); }} footer={<><Button variant="outline" disabled={lockBusy} onClick={() => setLockTarget(null)}>Batal</Button><Button variant={lockTarget.isLocked ? "primary" : "danger"} disabled={lockBusy} onClick={() => { void toggleStudentLock(); }}>{lockBusy ? "Memproses..." : lockTarget.isLocked ? "Ya, Buka Kunci" : "Ya, Kunci Akun"}</Button></>}>
        <InfoBanner tone={lockTarget.isLocked ? "info" : "warning"}>
          {lockTarget.isLocked
            ? "Akun siswa akan diaktifkan kembali sehingga dapat masuk ke portal LMS."
            : "Mengunci akun akan mencabut semua sesi aktif dan menolak login siswa hingga kunci dibuka atau kata sandi direset."}
        </InfoBanner>
        {lockError && <InfoBanner tone="danger">{lockError}</InfoBanner>}
      </Modal>}
      {deleteSelected && <Modal title="Hapus data siswa?" subtitle={deleteSelected.name} onClose={() => { if (!deleteStudent.loading) setDeleteSelected(null); }} footer={<><Button variant="outline" disabled={deleteStudent.loading} onClick={() => setDeleteSelected(null)}>Batal</Button><Button variant="danger" disabled={deleteStudent.loading} onClick={() => { void deleteStudent.run(); }}>{deleteStudent.loading ? "Menghapus..." : "Ya, Hapus"}</Button></>}>
        <p className={s.pageDescription}>Data siswa “{deleteSelected.name}” akan dihapus.</p>
        {deleteStudent.error && <InfoBanner tone="danger">{deleteStudent.error}</InfoBanner>}
      </Modal>}
    </>
  );
}
