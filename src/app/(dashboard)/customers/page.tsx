import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { CustomersClient } from "@/components/customers/customers-client";

export const dynamic = "force-dynamic";

export default async function CustomersPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "customers.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>customers.read</code>) untuk mengakses
        data pelanggan.
      </div>
    );
  }

  const supabase = await createClient();
  const [{ data: customers }, { data: packages }, { data: technicians }] =
    await Promise.all([
      supabase
        .from("customers")
        .select("*")
        .is("deleted_at", null)
        .order("created_at", { ascending: false })
        .limit(300),
      supabase
        .from("internet_packages")
        .select("id, name, bandwidth_down_mbps, monthly_price")
        .eq("is_active", true)
        .order("monthly_price"),
      supabase
        .from("technicians")
        .select("id, full_name, technician_code")
        .is("deleted_at", null)
        .order("full_name"),
    ]);

  return (
    <CustomersClient
      initialCustomers={customers ?? []}
      packages={packages ?? []}
      technicians={technicians ?? []}
      canWrite={hasPermission(session, "customers.write")}
    />
  );
}
