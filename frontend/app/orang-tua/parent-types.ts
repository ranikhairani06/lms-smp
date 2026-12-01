export type ParentChildOption = {
  id: number;
  name: string;
  nisn: string;
  className: string | null;
  relation: string | null;
  isPrimary: boolean;
  isSelected: boolean;
};

export function parseStudentIdParam(value: string | string[] | undefined): number | null {
  const first = Array.isArray(value) ? value[0] : value;
  if (!first || !/^\d+$/.test(first.trim())) return null;
  const parsed = Number(first.trim());
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null;
}

export function withStudentQuery(href: string, studentId?: number | null): string {
  if (!studentId) return href;
  return `${href}${href.includes("?") ? "&" : "?"}student_id=${studentId}`;
}
