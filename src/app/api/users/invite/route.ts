import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";

const InviteSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  full_name: z.string().min(2, "Nama minimal 2 karakter").max(120),
  role_id: z.string().uuid("Role wajib dipilih"),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session, "users.manage")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const body = await request.json();
    const parsed = InviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 400 }
      );
    }

    const { email, full_name, role_id } = parsed.data;
    const admin = createAdminClient();

    // Validate role exists
    const { data: roleRow, error: roleError } = await admin
      .from("roles")
      .select("id, code, name")
      .eq("id", role_id)
      .maybeSingle();

    if (roleError || !roleRow) {
      return NextResponse.json(
        { error: "Role tidak ditemukan." },
        { status: 400 }
      );
    }

    const origin =
      request.headers.get("origin") ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : "https://vdm-tokyo1.vercel.app");
    const redirectTo = `${origin}/auth/callback?next=/set-password`;

    const { data: inviteData, error: inviteError } =
      await admin.auth.admin.inviteUserByEmail(email.trim().toLowerCase(), {
        data: { full_name: full_name.trim() },
        redirectTo,
      });

    if (inviteError || !inviteData?.user) {
      return NextResponse.json(
        {
          error:
            inviteError?.message ||
            "Gagal mengirim email undangan. Pastikan email belum terdaftar.",
        },
        { status: 400 }
      );
    }

    const userId = inviteData.user.id;

    // Ensure profile & role are created immediately
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .upsert(
        {
          id: userId,
          email: email.trim().toLowerCase(),
          full_name: full_name.trim(),
          role_id: roleRow.id,
          is_active: true,
        },
        { onConflict: "id" }
      )
      .select("id, email, full_name, is_active, role_id, roles ( id, code, name )")
      .single();

    if (profileError) {
      return NextResponse.json(
        { error: profileError.message },
        { status: 500 }
      );
    }

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "USER_INVITED",
      entityType: "profile",
      entityId: userId,
      newValue: { email, full_name, role: roleRow.code },
    });

    return NextResponse.json({
      ok: true,
      profile,
      message: `Undangan setup password berhasil dikirim ke ${email}.`,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Terjadi kesalahan saat mengundang pengguna.",
      },
      { status: 500 }
    );
  }
}
