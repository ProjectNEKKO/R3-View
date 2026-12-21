import { NextResponse } from "next/server";
import { dbConfig, getPrisma } from "@/lib/db";

export async function GET() {
  const timestamp = new Date().toISOString();

  if (!dbConfig.configured) {
    return NextResponse.json({
      ok: true,
      app: "cert-command-center",
      db: "unconfigured",
      timestamp,
    });
  }

  try {
    await getPrisma().$queryRaw`SELECT 1`;
    return NextResponse.json({
      ok: true,
      app: "cert-command-center",
      db: "ok",
      timestamp,
    });
  } catch (error) {
    console.error("Health check database error:", error);
    return NextResponse.json(
      {
        ok: false,
        app: "cert-command-center",
        db: "error",
        timestamp,
      },
      { status: 503 }
    );
  }
}
