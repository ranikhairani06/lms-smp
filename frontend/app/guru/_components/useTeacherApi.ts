"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, apiRequest } from "@/lib/api";
import { useAutoDismiss } from "@/lib/useAutoDismiss";
import { courseForSubject, unwrapData, type TeacherAcademicYear, type TeacherCourse, type TeacherCourseProgress, type TeacherCoursesResponse, type TeacherSemester } from "./teacher-api";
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
      const payload = response && typeof response === "object" && "data" in response
        ? (response as { data: T }).data
        : response as T;
      setData(payload);
      setEmpty(Array.isArray(payload) && payload.length === 0);
    } catch (cause) {
      if (current !== requestId.current) return;
      redirectExpired(router, cause);
      if (cause instanceof ApiError && cause.status === 404) router.refresh();
      setError(cause instanceof Error ? cause.message : "Data belum dapat dimuat. Silakan coba lagi.");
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
export function useTeacherMutation<T = unknown>(method: MutationMethod, path: string, onSuccess?: (result: T | undefined) => void | Promise<void>, onNotFound?: () => void | Promise<void>) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [status, setStatus] = useState<number | null>(null);

  useAutoDismiss(error || Object.keys(fieldErrors).length > 0, () => {
    setError(null);
    setFieldErrors({});
  });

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
      if (cause instanceof ApiError) {
        setStatus(cause.status);
        setFieldErrors(cause.fieldErrors);
        if (cause.status === 404) await onNotFound?.();
      }
      setError(cause instanceof Error ? cause.message : "Perubahan belum dapat disimpan. Silakan coba lagi.");
      return undefined;
    } finally {
      setLoading(false);
    }
  }, [method, onNotFound, onSuccess, path, router]);

  return { run, loading, error, fieldErrors, status };
}

export function useTeacherCourses(enabled = true) {
  const router = useRouter();
  const [data, setData] = useState<TeacherCourse[] | null>(null);
  const [academicYear, setAcademicYear] = useState<TeacherAcademicYear | null>(null);
  const [semester, setSemester] = useState<TeacherSemester | null>(null);
  const [loading, setLoading] = useState(enabled);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(0);

  const reload = useCallback(async () => {
    if (!enabled) return;
    const current = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const response = await apiRequest<TeacherCoursesResponse | TeacherCourse[]>("teacher/courses");
      if (current !== requestId.current) return;
      if (Array.isArray(response)) {
        setData(response);
        setAcademicYear(null);
        setSemester(null);
      } else {
        setData(Array.isArray(response?.data) ? response.data : []);
        setAcademicYear(response?.academic_year ?? null);
        setSemester(response?.semester ?? null);
      }
    } catch (cause) {
      if (current !== requestId.current) return;
      redirectExpired(router, cause);
      setError(cause instanceof Error ? cause.message : "Data mata pelajaran belum dapat dimuat.");
    } finally {
      if (current === requestId.current) setLoading(false);
    }
  }, [enabled, router]);

  useEffect(() => {
    let active = true;
    if (enabled) void Promise.resolve().then(() => active ? reload() : undefined);
    return () => { active = false; requestId.current += 1; };
  }, [enabled, reload]);

  return { data, academicYear, semester, loading, error, empty: Array.isArray(data) && data.length === 0, reload };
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
        ids.map(async id => unwrapData<TeacherCourseProgress>(await apiRequest<unknown>(`teacher/courses/${id}/progress`))),
      );
      if (current !== requestId.current) return;
      setData(results);
    } catch (cause) {
      if (current !== requestId.current) return;
      redirectExpired(router, cause);
      setError(cause instanceof Error ? cause.message : "Progres kelas belum dapat dimuat.");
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
