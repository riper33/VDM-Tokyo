import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { TechniciansClient } from "@/components/technicians/technicians-client";
import { ADMIN_STAFF_OPTIONS } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function TechniciansPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "technicians.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>technicians.read</code>).
      </div>
    );
  }

  const supabase = await createClient();
  const admin = createAdminClient();
  const [{ data: techs }, { data: orders }, { data: roleSetting }] = await Promise.all([
    supabase
      .from("technicians")
      .select("id, technician_code, full_name, whatsapp_number, work_area, status, work_schedule")
      .is("deleted_at", null)
      .order("technician_code"),
    supabase.from("work_orders").select("technician_id").is("deleted_at", null),
    admin
      .from("system_settings")
      .select("value")
      .eq("setting_key", "admin_staff_roles")
      .maybeSingle(),
  ]);

  const roleMap =
    roleSetting?.value &&
    typeof roleSetting.value === "object" &&
    !Array.isArray(roleSetting.value)
      ? (roleSetting.value as Record<string, string>)
      : {};

  const countMap = new Map<string, number>();
  (orders ?? []).forEach((o) => {
    if (o.technician_id) {
      countMap.set(o.technician_id, (countMap.get(o.technician_id) ?? 0) + 1);
    }
  });

  const dbStaff = (techs ?? []).map((t) => ({
    ...t,
    role_label: roleMap[t.technician_code] ?? "Admin Remote",
    work_orders_count: countMap.get(t.id) ?? 0,
  }));

  const existingCodes = new Set(dbStaff.map((s) => s.technician_code.toUpperCase()));
  const existingNames = new Set(dbStaff.map((s) => s.full_name.trim().toLowerCase()));

  const defaultStaff = ADMIN_STAFF_OPTIONS.map((name, idx) => ({
    name,
    code: `STAF-0${idx + 1}`,
    idx,
  }))
    .filter(
      ({ name, code }) =>
        !existingNames.has(name.toLowerCase()) && !existingCodes.has(code)
    )
    .map(({ name, code, idx }) => ({
      id: `default-staff-${idx + 1}`,
      technician_code: code,
      full_name: name,
      whatsapp_number: "—",
      work_area: "Japan / Remote Admin",
      status: "ACTIVE",
      work_schedule: "Operasional Harian",
      role_label: roleMap[code] ?? "Admin Remote",
      work_orders_count: 0,
    }));

  return (
    <TechniciansClient
      technicians={[...defaultStaff, ...dbStaff]}
      canWrite={
        hasPermission(session, "technicians.write") ||
        session.roleCode === "SUPER_ADMIN"
      }
    />
  );
}
