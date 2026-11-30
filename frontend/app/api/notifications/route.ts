import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { BackendError, backendFetch, SESSION_COOKIE, sessionToken } from "@/lib/backend";

const noStore = { "Cache-Control": "no-store" };
function jsonError(message: string, status: number) {
  return NextResponse.json({ message }, { status, headers: noStore });
}

export async function GET(request: NextRequest) {
  const token = await sessionToken();
  if (!token) return jsonError("Sesi Anda telah berakhir. Silakan masuk kembali.", 401);

  try {
    const response = await backendFetch(`notifications${request.nextUrl.search}`, { method: "GET" }, token);
    if (response.status === 204) return new NextResponse(null, { status: 204, headers: noStore });
    if (response.status >= 500) return jsonError("Terjadi gangguan pada server. Silakan coba lagi.", 502);
    const body = await response.text();
    if (response.status === 401) (await cookies()).delete(SESSION_COOKIE);
    return new NextResponse(body, {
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
