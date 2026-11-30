import { NextResponse } from "next/server";
import { currentUser } from "@/lib/backend";

export async function GET() {
  try {
    const user = await currentUser();
    return NextResponse.json(user ? { user } : { message: "Sesi Anda telah berakhir. Silakan masuk kembali." }, {
      status: user ? 200 : 401,
      headers: { "Cache-Control": "no-store" },
    });
  } catch {
    return NextResponse.json({ message: "Layanan sedang tidak dapat dihubungi. Silakan coba beberapa saat lagi." }, { status: 503 });
  }
}
