export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    let requestPath = path;
    if (typeof window !== "undefined" && /^(?:admin|teacher|student|parent)\//.test(path)) {
      const selectedSemesterId = window.localStorage.getItem("lms.selectedSemesterId");
      const activeSemesterId = window.localStorage.getItem("lms.activeSemesterId");
      const method = (options.method || "GET").toUpperCase();
      const isRoleWriteGuarded = /^(?:teacher|student)\//.test(path)
        && !/^student\/profile(?:\/|$)/.test(path);
      if (isRoleWriteGuarded && selectedSemesterId && activeSemesterId && selectedSemesterId !== activeSemesterId && !["GET", "HEAD", "OPTIONS"].includes(method)) {
        throw new ApiError("Semester sebelumnya hanya dapat dilihat. Pilih semester aktif untuk melakukan perubahan.", 403);
      }
      if (selectedSemesterId && /^\d+$/.test(selectedSemesterId)) {
        const [pathname, query = ""] = path.split("?", 2);
        const params = new URLSearchParams(query);
        if (!params.has("selected_semester_id")) {
          params.set("selected_semester_id", selectedSemesterId);
        }
        requestPath = `${pathname}?${params.toString()}`;
      }
    }
    response = await fetch(`/api/${requestPath}`, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(
      "Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.",
      503,
    );
  }
  const contentType = response.headers.get("content-type")?.toLowerCase() || "";
  const isJson = contentType.includes("application/json") || contentType.includes("+json");
  const data = response.status === 204 || !isJson ? null : await response.json().catch(() => null);
  if (!response.ok) {
    const fieldErrors = normalizeFieldErrors(data?.errors);
    const validation = Object.values(fieldErrors).flat().join(" ");
    const rawMessage = typeof data?.message === "string" ? translateValidationMessage(data.message) : "";
    const statusMessage = [401, 403, 404, 409].includes(response.status) || response.status >= 500
      ? messageForStatus(response.status)
      : "";
    const isReadOnlySemesterError = response.status === 403 && rawMessage.includes("Semester sebelumnya");
    const message = response.status === 422
      ? validation || rawMessage || messageForStatus(response.status)
      : isReadOnlySemesterError
        ? rawMessage
        : statusMessage || rawMessage || messageForStatus(response.status);
    throw new ApiError(message, response.status, fieldErrors, data);
  }
  return data as T;
}
export class ApiError extends Error {
  constructor(message: string, public status: number, public fieldErrors: Record<string, string[]> = {}, public details?: unknown) {
    super(message);
  }
}

export const FIELD_LABELS: Record<string, string> = {
  teacher_id: "Guru",
  homeroom_teacher_id: "Wali kelas",
  subject_id: "Mata pelajaran",
  course_id: "Mata pelajaran",
  section_id: "Bagian materi",
  material_id: "Materi",
  assessment_id: "Asesmen",
  question_id: "Soal",
  academic_year_id: "Tahun ajaran",
  class_room_id: "Rombongan belajar",
  class_room_ids: "Rombongan belajar",
  grade_level: "Tingkat kelas",
  target_grade: "Tingkat kelas",
  semester_number: "Semester",
  start_year: "Tahun mulai",
  start_date: "Tanggal mulai",
  end_date: "Tanggal selesai",
  start_at: "Waktu mulai",
  end_at: "Tanggal selesai",
  start_time: "Jam mulai",
  end_time: "Jam selesai",
  day_of_week: "Hari",
  date: "Tanggal",
  scheduled_at: "Jadwal",
  name: "Nama",
  code: "Kode",
  email: "Email",
  username: "Nama pengguna",
  password: "Kata sandi",
  current_password: "Kata sandi saat ini",
  password_confirmation: "Konfirmasi kata sandi",
  phone: "Nomor telepon",
  address: "Alamat",
  nisn: "NISN",
  employee_no: "NIP",
  birth_date: "Tanggal lahir",
  gender: "Jenis kelamin",
  cohort_year: "Tahun angkatan",
  student_id: "Siswa",
  student_ids: "Siswa",
  relation: "Hubungan dengan siswa",
  title: "Judul",
  description: "Deskripsi",
  body: "Isi materi",
  topic: "Topik",
  notes: "Catatan",
  feedback: "Catatan",
  message: "Pesan",
  file: "Berkas",
  files: "Berkas",
  type: "Jenis",
  assessment_type: "Jenis asesmen",
  duration_minutes: "Durasi",
  maximum_attempt: "Batas percobaan",
  passing_score: "Nilai kelulusan",
  kktp: "KKTP",
  questions: "Daftar soal",
  options: "Pilihan jawaban",
  prompt: "Pertanyaan",
  explanation: "Pembahasan",
  points: "Bobot poin",
  score: "Nilai",
  scores: "Daftar nilai",
  answers: "Jawaban",
  position: "Urutan",
  role: "Peran",
  room: "Ruangan",
  is_active: "Status aktif",
  is_exam: "Mode ujian",
  capacity: "Kapasitas",
  locked: "Status kunci",
  dry_run: "Mode pratinjau",
};

export function labelForField(field?: string): string | null {
  if (!field) return null;
  const baseKey = field.replace(/\.\d+(?:\..+)?$/, "");
  return FIELD_LABELS[baseKey] ?? null;
}

const ENGLISH_VALIDATION_PATTERN =
  /^(?:The\s+.+?\s+(?:field|must|may|should|is|has|does|cannot|can't|failed|format|selected)|Selected\s+.+?\s+is\s+invalid|These credentials do not match|Unauthenticated\.?|Too Many Attempts\.?|Server Error|Not Found|Forbidden|Bad Request)/i;

export function translateValidationMessage(raw: string, field?: string): string {
  const trimmed = raw.trim();
  const mappedLabel = labelForField(field);
  const label = mappedLabel ?? "Data";
  if (trimmed === "validation.required") return `${label} wajib diisi.`;
  if (trimmed === "validation.unique") return `${label} sudah terdaftar, silakan gunakan nilai lain.`;
  if (trimmed === "validation.exists") return `${label} yang dipilih tidak ditemukan.`;
  if (trimmed === "validation.email") return `${label} harus berupa alamat email yang valid.`;
  if (trimmed === "validation.integer" || trimmed === "validation.numeric") return `${label} harus berupa angka.`;
  if (trimmed === "validation.date") return `${label} harus berupa tanggal yang valid.`;
  if (trimmed === "validation.after_or_equal") {
    return mappedLabel
      ? `${mappedLabel} tidak boleh lebih awal dari batas tanggal yang ditentukan.`
      : "Tanggal tidak boleh lebih awal dari batas yang ditentukan.";
  }
  if (trimmed === "validation.after") {
    return mappedLabel
      ? `${mappedLabel} harus lebih akhir dari batas waktu sebelumnya.`
      : "Waktu yang dipilih harus lebih akhir dari batas sebelumnya.";
  }
  if (trimmed === "validation.in") return mappedLabel ? `Pilihan ${mappedLabel.toLowerCase()} tidak valid.` : "Pilihan tidak valid.";
  if (trimmed === "validation.regex") return mappedLabel ? `Format ${mappedLabel.toLowerCase()} tidak valid.` : "Format data tidak valid.";
  if (trimmed === "validation.array") return `${label} harus berupa daftar pilihan.`;
  if (trimmed === "validation.distinct") return `${label} tidak boleh duplikat.`;
  if (trimmed === "validation.confirmed") {
    return mappedLabel ? `Konfirmasi ${mappedLabel.toLowerCase()} tidak cocok.` : "Konfirmasi data tidak cocok.";
  }
  if (trimmed.startsWith("validation.min")) return `${label} belum memenuhi batas minimum.`;
  if (trimmed.startsWith("validation.max")) return `${label} melebihi batas maksimum.`;
  if (trimmed.startsWith("validation.")) return mappedLabel ? `${mappedLabel} tidak valid. Periksa kembali isian Anda.` : "Data tidak valid.";
  if (ENGLISH_VALIDATION_PATTERN.test(trimmed)) {
    if (/These credentials do not match/i.test(trimmed)) return "Nama pengguna atau kata sandi tidak sesuai.";
    if (/Unauthenticated/i.test(trimmed)) return "Sesi Anda telah berakhir. Silakan masuk kembali.";
    if (/Too Many Attempts/i.test(trimmed)) return "Terlalu banyak percobaan. Silakan tunggu beberapa saat lalu coba lagi.";
    if (/required/i.test(trimmed)) return `${label} wajib diisi.`;
    if (/already been taken/i.test(trimmed)) return `${label} sudah terdaftar, silakan gunakan nilai lain.`;
    return mappedLabel ? `${mappedLabel} tidak valid. Periksa kembali isian Anda.` : "Data tidak valid.";
  }
  return raw;
}

export function formatFieldErrors(fieldErrors: Record<string, string[]>): string | null {
  for (const [field, messages] of Object.entries(fieldErrors)) {
    if (!messages?.length) continue;
    const translated = messages.map((msg) => translateValidationMessage(msg, field)).join(" ");
    const label = labelForField(field);
    if (!label) return translated || "Data tidak valid.";
    if (translated.toLowerCase().startsWith(label.toLowerCase())) return translated;
    return `${label}: ${translated}`;
  }
  return null;
}

function normalizeFieldErrors(value: unknown): Record<string, string[]> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value).map(([field, messages]) => [
    field,
    (Array.isArray(messages) ? messages : [messages]).map((msg) => translateValidationMessage(String(msg), field)),
  ]));
}

function messageForStatus(status: number) {
  if (status === 401) return "Sesi Anda telah berakhir. Silakan masuk kembali.";
  if (status === 403) return "Anda tidak memiliki izin untuk melakukan tindakan ini.";
  if (status === 404) return "Data yang diminta tidak ditemukan.";
  if (status === 409) return "Data berubah atau bertentangan. Muat ulang data lalu coba lagi.";
  if (status === 413) return "Ukuran berkas terlalu besar untuk diunggah.";
  if (status >= 500) return "Server sedang mengalami gangguan. Silakan coba lagi.";
  return "Permintaan gagal. Silakan coba lagi.";
}

