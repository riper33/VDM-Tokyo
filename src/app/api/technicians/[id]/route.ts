import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import type { Json } from "@/types/database";

const UpdateStaffSchema = z.object({
  technician_code: z.string().trim().min(1, "ID Staf wajib diisi").max(40),
  full_name: z.string().trim().min(2, "Nama wajib diisi").max(120),
  whatsapp_number: z.string().trim().max(50).default("—"),
  work_area: z.string().trim().max(120).optional().nullable(),
  work_schedule: z.string().trim().max(120).optional().nullable(),
  status: z.enum(["ACTIVE", "ON_LEAVE", "INACTIVE"]).default("ACTIVE"),
  role_label: z.string().trim().max(60).optional(),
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

    const { role_label, ...staffData } = parsed.data;
    const admin = createAdminClient();

    let saved;
    if (id.startsWith("default-staff-")) {
      // Persist default staff permanently into public.technicians (upsert by technician_code)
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

    // Store role_label mapping cleanly inside system_settings ("admin_staff_roles")
    if (role_label !== undefined) {
      const { data: setting } = await admin
        .from("system_settings")
        .select("value")
        .eq("setting_key", "admin_staff_roles")
        .maybeSingle();

      const currentMap =
        setting?.value && typeof setting.value === "object" && !Array.isArray(setting.value)
          ? { ...(setting.value as Record<string, string>) }
          : {};

      currentMap[saved.technician_code] = role_label;

      await admin.from("system_settings").upsert(
        {
          setting_key: "admin_staff_roles",
          category: "operations",
          description: "Mapping role/jabatan untuk setiap Admin Staf",
          is_public: false,
          value: currentMap as NonNullable<Json>,
          updated_by: session.userId,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "setting_key" }
      );
    }

    return NextResponse.json({
      ok: true,
      staff: {
        ...saved,
        role_label: role_label ?? "Admin Remote",
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Gagal menyimpan data staf." },
      { status: 500 }
    );
  }
}
