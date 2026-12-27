import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { TechniciansClient } from "@/components/technicians/technicians-client";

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

  return (
    <TechniciansClient
      technicians={(techs ?? []).map((t) => ({
        ...t,
        work_orders_count: countMap.get(t.id) ?? 0,
      }))}
      canWrite={hasPermission(session, "technicians.write")}
    />
  );
}
