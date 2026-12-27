import { NextResponse } from "next/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { runCustomerSync } from "@/lib/sync/engine";

export async function POST() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "sync.run")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await runCustomerSync({
      mode: "RETRY",
      triggerType: "MANUAL",
      triggeredByUserId: session.userId,
      triggeredByEmail: session.email,
    });

    return NextResponse.json(result, {
      status: result.status === "FAILED" ? 502 : 200,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal mencoba ulang data gagal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
