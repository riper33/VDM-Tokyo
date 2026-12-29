import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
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
  const [{ data: techs }, { data: orders }] = await Promise.all([
    supabase
      .from("technicians")
      .select("id, technician_code, full_name, whatsapp_number, work_area, status, work_schedule")
      .is("deleted_at", null)
      .order("full_name"),
    supabase.from("work_orders").select("technician_id").is("deleted_at", null),
  ]);

  const countMap = new Map<string, number>();
  (orders ?? []).forEach((o) => {
    if (o.technician_id) {
      countMap.set(o.technician_id, (countMap.get(o.technician_id) ?? 0) + 1);
    }
  });

  const dbStaff = (techs ?? []).map((t) => ({
    ...t,
    work_orders_count: countMap.get(t.id) ?? 0,
  }));

  // Ensure all 5 default Admin Staf always appear even if not yet inserted into public.technicians
  const existingNames = new Set(dbStaff.map((s) => s.full_name.trim().toLowerCase()));
  const defaultStaff = ADMIN_STAFF_OPTIONS.filter(
    (name) => !existingNames.has(name.toLowerCase())
  ).map((name, idx) => ({
    id: `default-staff-${idx + 1}`,
    technician_code: `STAF-0${idx + 1}`,
    full_name: name,
    whatsapp_number: "—",
    work_area: "Japan / Remote Admin",
    status: "ACTIVE",
    work_schedule: "Operasional Harian",
    work_orders_count: 0,
  }));

  return (
    <TechniciansClient
      technicians={[...defaultStaff, ...dbStaff]}
      canWrite={hasPermission(session, "technicians.write")}
    />
  );
}
