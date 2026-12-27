import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import {
  WorkOrdersClient,
  type WorkOrderRow,
} from "@/components/technicians/work-orders-client";

export const dynamic = "force-dynamic";

export default async function WorkOrdersPage() {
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
  const [ordersRes, custRes, techRes] = await Promise.all([
    supabase
      .from("work_orders")
      .select(
        `
        id, work_order_number, order_type, scheduled_date, status, priority, description,
        customers ( customer_code, full_name ),
        technicians ( technician_code, full_name )
      `
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(150),
    supabase
      .from("customers")
      .select("id, customer_code, full_name")
      .is("deleted_at", null)
      .order("customer_code")
      .limit(200),
    supabase
      .from("technicians")
      .select("id, technician_code, full_name")
      .is("deleted_at", null)
      .order("full_name"),
  ]);

  return (
    <WorkOrdersClient
      orders={(ordersRes.data ?? []) as unknown as WorkOrderRow[]}
      customers={custRes.data ?? []}
      technicians={techRes.data ?? []}
      canWrite={hasPermission(session, "technicians.write")}
      canUpdateStatus={
        hasPermission(session, "technicians.write") ||
        session.roleCode === "TECHNICIAN"
      }
    />
  );
}
