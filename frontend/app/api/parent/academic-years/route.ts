import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { BackendError, backendRequest, SESSION_COOKIE, sessionToken } from "@/lib/backend";

const noStore = { "Cache-Control": "no-store" };

export async function GET() {
  const token = await sessionToken();
  if (!token) {
    return NextResponse.json(
      { message: "Sesi Anda telah berakhir. Silakan masuk kembali." },
      { status: 401, headers: noStore },
    );
  }

  try {
    const data = await backendRequest<unknown>("parent/academic-years", {}, token);
    return NextResponse.json(data, { headers: noStore });
  } catch (error) {
    if (error instanceof BackendError) {
      if (error.status === 401) (await cookies()).delete(SESSION_COOKIE);
      return NextResponse.json(
        { message: error.message || "Periode akademik belum dapat dimuat." },
        { status: error.status, headers: noStore },
      );
    }
    return NextResponse.json(
      { message: "Periode akademik belum dapat dimuat. Silakan coba lagi." },
      { status: 500, headers: noStore },
    );
  }
}
