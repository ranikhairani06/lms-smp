"use client";
import { Children, cloneElement, isValidElement, useId, useState, useRef, type FormEvent, type ReactNode, type ReactElement } from "react";
import { Action, Badge, Button, Card, Dialog, Heading, Notice } from "./ui";
import { Solar } from "../../siswa/_components/icon";
import { subjectUrl, type Subject } from "./data";
import { type AssessmentKind, type SavedMaterial, type SavedAssessment, type Question } from "./store";
import { useTeacherCourse, useTeacherCourses, useTeacherMutation } from "./useTeacherApi";
import { assessmentTypeForUiLabel, collectCourseClassStudentCounts, courseClassNames, ensureTeacherCourseSection, fieldErrorMessage, formatMaterialFileLabel, gradeFromCourseOrSubject, normalizeClassLabel, type TeacherCourse, type TeacherSection } from "./teacher-api";
import { ApiError } from "@/lib/api";
import { useSemesterState } from "@/lib/semester";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { isAllowedUploadExtension, MAX_UPLOAD_FILE_SIZE_BYTES, MAX_UPLOAD_FILE_SIZE_LABEL, uploadAccept, uploadExtensionsLabel, uploadFileExtension } from "@/lib/uploadLimits";
import { extractPlainText } from "@/lib/richText";
import { RichTextEditor } from "./RichTextEditor";
import { useRouter, useSearchParams } from "next/navigation";

function Field({ label, children }: { label: string; children: ReactNode }) {
  const id = useId();
  return <div className="tg-field"><label htmlFor={id}>{label}</label>{Children.map(children, child => isValidElement(child) && ["input", "textarea", "select"].includes(String(child.type)) ? cloneElement(child as ReactElement<{ id: string }>, { id }) : child)}</div>;
}
function isValidDateTime(value: string) { return Boolean(value && !value.startsWith("T") && !Number.isNaN(new Date(value).getTime())); }
function isAssessmentDeadlinePast(value: string) { return !isValidDateTime(value) || new Date(value).getTime() <= Date.now(); }
function defaultDraftEndAt(startValue?: string) {
  const baseTime = startValue && isValidDateTime(startValue) ? Math.max(Date.now(), new Date(startValue).getTime()) : Date.now();
  return new Date(baseTime + 7 * 24 * 60 * 60 * 1000).toISOString();
}
function toLocalDateTimeInput(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}
function defaultStartLocalDateTime() {
  const start = new Date();
  start.setHours(8, 0, 0, 0);
  return toLocalDateTimeInput(start);
}
function defaultEndLocalDateTime() {
  const end = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000);
  end.setHours(23, 59, 0, 0);
  return toLocalDateTimeInput(end);
}
function scheduleStatusBadge(start: string, end: string): { label: string; tone: "warning" | "danger" | "success" } {
  const hasStart = isValidDateTime(start);
  const hasEnd = isValidDateTime(end);
  if (!hasStart || !hasEnd) return { label: "Jadwal belum lengkap", tone: "warning" };
  const startMs = new Date(start).getTime();
  const endMs = new Date(end).getTime();
  if (endMs <= startMs) return { label: "Jadwal tidak valid", tone: "danger" };
  const diffMs = endMs - Date.now();
  if (diffMs <= 0) return { label: "Sudah berakhir", tone: "danger" };
  const diffDays = Math.ceil(diffMs / (24 * 60 * 60 * 1000));
  if (diffDays >= 1) return { label: `Sisa ${diffDays} Hari`, tone: "warning" };
  const diffHours = Math.max(1, Math.ceil(diffMs / (60 * 60 * 1000)));
  return { label: `Sisa ${diffHours} Jam`, tone: "warning" };
}
function openDatePicker(container: HTMLElement) {
  const input = container.querySelector("input") as (HTMLInputElement & { showPicker?: () => void }) | null;
  if (!input) return;
  input.focus();
  try {
    input.showPicker?.();
  } catch {
    // Fallback to native input click/focus
  }
}
function Targets({
  subject,
  selected,
  change,
  description = "Alokasikan materi ke kelas binaan",
  className = "",
  summaryLabel,
  shuffle = false,
  shuffleChecked = false,
  onShuffleChange,
  showSelectAll = true,
  compactLabels = false,
  allowAddClass = false,
  classStudentCounts = {},
  suggestedClasses = [],
}: {
  subject: Subject;
  selected: string[];
  change: (value: string[]) => void;
  description?: string;
  className?: string;
  summaryLabel?: string;
  shuffle?: boolean;
  shuffleChecked?: boolean;
  onShuffleChange?: (checked: boolean) => void;
  showSelectAll?: boolean;
  compactLabels?: boolean;
  allowAddClass?: boolean;
  classStudentCounts?: Record<string, number>;
  suggestedClasses?: string[];
}) {
  const [customClasses, setCustomClasses] = useState<string[]>([]);
  const [addingClass, setAddingClass] = useState(false);
  const [newClassName, setNewClassName] = useState("");
  const allClasses = allowAddClass
    ? [...new Set([...subject.classes, ...customClasses, ...selected])]
    : [...new Set(subject.classes)];
  const remainingSuggested = suggestedClasses.filter(group => !allClasses.includes(group));
  const effectiveSelected = allowAddClass ? selected : selected.filter(group => allClasses.includes(group));
  const knownSelectedCounts = effectiveSelected
    .map(group => classStudentCounts[group])
    .filter((count): count is number => typeof count === "number" && count > 0);
  const studentCount = knownSelectedCounts.length > 0
    ? knownSelectedCounts.reduce((sum, count) => sum + count, 0)
    : null;

  function addClasses(rawValue: string) {
    const entries = rawValue
      .split(",")
      .map(item => item.replace(/^Kelas\s+/i, "").trim())
      .filter(Boolean);
    if (!entries.length) return;
    setCustomClasses(current => [...new Set([...current, ...entries])]);
    change([...new Set([...selected, ...entries])]);
    setNewClassName("");
    setAddingClass(false);
  }

  return (
    <Card
      className={className}
      title="Target Rombongan Belajar"
      description={description}
      action={showSelectAll && allClasses.length > 0 ? (
        <Button type="button" tone="ghost" onClick={() => change(selected.length === allClasses.length ? [] : allClasses)}>
          {selected.length === allClasses.length ? "Hapus Semua" : "Pilih Semua"}
        </Button>
      ) : undefined}
    >
      <div className="tg-stack">
        {allClasses.length > 0 ? allClasses.map(group => {
          const count = classStudentCounts[group];
          return (
            <label className="tg-check-row" key={group}>
              <input
                type="checkbox"
                checked={selected.includes(group)}
                onChange={event => change(event.target.checked ? [...selected, group] : selected.filter(value => value !== group))}
              />
              <span>
                <strong>Kelas {group}{compactLabels ? "" : " (Reguler)"}</strong>
                <small style={{ display: "block" }}>Rombongan belajar target</small>
              </span>
              <Badge>{typeof count === "number" && count > 0 ? `${count} Siswa` : "— Siswa"}</Badge>
            </label>
          );
        }) : (
          <p className="tg-small">
            {allowAddClass
              ? "Belum ada kelas target dipilih. Tambahkan kelas di bawah ini."
              : "Belum ada rombongan belajar terdaftar untuk mata pelajaran ini."}
          </p>
        )}

        {allowAddClass && (
          <div className="tg-assessment-add-class">
            {!addingClass ? (
              <Button type="button" tone="outline" className="tg-assessment-add-class-trigger" onClick={() => setAddingClass(true)}>
                <Solar name="add-circle" />
                Tambah Kelas Target
              </Button>
            ) : (
              <div className="tg-assessment-add-class-form">
                {remainingSuggested.length > 0 && (
                  <div className="tg-assessment-add-class-chips">
                    {remainingSuggested.map(group => (
                      <button
                        key={group}
                        type="button"
                        className="tg-assessment-class-chip"
                        onClick={() => addClasses(group)}
                      >
                        + Kelas {group}
                      </button>
                    ))}
                  </div>
                )}
                <div className="tg-assessment-add-class-row">
                  <input
                    type="text"
                    aria-label="Nama kelas target"
                    value={newClassName}
                    onChange={event => setNewClassName(event.target.value)}
                    onKeyDown={event => {
                      if (event.key === "Enter") {
                        event.preventDefault();
                        addClasses(newClassName);
                      }
                    }}
                    placeholder="Contoh: 8A, 8B, 8C"
                  />
                  <Button type="button" onClick={() => addClasses(newClassName)}>Tambah</Button>
                  <Button type="button" tone="ghost" onClick={() => { setAddingClass(false); setNewClassName(""); }}>Batal</Button>
                </div>
              </div>
            )}
          </div>
        )}

        {summaryLabel ? (
          <div className="tg-assessment-target-total">
            <span><Solar name="users-group-rounded" />{summaryLabel}</span>
            <strong>{studentCount ?? "—"} Siswa</strong>
          </div>
        ) : (
          <Notice>{selected.length} rombongan belajar terpilih</Notice>
        )}
        {shuffle && (
          <label className="tg-assessment-toggle-row tg-assessment-shuffle">
            <span>
              <strong>Acak nomor urut soal per siswa</strong>
              <small>Setiap siswa melihat urutan soal secara acak.</small>
            </span>
            <input
              className="tg-assessment-switch-control"
              type="checkbox"
              checked={shuffleChecked}
              onChange={event => onShuffleChange?.(event.target.checked)}
            />
          </label>
        )}
      </div>
    </Card>
  );
}
export function MaterialEditor({ subject, editId }: { subject: Subject; editId?: string }) {
  const { isReadOnly } = useSemesterState();
  const router = useRouter();
  const courseState = useTeacherCourse(subject); const allCourses = useTeacherCourses(); const sections = (courseState.course?.sections || []) as TeacherSection[];
  const createMaterial = useTeacherMutation("POST", "sections/0/materials", async () => { await courseState.reload(); }, async () => { await courseState.reload(); });
  const updateMaterial = useTeacherMutation("PUT", `materials/${editId || 0}`, async () => { await courseState.reload(); }, async () => { await courseState.reload(); });
  const targetListHref = `${subjectUrl(subject.id)}/materi`;
  const deleteMaterial = useTeacherMutation("DELETE", `materials/${editId || 0}`, async () => { await courseState.reload(); router.push(targetListHref); }, async () => { await courseState.reload(); });
  const currentId = editId || "new"; const [modified, setModified] = useState<SavedMaterial | null>(null); const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null); const [message, setMessage] = useState(""); const [error, setError] = useState(""); const [selectedFile, setSelectedFile] = useState<File | null>(null); const [confirmDelete, setConfirmDelete] = useState(false);
  useAutoDismiss(message, () => setMessage(""));
  useAutoDismiss(error, () => setError(""));
  const classStudentCounts = collectCourseClassStudentCounts([...(allCourses.data || []), courseState.course]);
  const eligibleClasses = courseEligibleClassNames(courseState.course, allCourses.data);
  const targetGradeLabel = gradeFromCourseOrSubject(courseState.course, subject);
  const targetSubject = { ...subject, classes: eligibleClasses };
  const apiMaterial = sections.flatMap(item => item.materials || []).find(item => String(item.id) === editId);
  const rawSavedMaterialTargets = Array.isArray(apiMaterial?.target_classes) && apiMaterial.target_classes.length > 0
    ? apiMaterial.target_classes.map(normalizeClassLabel).filter(Boolean)
    : [];
  const resolvedMaterialTargets = rawSavedMaterialTargets.length > 0
    ? (eligibleClasses.length > 0 ? rawSavedMaterialTargets.filter(group => eligibleClasses.includes(group)) : rawSavedMaterialTargets)
    : eligibleClasses;
  const initial: SavedMaterial = { id: currentId, subject: subject.id, title: apiMaterial?.title || "", description: apiMaterial?.description || "", topic: "", content: apiMaterial?.body || "", targets: resolvedMaterialTargets, files: apiMaterial?.file_path ? [formatMaterialFileLabel(apiMaterial)] : [], status: apiMaterial?.is_published === false ? "Draf" : "Diterbitkan" };
  const form = modified || initial;
  const plainContent = extractPlainText(form.content);
  const submitError = error || fieldErrorMessage(createMaterial.fieldErrors) || createMaterial.error || fieldErrorMessage(updateMaterial.fieldErrors) || updateMaterial.error || deleteMaterial.error || "";
  const isLoadingExistingMaterial = Boolean(editId) && courseState.loading && !apiMaterial;
  const change = (values: Partial<SavedMaterial>) => {
    if (isLoadingExistingMaterial) return;
    setModified(prev => ({ ...(prev || initial), ...values }));
    setMessage("");
  };
  function persist(publish = true) {
    setError(""); setMessage("");
    if (!form.title.trim()) { setError("Judul materi wajib diisi."); return; }
    if (publish && !plainContent) { setError("Konten materi wajib diisi."); return; }
    const targetGrade = gradeFromCourseOrSubject(courseState.course, subject);
    if (!targetGrade) { setError("Tingkat kelas materi tidak dapat ditentukan dari mata pelajaran ini."); return; }
    if (!courseState.course) { setError(courseState.error || "Data mata pelajaran belum tersedia. Muat ulang halaman lalu coba lagi."); return; }
    const extension = selectedFile ? uploadFileExtension(selectedFile.name) : "";
    const fileTypes: Record<string, string> = { pdf: "pdf", pptx: "file", jpg: "file", jpeg: "file", png: "file", docx: "file", mp4: "video" };
    if (selectedFile && !isAllowedUploadExtension(selectedFile.name, "teacherMaterial")) { setError(`Format berkas tidak didukung. Gunakan ${uploadExtensionsLabel("teacherMaterial")}.`); return; }
    if (selectedFile && selectedFile.size > MAX_UPLOAD_FILE_SIZE_BYTES) { setError(`Ukuran berkas melebihi ${MAX_UPLOAD_FILE_SIZE_LABEL}.`); return; }
    const existingFileLabel = apiMaterial?.file_path ? formatMaterialFileLabel(apiMaterial) : "";
    const keepExistingFile = Boolean(editId && !selectedFile && apiMaterial?.file_path && (form.files.includes(apiMaterial.file_path) || form.files.includes(existingFileLabel)));
    const materialType = selectedFile ? fileTypes[extension] : keepExistingFile ? (apiMaterial?.type || "file") : "text";
    const formData = new FormData();
    formData.set("title", form.title.trim());
    if (form.description.trim()) formData.set("description", form.description.trim());
    formData.set("type", materialType);
    formData.set("target_grade", String(targetGrade));
    formData.set("is_published", publish ? "1" : "0");
    const validTargets = eligibleClasses.length > 0
      ? form.targets.filter(group => eligibleClasses.includes(group))
      : form.targets;
    validTargets.forEach(group => {
      if (group.trim()) formData.append("target_classes[]", group.trim());
    });
    if (plainContent) formData.set("body", form.content);
    if (selectedFile) formData.set("file", selectedFile);
    else if (keepExistingFile && apiMaterial?.file_path) formData.set("file_path", apiMaterial.file_path);
    else if (editId && apiMaterial?.file_path) formData.set("remove_file", "1");
    void (async () => {
      try {
        if (editId) {
          const result = await updateMaterial.run(formData, `materials/${editId}`);
          if (!result) return;
          setMessage(publish ? "Perubahan materi berhasil diterbitkan." : "Perubahan materi berhasil disimpan sebagai draf.");
          setSelectedFile(null);
          router.push(targetListHref);
          return;
        }
        const sectionId = (selectedSectionId && sections.some(s => s.id === selectedSectionId))
          ? selectedSectionId
          : await ensureTeacherCourseSection(courseState.course!.id, courseState.course!.name, sections);
        const result = await createMaterial.run(formData, `sections/${sectionId}/materials`);
        if (!result) return;
        setMessage(publish ? "Materi berhasil diterbitkan." : "Materi berhasil disimpan sebagai draf.");
        setSelectedFile(null);
        router.push(targetListHref);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login?role=teacher&reason=session-expired");
        if (cause instanceof ApiError && cause.status === 404) await courseState.reload();
        setError(cause instanceof ApiError && Object.keys(cause.fieldErrors).length ? fieldErrorMessage(cause.fieldErrors) : cause instanceof ApiError ? cause.message : "Materi belum dapat disimpan. Silakan coba lagi.");
      }
    })();
  }
  function addFiles(files: File[]) { if (files.length > 1) { setError("Hanya satu berkas lampiran yang dapat diunggah per materi."); return; } const file = files[0]; if (!file) return; if (!isAllowedUploadExtension(file.name, "teacherMaterial")) { setError(`Format berkas tidak didukung. Gunakan ${uploadExtensionsLabel("teacherMaterial")}.`); return; } if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) { setError(`Ukuran berkas melebihi ${MAX_UPLOAD_FILE_SIZE_LABEL}.`); return; } setError(""); setSelectedFile(file); change({ files: [file.name] }); }
  if (isLoadingExistingMaterial) {
    return <>
      <Heading title="Edit Materi Pembelajaran" description="Susun materi ajar digital, lampiran pendukung, dan sasaran rombongan belajar." />
      <Card title="Memuat Materi" description="Mengambil data materi lama dari server...">
        <p className="tg-small">Sedang memuat judul, deskripsi, konten, dan lampiran materi...</p>
      </Card>
      <div className="tg-form-actions">
        <Action href={targetListHref} secondary>← Kembali ke Materi</Action>
      </div>
    </>;
  }
  return <><Heading title={editId ? "Edit Materi Pembelajaran" : "Publikasikan Materi Pembelajaran"} description="Susun materi ajar digital, lampiran pendukung, dan sasaran rombongan belajar." />{isReadOnly && <Notice tone="info">Semester sebelumnya hanya dapat dilihat. Pilih semester aktif pada bilah atas untuk menambah, mengubah, menghapus, atau memublikasikan materi.</Notice>}<form className="tg-stack" onSubmit={(event: FormEvent) => { event.preventDefault(); if (isReadOnly) return; persist(true); }}><div className="tg-columns"><div className="tg-stack"><Card title="Informasi Dasar Materi" description="Identitas modul pembelajaran"><div className="tg-stack"><Field label="Judul Materi Pembelajaran *"><input required maxLength={120} value={form.title} onChange={event => change({ title: event.target.value })} placeholder="Contoh: Pengantar Logika Percabangan & Flowchart" /></Field><Field label="Mata Pelajaran"><div className="tg-readonly">{courseState.course?.name || "—"}</div></Field>{!editId && sections.length > 1 && <Field label="Bab / Bagian (Section)"><select value={selectedSectionId ?? sections[0]?.id ?? ""} onChange={event => setSelectedSectionId(Number(event.target.value))}>{sections.map(sec => <option key={sec.id} value={sec.id}>{sec.title}</option>)}</select></Field>}<Field label="Deskripsi Singkat Pengantar *"><textarea required maxLength={300} value={form.description} onChange={event => change({ description: event.target.value })} /><small>{form.description.length} / 300 karakter</small></Field></div></Card><Card title="Isi Konten Pembelajaran" description="Susun penjelasan materi secara rapi dengan format teks, daftar, atau tabel"><Field label="Konten materi *"><RichTextEditor value={form.content} onChange={content => change({ content })} disabled={isReadOnly} placeholder="Tuliskan penjelasan materi di sini..." /></Field><p className="tg-small tg-divider">Total kata: {plainContent ? plainContent.split(/\s+/).length : 0} · Karakter: {plainContent.length}</p></Card></div><aside className="tg-stack"><Targets className="tg-assessment-targets" subject={targetSubject} selected={form.targets} change={targets => change({ targets })} description={`Tentukan rombel jenjang kelas ${targetGradeLabel ?? "—"} yang menerima materi:`} summaryLabel="Total Akumulasi Siswa" showSelectAll={false} compactLabels allowAddClass={false} classStudentCounts={classStudentCounts} /><Card title="Lampiran Berkas Pendukung" description="Bahan ajar, LKPD, atau panduan praktikum"><div className="tg-dropzone" onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); addFiles([...event.dataTransfer.files]); }}><strong>Tarik berkas ke sini atau telusuri</strong><label className="tg-button tg-button-outline tg-file-picker">Telusuri Berkas<input aria-label="Pilih lampiran materi" type="file" multiple accept={uploadAccept("teacherMaterial")} onChange={event => { addFiles([...(event.target.files || [])]); event.target.value = ""; }} /></label><small>{`Format: ${uploadExtensionsLabel("teacherMaterial")} · Maks. ${MAX_UPLOAD_FILE_SIZE_LABEL}`}</small></div>    <div className="tg-stack tg-divider">{form.files.map(file => <div className="tg-between" key={file}><span className="tg-small" style={{ overflowWrap: "anywhere" }}>{file}</span><Button type="button" tone="ghost" onClick={() => { setSelectedFile(null); change({ files: form.files.filter(value => value !== file) }); }} aria-label={`Hapus ${file}`}>Hapus</Button></div>)}<p className="tg-small">{selectedFile ? "Berkas siap diunggah ke server saat materi disimpan." : apiMaterial?.file_path && form.files.length > 0 ? "Berkas lampiran tersimpan di server." : "Unggah berkas pendukung jika diperlukan (opsional)."}</p></div></Card></aside></div>{submitError && <div role="alert"><Notice tone="error">{submitError}</Notice></div>}{message && <div role="status"><Notice tone="success">{message}</Notice></div>}<div className="tg-form-actions"><Action href={`${subjectUrl(subject.id)}/materi`} secondary>← Kembali ke Materi</Action><div className="tg-actions">{editId && <Button type="button" tone="danger" disabled={isReadOnly || deleteMaterial.loading} onClick={() => setConfirmDelete(true)}>Hapus Materi</Button>}<Button type="button" tone="outline" disabled={isReadOnly || createMaterial.loading || updateMaterial.loading} onClick={() => persist(false)}>Simpan sebagai Draf</Button><Button type="submit" disabled={isReadOnly || createMaterial.loading || updateMaterial.loading}>{editId ? (form.status === "Draf" ? "Publikasikan Sekarang" : "Simpan Perubahan") : "Publikasikan Sekarang"}</Button></div></div></form>{confirmDelete && <Dialog title="Hapus materi ini?" onClose={() => setConfirmDelete(false)}><p>Materi yang dihapus tidak dapat dikembalikan.</p><div className="tg-actions"><Button type="button" tone="outline" onClick={() => setConfirmDelete(false)}>Batal</Button><Button type="button" tone="danger" disabled={deleteMaterial.loading} onClick={() => { void deleteMaterial.run(undefined, `materials/${editId}`).then(() => setConfirmDelete(false)); }}>Hapus Materi</Button></div></Dialog>}</>;
}
function gradeFromClassName(className: string): number | null {
  const normalized = normalizeClassLabel(className).toUpperCase();
  const match = normalized.match(/^(7|8|9|VII|VIII|IX)(?:\b|[^0-9IVX])/);
  if (!match) return null;
  if (match[1] === "7" || match[1] === "VII") return 7;
  if (match[1] === "8" || match[1] === "VIII") return 8;
  if (match[1] === "9" || match[1] === "IX") return 9;
  return null;
}
function courseEligibleClassNames(course: TeacherCourse | null | undefined, allCourses: TeacherCourse[] | null | undefined): string[] {
  if (!course) return [];
  const directClasses = courseClassNames(course);
  const subjectId = course.teaching_assignment?.subject?.id;
  const courseGrade = course.target_grade ?? course.class_room?.grade_level ?? null;
  const siblingClasses = (allCourses || [])
    .filter(candidate => {
      if (!candidate) return false;
      if (candidate.id === course.id) return true;
      if (subjectId && candidate.teaching_assignment?.subject?.id === subjectId) {
        if (courseGrade) {
          const candidateGrade = candidate.target_grade ?? candidate.class_room?.grade_level ?? null;
          if (candidateGrade && candidateGrade !== courseGrade) return false;
        }
        return true;
      }
      return false;
    })
    .flatMap(candidate => courseClassNames(candidate));
  const combined = [...new Set([...directClasses, ...siblingClasses])];
  if (!courseGrade) return combined;
  const gradeMatched = combined.filter(name => {
    const detectedGrade = gradeFromClassName(name);
    return detectedGrade === null || detectedGrade === Number(courseGrade);
  });
  return gradeMatched.length > 0 ? gradeMatched : combined;
}
function assessmentDateLabel(value: string, includeYear = false) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "short", ...(includeYear ? { year: "numeric" } : {}) }).format(new Date(year, month - 1, day));
}
export function AssessmentEditor({ subject, editId, kind = "kuis" }: { subject: Subject; editId?: string; kind?: AssessmentKind }) {
  const { isReadOnly } = useSemesterState();
  const router = useRouter(); const searchParams = useSearchParams(); const requestedKind = searchParams.get("jenis"); const [currentId, setCurrentId] = useState(editId || "new"); const [modified, setModified] = useState<SavedAssessment | null>(null); const [selectedSectionId, setSelectedSectionId] = useState<number | null>(null); const [message, setMessage] = useState(""); const [error, setError] = useState("");
  const [defaultStart] = useState(() => defaultStartLocalDateTime());
  const [defaultEnd] = useState(() => defaultEndLocalDateTime());
  useAutoDismiss(message, () => setMessage(""));
  useAutoDismiss(error, () => setError(""));
  const courseState = useTeacherCourse(subject); const allCourses = useTeacherCourses(); const sections = (courseState.course?.sections || []) as TeacherSection[];
  const createAssessment = useTeacherMutation("POST", "sections/0/assessments", async () => { await courseState.reload(); }, async () => { await courseState.reload(); });
  const updateAssessment = useTeacherMutation("PUT", `assessments/${editId || 0}`, async () => { await courseState.reload(); }, async () => { await courseState.reload(); });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pendingAssessmentId, setPendingAssessmentId] = useState<number | null>(null); const creationInFlight = useRef(false);
  const activeEditId = editId || (pendingAssessmentId ? String(pendingAssessmentId) : undefined);
  const apiAssessment = sections.flatMap(item => item.assessments || []).find(item => String(item.id) === activeEditId);
  const formKind: AssessmentKind = requestedKind === "tugas" ? "tugas" : requestedKind === "kuis" ? "kuis" : editId ? (apiAssessment?.assessment_type === "practice" ? "tugas" : "kuis") : kind;
  const targetListHref = `${subjectUrl(subject.id)}/asesmen`;
  const deleteAssessment = useTeacherMutation("DELETE", `assessments/${editId || 0}`, async () => { await courseState.reload(); router.push(targetListHref); }, async () => { await courseState.reload(); });
  const submitError = error || fieldErrorMessage(createAssessment.fieldErrors) || createAssessment.error || fieldErrorMessage(updateAssessment.fieldErrors) || updateAssessment.error || deleteAssessment.error || "";
  const editing = Boolean(activeEditId);
  const toLocalDateTime = (value?: string | null) => {
    if (!value) return "";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
  };
  const apiQuestions: Question[] = (apiAssessment?.questions || []).map(question => {
    const optionTexts = (question.options || []).map(option => option.option_text ?? option.text ?? "");
    const optionIds = (question.options || []).map(option => option.id);
    const mcIndex = (question.options || []).findIndex(option => option.is_correct || (option.option_text ?? option.text) === question.correct_answer);
    const tfAnswer = question.type === "true_false"
      ? (String(question.correct_answer).toLowerCase() === "true" ? "0" : String(question.correct_answer).toLowerCase() === "false" ? "1" : "")
      : "";
    return {
      id: question.id,
      type: question.type === "multiple_choice" ? "Pilihan Ganda" : question.type === "true_false" ? "Benar / Salah" : question.type === "file_upload" ? "Unggah Portofolio" : "Uraian",
      text: question.prompt,
      weight: Number(question.points),
      options: question.type === "true_false" ? ["Benar", "Salah"] : (optionTexts.length ? optionTexts : ["", "", "", ""]),
      optionIds: question.type === "true_false" ? undefined : optionIds,
      answer: question.type === "true_false" ? tfAnswer : mcIndex >= 0 ? String(mcIndex) : "",
      explanation: question.explanation || "",
    };
  });
  const classStudentCounts = collectCourseClassStudentCounts([...(allCourses.data || []), courseState.course]);
  const eligibleClasses = courseEligibleClassNames(courseState.course, allCourses.data);
  const rawSavedTargets = Array.isArray(apiAssessment?.target_classes) && apiAssessment.target_classes.length > 0
    ? apiAssessment.target_classes.map(normalizeClassLabel).filter(Boolean)
    : [];
  const initialTargets = rawSavedTargets.length > 0
    ? (eligibleClasses.length > 0 ? rawSavedTargets.filter(group => eligibleClasses.includes(group)) : rawSavedTargets)
    : eligibleClasses;
  const initial: SavedAssessment = {
    id: currentId,
    subject: subject.id,
    title: apiAssessment?.title || "",
    type: formKind === "tugas" ? "Tugas" : "Kuis",
    kind: formKind,
    instructions: apiAssessment?.description || "",
    targets: initialTargets,
    start: editing ? toLocalDateTime(apiAssessment?.start_at) : defaultStart,
    end: editing ? toLocalDateTime(apiAssessment?.end_at) : defaultEnd,
    questions: apiQuestions,
    status: apiAssessment?.is_published ? "Diterbitkan" : "Draf",
    durationMinutes: apiAssessment?.duration_minutes ?? 60,
    maximumAttempt: apiAssessment?.maximum_attempt ?? 1,
    passingScore: apiAssessment?.passing_score ?? null,
    isExam: apiAssessment?.is_exam ?? false,
    requireFullscreen: apiAssessment?.require_fullscreen ?? false,
    antiCopyPaste: apiAssessment?.anti_copy_paste ?? false,
    allowLateSubmission: apiAssessment?.allow_late_submission ?? false,
    latePenaltyPerDay: apiAssessment?.late_penalty_per_day ?? 5,
    gradesPublished: apiAssessment?.grades_published ?? false,
    showExplanationAfterSubmission: apiAssessment?.show_explanation_after_submission ?? false,
    shuffleQuestions: apiAssessment?.shuffle_questions ?? false,
    shuffleOptions: apiAssessment?.shuffle_options ?? false,
  };
  const form = modified || initial;
  const targetGradeLabel = gradeFromCourseOrSubject(courseState.course, subject);
  const targetSubject = { ...subject, classes: eligibleClasses };
  const [startDate = "", startTime = "08:00"] = form.start.split("T");
  const [endDate = "", endTime = "23:59"] = form.end.split("T");
  const [expandedQuestions, setExpandedQuestions] = useState<number[]>([]);
  const [draggedQuestionId, setDraggedQuestionId] = useState<number | null>(null);
  const [dropTargetQuestionId, setDropTargetQuestionId] = useState<number | null>(null);
  const [previousQuestionOrderIds, setPreviousQuestionOrderIds] = useState<number[] | null>(null);
  const [reorderMessage, setReorderMessage] = useState<string | null>(null);
  const change = (values: Partial<SavedAssessment>) => { setModified({ ...form, ...values }); setMessage(""); };
  const updateQuestion = (id: number, values: Partial<Question>) => change({ questions: form.questions.map(question => question.id === id ? { ...question, ...values } : question) });
  function handleQuestionTypeChange(question: Question, nextType: string) {
    let nextOptions = question.options;
    let nextOptionIds = question.optionIds;
    if (nextType === "Benar / Salah") {
      nextOptions = ["Benar", "Salah"];
      nextOptionIds = undefined;
    } else if (nextType === "Pilihan Ganda") {
      const wasTrueFalse = question.type === "Benar / Salah" || (question.options.length === 2 && question.options[0] === "Benar" && question.options[1] === "Salah");
      nextOptions = wasTrueFalse || question.options.length !== 4 ? ["", "", "", ""] : question.options;
      if (wasTrueFalse || question.options.length !== 4) nextOptionIds = undefined;
    } else {
      nextOptionIds = undefined;
    }
    updateQuestion(question.id, { type: nextType, options: nextOptions, optionIds: nextOptionIds, answer: "" });
  }
  function questionTypeClass(type: string) {
    if (type === "Benar / Salah") return "tg-assessment-type-tf";
    if (type === "Uraian") return "tg-assessment-type-short";
    if (type === "Unggah Portofolio") return "tg-assessment-type-file";
    return "tg-assessment-type-mc";
  }
  function handleAddQuestion() {
    const nextId = Math.max(0, ...form.questions.map(question => question.id)) + 1;
    const defaultWeight = 5;
    change({
      questions: [
        ...form.questions,
        { id: nextId, type: "Uraian", text: "", weight: defaultWeight, options: ["", "", "", ""], answer: "" },
      ],
    });
    setExpandedQuestions(current => current.includes(nextId) ? current : [...current, nextId]);
  }
  function moveQuestion(draggedId: number, targetId: number | null) {
    const fromIndex = form.questions.findIndex(question => question.id === draggedId);
    if (fromIndex < 0 || draggedId === targetId) return;
    const nextQuestions = [...form.questions];
    const [draggedQuestion] = nextQuestions.splice(fromIndex, 1);
    const targetIndex = targetId === null ? nextQuestions.length : nextQuestions.findIndex(question => question.id === targetId);
    if (targetIndex < 0) return;
    nextQuestions.splice(targetIndex, 0, draggedQuestion);
    if (nextQuestions.every((question, index) => question.id === form.questions[index]?.id)) return;
    setPreviousQuestionOrderIds(form.questions.map(question => question.id));
    const draggedLabel = String(draggedId).padStart(2, "0");
    const message = targetId === null ? `Soal ${draggedLabel} dipindahkan ke akhir` : `Soal ${draggedLabel} dipindahkan sebelum soal ${String(targetId).padStart(2, "0")}`;
    setReorderMessage(message);
    change({ questions: nextQuestions });
  }
  function undoQuestionReorder() {
    if (!previousQuestionOrderIds) return;
    const order = new Map(previousQuestionOrderIds.map((id, index) => [id, index]));
    change({ questions: [...form.questions].sort((a, b) => (order.get(a.id) ?? Number.MAX_SAFE_INTEGER) - (order.get(b.id) ?? Number.MAX_SAFE_INTEGER)) });
    setPreviousQuestionOrderIds(null);
    setReorderMessage(null);
  }
  const total = form.questions.reduce((sum, question) => sum + question.weight, 0);
  const questionGroups = ["Pilihan Ganda", "Benar / Salah", "Uraian", "Unggah Portofolio"].map(type => {
    const questions = form.questions.filter(question => question.type === type);
    return { type, count: questions.length, weight: questions.reduce((sum, question) => sum + question.weight, 0) };
  }).filter(group => group.count > 0);
  const isCompleteQuestion = (question: Question) => Boolean(question.text.trim()) && (!["Pilihan Ganda", "Benar / Salah"].includes(question.type) || (question.options.every(option => Boolean(option.trim())) && question.answer !== ""));
  const hasValidSchedule = isValidDateTime(form.start) && isValidDateTime(form.end) && new Date(form.end).getTime() > new Date(form.start).getTime() && (editing || !isAssessmentDeadlinePast(form.end));
  const scheduleBadge = scheduleStatusBadge(form.start, form.end);
  const selectedStudentTotal = (() => {
    const counts = form.targets.map(group => classStudentCounts[group]).filter((count): count is number => typeof count === "number" && count > 0);
    return counts.length > 0 ? counts.reduce((sum, count) => sum + count, 0) : null;
  })();
  const randomizationSummary = form.shuffleQuestions && form.shuffleOptions
    ? "Acak soal & opsi aktif"
    : form.shuffleQuestions
      ? "Acak urutan soal aktif"
      : form.shuffleOptions
        ? "Acak urutan opsi aktif"
        : "Pengacakan tidak aktif";
  function persist(publish: boolean) {
    setError(""); setMessage("");
    const itemLabel = formKind === "tugas" ? "tugas" : "asesmen";
    if (!form.title.trim()) { setError(`Judul ${itemLabel} wajib diisi.`); return; }
    if (publish && form.questions.some(question => !isCompleteQuestion(question) || question.weight <= 0)) { setError("Lengkapi pertanyaan, bobot poin, dan pilihan jawaban sebelum menerbitkan."); return; }
    if (publish && (total !== 100 || !form.questions.length || !form.instructions.trim())) { setError("Lengkapi instruksi dan soal, serta pastikan total bobot tepat 100 poin."); return; }
    if (publish && formKind === "kuis" && form.showExplanationAfterSubmission && form.questions.some(question => !question.explanation?.trim())) { setError("Isi pembahasan untuk setiap soal atau nonaktifkan tampilan pembahasan setelah siswa selesai."); return; }
    const hasValidStart = isValidDateTime(form.start);
    const hasValidEnd = isValidDateTime(form.end);
    if (publish && (!hasValidStart || !hasValidEnd || new Date(form.end).getTime() <= new Date(form.start).getTime())) { setError("Batas akhir harus setelah tanggal mulai pengerjaan."); return; }
    if (publish && !editing && isAssessmentDeadlinePast(form.end)) { setError(`Batas akhir ${itemLabel} harus berada setelah waktu sekarang.`); return; }
    if (!publish && hasValidStart && hasValidEnd && new Date(form.end).getTime() <= new Date(form.start).getTime()) { setError("Batas akhir harus setelah tanggal mulai pengerjaan."); return; }
    if (!publish && hasValidEnd && !editing && isAssessmentDeadlinePast(form.end)) { setError(`Batas akhir ${itemLabel} harus berada setelah waktu sekarang.`); return; }
    if (formKind === "kuis" && (!Number.isInteger(form.durationMinutes) || (form.durationMinutes || 0) < 5 || (form.durationMinutes || 0) > 240)) { setError("Durasi kuis harus antara 5 sampai 240 menit."); return; }
    if (formKind === "kuis" && (!Number.isInteger(form.maximumAttempt) || (form.maximumAttempt || 0) < 1)) { setError("Jatah token ujian minimal 1 kali."); return; }
    if (form.allowLateSubmission && (form.latePenaltyPerDay === null || form.latePenaltyPerDay === undefined || Number.isNaN(form.latePenaltyPerDay) || form.latePenaltyPerDay < 0 || form.latePenaltyPerDay > 100)) { setError("Penalti keterlambatan per hari harus antara 0 sampai 100."); return; }
    const resolvedUiType = assessmentTypeForUiLabel(form.type);
    const assessmentType = formKind === "tugas"
      ? "practice"
      : editing && apiAssessment?.assessment_type && apiAssessment.assessment_type !== "practice"
        ? apiAssessment.assessment_type
        : resolvedUiType && resolvedUiType !== "practice"
          ? resolvedUiType
          : "daily_exam";
    if (!assessmentType) { setError("Jenis asesmen ini belum didukung sistem."); return; }
    if (!courseState.course) { setError(courseState.error || "Data mata pelajaran belum tersedia. Muat ulang halaman lalu coba lagi."); return; }
    const targetGrade = gradeFromCourseOrSubject(courseState.course, subject);
    if (!targetGrade) { setError("Tingkat kelas asesmen tidak dapat ditentukan dari mata pelajaran ini."); return; }
    const resolvedEndAt = hasValidEnd ? new Date(form.end).toISOString() : defaultDraftEndAt(hasValidStart ? form.start : undefined);
    const questionsToSave = publish ? form.questions : form.questions.filter(isCompleteQuestion);
    const existingIds = new Set((apiAssessment?.questions || []).map(q => q.id));
    const buildQuestionBody = (question: Question, index: number) => {
      const type = question.type === "Pilihan Ganda" ? "multiple_choice" : question.type === "Benar / Salah" ? "true_false" : question.type === "Uraian" ? "essay" : question.type === "Unggah Portofolio" ? "file_upload" : null;
      if (!type) return null;
      const selectedIndex = Number(question.answer);
      const options = question.type === "Pilihan Ganda"
        ? question.options.map((text, optionIndex) => ({
            ...(question.optionIds?.[optionIndex] ? { id: question.optionIds[optionIndex] } : {}),
            text,
            is_correct: optionIndex === selectedIndex,
          }))
        : undefined;
      const correctAnswer = question.type === "Benar / Salah"
        ? (question.answer === "0" ? "true" : "false")
        : question.type === "Pilihan Ganda" ? question.options[selectedIndex] : undefined;
      return {
        ...(activeEditId && existingIds.has(question.id) ? { id: question.id } : {}),
        type,
        prompt: question.text,
        points: question.weight,
        position: index + 1,
        ...(correctAnswer === undefined ? {} : { correct_answer: correctAnswer }),
        ...(form.showExplanationAfterSubmission && question.explanation?.trim() ? { explanation: question.explanation.trim() } : {}),
        ...(options ? { options } : {}),
      };
    };
    const questionsPayload = questionsToSave.map((question, index) => buildQuestionBody(question, index));
    if (questionsPayload.some(item => item === null)) {
      setError("Jenis soal ini belum didukung sistem.");
      return;
    }
    const validQuestionsPayload = questionsPayload.filter((item): item is NonNullable<typeof item> => item !== null);
    if (creationInFlight.current) return;
    creationInFlight.current = true;
    const validTargets = eligibleClasses.length > 0
      ? form.targets.filter(group => eligibleClasses.includes(group))
      : form.targets;
    const assessmentPayload = {
      title: form.title.trim(),
      assessment_type: assessmentType,
      target_grade: targetGrade,
      target_classes: validTargets,
      is_published: publish,
      duration_minutes: formKind === "kuis" ? form.durationMinutes ?? 60 : (apiAssessment?.duration_minutes ?? 60),
      end_at: resolvedEndAt,
      start_at: hasValidStart ? new Date(form.start).toISOString() : undefined,
      description: form.instructions,
      maximum_attempt: formKind === "kuis" ? form.maximumAttempt ?? 1 : (apiAssessment?.maximum_attempt ?? 1),
      passing_score: form.passingScore ?? null,
      allow_late_submission: form.allowLateSubmission ?? false,
      late_penalty_per_day: form.allowLateSubmission ? (form.latePenaltyPerDay ?? 0) : 0,
      grades_published: form.gradesPublished ?? false,
      shuffle_questions: form.shuffleQuestions ?? false,
      ...(formKind === "kuis" ? {
        is_exam: Boolean(form.isExam || form.requireFullscreen || form.antiCopyPaste),
        require_fullscreen: form.requireFullscreen ?? false,
        anti_copy_paste: form.antiCopyPaste ?? false,
        show_explanation_after_submission: form.showExplanationAfterSubmission ?? false,
        shuffle_options: form.shuffleOptions ?? false,
      } : {}),
      ...(activeEditId || validQuestionsPayload.length > 0 ? { questions: validQuestionsPayload } : {}),
    };
    void (async () => {
      try {
        if (activeEditId) {
          const updated = await updateAssessment.run(assessmentPayload, `assessments/${activeEditId}`);
          if (!updated) return;
          await courseState.reload();
          setModified(null);
          setMessage(publish ? (formKind === "tugas" ? "Tugas berhasil diterbitkan." : "Perubahan asesmen berhasil diterbitkan.") : (formKind === "tugas" ? "Tugas berhasil disimpan sebagai draf." : "Perubahan asesmen berhasil disimpan sebagai draf."));
          router.push(targetListHref);
          return;
        }
        const sectionId = (selectedSectionId && sections.some(s => s.id === selectedSectionId))
          ? selectedSectionId
          : (sections[0]?.id ?? await ensureTeacherCourseSection(courseState.course!.id, courseState.course!.name, sections));
        const assessmentResult = await createAssessment.run(assessmentPayload, `sections/${sectionId}/assessments`) as { data?: { id?: number } } | undefined;
        if (!assessmentResult?.data?.id) { setError("Asesmen belum dapat disimpan. Silakan coba lagi."); return; }
        const assessmentId = assessmentResult.data.id;
        setPendingAssessmentId(assessmentId);
        setCurrentId(String(assessmentId));
        await courseState.reload();
        setModified(null);
        setMessage(publish ? (formKind === "tugas" ? "Tugas berhasil diterbitkan." : "Asesmen dan seluruh soal berhasil diterbitkan.") : (formKind === "tugas" ? "Tugas berhasil disimpan sebagai draf." : "Asesmen dan seluruh soal berhasil disimpan sebagai draf."));
        router.push(targetListHref);
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 401) router.replace("/login?role=teacher&reason=session-expired");
        if (cause instanceof ApiError && cause.status === 404) await courseState.reload();
        setError(cause instanceof ApiError && Object.keys(cause.fieldErrors).length ? fieldErrorMessage(cause.fieldErrors) : cause instanceof ApiError ? cause.message : "Asesmen belum dapat disimpan. Silakan coba lagi.");
      } finally {
        creationInFlight.current = false;
      }
    })();
  }
  return <><form className={`tg-stack tg-assessment-builder ${editing ? "is-editing" : "is-creating"}`} onSubmit={event => { event.preventDefault(); persist(true); }}>
    <header className="tg-assessment-builder-title"><h1>{editing ? `Edit ${formKind === "tugas" ? "Tugas" : "Kuis"}` : `Publikasikan ${formKind === "tugas" ? "Tugas" : "Kuis"} Baru`}</h1></header>
    {isReadOnly && <Notice tone="info">Semester sebelumnya hanya dapat dilihat. Pilih semester aktif pada bilah atas untuk menambah, mengubah, menghapus, atau memublikasikan tugas maupun asesmen.</Notice>}
    <div className="tg-assessment-builder-columns">
      <div className="tg-stack tg-assessment-main-column">
    <Card className="tg-assessment-basic" title={formKind === "tugas" ? "Informasi Dasar Tugas" : "Informasi Dasar"} description={formKind === "kuis" ? "Identitas asesmen, durasi pengerjaan, dan pembatasan token ujian." : undefined} action={formKind === "tugas" ? <span className="tg-assessment-required">* Wajib diisi lengkap</span> : undefined}>
      <div className="tg-stack">
        <Field label={formKind === "tugas" ? "Judul Tugas *" : "Judul Asesmen *"}><input required maxLength={120} value={form.title} onChange={event => change({ title: event.target.value })} placeholder={formKind === "tugas" ? "Contoh: Latihan Pemrograman Dasar" : "Contoh: Kuis Bab 1 Besaran & Satuan"} /></Field>
        {!editing && sections.length > 1 && <Field label="Bab / Bagian (Section)"><select value={selectedSectionId ?? sections[0]?.id ?? ""} onChange={event => setSelectedSectionId(Number(event.target.value))}>{sections.map(sec => <option key={sec.id} value={sec.id}>{sec.title}</option>)}</select></Field>}
        <Field label={formKind === "tugas" ? "Petunjuk & Instruksi Pengerjaan Siswa *" : "Instruksi Pengerjaan Siswa"}>
          <div className="tg-assessment-editor">
            <textarea required value={form.instructions} onChange={event => change({ instructions: event.target.value })} placeholder="Tuliskan instruksi untuk siswa..." />
          </div>
        </Field>
      </div>
    {formKind === "kuis" && <>
    <div className="tg-assessment-quiz-settings">
      <div className="tg-assessment-quiz-settings-grid">
        <section><h3>Durasi Pengerjaan</h3><div className="tg-assessment-duration"><button type="button" aria-label="Kurangi durasi" disabled={(form.durationMinutes ?? 60) <= 5} onClick={() => change({ durationMinutes: Math.max(5, (form.durationMinutes ?? 60) - 5) })}>−</button><strong>{form.durationMinutes ?? 60} <small>Menit</small></strong><button type="button" aria-label="Tambah durasi" disabled={(form.durationMinutes ?? 60) >= 240} onClick={() => change({ durationMinutes: Math.min(240, (form.durationMinutes ?? 60) + 5) })}>+</button></div></section>
        <section><h3>Jatah Token Ujian</h3><div className="tg-assessment-token-options"><button type="button" className={(form.maximumAttempt ?? 1) === 1 ? "is-selected" : ""} aria-pressed={(form.maximumAttempt ?? 1) === 1} onClick={() => change({ maximumAttempt: 1 })}>1 Kali Ujian</button><button type="button" className={(form.maximumAttempt ?? 1) > 1 ? "is-selected" : ""} aria-pressed={(form.maximumAttempt ?? 1) > 1} onClick={() => change({ maximumAttempt: 999 })}>Berulang Kali</button></div></section>
      </div>
      <p className="tg-assessment-token-note">{(form.maximumAttempt ?? 1) > 1 ? "*Siswa dapat mengerjakan kuis berulang kali selama masih dalam jadwal." : "*Siswa mendapat 1 kesempatan mengerjakan kuis."}</p>
      <label className="tg-assessment-feedback-setting"><span><strong>Tampilkan pembahasan setelah siswa selesai</strong><small>Jika aktif, pembahasan soal yang diisi guru tampil pada halaman hasil.</small></span><input className="tg-assessment-switch-control" type="checkbox" checked={form.showExplanationAfterSubmission ?? false} onChange={event => change({ showExplanationAfterSubmission: event.target.checked })} /></label>
    </div>
    </>}
    </Card>
      <Card className="tg-stack tg-assessment-question-list">
        <div className="tg-assessment-question-heading"><div><h2>Daftar Soal</h2><Badge>{`${form.questions.length} butir`}</Badge></div><Button type="button" className="tg-assessment-add-question" onClick={handleAddQuestion}><Solar name="add-circle" />Tambah Soal</Button></div>
        <div className={`tg-assessment-reorder-hint ${draggedQuestionId !== null ? "is-drop-target" : ""}`} onDragOver={event => { if (draggedQuestionId !== null) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; } }} onDrop={event => { event.preventDefault(); const draggedId = Number(event.dataTransfer.getData("text/plain")) || draggedQuestionId; if (draggedId !== null) moveQuestion(draggedId, null); setDraggedQuestionId(null); setDropTargetQuestionId(null); }}><Solar name="sort" />Lepaskan Soal di Sini untuk Mengubah Urutan</div>
        {form.questions.map((question, index) => {
          const basePointOptions = Array.from({ length: 20 }, (_, pointIndex) => (pointIndex + 1) * 5);
          const pointOptions = basePointOptions.includes(question.weight) || question.weight <= 0
            ? basePointOptions
            : [...basePointOptions, question.weight].sort((a, b) => a - b);
          return (
        <div className={`tg-assessment-question-dnd ${dropTargetQuestionId === question.id ? "is-drop-target" : ""}`} key={question.id} onDragOver={event => { if (draggedQuestionId !== null) { event.preventDefault(); event.dataTransfer.dropEffect = "move"; setDropTargetQuestionId(question.id); } }} onDrop={event => { event.preventDefault(); const draggedId = Number(event.dataTransfer.getData("text/plain")) || draggedQuestionId; if (draggedId !== null) moveQuestion(draggedId, question.id); setDraggedQuestionId(null); setDropTargetQuestionId(null); }} onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropTargetQuestionId(null); }}>
        <Card className={`tg-assessment-question-card ${index > 0 ? "tg-assessment-question-card-secondary" : ""}`}>
          <div className="tg-assessment-question-top">
            <div className="tg-inline">
              <span className="tg-assessment-drag" aria-label="Seret untuk mengubah urutan" draggable onDragStart={event => { event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", String(question.id)); setDraggedQuestionId(question.id); }} onDragEnd={() => { setDraggedQuestionId(null); setDropTargetQuestionId(null); }}>⠿</span>
              <Badge>{String(index + 1).padStart(2, "0")}</Badge>
              <select
                className={`tg-assessment-type ${questionTypeClass(question.type)}`}
                aria-label={`Jenis soal ${index + 1}`}
                value={question.type}
                onChange={event => handleQuestionTypeChange(question, event.target.value)}
              >
                <option value="Pilihan Ganda">Pilihan Ganda</option>
                <option value="Benar / Salah">Benar / Salah</option>
                <option value="Uraian">Jawaban Singkat</option>
                <option value="Unggah Portofolio">Unggah Berkas</option>
              </select>
            </div>
            <div className="tg-inline">
              <div className="tg-assessment-point-control">
                <select aria-label={`Bobot soal ${question.id}`} value={question.weight} onChange={event => updateQuestion(question.id, { weight: Number(event.target.value) })}>
                  {pointOptions.map(points => <option value={points} key={points}>{points} Poin</option>)}
                </select>
              </div>
              <Button type="button" tone="ghost" aria-label={expandedQuestions.includes(question.id) ? `Ciutkan soal ${index + 1}` : `Buka soal ${index + 1}`} aria-expanded={expandedQuestions.includes(question.id)} onClick={() => setExpandedQuestions(current => current.includes(question.id) ? current.filter(id => id !== question.id) : [...current, question.id])}>
                <Solar name={expandedQuestions.includes(question.id) ? "alt-arrow-up" : "alt-arrow-down"} />
              </Button>
              <Button type="button" tone="ghost" aria-label={`Hapus soal ${index + 1}`} onClick={() => change({ questions: form.questions.filter(item => item.id !== question.id) })}>
                <Solar name="trash-bin-trash" />
              </Button>
            </div>
          </div>
          {expandedQuestions.includes(question.id) ? <div className="tg-assessment-question-detail">
          <Field label={`Pertanyaan ${index + 1} *`}><textarea className="tg-assessment-question-text" rows={3} required value={question.text} onChange={event => updateQuestion(question.id, { text: event.target.value })} placeholder="Tuliskan pertanyaan soal di sini..." /></Field>
          {question.type === "Unggah Portofolio" && <span className="tg-assessment-format-note"><Solar name="info-circle" />{`Format diterima: ${uploadExtensionsLabel("studentAssessment")} (Maks. ${MAX_UPLOAD_FILE_SIZE_LABEL})`}</span>}
          {question.type === "Benar / Salah" ? (
            <fieldset className="tg-assessment-options">
              <legend className="tg-sr-only">Pilihan jawaban Benar atau Salah, pilih satu kunci yang benar</legend>
              <div className="tg-form-grid">
                {["Benar", "Salah"].map((label, optionIndex) => {
                  const isCorrect = question.answer === String(optionIndex);
                  return (
                    <label className={`tg-assessment-option tg-assessment-option-tf ${isCorrect ? "is-correct" : ""}`} key={label}>
                      <input
                        aria-label={`Kunci soal ${index + 1}: ${label}`}
                        type="radio"
                        name={`answer-${question.id}`}
                        checked={isCorrect}
                        onChange={() => updateQuestion(question.id, { answer: String(optionIndex), options: ["Benar", "Salah"] })}
                      />
                      <span className="tg-assessment-option-letter">{optionIndex === 0 ? "B" : "S"}</span>
                      <span className="tg-assessment-option-tf-label">{label}</span>
                      {isCorrect && <small><Solar name="check-circle" />Kunci Jawaban</small>}
                    </label>
                  );
                })}
              </div>
            </fieldset>
          ) : question.type === "Pilihan Ganda" ? (
            <fieldset className="tg-assessment-options">
              <legend className="tg-sr-only">Pilihan jawaban, pilih satu kunci yang benar</legend>
              <div className="tg-form-grid">
                {question.options.map((option, optionIndex) => {
                  const letter = String.fromCharCode(65 + optionIndex);
                  const isCorrect = question.answer === String(optionIndex);
                  return (
                    <div className={`tg-assessment-option tg-assessment-option-mc ${isCorrect ? "is-correct" : ""}`} key={optionIndex}>
                      <label className="tg-assessment-option-pick" title={`Jadikan opsi ${letter} sebagai kunci jawaban`}>
                        <input
                          aria-label={`Kunci soal ${index + 1}: ${letter}`}
                          type="radio"
                          name={`answer-${question.id}`}
                          checked={isCorrect}
                          onChange={() => updateQuestion(question.id, { answer: String(optionIndex) })}
                        />
                        <span className="tg-assessment-option-letter">{letter}</span>
                      </label>
                      <textarea
                        required
                        rows={isCorrect ? 2 : 1}
                        aria-label={`Soal ${index + 1}, pilihan ${letter}`}
                        placeholder={`Tuliskan pilihan ${letter}...`}
                        value={option}
                        onChange={event => updateQuestion(question.id, { options: question.options.map((text, i) => i === optionIndex ? event.target.value : text) })}
                      />
                      {isCorrect && <small><Solar name="check-circle" />Kunci</small>}
                    </div>
                  );
                })}
              </div>
            </fieldset>
          ) : null}
          {formKind === "kuis" && form.showExplanationAfterSubmission && <Field label="Pembahasan untuk Siswa"><textarea rows={3} value={question.explanation || ""} onChange={event => updateQuestion(question.id, { explanation: event.target.value })} placeholder="Jelaskan kunci atau konsep jawaban untuk siswa..." /></Field>}
          </div> : <p className="tg-assessment-question-preview">{question.text || "Klik ikon panah di kanan atas untuk menulis pertanyaan..."}</p>}
        </Card></div>);
        })}
        {reorderMessage && <div className="tg-assessment-reorder-status"><span><Solar name="sort" />{reorderMessage}</span><Button type="button" tone="ghost" disabled={!previousQuestionOrderIds} onClick={undoQuestionReorder}>Urungkan</Button></div>}
      </Card>
      </div>
      <aside className="tg-stack tg-assessment-builder-aside">
        <Targets
          className="tg-assessment-targets"
          subject={targetSubject}
          selected={form.targets}
          change={targets => change({ targets })}
          description={`Tentukan rombel jenjang kelas ${targetGradeLabel ?? "—"} yang menerima ${formKind === "tugas" ? "tugas" : "kuis"}:`}
          summaryLabel="Total Akumulasi Siswa"
          shuffle={formKind === "tugas"}
          shuffleChecked={form.shuffleQuestions ?? false}
          onShuffleChange={checked => change({ shuffleQuestions: checked })}
          showSelectAll={false}
          compactLabels
          allowAddClass={false}
          classStudentCounts={classStudentCounts}
        />
        {formKind === "kuis" && <>
        <Card className="tg-assessment-randomization" title="Pengacakan Soal">
          <label className="tg-assessment-static-toggle"><span><strong>Acak nomor urut soal</strong><small>Setiap siswa melihat urutan butir yang berlainan saat asesmen.</small></span><input className="tg-assessment-switch-control" type="checkbox" checked={form.shuffleQuestions ?? false} onChange={event => change({ shuffleQuestions: event.target.checked })} /></label>
          <label className="tg-assessment-static-toggle"><span><strong>Acak urutan opsi (A–D)</strong><small>Pilihan ganda diacak secara mandiri di perangkat siswa.</small></span><input className="tg-assessment-switch-control" type="checkbox" checked={form.shuffleOptions ?? false} onChange={event => change({ shuffleOptions: event.target.checked })} /></label>
        </Card>
        <Card className="tg-assessment-randomization" title="Keamanan">
          <label className="tg-assessment-static-toggle"><span><strong>Wajib Layar Penuh</strong><small>Siswa diwajibkan membuka layar penuh saat mengerjakan ujian.</small></span><input className="tg-assessment-switch-control" type="checkbox" checked={form.requireFullscreen ?? false} onChange={event => change({ requireFullscreen: event.target.checked })} /></label>
          <label className="tg-assessment-static-toggle"><span><strong>Cegah Salin-Tempel</strong><small>Nonaktifkan salin-tempel (anti copy-paste) selama pengerjaan.</small></span><input className="tg-assessment-switch-control" type="checkbox" checked={form.antiCopyPaste ?? false} onChange={event => change({ antiCopyPaste: event.target.checked })} /></label>
        </Card>
        </>}
        <Card className="tg-assessment-schedule" title="Jadwal & Batas Waktu" action={formKind === "kuis" ? <Badge tone={scheduleBadge.tone}>{scheduleBadge.label}</Badge> : undefined}>
          <div className="tg-stack">
            <Field label={formKind === "tugas" ? "Tanggal Mulai Pengerjaan" : "Waktu Mulai Buka"}>
              <div className="tg-assessment-date-pair">
                <div className="tg-assessment-date" onClick={event => openDatePicker(event.currentTarget)}>
                  <Solar name="calendar" />
                  <span>{startDate ? assessmentDateLabel(startDate, formKind === "kuis") : "Pilih tanggal"}</span>
                  <input aria-label="Tanggal mulai pengerjaan" type="date" required value={startDate} onChange={event => change({ start: event.target.value ? `${event.target.value}T${startTime}` : "" })} />
                </div>
                <div className="tg-assessment-date" onClick={event => openDatePicker(event.currentTarget)}>
                  <Solar name="clock-circle" />
                  <span>{startTime} WIB</span>
                  <input aria-label="Waktu mulai pengerjaan" type="time" required value={startTime} onChange={event => change({ start: `${startDate || defaultStart.split("T")[0]}T${event.target.value}` })} />
                </div>
              </div>
            </Field>
            <Field label="Batas Akhir (Tenggat)">
              <div className="tg-assessment-date-pair">
                <div className="tg-assessment-date tg-assessment-date-deadline" onClick={event => openDatePicker(event.currentTarget)}>
                  <Solar name="calendar" />
                  <span>{endDate ? assessmentDateLabel(endDate, formKind === "kuis") : "Pilih tanggal"}</span>
                  <input aria-label="Tanggal batas akhir" type="date" required min={startDate || undefined} value={endDate} onChange={event => change({ end: event.target.value ? `${event.target.value}T${endTime}` : "" })} />
                </div>
                <div className="tg-assessment-date tg-assessment-date-deadline" onClick={event => openDatePicker(event.currentTarget)}>
                  <Solar name="clock-circle" />
                  <span>{endTime} WIB</span>
                  <input aria-label="Waktu batas akhir" type="time" required min={endDate && endDate === startDate ? startTime : undefined} value={endTime} onChange={event => change({ end: `${endDate || defaultEnd.split("T")[0]}T${event.target.value}` })} />
                </div>
              </div>
            </Field>
            <label className="tg-assessment-static-toggle">
              <span>
                <strong>Izinkan Pengumpulan Terlambat</strong>
                <small>Siswa tetap dapat mengumpulkan setelah melewati tenggat.</small>
              </span>
              <input
                className="tg-assessment-switch-control"
                type="checkbox"
                checked={form.allowLateSubmission ?? false}
                onChange={event => change({ allowLateSubmission: event.target.checked })}
              />
            </label>
            {form.allowLateSubmission && (
              <Field label="Pengurangan Nilai per Hari (%)">
                <input
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  value={form.latePenaltyPerDay ?? 0}
                  onChange={event => change({ latePenaltyPerDay: event.target.value === "" ? 0 : Number(event.target.value) })}
                />
              </Field>
            )}
          </div>
        </Card>
        {formKind === "kuis" && <>
        <Card className="tg-assessment-publish-checklist" title="Publikasi Asesmen">
          {[
            { label: "Judul & instruksi terisi", ok: Boolean(form.title.trim() && form.instructions.trim()) },
            { label: `${form.questions.filter(isCompleteQuestion).length} dari ${form.questions.length} butir soal lengkap`, ok: form.questions.length > 0 && form.questions.every(isCompleteQuestion) },
            { label: `Total akumulasi ${total} poin`, ok: total === 100 },
            { label: `Token: ${(form.maximumAttempt ?? 1) > 1 ? "Berulang kali" : "1 kali ujian"}`, ok: true },
            { label: randomizationSummary, ok: Boolean(form.shuffleQuestions || form.shuffleOptions) },
            { label: `${form.targets.length} rombel dipilih (${selectedStudentTotal ?? "—"} siswa)`, ok: form.targets.length > 0 },
            { label: hasValidSchedule ? "Jadwal & batas waktu valid" : "Jadwal & batas waktu belum valid", ok: hasValidSchedule },
          ].map(item => (
            <div key={item.label} className={item.ok ? "is-ready" : "is-pending"}>
              <Solar name={item.ok ? "check-circle" : "info-circle"} />
              {item.label}
            </div>
          ))}
        </Card>
        </>}
        <Card className="tg-assessment-points" title="Rubrik & Bobot Poin" description="Distribusi poin antar butir soal untuk skor total 100.">
          <div className="tg-assessment-score-table-wrap"><table className="tg-assessment-score-table"><thead><tr><th>Tipe Soal</th><th>Jumlah Butir</th><th>Model Penilaian</th><th>Subtotal Bobot</th></tr></thead><tbody>
            {questionGroups.map(group => <tr key={group.type}><th>{group.type === "Uraian" ? "Jawaban Singkat" : group.type === "Unggah Portofolio" ? "Unggah Berkas" : group.type}</th><td>{group.count} Butir</td><td><Badge tone={["Pilihan Ganda", "Benar / Salah"].includes(group.type) ? "success" : "warning"}>{["Pilihan Ganda", "Benar / Salah"].includes(group.type) ? "Otomatis" : "Manual Guru"}</Badge></td><td><strong>{group.weight} Poin</strong></td></tr>)}
          </tbody></table></div>
          <div className={`tg-assessment-score-total ${total === 100 ? "is-valid" : "is-warning"}`}><span><Solar name={total === 100 ? "check-circle" : "info-circle"} />Total poin harus 100</span><strong>{total} / 100</strong></div>
        </Card>
      </aside>
    </div>
    {submitError && <div role="alert"><Notice tone="error">{submitError}</Notice></div>}{message && <div role="status"><Notice tone="success">{message}</Notice></div>}
    <div className="tg-form-actions tg-assessment-builder-actions"><Action href={targetListHref} secondary><Solar name="arrow-left" />Kembali</Action><div className="tg-actions">{editing && <Button type="button" tone="danger" disabled={isReadOnly || deleteAssessment.loading} onClick={() => setConfirmDelete(true)}><Solar name="trash-bin-trash" />{formKind === "tugas" ? "Hapus Tugas" : "Hapus Asesmen"}</Button>}<Button type="button" tone="outline" disabled={isReadOnly || createAssessment.loading || updateAssessment.loading} onClick={() => persist(false)}><Solar name="clipboard-check" />Simpan sebagai Draf</Button><Button type="submit" disabled={isReadOnly || createAssessment.loading || updateAssessment.loading}><Solar name="check-circle" />{editing ? (form.status === "Draf" ? "Publikasikan Sekarang" : "Simpan Perubahan") : "Publikasikan Sekarang"}</Button></div></div>
  </form>{confirmDelete && <Dialog title={formKind === "tugas" ? "Hapus tugas ini?" : "Hapus asesmen ini?"} onClose={() => setConfirmDelete(false)}><p>{formKind === "tugas" ? "Tugas beserta seluruh soalnya akan dihapus dan tidak dapat dikembalikan." : "Asesmen beserta seluruh soalnya akan dihapus dan tidak dapat dikembalikan."}</p><div className="tg-actions"><Button type="button" tone="outline" onClick={() => setConfirmDelete(false)}>Batal</Button><Button type="button" tone="danger" disabled={deleteAssessment.loading} onClick={() => { void deleteAssessment.run(undefined, `assessments/${activeEditId}`).then(() => setConfirmDelete(false)); }}>{formKind === "tugas" ? "Hapus Tugas" : "Hapus Asesmen"}</Button></div></Dialog>}</>;
}
