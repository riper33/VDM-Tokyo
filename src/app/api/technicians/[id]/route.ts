import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";
import type { Json } from "@/types/database";

const UpdateStaffSchema = z.object({
  technician_code: z.string().trim().min(1, "ID Staf wajib diisi").max(40),
  full_name: z.string().trim().min(2, "Nama wajib diisi").max(120),
  email: z.string().trim().email("Format email tidak valid").or(z.literal("")).optional(),
  role_id: z.string().uuid().or(z.literal("")).optional(),
  role_label: z.string().trim().max(60).optional(),
  temp_password: z.string().min(8, "Password minimal 8 karakter").or(z.literal("")).optional(),
  permission_overrides: z
    .array(
      z.object({
        permission_id: z.string().uuid(),
        granted: z.boolean(),
      })
    )
    .optional(),
  whatsapp_number: z.string().trim().max(50).default("—"),
  work_area: z.string().trim().max(120).optional().nullable(),
  work_schedule: z.string().trim().max(120).optional().nullable(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).default("ACTIVE"),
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
    if (
      !hasPermission(session, "technicians.write") &&
      session.roleCode !== "SUPER_ADMIN"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { id } = await context.params;
    const body = await request.json();
    const parsed = UpdateStaffSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Data tidak valid." },
        { status: 400 }
      );
    }

    const { email, role_id, role_label, temp_password, permission_overrides, ...staffData } = parsed.data;
    const cleanEmail = (email ?? "").trim().toLowerCase();
    const admin = createAdminClient();

    // 1. Upsert or update the staff record in public.technicians
    let saved;
    if (id.startsWith("default-staff-")) {
      const { data, error } = await admin
        .from("technicians")
        .upsert(
          {
            technician_code: staffData.technician_code,
            full_name: staffData.full_name,
            whatsapp_number: staffData.whatsapp_number || "—",
            work_area: staffData.work_area || null,
            work_schedule: staffData.work_schedule || null,
            status: staffData.status,
          },
          { onConflict: "technician_code" }
        )
        .select("*")
        .single();
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      saved = data;
    } else {
      const { data, error } = await admin
        .from("technicians")
        .update({
          technician_code: staffData.technician_code,
          full_name: staffData.full_name,
          whatsapp_number: staffData.whatsapp_number || "—",
          work_area: staffData.work_area || null,
          work_schedule: staffData.work_schedule || null,
          status: staffData.status,
        })
        .eq("id", id)
        .select("*")
        .single();
      if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
      }
      saved = data;
    }

    // 2. Sync login account (Supabase Auth + public.profiles) when email is provided
    let resolvedRoleLabel = role_label ?? "Admin Remote";
    let accountMessage = "";

    if (role_id) {
      const { data: roleRow } = await admin
        .from("roles")
        .select("id, code, name")
        .eq("id", role_id)
        .maybeSingle();
      if (roleRow) {
        resolvedRoleLabel = roleRow.name;
      }
    }

    let targetUserId: string | null = null;
    if (cleanEmail) {
      const { data: existingProfile } = await admin
        .from("profiles")
        .select("id, email, role_id")
        .eq("email", cleanEmail)
        .maybeSingle();

      if (existingProfile) {
        targetUserId = existingProfile.id;
        // Update existing user profile & role directly
        await admin
          .from("profiles")
          .update({
            full_name: staffData.full_name,
            ...(role_id ? { role_id } : {}),
            is_active: staffData.status === "ACTIVE",
            account_status: staffData.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
          } as never)
          .eq("id", existingProfile.id);
        if (temp_password && temp_password.length >= 8) {
          await admin.auth.admin.updateUserById(existingProfile.id, {
            password: temp_password,
          });
        }
        accountMessage = ` Terhubung dengan akun login ${cleanEmail}.`;
      } else if (role_id && temp_password && temp_password.length >= 8) {
        // Create new login account directly with password (no email invite needed)
        const { data: created, error: createErr } =
          await admin.auth.admin.createUser({
            email: cleanEmail,
            password: temp_password,
            email_confirm: true,
            user_metadata: { full_name: staffData.full_name },
          });
        if (createErr || !created?.user) {
          return NextResponse.json(
            { error: createErr?.message ?? "Gagal membuat akun login." },
            { status: 400 }
          );
        }
        targetUserId = created.user.id;
        await admin.from("profiles").upsert(
          {
            id: created.user.id,
            email: cleanEmail,
            full_name: staffData.full_name,
            role_id,
            account_type: "STAFF",
            account_status: staffData.status === "ACTIVE" ? "ACTIVE" : "INACTIVE",
            is_active: staffData.status === "ACTIVE",
          } as never,
          { onConflict: "id" }
        );
        await writeAuditLog({
          actorId: session.userId,
          actorEmail: session.email,
          action: "STAFF_ACCOUNT_CREATED",
          entityType: "profile",
          entityId: created.user.id,
          newValue: { email: cleanEmail, full_name: staffData.full_name, role: resolvedRoleLabel },
        });
        accountMessage = ` Akun login ${cleanEmail} berhasil dibuat.`;
      } else if (role_id && !existingProfile) {
        return NextResponse.json(
          {
            error: "Isi Password Awal (minimal 8 karakter) untuk membuat akun login baru.",
          },
          { status: 400 }
        );
      }

      // Save per-user ON/OFF permission switches immediately
      if (targetUserId && permission_overrides && permission_overrides.length > 0) {
        await admin
          .from("user_permission_overrides" as never)
          .delete()
          .eq("user_id", targetUserId);
        await admin.from("user_permission_overrides" as never).insert(
          permission_overrides.map((ov) => ({
            user_id: targetUserId!,
            permission_id: ov.permission_id,
            granted: ov.granted,
            updated_by: session.userId,
            updated_at: new Date().toISOString(),
          })) as never
        );
      }
    }

    // 3. Persist email + role_label metadata in system_settings ("admin_staff_roles")
    const { data: setting } = await admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", "admin_staff_roles")
      .maybeSingle();

    const currentMap =
      setting?.value && typeof setting.value === "object" && !Array.isArray(setting.value)
        ? { ...(setting.value as Record<string, unknown>) }
        : {};

    currentMap[saved.technician_code] = {
      role_label: resolvedRoleLabel,
      role_id: role_id || null,
      email: cleanEmail || null,
    };

    await admin.from("system_settings").upsert(
      {
        setting_key: "admin_staff_roles",
        category: "operations",
        description: "Mapping role & email login untuk setiap Admin Staf",
        is_public: false,
        value: currentMap as NonNullable<Json>,
        updated_by: session.userId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "setting_key" }
    );

    return NextResponse.json({
      ok: true,
      message: `Data ${staffData.full_name} tersimpan.${accountMessage}`,
      staff: {
        ...saved,
        role_label: resolvedRoleLabel,
        email: cleanEmail || null,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan data staf." },
      { status: 500 }
    );
  }
}
