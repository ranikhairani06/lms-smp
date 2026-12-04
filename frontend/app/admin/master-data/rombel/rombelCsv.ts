export type RombelCsvYear = {
  id: number;
  name: string;
  start_year: number;
  is_active: boolean;
};

export type RombelCsvTeacher = {
  id: number;
  employee_no?: string | null;
  user?: { id?: number; name?: string | null } | null;
};

export type ParsedRombelCsvRow = {
  rowNumber: number;
  name: string;
  gradeLevel: number | null;
  academicYearId: number | null;
  academicYearLabel: string;
  homeroomTeacherId: number | null;
  homeroomTeacherLabel: string;
  capacity: number | null;
  errors: string[];
};

export type RombelCsvParseResult = {
  rows: ParsedRombelCsvRow[];
  fileError: string | null;
};

const normalizeHeader = (header: string) =>
  header
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, "_");

function detectDelimiter(text: string): "," | ";" {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? "";
  let commaCount = 0;
  let semicolonCount = 0;
  let inQuotes = false;

  for (let i = 0; i < firstLine.length; i += 1) {
    const ch = firstLine[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes) {
      if (ch === ",") commaCount += 1;
      if (ch === ";") semicolonCount += 1;
    }
  }

  return semicolonCount > commaCount ? ";" : ",";
}

function parseCsvMatrix(text: string, delimiter: "," | ";"): string[][] {
  const cleaned = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentCell = "";
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        currentCell += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        currentCell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      currentRow.push(currentCell.trim());
      currentCell = "";
    } else if (ch === "\r" && next === "\n") {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      currentRow.push(currentCell.trim());
      rows.push(currentRow);
      currentRow = [];
      currentCell = "";
    } else {
      currentCell += ch;
    }
  }

  if (currentCell.length > 0 || currentRow.length > 0) {
    currentRow.push(currentCell.trim());
    rows.push(currentRow);
  }

  return rows;
}

function parseGradeLevel(raw: string): number | null {
  const normalized = raw
    .trim()
    .toUpperCase()
    .replace(/^KELAS\s+/, "");

  if (normalized === "7" || normalized === "VII") return 7;
  if (normalized === "8" || normalized === "VIII") return 8;
  if (normalized === "9" || normalized === "IX") return 9;
  return null;
}

function resolveAcademicYear(raw: string, years: RombelCsvYear[]): RombelCsvYear | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return years.find((year) => year.is_active) ?? years[0] ?? null;
  }

  const lower = trimmed.toLowerCase();
  return (
    years.find((year) => year.name.trim().toLowerCase() === lower) ??
    years.find((year) => String(year.id) === trimmed) ??
    years.find((year) => String(year.start_year) === trimmed) ??
    null
  );
}

function resolveTeacher(raw: string, teachers: RombelCsvTeacher[]): RombelCsvTeacher | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const lower = trimmed.toLowerCase();
  return (
    teachers.find((teacher) => teacher.employee_no?.trim().toLowerCase() === lower) ??
    teachers.find((teacher) => teacher.user?.name?.trim().toLowerCase() === lower) ??
    teachers.find((teacher) => String(teacher.id) === trimmed) ??
    null
  );
}

const NAME_HEADERS = new Set(["nama_kelas", "nama", "name", "kelas", "rombel", "nama_rombel"]);
const GRADE_HEADERS = new Set(["tingkat", "grade_level", "grade", "level", "tingkat_kelas"]);
const YEAR_HEADERS = new Set(["tahun_ajaran", "academic_year", "academic_year_id", "tahun"]);
const TEACHER_HEADERS = new Set([
  "wali_kelas",
  "nip_wali_kelas",
  "homeroom_teacher",
  "homeroom_teacher_id",
  "nip",
  "guru",
]);
const CAPACITY_HEADERS = new Set(["kapasitas", "capacity", "kapasitas_maksimal", "kuota"]);

export function parseRombelCsv(
  text: string,
  options: {
    years: RombelCsvYear[];
    teachers: RombelCsvTeacher[];
    existingClassNames: string[];
  },
): RombelCsvParseResult {
  const delimiter = detectDelimiter(text);
  const matrix = parseCsvMatrix(text, delimiter);
  const nonEmptyEntries = matrix
    .map((cells, index) => ({ cells, rowNumber: index + 1 }))
    .filter(({ cells }) => cells.some((cell) => cell.length > 0));

  if (nonEmptyEntries.length === 0) {
    return { rows: [], fileError: "Berkas CSV kosong. Isi minimal 1 baris data rombongan belajar." };
  }

  const headerRow = nonEmptyEntries[0].cells.map(normalizeHeader);
  const nameIdx = headerRow.findIndex((col) => NAME_HEADERS.has(col));
  const gradeIdx = headerRow.findIndex((col) => GRADE_HEADERS.has(col));
  const yearIdx = headerRow.findIndex((col) => YEAR_HEADERS.has(col));
  const teacherIdx = headerRow.findIndex((col) => TEACHER_HEADERS.has(col));
  const capacityIdx = headerRow.findIndex((col) => CAPACITY_HEADERS.has(col));

  if (nameIdx === -1 || gradeIdx === -1) {
    return {
      rows: [],
      fileError:
        "Header CSV wajib memuat kolom nama_kelas dan tingkat. Unduh template CSV untuk melihat format yang benar.",
    };
  }

  const dataEntries = nonEmptyEntries.slice(1);
  if (dataEntries.length === 0) {
    return { rows: [], fileError: "Berkas CSV hanya berisi header tanpa baris data." };
  }

  const existingNamesSet = new Set(options.existingClassNames.map((name) => name.trim().toLowerCase()));
  const seenNamesInFile = new Set<string>();

  const rows: ParsedRombelCsvRow[] = dataEntries.map(({ cells, rowNumber }) => {
    const errors: string[] = [];
    const name = (cells[nameIdx] ?? "").trim();
    const rawGrade = (cells[gradeIdx] ?? "").trim();
    const rawYear = yearIdx >= 0 ? (cells[yearIdx] ?? "").trim() : "";
    const rawTeacher = teacherIdx >= 0 ? (cells[teacherIdx] ?? "").trim() : "";
    const rawCapacity = capacityIdx >= 0 ? (cells[capacityIdx] ?? "").trim() : "";

    if (!name) {
      errors.push("Nama kelas wajib diisi.");
    } else {
      const lowerName = name.toLowerCase();
      if (existingNamesSet.has(lowerName)) {
        errors.push(`Nama kelas "${name}" sudah terdaftar.`);
      } else if (seenNamesInFile.has(lowerName)) {
        errors.push(`Nama kelas "${name}" duplikat di dalam CSV.`);
      } else {
        seenNamesInFile.add(lowerName);
      }
    }

    const gradeLevel = parseGradeLevel(rawGrade);
    if (gradeLevel === null) {
      errors.push("Tingkat harus 7, 8, atau 9 (atau VII/VIII/IX).");
    }

    const matchedYear = resolveAcademicYear(rawYear, options.years);
    if (!matchedYear) {
      errors.push(
        rawYear
          ? `Tahun ajaran "${rawYear}" tidak ditemukan.`
          : "Tahun ajaran aktif tidak ditemukan.",
      );
    }

    let homeroomTeacherId: number | null = null;
    let homeroomTeacherLabel = "—";
    if (rawTeacher) {
      const matchedTeacher = resolveTeacher(rawTeacher, options.teachers);
      if (!matchedTeacher) {
        errors.push(`Wali kelas "${rawTeacher}" tidak ditemukan (gunakan NIP atau nama guru).`);
      } else {
        homeroomTeacherId = matchedTeacher.id;
        homeroomTeacherLabel = matchedTeacher.user?.name?.trim() || matchedTeacher.employee_no?.trim() || `Guru #${matchedTeacher.id}`;
      }
    }

    let capacity: number | null = null;
    if (rawCapacity) {
      const parsed = Number(rawCapacity);
      if (!/^\d+$/.test(rawCapacity) || !Number.isInteger(parsed) || parsed < 1 || parsed > 100) {
        errors.push("Kapasitas harus angka bulat 1–100.");
      } else {
        capacity = parsed;
      }
    }

    return {
      rowNumber,
      name,
      gradeLevel,
      academicYearId: matchedYear?.id ?? null,
      academicYearLabel: matchedYear?.name ?? (rawYear || "—"),
      homeroomTeacherId,
      homeroomTeacherLabel,
      capacity,
      errors,
    };
  });

  return { rows, fileError: null };
}

export function buildRombelCsvTemplate(activeYearName?: string): string {
  const year = activeYearName || "2026/2027";
  return [
    "nama_kelas,tingkat,tahun_ajaran,wali_kelas,kapasitas",
    `7D,7,${year},,32`,
    `8D,8,${year},,32`,
    `9D,9,${year},,32`,
  ].join("\r\n");
}
