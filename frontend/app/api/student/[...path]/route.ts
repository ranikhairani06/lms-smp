import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { BackendError, backendFetch, backendRequest, SESSION_COOKIE, sessionToken } from "@/lib/backend";
import { isAllowedUploadExtension, MAX_UPLOAD_FILE_SIZE_BYTES } from "@/lib/uploadLimits";

type Context = { params: Promise<{ path: string[] }> };

const endpointMethods: Array<{ pattern: RegExp; methods: string[]; optionalUpload?: boolean; isBinary?: boolean }> = [
  { pattern: /^dashboard$/, methods: ["GET"] },
  { pattern: /^courses$/, methods: ["GET"] },
  { pattern: /^courses\/\d+$/, methods: ["GET"] },
  { pattern: /^courses\/\d+\/enroll$/, methods: ["POST"] },
  { pattern: /^materials\/\d+\/complete$/, methods: ["POST"] },
  { pattern: /^materials\/\d+\/file$/, methods: ["GET"], isBinary: true },
  { pattern: /^assessments\/\d+$/, methods: ["GET"] },
  { pattern: /^assessments\/\d+\/draft$/, methods: ["PUT"] },
  { pattern: /^assessments\/\d+\/submit$/, methods: ["POST"], optionalUpload: true },
  { pattern: /^submissions$/, methods: ["GET"] },
  { pattern: /^submissions\/\d+$/, methods: ["GET"] },
  { pattern: /^grades\/report$/, methods: ["GET"] },
  { pattern: /^activities$/, methods: ["GET"] },
  { pattern: /^academic-years$/, methods: ["GET"] },
  { pattern: /^exam-sessions\/\d+\/logs$/, methods: ["POST"] },
  { pattern: /^profile$/, methods: ["GET"] },
  { pattern: /^profile\/class$/, methods: ["PUT"] },
  { pattern: /^profile\/profiling$/, methods: ["PUT"] },
];

async function handle(request: NextRequest, context: Context) {
  const { path } = await context.params;
  const endpoint = path.join("/");
  const route = endpointMethods.find(({ pattern }) => pattern.test(endpoint));
  if (!route) return NextResponse.json({ message: "Layanan yang diminta tidak ditemukan." }, { status: 404 });
  if (!route.methods.includes(request.method)) {
    return new NextResponse(null, { status: 405, headers: { Allow: route.methods.join(", ") } });
  }

  const contentType = request.headers.get("content-type")?.toLowerCase() || "";
  const isMultipart = Boolean(route.optionalUpload && request.method !== "GET" && contentType.startsWith("multipart/form-data"));

  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    let originAllowed = true;
    if (origin) {
      try {
        const url = new URL(origin);
        originAllowed = ["http:", "https:"].includes(url.protocol) && url.host === request.headers.get("host");
      } catch {
        originAllowed = false;
      }
    }
    if (!originAllowed || request.headers.get("sec-fetch-site") === "cross-site") {
      return NextResponse.json({ message: "Asal permintaan tidak diizinkan." }, { status: 403 });
    }
    if (!isMultipart && !contentType.includes("application/json")) {
      return NextResponse.json({ message: "Gunakan format JSON." }, { status: 415 });
    }
  }

  try {
    const token = await sessionToken();
    if (!token) throw new BackendError("Sesi Anda telah berakhir. Silakan masuk kembali.", 401);
    let body: BodyInit | undefined;
    if (request.method !== "GET") {
      if (isMultipart) {
        const contentLength = Number(request.headers.get("content-length") || 0);
        if (contentLength > MAX_UPLOAD_FILE_SIZE_BYTES + 256 * 1024) {
          return NextResponse.json({ message: "Ukuran berkas terlalu besar untuk diunggah." }, { status: 413 });
        }
        const formData = await request.formData();
        for (const value of formData.values()) {
          if (value instanceof File) {
            if (value.size === 0) {
              return NextResponse.json({ message: "Berkas tidak boleh kosong." }, { status: 422 });
            }
            if (!isAllowedUploadExtension(value.name, "studentAssessment")) {
              return NextResponse.json({ message: "Format berkas tidak didukung." }, { status: 422 });
            }
            if (value.size > MAX_UPLOAD_FILE_SIZE_BYTES) {
              return NextResponse.json({ message: "Ukuran berkas terlalu besar untuk diunggah." }, { status: 413 });
            }
          }
        }
        body = formData;
      } else {
        body = JSON.stringify(await request.json());
      }
    }
    const query = request.nextUrl.search;
    if (route.isBinary) {
      const forwardHeaders = new Headers({ Accept: "*/*" });
      const range = request.headers.get("range");
      if (range) forwardHeaders.set("Range", range);
      const upstream = await backendFetch(`student/${endpoint}${query}`, {
        method: "GET",
        headers: forwardHeaders,
      }, token);
      if (!upstream.ok && upstream.status !== 206) {
        if (upstream.status === 401) (await cookies()).delete(SESSION_COOKIE);
        const errData = await upstream.json().catch(() => null);
        return NextResponse.json(
          { message: errData?.message || "Berkas materi tidak dapat dimuat." },
          { status: upstream.status, headers: { "Cache-Control": "no-store" } },
        );
      }
      const responseHeaders = new Headers({ "Cache-Control": "private, no-store" });
      for (const headerName of [
        "content-type",
        "content-disposition",
        "content-length",
        "content-range",
        "accept-ranges",
        "etag",
        "last-modified",
      ]) {
        const val = upstream.headers.get(headerName);
        if (val) responseHeaders.set(headerName, val);
      }
      return new NextResponse(upstream.body, {
        status: upstream.status,
        headers: responseHeaders,
      });
    }
    const data = await backendRequest<unknown>(`student/${endpoint}${query}`, {
      method: request.method,
      ...(body === undefined ? {} : { body }),
    }, token);
    if (data === undefined) return new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SyntaxError) return NextResponse.json({ message: "JSON tidak valid." }, { status: 400 });
    if (error instanceof BackendError) {
      if (error.status === 401) (await cookies()).delete(SESSION_COOKIE);
      return NextResponse.json({ message: error.message, ...(error.errors ? { errors: error.errors } : {}) }, { status: error.status, headers: { "Cache-Control": "no-store" } });
    }
    return NextResponse.json({ message: "Permintaan siswa gagal diproses." }, { status: 500 });
  }
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
