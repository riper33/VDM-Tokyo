import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";

const PatchUserSchema = z.object({
  action: z
    .enum([
      "update_profile",
      "activate",
      "deactivate",
      "block",
      "reset_password",
      "change_email",
      "force_logout",
      "update_permissions",
    ])
    .optional(),
  role_id: z.string().uuid().optional(),
  is_active: z.boolean().optional(),
  full_name: z.string().min(2).max(120).optional(),
  username: z.string().trim().max(40).or(z.literal("")).optional(),
  email: z.string().trim().email("Format email baru tidak valid").optional(),
  account_type: z.enum(["SYSTEM", "STAFF", "AFFILIATE"]).optional(),
  blocked_reason: z.string().trim().max(300).optional(),
  new_password: z.string().min(8, "Password minimal 8 karakter").optional(),
  overrides: z
    .array(
      z.object({
        permission_id: z.string().uuid(),
        granted: z.boolean(),
      })
    )
    .optional(),
});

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
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const admin = createAdminClient();
    const [{ data: profile }, { data: overrides }] = await Promise.all([
      admin.from("profiles").select("role_id").eq("id", id).maybeSingle(),
      admin
        .from("user_permission_overrides" as never)
        .select("permission_id, granted")
        .eq("user_id", id),
    ]);

    let effectivePermissionIds: string[] = [];
    if (profile?.role_id) {
      const { data: rolePerms } = await admin
        .from("role_permissions")
        .select("permission_id")
        .eq("role_id", profile.role_id);
      effectivePermissionIds = (rolePerms ?? []).map((rp) => rp.permission_id);
    }

    return NextResponse.json({
      ok: true,
      effectivePermissionIds,
      overrides: overrides ?? [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memuat permission." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (session.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Hanya Super Admin yang dapat mengelola akun pengguna." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = PatchUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { action } = parsed.data;

    const { data: rawTargetProfile } = await admin
      .from("profiles")
      .select("id, email, username, full_name, roles ( code )" as never)
      .eq("id", id)
      .maybeSingle();

    const targetProfile = rawTargetProfile as unknown as {
      id: string;
      email: string;
      username?: string | null;
      full_name: string;
      roles: { code: string } | null;
    } | null;

    if (!targetProfile) {
      return NextResponse.json({ error: "Pengguna tidak ditemukan." }, { status: 404 });
    }
    const targetRoleCode = (targetProfile.roles as { code: string } | null)?.code ?? null;

    // 1. Block / Suspend / Activate
    if (action === "block" || action === "deactivate") {
      if (id === session.userId) {
        return NextResponse.json(
          { error: "Tidak dapat memblokir/menonaktifkan akun Anda sendiri." },
          { status: 400 }
        );
      }
      if (targetRoleCode === "SUPER_ADMIN") {
        return NextResponse.json(
          { error: "Akun SUPER_ADMIN lain dilindungi dari pemblokiran." },
          { status: 403 }
        );
      }

      const nextStatus = action === "block" ? "BLOCKED" : "INACTIVE";
      const { data: updated, error } = await admin
        .from("profiles")
        .update({
          is_active: false,
          account_status: nextStatus,
          blocked_at: action === "block" ? new Date().toISOString() : null,
          blocked_reason:
            action === "block" ? parsed.data.blocked_reason ?? "Diblokir oleh Super Admin" : null,
        } as never)
        .eq("id", id)
        .select(
          "id, email, username, full_name, is_active, account_type, account_status, last_login_at, role_id, roles ( id, code, name )" as never
        )
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      // Ban user in Supabase Auth (blocks login & refresh tokens!) + revoke active sessions
      await admin.auth.admin.updateUserById(id, {
        ban_duration: action === "block" ? "876000h" : "876000h",
      });
      try {
        await admin.auth.admin.signOut(id, "global");
      } catch {
        // Best-effort global signout
      }

      await writeAuditLog({
        actorId: session.userId,
        actorEmail: session.email,
        action: action === "block" ? "USER_BLOCKED" : "USER_DEACTIVATED",
        entityType: "profile",
        entityId: id,
        newValue: { email: targetProfile.email, status: nextStatus, reason: parsed.data.blocked_reason ?? null },
      });

      return NextResponse.json({
        ok: true,
        profile: updated,
        message:
          action === "block"
            ? `Akses ${targetProfile.email} berhasil diblokir & seluruh sesi dicabut.`
            : `Akun ${targetProfile.email} dinonaktifkan.`,
      });
    }

    if (action === "activate") {
      const { data: updated, error } = await admin
        .from("profiles")
        .update({
          is_active: true,
          account_status: "ACTIVE",
          blocked_at: null,
          blocked_reason: null,
        } as never)
        .eq("id", id)
        .select(
          "id, email, username, full_name, is_active, account_type, account_status, last_login_at, role_id, roles ( id, code, name )" as never
        )
        .single();

      if (error) return NextResponse.json({ error: error.message }, { status: 500 });

      await admin.auth.admin.updateUserById(id, { ban_duration: "none" });

      await writeAuditLog({
        actorId: session.userId,
        actorEmail: session.email,
        action: "USER_ACTIVATED",
        entityType: "profile",
        entityId: id,
        newValue: { email: targetProfile.email, status: "ACTIVE" },
      });

      return NextResponse.json({
        ok: true,
        profile: updated,
        message: `Akun ${targetProfile.email} berhasil diaktifkan kembali.`,
      });
    }

    // 2. Password reset by Super Admin
    if (action === "reset_password") {
      if (!parsed.data.new_password || parsed.data.new_password.length < 8) {
        return NextResponse.json(
          { error: "Password baru minimal 8 karakter." },
          { status: 400 }
        );
      }
      const { error: pwErr } = await admin.auth.admin.updateUserById(id, {
        password: parsed.data.new_password,
      });
      if (pwErr) return NextResponse.json({ error: pwErr.message }, { status: 500 });

      try {
        await admin.auth.admin.signOut(id, "global");
      } catch {
        // Best-effort global signout after password reset
      }

      await writeAuditLog({
        actorId: session.userId,
        actorEmail: session.email,
        action: "USER_PASSWORD_RESET",
        entityType: "profile",
        entityId: id,
        newValue: { email: targetProfile.email, reset_by: session.email },
      });

      return NextResponse.json({
        ok: true,
        message: `Password untuk ${targetProfile.email} berhasil diperbarui & semua sesi lama dikeluarkan.`,
      });
    }

    // 2b. Edit profile (full_name, username) and/or email by Super Admin (syncs Supabase Auth & public.profiles)
    if (action === "change_email") {
      const nextEmail = parsed.data.email?.trim().toLowerCase() ?? targetProfile.email.toLowerCase();
      const nextFullName = parsed.data.full_name?.trim() ?? targetProfile.full_name;
      const nextUsername =
        parsed.data.username !== undefined
          ? parsed.data.username.trim().toLowerCase() || null
          : ((targetProfile as { username?: string | null }).username ?? null);

      const emailChanged = nextEmail !== targetProfile.email.toLowerCase();
      const nameChanged = nextFullName !== targetProfile.full_name;
      const usernameChanged =
        nextUsername !== ((targetProfile as { username?: string | null }).username ?? null);

      if (!emailChanged && !nameChanged && !usernameChanged) {
        return NextResponse.json(
          { error: "Tidak ada perubahan nama, username, atau email." },
          { status: 400 }
        );
      }

      if (emailChanged || nameChanged) {
        const authUpdate: {
          email?: string;
          email_confirm?: boolean;
          user_metadata?: Record<string, unknown>;
        } = {};
        if (emailChanged) {
          authUpdate.email = nextEmail;
          authUpdate.email_confirm = true;
        }
        if (nameChanged) {
          authUpdate.user_metadata = { full_name: nextFullName };
        }
        const { error: authErr } = await admin.auth.admin.updateUserById(id, authUpdate);
        if (authErr) {
          return NextResponse.json({ error: authErr.message }, { status: 400 });
        }
      }

      const { data: updatedProfile, error: profErr } = await admin
        .from("profiles")
        .update({
          email: nextEmail,
          full_name: nextFullName,
          username: nextUsername,
        } as never)
        .eq("id", id)
        .select(
          "id, email, username, full_name, is_active, account_type, account_status, last_login_at, role_id, roles ( id, code, name )" as never
        )
        .single();

      if (profErr) {
        if (emailChanged || nameChanged) {
          await admin.auth.admin.updateUserById(id, {
            email: targetProfile.email,
            email_confirm: true,
            user_metadata: { full_name: targetProfile.full_name },
          });
        }
        return NextResponse.json({ error: profErr.message }, { status: 500 });
      }

      if (emailChanged) {
        try {
          await admin.auth.admin.signOut(id, "global");
        } catch {
          // Best-effort global signout after email change
        }
      }

      await writeAuditLog({
        actorId: session.userId,
        actorEmail: session.email,
        action: emailChanged ? "USER_EMAIL_CHANGED" : "USER_PROFILE_UPDATED",
        entityType: "profile",
        entityId: id,
        oldValue: {
          full_name: targetProfile.full_name,
          username: (targetProfile as { username?: string | null }).username ?? null,
          email: targetProfile.email,
        },
        newValue: {
          full_name: nextFullName,
          username: nextUsername,
          email: nextEmail,
          changed_by: session.email,
        },
      });

      return NextResponse.json({
        ok: true,
        emailChanged,
        profile: updatedProfile,
        message: emailChanged
          ? `Profil & email login berhasil diperbarui menjadi ${nextEmail}. Silakan login ulang dengan email baru.`
          : "Nama / username berhasil diperbarui.",
      });
    }

    // 3. Force logout all devices
    if (action === "force_logout") {
      await admin.auth.admin.signOut(id, "global");
      await writeAuditLog({
        actorId: session.userId,
        actorEmail: session.email,
        action: "USER_FORCE_LOGOUT",
        entityType: "profile",
        entityId: id,
        newValue: { email: targetProfile.email },
      });
      return NextResponse.json({
        ok: true,
        message: `Seluruh sesi aktif ${targetProfile.email} berhasil dicabut.`,
      });
    }

    // 4. Update per-user permission overrides
    if (action === "update_permissions") {
      const overrides = parsed.data.overrides ?? [];
      await admin
        .from("user_permission_overrides" as never)
        .delete()
        .eq("user_id", id);

      if (overrides.length > 0) {
        const rows = overrides.map((ov) => ({
          user_id: id,
          permission_id: ov.permission_id,
          granted: ov.granted,
          updated_by: session.userId,
          updated_at: new Date().toISOString(),
        }));
        const { error: ovErr } = await admin
          .from("user_permission_overrides" as never)
          .insert(rows as never);
        if (ovErr) return NextResponse.json({ error: ovErr.message }, { status: 500 });
      }

      await writeAuditLog({
        actorId: session.userId,
        actorEmail: session.email,
        action: "USER_PERMISSIONS_UPDATED",
        entityType: "profile",
        entityId: id,
        newValue: { email: targetProfile.email, override_count: overrides.length },
      });

      return NextResponse.json({
        ok: true,
        message: `Permission khusus untuk ${targetProfile.email} berhasil disimpan.`,
      });
    }

    // 5. Default: update role / profile fields
    const updatePayload: Record<string, unknown> = {};
    if (parsed.data.role_id) updatePayload.role_id = parsed.data.role_id;
    if (parsed.data.full_name) updatePayload.full_name = parsed.data.full_name;
    if (parsed.data.username !== undefined) {
      updatePayload.username = parsed.data.username.trim().toLowerCase() || null;
    }
    if (parsed.data.account_type) updatePayload.account_type = parsed.data.account_type;
    if (parsed.data.is_active !== undefined) {
      updatePayload.is_active = parsed.data.is_active;
      updatePayload.account_status = parsed.data.is_active ? "ACTIVE" : "INACTIVE";
    }

    const { data: updated, error } = await admin
      .from("profiles")
      .update(updatePayload as never)
      .eq("id", id)
      .select(
        "id, email, username, full_name, is_active, account_type, account_status, last_login_at, role_id, roles ( id, code, name )" as never
      )
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "USER_UPDATED",
      entityType: "profile",
      entityId: id,
      newValue: updatePayload,
    });

    return NextResponse.json({ ok: true, profile: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal memperbarui user." },
      { status: 500 }
    );
  }
}

export async function DELETE(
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
        { error: "Hanya Super Admin yang berhak menghapus akun pengguna." },
        { status: 403 }
      );
    }

    const { id } = await context.params;
    if (id === session.userId) {
      return NextResponse.json(
        { error: "Anda tidak dapat menghapus akun Anda sendiri." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: target, error: fetchErr } = await admin
      .from("profiles")
      .select("id, email, full_name, roles ( code, name )")
      .eq("id", id)
      .maybeSingle();

    if (fetchErr || !target) {
      return NextResponse.json(
        { error: "Pengguna tidak ditemukan." },
        { status: 404 }
      );
    }

    const targetRole = target.roles as { code: string; name: string } | null;
    if (targetRole?.code === "SUPER_ADMIN") {
      return NextResponse.json(
        {
          error:
            "Akun SUPER_ADMIN lain dilindungi. Ubah role menjadi non-Super Admin terlebih dahulu sebelum menghapus.",
        },
        { status: 403 }
      );
    }

    await admin.from("profiles").delete().eq("id", id);
    const { error: authDelErr } = await admin.auth.admin.deleteUser(id);
    if (authDelErr) {
      return NextResponse.json({ error: authDelErr.message }, { status: 500 });
    }

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "USER_DELETED",
      entityType: "profile",
      entityId: id,
      oldValue: {
        email: target.email,
        full_name: target.full_name,
        role: targetRole?.code ?? null,
      },
    });

    return NextResponse.json({
      ok: true,
      message: `Akun ${target.email} berhasil dihapus permanen.`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menghapus user." },
      { status: 500 }
    );
  }
}
