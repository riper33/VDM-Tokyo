import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { OverdueClient, type OverdueRow } from "@/components/billing/overdue-client";

export const dynamic = "force-dynamic";

export default async function OverduePage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "billing.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>billing.read</code>) untuk melihat
        Overdue Customers.
      </div>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("v_overdue_invoices")
    .select("*")
    .order("days_overdue", { ascending: false })
    .limit(300);

  return <OverdueClient rows={(data ?? []) as OverdueRow[]} />;
}
