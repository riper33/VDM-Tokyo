import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";

const InviteSchema = z.object({
  email: z.string().email("Format email tidak valid"),
  username: z
    .string()
    .trim()
    .min(2, "Username minimal 2 karakter")
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username hanya boleh huruf, angka, titik, _ atau -")
    .or(z.literal(""))
    .optional(),
  full_name: z.string().min(2, "Nama minimal 2 karakter").max(120),
  role_id: z.string().uuid("Role wajib dipilih"),
  account_type: z.enum(["SYSTEM", "STAFF", "AFFILIATE"]).default("STAFF"),
  mode: z.enum(["invite", "direct"]).default("direct"),
  temp_password: z.string().min(8, "Password minimal 8 karakter").optional(),
});

export async function POST(request: NextRequest) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Hanya Super Admin yang dapat membuat akun pengguna." },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = InviteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 400 }
      );
    }

    const { email, username, full_name, role_id, account_type, mode, temp_password } = parsed.data;
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedUsername = username?.trim().toLowerCase() || null;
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
          { error: "Password awal minimal 8 karakter." },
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
      responseMessage = `Akun ${normalizedEmail} (${roleRow.name}) berhasil dibuat.`;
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
              ? "Batas pengiriman email bawaan Supabase tercapai (email rate limit exceeded). Gunakan opsi 'Buat Langsung' agar akun tetap bisa dibuat."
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

    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .upsert(
        {
          id: userId,
          email: normalizedEmail,
          username: normalizedUsername,
          full_name: full_name.trim(),
          role_id: roleRow.id,
          account_type,
          account_status: "ACTIVE",
          is_active: true,
        } as never,
        { onConflict: "id" }
      )
      .select(
        "id, email, username, full_name, is_active, account_type, account_status, last_login_at, role_id, roles ( id, code, name )" as never
      )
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
      action: mode === "direct" ? "USER_CREATED" : "USER_INVITED",
      entityType: "profile",
      entityId: userId,
      newValue: {
        email: normalizedEmail,
        username: normalizedUsername,
        full_name,
        role: roleRow.code,
        account_type,
      },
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
            : "Terjadi kesalahan saat membuat pengguna.",
      },
      { status: 500 }
    );
  }
}
