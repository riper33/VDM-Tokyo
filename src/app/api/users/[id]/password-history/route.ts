import { NextResponse, type NextRequest } from "next/server";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Hanya Super Admin yang dapat melihat riwayat password." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("audit_logs")
      .select("id, action, actor_email, new_value, created_at")
      .eq("entity_id", id)
      .in("action", ["USER_PASSWORD_RESET", "USER_CREATED", "USER_INVITED"])
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { ok: true, history: data ?? [] },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal memuat riwayat password.",
      },
      { status: 500 }
    );
  }
}
