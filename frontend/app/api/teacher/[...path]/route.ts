import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { BackendError, backendFetch, SESSION_COOKIE, sessionToken } from "@/lib/backend";
import { isAllowedUploadExtension, MAX_UPLOAD_FILE_SIZE_BYTES } from "@/lib/uploadLimits";

type Context = { params: Promise<{ path: string[] }> };
type Endpoint = { pattern: RegExp; methods: string[]; upload?: boolean; optionalUpload?: boolean; binary?: boolean };

const endpoints: Endpoint[] = [
  { pattern: /^dashboard$/, methods: ["GET"] },
  { pattern: /^academic-years$/, methods: ["GET"] },
  { pattern: /^activities$/, methods: ["GET"] },
  { pattern: /^exams$/, methods: ["GET"] },
  { pattern: /^courses$/, methods: ["GET", "POST"] },
  { pattern: /^courses\/\d+$/, methods: ["GET", "PUT", "PATCH", "DELETE"] },
  { pattern: /^courses\/\d+\/progress$/, methods: ["GET"] },
  { pattern: /^courses\/\d+\/syllabus$/, methods: ["GET", "PUT", "PATCH"] },
  { pattern: /^courses\/\d+\/learning-objectives$/, methods: ["POST"] },
  { pattern: /^learning-objectives\/\d+$/, methods: ["PUT", "PATCH", "DELETE"] },
  { pattern: /^courses\/\d+\/grade-ledger$/, methods: ["GET", "PUT", "PATCH"] },
  { pattern: /^courses\/\d+\/grade-ledger\/export$/, methods: ["GET"] },
  { pattern: /^courses\/\d+\/diagnostics$/, methods: ["GET"] },
  { pattern: /^courses\/\d+\/remind$/, methods: ["POST"] },
  { pattern: /^classes$/, methods: ["GET"] },
  { pattern: /^classes\/\d+\/agendas$/, methods: ["GET", "POST"] },
  { pattern: /^agendas\/\d+$/, methods: ["PUT", "PATCH", "DELETE"] },
  { pattern: /^schedules$/, methods: ["GET", "POST"] },
  { pattern: /^schedules\/\d+$/, methods: ["PUT", "PATCH", "DELETE"] },
  { pattern: /^schedules\/export$/, methods: ["GET"] },
  { pattern: /^courses\/\d+\/sections$/, methods: ["POST"] },
  { pattern: /^sections\/\d+$/, methods: ["PUT", "PATCH", "DELETE"] },
  { pattern: /^sections\/\d+\/materials$/, methods: ["POST"], upload: true },
  { pattern: /^materials\/\d+$/, methods: ["PUT", "PATCH", "DELETE"], optionalUpload: true },
  { pattern: /^sections\/\d+\/assessments$/, methods: ["POST"] },
  { pattern: /^assessments\/\d+$/, methods: ["PUT", "PATCH", "DELETE"] },
  { pattern: /^assessments\/\d+\/questions$/, methods: ["POST"] },
  { pattern: /^assessments\/\d+\/remind$/, methods: ["POST"] },
  { pattern: /^assessments\/\d+\/diagnostics$/, methods: ["GET"] },
  { pattern: /^assessments\/\d+\/publish-grades$/, methods: ["PATCH", "PUT"] },
  { pattern: /^questions\/\d+$/, methods: ["PUT", "PATCH", "DELETE"] },
  { pattern: /^submissions$/, methods: ["GET"] },
  { pattern: /^answers\/\d+\/file$/, methods: ["GET"], binary: true },
  { pattern: /^submissions\/\d+\/grade$/, methods: ["POST"] },
  { pattern: /^grades\/report$/, methods: ["GET"] },
  { pattern: /^grades\/export$/, methods: ["GET"] },
];

const noStore = { "Cache-Control": "no-store" };
function jsonError(message: string, status: number) {
  return NextResponse.json({ message }, { status, headers: noStore });
}

function sameOrigin(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin) return request.headers.get("sec-fetch-site") !== "cross-site";
  try {
    const url = new URL(origin);
    return ["http:", "https:"].includes(url.protocol) && url.host === request.headers.get("host");
  } catch {
    return false;
  }
}

async function handle(request: NextRequest, context: Context) {
  const { path } = await context.params;
  if (!path.length || path.some(part => part === ".." || !/^[a-z0-9-]+$/.test(part))) {
    return jsonError("Layanan yang diminta tidak ditemukan.", 404);
  }
  const endpoint = path.join("/");
  const route = endpoints.find(({ pattern }) => pattern.test(endpoint));
  if (!route) return jsonError("Layanan yang diminta tidak ditemukan.", 404);
  if (!route.methods.includes(request.method)) {
    return NextResponse.json({ message: "Metode permintaan tidak diizinkan." }, {
      status: 405,
      headers: { ...noStore, Allow: route.methods.join(", ") },
    });
  }
  if (request.method !== "GET" && !sameOrigin(request)) return jsonError("Asal permintaan tidak diizinkan.", 403);

  const token = await sessionToken();
  if (!token) return jsonError("Sesi Anda telah berakhir. Silakan masuk kembali.", 401);

  let body: BodyInit | undefined;
  let upstreamMethod = request.method;
  const headers = new Headers();
  const contentType = request.headers.get("content-type")?.toLowerCase() || "";
  const isMultipartRequest = route.upload || (route.optionalUpload && request.method !== "GET" && request.method !== "DELETE" && contentType.startsWith("multipart/form-data"));
  if (isMultipartRequest) {
    const contentLength = Number(request.headers.get("content-length") || 0);
    if (contentLength > MAX_UPLOAD_FILE_SIZE_BYTES + 64 * 1024) return jsonError("Ukuran berkas terlalu besar untuk diunggah.", 413);
    if (!contentType.startsWith("multipart/form-data")) return jsonError("Pilih berkas materi yang valid.", 422);
    try {
      const form = await request.formData();
      const file = form.get("file");
      if (file instanceof File) {
        if (file.size === 0) return jsonError("Berkas materi tidak boleh kosong.", 422);
        if (!isAllowedUploadExtension(file.name, "teacherMaterial")) return jsonError("Format berkas tidak didukung.", 422);
        if (file.size > MAX_UPLOAD_FILE_SIZE_BYTES) return jsonError("Ukuran berkas terlalu besar untuk diunggah.", 413);
      }
      if (request.method === "PUT" || request.method === "PATCH") {
        form.set("_method", request.method);
        upstreamMethod = "POST";
      }
      body = form;
    } catch {
      return jsonError("Berkas materi tidak dapat dibaca.", 400);
    }
  } else if (request.method !== "GET" && request.method !== "DELETE") {
    if (!contentType.includes("application/json")) {
      return jsonError("Gunakan format JSON.", 415);
    }
    try {
      const raw = await request.text();
      if (raw) JSON.parse(raw);
      body = raw;
    } catch {
      return jsonError("JSON tidak valid.", 400);
    }
    headers.set("Content-Type", "application/json");
  }

  try {
    const response = await backendFetch(`teacher/${endpoint}${request.nextUrl.search}`, {
      method: upstreamMethod,
      headers,
      ...(body === undefined ? {} : { body }),
    }, token);
    if (response.status === 204) return new NextResponse(null, { status: 204, headers: noStore });
    if (response.status >= 500) return jsonError("Terjadi gangguan pada server. Silakan coba lagi.", 502);
    if (route.binary && response.ok) {
      const binaryHeaders = new Headers(noStore);
      for (const headerName of ["content-type", "content-disposition", "content-length"]) {
        const value = response.headers.get(headerName);
        if (value) binaryHeaders.set(headerName, value);
      }
      return new NextResponse(response.body, { status: response.status, headers: binaryHeaders });
    }
    if ((endpoint === "grades/export" || endpoint === "schedules/export" || /^courses\/\d+\/grade-ledger\/export$/.test(endpoint)) && response.ok) {
      const exportHeaders = new Headers(noStore);
      const exportType = response.headers.get("content-type");
      const exportDisposition = response.headers.get("content-disposition");
      if (exportType) exportHeaders.set("Content-Type", exportType);
      if (exportDisposition) exportHeaders.set("Content-Disposition", exportDisposition);
      return new NextResponse(response.body, { status: response.status, headers: exportHeaders });
    }
    const responseBody = await response.text();
    if (response.status === 401) (await cookies()).delete(SESSION_COOKIE);
    return new NextResponse(responseBody, {
      status: response.status,
      headers: { ...noStore, "Content-Type": response.headers.get("content-type") || "application/json; charset=utf-8" },
    });
  } catch (error) {
    if (error instanceof BackendError && error.status === 503 && error.message === "Layanan belum dikonfigurasi. Hubungi administrator.") {
      return jsonError("Layanan belum dikonfigurasi. Hubungi administrator.", 503);
    }
    return jsonError("Layanan sedang tidak dapat dihubungi. Silakan coba beberapa saat lagi.", 503);
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
