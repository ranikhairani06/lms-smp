"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { courseForSubject, unwrapData, type TeacherAcademicYear, type TeacherAcademicYearsResponse, type TeacherCourse, type TeacherCourseProgress, type TeacherCoursesResponse, type TeacherSemester } from "./teacher-api";
import type { Subject } from "./data";

type ResourceState<T> = {
  data: T | null;
  loading: boolean;
  error: string | null;
  empty: boolean;
  reload: () => Promise<void>;
};

function redirectExpired(router: ReturnType<typeof useRouter>, error: unknown) {
  if (error instanceof ApiError && error.status === 401) router.replace("/login?role=teacher&reason=session-expired");
}

const NUMERIC_API_FIELDS = new Set([
  "score",
  "passing_score",
  "points",
  "points_awarded",
  "max_score",
  "kktp",
  "average_score",
  "highest_score",
  "lowest_score",
  "pass_rate_percent",
  "completion_percent",
  "mastery_percent",
  "progress_percent",
  "assessment_progress_percent",
  "material_progress_percent",
  "late_penalty_per_day",
]);

function normalizeApiNumerics<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map(item => normalizeApiNumerics(item)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (NUMERIC_API_FIELDS.has(key) && typeof entry === "string" && entry.trim() !== "") {
        const parsed = Number(entry);
        out[key] = Number.isFinite(parsed) ? parsed : entry;
      } else {
        out[key] = normalizeApiNumerics(entry);
      }
    }
    return out as T;
  }
  return value;
}

export function useTeacherResource<T>(path: string, enabled = true): ResourceState<T> {
  const router = useRouter();
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const [empty, setEmpty] = useState(false);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const current = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<unknown>(`teacher/${path}`);
      if (current !== requestId.current) return;
      const rawPayload = response && typeof response === "object" && "data" in response
        ? (response as { data: T }).data
        : response as T;
      const payload = normalizeApiNumerics(rawPayload);
      setData(payload);
      setEmpty(Array.isArray(payload) && payload.length === 0);
    } catch (cause) {
      if (current !== requestId.current) return;
      redirectExpired(router, cause);
      if (cause instanceof ApiError && cause.status === 404) router.refresh();
      setError(cause instanceof ApiError ? cause.message : "Data belum dapat dimuat. Silakan coba lagi.");
      setEmpty(false);
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [enabled, path, router]);

  useEffect(() => {
    let active = true;
    if (enabled) void Promise.resolve().then(() => active ? reload() : undefined);
    return () => { active = false; requestId.current += 1; };
  }, [enabled, reload]);

  return { data, loading, error, empty, reload };
}

type MutationMethod = "POST" | "PUT" | "PATCH" | "DELETE";
export function useTeacherMutation<T = unknown>(
  method: MutationMethod,
  path: string,
  onSuccess?: (result: T | undefined) => void | Promise<void>,
  onNotFound?: () => void | Promise<void>,
  onError?: (message: string, fieldErrors: Record<string, string[]>) => void,
) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [status, setStatus] = useState<number | null>(null);

  useAutoDismiss(Boolean(error) || Object.keys(fieldErrors).length > 0, () => {
    setError(null);
    setFieldErrors({});
  });

  const reset = useCallback(() => {
    setError(null);
    setFieldErrors({});
    setStatus(null);
  }, []);

  const run = useCallback(async (body?: BodyInit | unknown, pathOverride?: string) => {
    setLoading(true);
    setError(null);
    setFieldErrors({});
    setStatus(null);
    try {
      const result = await apiRequest<T>(`teacher/${pathOverride || path}`, {
        method,
        ...(body === undefined ? {} : { body: body instanceof FormData ? body : JSON.stringify(body) }),
      });
      await onSuccess?.(result);
      return result;
    } catch (cause) {
      redirectExpired(router, cause);
      let nextFieldErrors: Record<string, string[]> = {};
      if (cause instanceof ApiError) {
        setStatus(cause.status);
        nextFieldErrors = cause.fieldErrors;
        setFieldErrors(nextFieldErrors);
        if (cause.status === 404) await onNotFound?.();
      }
      const fallbackMessage = method === "DELETE"
        ? "Data belum dapat dihapus. Silakan coba lagi."
        : "Perubahan belum dapat disimpan. Silakan coba lagi.";
      const nextMessage = cause instanceof ApiError ? cause.message : fallbackMessage;
      setError(nextMessage);
      onError?.(nextMessage, nextFieldErrors);
      return undefined;
    } finally {
      setLoading(false);
    }
  }, [method, onError, onNotFound, onSuccess, path, router]);

  return { run, reset, loading, error, fieldErrors, status };
}

export function useTeacherCourses(enabled = true, academicYearId?: number | null) {
  const router = useRouter();
  const [data, setData] = useState<TeacherCourse[] | null>(null);
  const [academicYear, setAcademicYear] = useState<TeacherAcademicYear | null>(null);
  const [semester, setSemester] = useState<TeacherSemester | null>(null);
  const [selectedAcademicYearId, setSelectedAcademicYearId] = useState<number | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const current = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const query = typeof academicYearId === "number" && academicYearId > 0 ? `?academic_year_id=${academicYearId}` : "";
      const response = await apiRequest<TeacherCoursesResponse & { selected_academic_year_id?: number | null } | TeacherCourse[]>(`teacher/courses${query}`);
      if (current !== requestId.current) return;
      if (Array.isArray(response)) {
        setData(normalizeApiNumerics(response));
        setAcademicYear(null);
        setSemester(null);
        setSelectedAcademicYearId(null);
      } else {
        setData(Array.isArray(response?.data) ? normalizeApiNumerics(response.data) : []);
        setAcademicYear(response?.academic_year ?? null);
        setSemester(response?.semester ?? null);
        setSelectedAcademicYearId(response?.selected_academic_year_id ?? response?.academic_year?.id ?? null);
      }
    } catch (cause) {
      if (current !== requestId.current) return;
      redirectExpired(router, cause);
      setError(cause instanceof ApiError ? cause.message : "Data mata pelajaran belum dapat dimuat. Silakan coba lagi.");
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [academicYearId, enabled, router]);

  useEffect(() => {
    let active = true;
    if (enabled) void Promise.resolve().then(() => active ? reload() : undefined);
    return () => { active = false; requestId.current += 1; };
  }, [enabled, reload]);

  return { data, academicYear, semester, selectedAcademicYearId, loading, error, empty: Array.isArray(data) && data.length === 0, reload };
}

export function useTeacherAcademicYears(enabled = true) {
  return useTeacherResource<TeacherAcademicYearsResponse>("academic-years", enabled);
}

export function useTeacherCourse(subject: Subject) {
  const isNumericId = /^\d+$/.test(subject.id);
  const list = useTeacherResource<TeacherCourse[]>("courses", !isNumericId);
  const course = isNumericId ? undefined : (list.data ? courseForSubject(list.data, subject) : undefined);
  const courseId = isNumericId ? Number(subject.id) : course?.id;
  const detail = useTeacherResource<TeacherCourse>(`courses/${courseId ?? 0}`, Boolean(courseId));
  return {
    list,
    course: detail.data || course || null,
    loading: (!isNumericId && list.loading) || (Boolean(courseId) && detail.loading),
    error: (!isNumericId ? list.error : null) || detail.error,
    reload: detail.reload,
  };
}

export function useTeacherCoursesProgress(courseIds: number[]) {
  const router = useRouter();
  const key = [...courseIds].sort((a, b) => a - b).join(",");
  const [data, setData] = useState<TeacherCourseProgress[]>([]);
  const [loading, setLoading] = useState(Boolean(key));
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    const ids = key ? key.split(",").map(Number).filter(Boolean) : [];
    if (!ids.length) {
      setData([]);
      setLoading(false);
      setError(null);
      return;
    }
    const current = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const results = await Promise.all(
        ids.map(async id => normalizeApiNumerics(unwrapData<TeacherCourseProgress>(await apiRequest<unknown>(`teacher/courses/${id}/progress`)))),
      );
      if (current !== requestId.current) return;
      setData(results);
    } catch (cause) {
      if (current !== requestId.current) return;
      redirectExpired(router, cause);
      setError(cause instanceof ApiError ? cause.message : "Progres kelas belum dapat dimuat. Silakan coba lagi.");
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [key, router]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => active ? reload() : undefined);
    return () => { active = false; requestId.current += 1; };
  }, [reload]);

  return { data, loading, error, reload };
}
