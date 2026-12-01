import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { BackendError, backendRequest, SESSION_COOKIE, sessionToken } from "@/lib/backend";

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

export async function PUT(request: NextRequest) {
  if (!sameOrigin(request)) {
    return NextResponse.json({ message: "Asal permintaan tidak diizinkan." }, { status: 403 });
  }
  if (!request.headers.get("content-type")?.toLowerCase().includes("application/json")) {
    return NextResponse.json({ message: "Gunakan format JSON." }, { status: 415 });
  }

  try {
    const token = await sessionToken();
    if (!token) throw new BackendError("Sesi Anda telah berakhir. Silakan masuk kembali.", 401);

    const body = JSON.stringify(await request.json());
    const data = await backendRequest<unknown>("parent/profile", {
      method: "PUT",
      body,
    }, token);
    return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json({ message: "JSON tidak valid." }, { status: 400 });
    }
    if (error instanceof BackendError) {
      if (error.status === 401) (await cookies()).delete(SESSION_COOKIE);
      return NextResponse.json(
        { message: error.message, ...(error.errors ? { errors: error.errors } : {}) },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json({ message: "Profil orang tua gagal diperbarui." }, { status: 500 });
  }
}
