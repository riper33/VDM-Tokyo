import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";

const InviteSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  full_name: z.string().min(2, "Nama minimal 2 karakter").max(120),
  role_id: z.string().uuid("Role wajib dipilih"),
  mode: z.enum(["invite", "direct"]).default("invite"),
  temp_password: z.string().min(8, "Password minimal 8 karakter").optional(),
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

    const { email, full_name, role_id, mode, temp_password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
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

    let userId: string;
    let responseMessage: string;

    if (mode === "direct") {
      if (!temp_password || temp_password.length < 8) {
        return NextResponse.json(
          { error: "Password sementara minimal 8 karakter." },
          { status: 400 }
        );
      }

      const { data: createdData, error: createError } =
        await admin.auth.admin.createUser({
          email: normalizedEmail,
          password: temp_password,
          email_confirm: true,
          user_metadata: { full_name: full_name.trim() },
        });

      if (createError || !createdData?.user) {
        return NextResponse.json(
          {
            error:
              createError?.message ||
              "Gagal membuat akun. Pastikan email belum terdaftar.",
          },
          { status: 400 }
        );
      }
      userId = createdData.user.id;
      responseMessage = `Akun ${normalizedEmail} berhasil dibuat langsung tanpa limit email.`;
    } else {
      const redirectTo = `https://vdm-tokyo1.vercel.app/auth/callback?next=/set-password`;

      const { data: inviteData, error: inviteError } =
        await admin.auth.admin.inviteUserByEmail(normalizedEmail, {
          data: { full_name: full_name.trim() },
          redirectTo,
        });

      if (inviteError || !inviteData?.user) {
        const isRateLimit =
          (inviteError?.message ?? "").toLowerCase().includes("rate limit");
        return NextResponse.json(
          {
            error: isRateLimit
              ? "Batas pengiriman email bawaan Supabase tercapai (email rate limit exceeded). Gunakan opsi 'Buat Langsung (Password Sementara)' di bawah agar tetap bisa menambah user sekarang."
              : inviteError?.message ||
                "Gagal mengirim email undangan. Pastikan email belum terdaftar.",
            rateLimited: isRateLimit,
          },
          { status: isRateLimit ? 429 : 400 }
        );
      }
      userId = inviteData.user.id;
      responseMessage = `Undangan setup password berhasil dikirim ke ${normalizedEmail}.`;
    }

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
      message: responseMessage,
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
