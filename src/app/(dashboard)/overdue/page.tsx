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
  const [{ data: invoiceRows }, { data: unpaidCustomers }] = await Promise.all([
    supabase
      .from("v_overdue_invoices")
      .select("*")
      .order("days_overdue", { ascending: false })
      .limit(300),
    supabase
      .from("customers")
      .select(
        "id, customer_code, full_name, whatsapp_number, package_name, monthly_price, installation_date, billing_due_day, payment_status, whatsapp_opt_out"
      )
      .is("deleted_at", null)
      .eq("customer_status", "ACTIVE")
      .in("payment_status", ["UNPAID", "OVERDUE"])
      .order("installation_date", { ascending: true, nullsFirst: false })
      .limit(300),
  ]);

  let rows: OverdueRow[] = (invoiceRows ?? []) as OverdueRow[];

  // If no formal invoices exist yet, surface real UNPAID/OVERDUE customers from Google Sheets
  if (rows.length === 0 && unpaidCustomers && unpaidCustomers.length > 0) {
    const today = Date.now();
    rows = unpaidCustomers
      .map((c) => {
        const orderDate = c.installation_date ? new Date(c.installation_date) : null;
        const days = orderDate
          ? Math.max(0, Math.floor((today - orderDate.getTime()) / 86_400_000))
          : 0;
        return {
          invoice_id: null,
          invoice_number: null,
          customer_id: c.id,
          customer_code: c.customer_code,
          customer_name: c.full_name,
          whatsapp_number: c.whatsapp_number,
          package_name: c.package_name,
          balance_due: Number(c.monthly_price ?? 0) || null,
          due_date: c.installation_date,
          days_overdue: days,
          customer_payment_status: c.payment_status,
          last_notification_status: "BELUM DIKIRIM",
          whatsapp_opt_out: c.whatsapp_opt_out,
        };
      })
      .filter((r) => (r.days_overdue ?? 0) >= 1)
      .sort((a, b) => (b.days_overdue ?? 0) - (a.days_overdue ?? 0));
  }

  return <OverdueClient rows={rows} />;
}
