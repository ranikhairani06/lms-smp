export const MAX_UPLOAD_FILE_SIZE_BYTES = 4 * 1024 * 1024;
export const MAX_UPLOAD_FILE_SIZE_LABEL = "4 MB";
export const MAX_TEACHER_IMPORT_FILE_SIZE_BYTES = 10 * 1024 * 1024;
export const MAX_TEACHER_IMPORT_FILE_SIZE_LABEL = "10 MB";

export const UPLOAD_ALLOWED_EXTENSIONS = {
  teacherMaterial: ["pdf", "pptx", "jpg", "jpeg", "png", "docx", "mp4"],
  studentAssessment: ["pdf", "png", "jpg", "jpeg"],
  adminStudentImport: ["csv"],
  adminTeacherImport: ["csv"],
  adminClassImport: ["csv"],
} as const;

export type UploadKind = keyof typeof UPLOAD_ALLOWED_EXTENSIONS;

export function maxUploadBytes(kind: UploadKind) {
  return kind === "adminTeacherImport" ? MAX_TEACHER_IMPORT_FILE_SIZE_BYTES : MAX_UPLOAD_FILE_SIZE_BYTES;
}

export function maxUploadLabel(kind: UploadKind) {
  return kind === "adminTeacherImport" ? MAX_TEACHER_IMPORT_FILE_SIZE_LABEL : MAX_UPLOAD_FILE_SIZE_LABEL;
}

export function uploadFileExtension(fileName: string) {
  return fileName.split(".").at(-1)?.toLowerCase() || "";
}

export function isAllowedUploadExtension(fileName: string, kind: UploadKind) {
  const extension = uploadFileExtension(fileName);
  return (UPLOAD_ALLOWED_EXTENSIONS[kind] as readonly string[]).includes(extension);
}

export function uploadAccept(kind: UploadKind) {
  return UPLOAD_ALLOWED_EXTENSIONS[kind].map(extension => `.${extension}`).join(",");
}

export function uploadExtensionsLabel(kind: UploadKind) {
  return UPLOAD_ALLOWED_EXTENSIONS[kind].map(extension => `.${extension.toUpperCase()}`).join(", ");
}
