import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { ReportsClient } from "@/components/reports/reports-client";

export const dynamic = "force-dynamic";

export default async function ReportsPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "reports.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>reports.read</code>) untuk mengakses
        Reports & Analytics.
      </div>
    );
  }

  const supabase = await createClient();
  const [cRes, iRes, pRes, wRes, tRes, sRes] = await Promise.all([
    supabase.from("customers").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("invoices").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("payments").select("id", { count: "exact", head: true }),
    supabase.from("warehouse_items").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("support_tickets").select("id", { count: "exact", head: true }).is("deleted_at", null),
    supabase.from("synchronization_logs").select("id", { count: "exact", head: true }),
  ]);

  return (
    <ReportsClient
      summary={{
        customers: cRes.count ?? 0,
        invoices: iRes.count ?? 0,
        payments: pRes.count ?? 0,
        warehouseItems: wRes.count ?? 0,
        tickets: tRes.count ?? 0,
        syncLogs: sRes.count ?? 0,
      }}
    />
  );
}
