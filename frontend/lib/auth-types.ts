export type Role = "admin" | "student" | "teacher" | "parent";

export type AuthUser = {
  id: number;
  name: string;
  username: string;
  email: string | null;
  role: Role;
  must_change_password: boolean;
  student: {
    nisn: string;
    class_room: { name: string } | null;
  } | null;
  teacher?: {
    id: number;
    employee_no?: string | null;
    phone?: string | null;
  } | null;
  parent_profile?: {
    id: number;
    student_id?: number | null;
    phone?: string | null;
    address?: string | null;
    student?: {
      user?: { name?: string | null } | null;
    } | null;
  } | null;
};

export function portalPath(user: AuthUser): string {
  // Admin selalu langsung masuk dashboard tanpa reset password pertama kali.
  if (user.role !== "admin" && user.must_change_password) return "/password-update";
  if (user.role === "student") return "/siswa";
  if (user.role === "parent") return "/orang-tua";
  if (user.role === "teacher") return "/guru";
  return "/admin";
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}
