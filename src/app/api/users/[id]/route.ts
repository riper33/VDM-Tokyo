import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";

const UpdateUserSchema = z.object({
  role_id: z.string().uuid().optional(),
  is_active: z.boolean().optional(),
  full_name: z.string().min(2).max(120).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSessionContext();
    if (!session) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    if (!hasPermission(session, "users.manage")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = UpdateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 400 }
      );
    }

    const admin = createAdminClient();
    const { data: updated, error } = await admin
      .from("profiles")
      .update(parsed.data)
      .eq("id", id)
      .select("id, email, full_name, is_active, role_id, roles ( id, code, name )")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "USER_UPDATED",
      entityType: "profile",
      entityId: id,
      newValue: parsed.data,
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

    // STRICT RULE: Only SUPER_ADMIN is allowed to permanently delete users
    if (session.roleCode !== "SUPER_ADMIN") {
      return NextResponse.json(
        { error: "Hanya Super Admin yang berhak menghapus akun pengguna." },
        { status: 403 }
      );
    }

    const { id } = await context.params;

    // STRICT RULE: Cannot delete your own account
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

    // STRICT RULE: Protect other SUPER_ADMIN accounts from accidental deletion
    if (targetRole?.code === "SUPER_ADMIN") {
      return NextResponse.json(
        {
          error:
            "Akun SUPER_ADMIN lain dilindungi. Ubah role menjadi non-Super Admin terlebih dahulu sebelum menghapus.",
        },
        { status: 403 }
      );
    }

    // Remove profile row first, then Auth user
    await admin.from("profiles").delete().eq("id", id);
    const { error: authDelErr } = await admin.auth.admin.deleteUser(id);
    if (authDelErr) {
      return NextResponse.json(
        { error: authDelErr.message },
        { status: 500 }
      );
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
