import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { BackendError, backendFetch, SESSION_COOKIE, sessionToken } from "@/lib/backend";

type Context = { params: Promise<{ path: string[] }> };
type Endpoint = { pattern: RegExp; methods: string[] };

const endpoints: Endpoint[] = [
  { pattern: /^unread-count$/, methods: ["GET"] },
  { pattern: /^read-all$/, methods: ["POST"] },
  { pattern: /^\d+\/read$/, methods: ["PATCH", "POST"] },
  { pattern: /^\d+$/, methods: ["DELETE"] },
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
  const headers = new Headers();
  if (request.method !== "GET" && request.method !== "DELETE") {
    const raw = await request.text();
    if (raw) {
      try {
        JSON.parse(raw);
      } catch {
        return jsonError("JSON tidak valid.", 400);
      }
      body = raw;
      headers.set("Content-Type", "application/json");
    }
  }

  try {
    const response = await backendFetch(`notifications/${endpoint}${request.nextUrl.search}`, {
      method: request.method,
      headers,
      ...(body === undefined ? {} : { body }),
    }, token);
    if (response.status === 204) return new NextResponse(null, { status: 204, headers: noStore });
    if (response.status >= 500) return jsonError("Terjadi gangguan pada server. Silakan coba lagi.", 502);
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
export const PATCH = handle;
export const DELETE = handle;
