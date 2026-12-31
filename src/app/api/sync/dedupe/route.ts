import { NextResponse } from "next/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { runCustomerDedupe } from "@/lib/sync/dedupe";

export async function POST() {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(session, "sync.execute") &&
    session.roleCode !== "SUPER_ADMIN" &&
    session.roleCode !== "ADMIN"
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const result = await runCustomerDedupe({
      userId: session.userId,
      email: session.email,
    });
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Deduplikasi gagal." },
      { status: 500 }
    );
  }
}
