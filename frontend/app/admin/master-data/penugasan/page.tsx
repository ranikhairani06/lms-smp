"use client";

import { useMemo, useState, type FormEvent } from "react";
import AdminIcon from "@/app/admin/_components/AdminIcons";
import { Button, InfoBanner, Modal, PageHeading, Pagination, SearchField, TableEmpty, adminStyles as s } from "@/app/admin/_components/AdminUI";
import { ErrorState, LoadingState } from "@/components/lms/state";
import { useAdminMutation, useAdminResource } from "@/app/admin/_components/useAdminApi";

type Teacher = { id: number; employee_no?: string; user?: { name?: string } };
type Subject = { id: number; code: string; name: string };
type AcademicYear = { id: number; name: string; is_active: boolean };
type ClassRoom = { id: number; name: string; grade_level: number; academic_year_id: number | null };
type Assignment = {
  id: number;
  teacher_id: number;
  subject_id: number;
  academic_year_id: number;
  class_room_id: number;
  grade_level: number;
  teacher?: Teacher;
  subject?: Subject;
  academic_year?: AcademicYear;
  class_room?: ClassRoom;
};
type CreateAssignmentResponse = {
  data?: Assignment | Assignment[];
  meta?: { created_count?: number };
};
type AssignmentForm = {
  teacher_id: string;
  subject_id: string;
  academic_year_id: string;
  class_room_id: string;
  class_room_ids: string[];
  grade_level: string;
};
type SelectFieldKey = Exclude<keyof AssignmentForm, "class_room_ids">;
const emptyForm: AssignmentForm = {
  teacher_id: "",
  subject_id: "",
  academic_year_id: "",
  class_room_id: "",
  class_room_ids: [],
  grade_level: "7",
};

function firstClassRoomArrayError(errors: Record<string, string[]>): string | undefined {
  return errors.class_room_ids?.[0]
    ?? Object.entries(errors).find(([key]) => key.startsWith("class_room_ids."))?.[1]?.[0]
    ?? errors.class_room_id?.[0];
}

export default function PenugasanGuruPage() {
  const assignments = useAdminResource<Assignment[]>("teaching-assignments");
  const teachers = useAdminResource<Teacher[]>("teachers");
  const subjects = useAdminResource<Subject[]>("subjects");
  const years = useAdminResource<AcademicYear[]>("academic-years");
  const classes = useAdminResource<ClassRoom[]>("classes");
  const [notice, setNotice] = useState("");
  const [keyword, setKeyword] = useState("");
  const [modal, setModal] = useState<"add" | "edit" | null>(null);
  const [selected, setSelected] = useState<Assignment | null>(null);
  const [deleteSelected, setDeleteSelected] = useState<Assignment | null>(null);
  const [form, setForm] = useState<AssignmentForm>(emptyForm);
  const [classRoomValidationError, setClassRoomValidationError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const loading = assignments.loading || teachers.loading || subjects.loading || years.loading || classes.loading;
  const loadError = assignments.error ?? teachers.error ?? subjects.error ?? years.error ?? classes.error;
  const refreshAll = async () => { await Promise.all([assignments.reload(), teachers.reload(), subjects.reload(), years.reload(), classes.reload()]); };
  const create = useAdminMutation<CreateAssignmentResponse>("POST", "teaching-assignments", async (result) => {
    const createdCount = result?.meta?.created_count ?? (Array.isArray(result?.data) ? result.data.length : 1);
    setNotice(createdCount > 1 ? `${createdCount} penugasan guru berhasil ditambahkan.` : "Penugasan guru berhasil ditambahkan.");
    setModal(null);
    setSelected(null);
    setClassRoomValidationError(null);
    await refreshAll();
  }, refreshAll);
  const update = useAdminMutation("PUT", `teaching-assignments/${selected?.id ?? 0}`, async () => {
    setNotice("Penugasan guru berhasil diperbarui.");
    setModal(null);
    setSelected(null);
    setClassRoomValidationError(null);
    await refreshAll();
  }, refreshAll);
  const remove = useAdminMutation("DELETE", `teaching-assignments/${deleteSelected?.id ?? 0}`, async () => { setNotice("Penugasan guru berhasil dihapus."); setDeleteSelected(null); await refreshAll(); }, refreshAll);
  const closeForm = () => {
    setModal(null);
    setSelected(null);
    setClassRoomValidationError(null);
    create.reset();
    update.reset();
  };
  const selectedClasses = useMemo(() => {
    if (!form.academic_year_id) return [];
    return (classes.data ?? []).filter(
      (item) => item.grade_level === Number(form.grade_level) && item.academic_year_id === Number(form.academic_year_id),
    );
  }, [classes.data, form.grade_level, form.academic_year_id]);
  const teacherName = (item: Assignment) => item.teacher?.user?.name ?? item.teacher?.employee_no ?? `Guru #${item.teacher_id}`;
  const filtered = useMemo(() => (assignments.data ?? []).filter((item) => `${teacherName(item)} ${item.subject?.name ?? ""} ${item.class_room?.name ?? ""} ${item.academic_year?.name ?? ""}`.toLowerCase().includes(keyword.toLowerCase())), [assignments.data, keyword]);
  const pageRows = filtered.slice((page - 1) * 10, page * 10);
  const openForm = (item?: Assignment) => {
    create.reset();
    update.reset();
    setSelected(item ?? null);
    setForm(item
      ? {
          teacher_id: String(item.teacher_id),
          subject_id: String(item.subject_id),
          academic_year_id: String(item.academic_year_id),
          class_room_id: String(item.class_room_id),
          class_room_ids: [],
          grade_level: String(item.grade_level),
        }
      : emptyForm);
    setClassRoomValidationError(null);
    setNotice("");
    setModal(item ? "edit" : "add");
  };
  const chooseYear = (value: string) => {
    setClassRoomValidationError(null);
    setForm((current) => ({ ...current, academic_year_id: value, class_room_id: "", class_room_ids: [] }));
  };
  const chooseGrade = (value: string) => {
    setClassRoomValidationError(null);
    setForm((current) => ({ ...current, grade_level: value, class_room_id: "", class_room_ids: [] }));
  };
  const toggleClassRoom = (classRoomId: string) => {
    setClassRoomValidationError(null);
    setForm((current) => ({
      ...current,
      class_room_ids: current.class_room_ids.includes(classRoomId)
        ? current.class_room_ids.filter((id) => id !== classRoomId)
        : [...current.class_room_ids, classRoomId],
    }));
  };
  const allSelected = selectedClasses.length > 0 && selectedClasses.every((item) => form.class_room_ids.includes(String(item.id)));
  const toggleAllClassRooms = () => {
    setClassRoomValidationError(null);
    setForm((current) => ({
      ...current,
      class_room_ids: allSelected ? [] : selectedClasses.map((item) => String(item.id)),
    }));
  };
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (modal === "edit") {
      if (!form.class_room_id) {
        setClassRoomValidationError("Pilih rombongan belajar.");
        return;
      }
      setClassRoomValidationError(null);
      await update.run({
        teacher_id: Number(form.teacher_id),
        subject_id: Number(form.subject_id),
        academic_year_id: Number(form.academic_year_id),
        grade_level: Number(form.grade_level),
        class_room_id: Number(form.class_room_id),
      });
      return;
    }

    if (form.class_room_ids.length === 0) {
      setClassRoomValidationError("Pilih minimal satu rombongan belajar.");
      return;
    }
    setClassRoomValidationError(null);
    await create.run({
      teacher_id: Number(form.teacher_id),
      subject_id: Number(form.subject_id),
      academic_year_id: Number(form.academic_year_id),
      grade_level: Number(form.grade_level),
      class_room_ids: form.class_room_ids.map(Number),
    });
  };
  const activeMutation = modal === "edit" ? update : create;
  const fieldError = (key: SelectFieldKey) => activeMutation.fieldErrors[key]?.[0];
  const classRoomError = classRoomValidationError
    ?? (modal === "edit"
      ? update.fieldErrors.class_room_id?.[0]
      : firstClassRoomArrayError(create.fieldErrors));
  const selectField = (label: string, key: SelectFieldKey, options: { value: string; label: string }[], onChange?: (value: string) => void) => {
    const errorMessage = key === "class_room_id" ? classRoomError : fieldError(key);
    return (
      <label className={`${s.formField} ${errorMessage ? s.formFieldInvalid : ""}`}>
        <span>{label} <b>*</b></span>
        <select required value={form[key]} aria-invalid={Boolean(errorMessage)} onChange={(event) => (onChange ?? ((value) => setForm((current) => ({ ...current, [key]: value }))))(event.target.value)}>
          <option value="">Pilih {label.toLowerCase()}</option>
          {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
        {errorMessage && <small className={s.fieldError} role="alert"><AdminIcon name="danger-triangle-linear" size={14} />{errorMessage}</small>}
      </label>
    );
  };

  return <>
    <PageHeading breadcrumbs={["LMS", "Master Data", "Penugasan Guru"]} title="Penugasan Guru" description="Kelola penugasan guru, mata pelajaran, tahun ajaran, tingkat, dan rombongan belajar."
      actions={<Button icon="add-circle-linear" onClick={() => openForm()}>Tambah Penugasan</Button>} />
    {notice && <InfoBanner tone="success">{notice}</InfoBanner>}
    {loading && <LoadingState title="Memuat penugasan guru..." />}
    {loadError && <ErrorState title={loadError} action={<Button variant="outline" onClick={() => void refreshAll()}>Coba Lagi</Button>} />}
    <div className={s.panel}>
      <div className={s.toolbar}><SearchField value={keyword} onChange={(value) => { setKeyword(value); setPage(1); }} placeholder="Cari guru, mata pelajaran, kelas, atau tahun ajaran..." /><div className={s.toolbarSpacer} /></div>
      <div className={s.tableWrap}><table className={s.dataTable}>
        <thead><tr><th>Guru</th><th>Mata Pelajaran</th><th>Tahun Ajaran</th><th>Tingkat</th><th>Rombongan Belajar</th><th>Aksi</th></tr></thead>
        <tbody>{pageRows.map((item) => <tr key={item.id}>
          <td><span className={s.tableStrong}>{teacherName(item)}</span></td><td>{item.subject?.name ?? "—"}</td><td>{item.academic_year?.name ?? "—"}</td><td>Kelas {item.grade_level}</td><td>{item.class_room?.name ?? "—"}</td>
          <td><div className={s.tableActions}><Button variant="ghost" onClick={() => openForm(item)}>Edit</Button><Button variant="danger" disabled={remove.loading} onClick={() => { setNotice(""); setDeleteSelected(item); }}>Hapus</Button></div></td>
        </tr>)}{filtered.length === 0 && <TableEmpty colSpan={6} label={assignments.empty ? "Belum ada penugasan guru." : undefined} />}</tbody>
      </table></div>
      <Pagination current={page} total={Math.max(1, Math.ceil(filtered.length / 10))} onChange={setPage} label={`Menampilkan ${filtered.length ? (page - 1) * 10 + 1 : 0}-${Math.min(page * 10, filtered.length)} dari ${filtered.length} penugasan`} />
    </div>

    {modal && <Modal
      width="wide"
      title={modal === "add" ? "Tambah Penugasan Guru" : "Edit Penugasan Guru"}
      subtitle={modal === "add"
        ? "Pilih guru, mata pelajaran, tahun ajaran, tingkat, dan satu atau lebih rombongan belajar."
        : "Ubah guru, mata pelajaran, tahun ajaran, tingkat, atau rombongan belajar untuk penugasan ini."}
      onClose={closeForm}
      footer={<><Button variant="outline" disabled={activeMutation.loading} onClick={closeForm}>Batal</Button><Button type="submit" form="assignment-form" disabled={activeMutation.loading}>{activeMutation.loading ? "Menyimpan..." : "Simpan Penugasan"}</Button></>}
    >
      <form id="assignment-form" onSubmit={submit}>
        {selectField("Guru", "teacher_id", (teachers.data ?? []).map((item) => ({ value: String(item.id), label: item.user?.name ?? item.employee_no ?? `Guru #${item.id}` })))}
        {selectField("Mata Pelajaran", "subject_id", (subjects.data ?? []).map((item) => ({ value: String(item.id), label: `${item.code} — ${item.name}` })))}
        {selectField("Tahun Ajaran", "academic_year_id", (years.data ?? []).map((item) => ({ value: String(item.id), label: `${item.name}${item.is_active ? " (Aktif)" : ""}` })), chooseYear)}
        {selectField("Tingkat", "grade_level", [7, 8, 9].map((grade) => ({ value: String(grade), label: `Kelas ${grade}` })), chooseGrade)}
        {modal === "edit" ? (
          selectField(
            "Rombongan Belajar",
            "class_room_id",
            selectedClasses.map((item) => ({ value: String(item.id), label: item.name })),
            (value) => {
              setClassRoomValidationError(null);
              setForm((current) => ({ ...current, class_room_id: value }));
            },
          )
        ) : (
          <div className={`${s.formField} ${classRoomError ? s.formFieldInvalid : ""}`} role="group" aria-label="Rombongan Belajar">
            <div className={s.fieldLabelRow}>
              <span>Rombongan Belajar <b>*</b></span>
              {selectedClasses.length > 1 && (
                <button type="button" className={s.choiceActionButton} onClick={toggleAllClassRooms}>
                  {allSelected ? "Batal Pilih Semua" : "Pilih Semua"}
                </button>
              )}
            </div>
            <div className={s.choiceRow}>
              {!form.academic_year_id ? (
                <p className={s.choiceEmpty}>Pilih tahun ajaran terlebih dahulu untuk melihat daftar rombongan belajar.</p>
              ) : selectedClasses.length > 0 ? selectedClasses.map((item) => {
                const id = String(item.id);
                const checked = form.class_room_ids.includes(id);
                return (
                  <label key={item.id} className={`${s.choicePill} ${checked ? s.choicePillSelected : ""}`}>
                    <input type="checkbox" checked={checked} onChange={() => toggleClassRoom(id)} />
                    <span>{item.name}</span>
                  </label>
                );
              }) : <p className={s.choiceEmpty}>Belum ada rombongan belajar untuk tahun ajaran dan tingkat ini.</p>}
            </div>
            {selectedClasses.length > 0 && <small>{form.class_room_ids.length > 0 ? `${form.class_room_ids.length} rombongan belajar dipilih.` : "Pilih satu atau lebih rombongan belajar."}</small>}
            {classRoomError && <small className={s.fieldError} role="alert"><AdminIcon name="danger-triangle-linear" size={14} />{classRoomError}</small>}
          </div>
        )}
        {activeMutation.error && <InfoBanner tone="danger">{activeMutation.error}</InfoBanner>}
      </form>
    </Modal>}
    {deleteSelected && <Modal title="Hapus penugasan guru?" subtitle={`${teacherName(deleteSelected)} — ${deleteSelected.subject?.name ?? "Penugasan"}`} onClose={() => { if (!remove.loading) setDeleteSelected(null); }} footer={<><Button variant="outline" disabled={remove.loading} onClick={() => setDeleteSelected(null)}>Batal</Button><Button variant="danger" disabled={remove.loading} onClick={() => { void remove.run(); }}>{remove.loading ? "Menghapus..." : "Ya, Hapus"}</Button></>}>
      <p className={s.pageDescription}>Penugasan <strong>{teacherName(deleteSelected)}</strong> untuk <strong>{deleteSelected.subject?.name ?? "mata pelajaran"}</strong> akan dihapus.</p>
      {remove.error && <InfoBanner tone="danger">{remove.error}</InfoBanner>}
    </Modal>}
  </>;
}
