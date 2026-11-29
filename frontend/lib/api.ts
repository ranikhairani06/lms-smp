export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  let response: Response;
  try {
    const headers = new Headers(options.headers);
    if (!(options.body instanceof FormData) && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    response = await fetch(`/api/${path}`, {
      ...options,
      headers,
      credentials: "same-origin",
      cache: "no-store",
    });
  } catch {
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
    const message = response.status === 422
      ? validation || rawMessage || messageForStatus(response.status)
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

const FIELD_LABELS: Record<string, string> = {
  teacher_id: "Guru",
  subject_id: "Mata pelajaran",
  academic_year_id: "Tahun ajaran",
  class_room_id: "Rombongan belajar",
  class_room_ids: "Rombongan belajar",
  grade_level: "Tingkat",
  semester_number: "Semester",
  start_year: "Tahun mulai",
  start_date: "Tanggal mulai",
  end_date: "Tanggal selesai",
  name: "Nama",
  code: "Kode",
  email: "Email",
  username: "Username",
  password: "Kata sandi",
  phone: "Nomor telepon",
  address: "Alamat",
  nisn: "NISN",
  employee_no: "NIP",
  birth_date: "Tanggal lahir",
  gender: "Jenis kelamin",
  cohort_year: "Tahun angkatan",
  student_id: "Siswa",
  relation: "Hubungan dengan siswa",
  title: "Judul",
  description: "Deskripsi",
  file: "File",
};

function labelForField(field?: string): string {
  if (!field) return "Data ini";
  const baseKey = field.replace(/\.\d+$/, "");
  return FIELD_LABELS[baseKey] ?? baseKey.replace(/_/g, " ");
}

function translateValidationMessage(raw: string, field?: string): string {
  const trimmed = raw.trim();
  const label = labelForField(field);
  if (trimmed === "validation.required") return `${label} wajib diisi.`;
  if (trimmed === "validation.unique") return `${label} sudah terdaftar, silakan gunakan nilai lain.`;
  if (trimmed === "validation.exists") return `${label} yang dipilih tidak ditemukan.`;
  if (trimmed === "validation.email") return `${label} harus berupa alamat email yang valid.`;
  if (trimmed === "validation.integer" || trimmed === "validation.numeric") return `${label} harus berupa angka.`;
  if (trimmed === "validation.date") return `${label} harus berupa tanggal yang valid.`;
  if (trimmed === "validation.after_or_equal") return `${label} tidak boleh lebih awal dari tanggal mulai.`;
  if (trimmed === "validation.in") return `Pilihan ${label.toLowerCase()} tidak valid.`;
  if (trimmed === "validation.regex") return `Format ${label.toLowerCase()} tidak valid.`;
  if (trimmed === "validation.array") return `${label} harus berupa daftar pilihan.`;
  if (trimmed === "validation.distinct") return `${label} tidak boleh duplikat.`;
  if (trimmed === "validation.confirmed") return `Konfirmasi ${label.toLowerCase()} tidak cocok.`;
  if (trimmed.startsWith("validation.min")) return `${label} belum memenuhi batas minimum.`;
  if (trimmed.startsWith("validation.max")) return `${label} melebihi batas maksimum.`;
  if (trimmed.startsWith("validation.")) return `${label} tidak valid. Periksa kembali isian Anda.`;
  return raw;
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
  if (status === 413) return "File terlalu besar untuk diunggah";
  if (status >= 500) return "Server sedang mengalami gangguan. Silakan coba lagi.";
  return "Permintaan gagal. Silakan coba lagi.";
}

