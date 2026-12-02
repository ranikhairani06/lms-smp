import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { BackendError, backendRequest, SESSION_COOKIE, sessionToken } from "@/lib/backend";

export async function GET() {
  const token = await sessionToken();
  if (!token) {
    return NextResponse.json(
      { message: "Sesi Anda telah berakhir. Silakan masuk kembali." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const response = await backendRequest("academic-periods", {}, token);
    return NextResponse.json(response, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof BackendError) {
      if (error.status === 401) (await cookies()).delete(SESSION_COOKIE);
      return NextResponse.json(
        { message: error.message || "Periode akademik belum dapat dimuat." },
        { status: error.status, headers: { "Cache-Control": "no-store" } },
      );
    }
    return NextResponse.json(
      { message: "Periode akademik belum dapat dimuat. Silakan coba lagi." },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
