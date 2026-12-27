import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { runCustomerSync } from "@/lib/sync/engine";

const BodySchema = z.object({
  mode: z.enum(["FULL", "INCREMENTAL"]).default("INCREMENTAL"),
});

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "sync.run")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const parsed = BodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter mode tidak valid." },
      { status: 400 }
    );
  }

  try {
    const result = await runCustomerSync({
      mode: parsed.data.mode,
      triggerType: "MANUAL",
      triggeredByUserId: session.userId,
      triggeredByEmail: session.email,
    });

    const httpStatus = result.status === "FAILED" ? 502 : 200;
    return NextResponse.json(result, { status: httpStatus });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal menjalankan sinkronisasi.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
