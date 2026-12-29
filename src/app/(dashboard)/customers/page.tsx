import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { CustomersClient } from "@/components/customers/customers-client";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 50;

interface CustomersPageProps {
  searchParams: Promise<{
    page?: string;
    q?: string;
    status?: string;
    payment?: string;
    area?: string;
    pkg?: string;
  }>;
}

export default async function CustomersPage({ searchParams }: CustomersPageProps) {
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

  const sp = await searchParams;
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const q = (sp.q ?? "").trim();
  const status = (sp.status ?? "").trim();
  const payment = (sp.payment ?? "").trim();
  const area = (sp.area ?? "").trim();
  const pkg = (sp.pkg ?? "").trim();

  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  const supabase = await createClient();

  const hasFilter = Boolean(q || status || payment || area || pkg);
  let query = supabase
    .from("customers")
    .select("*", { count: hasFilter ? "exact" : "estimated" })
    .is("deleted_at", null);

  if (status) query = query.eq("customer_status", status);
  if (payment) query = query.eq("payment_status", payment);
  if (area) query = query.eq("area_zone", area);
  if (pkg) query = query.eq("package_name", pkg);
  if (q) {
    const safe = q.replace(/[%_,]/g, "");
    query = query.or(
      `customer_code.ilike.%${safe}%,full_name.ilike.%${safe}%,whatsapp_number.ilike.%${safe}%,odp_odc_code.ilike.%${safe}%,notes.ilike.%${safe}%`
    );
  }

  const [
    { data: customers, count },
    { data: packages },
    { data: technicians },
    { data: areaRows },
    { data: pkgRows },
  ] = await Promise.all([
    query
      .order("installation_date", { ascending: false, nullsFirst: false })
      .order("source_row_number", { ascending: true })
      .range(from, to),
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
    supabase
      .from("v_customer_area_options" as never)
      .select("area_zone")
      .limit(50),
    supabase
      .from("v_package_distribution" as never)
      .select("package_name")
      .limit(60),
  ]);

  const areaOptions = ((areaRows ?? []) as unknown as { area_zone: string }[]).map(
    (r) => r.area_zone
  );
  const packageOptions = ((pkgRows ?? []) as unknown as { package_name: string }[])
    .map((r) => r.package_name)
    .filter((p) => p && p !== "Lainnya");

  return (
    <CustomersClient
      initialCustomers={customers ?? []}
      totalCount={count ?? 0}
      currentPage={page}
      pageSize={PAGE_SIZE}
      initialFilters={{ q, status, payment, area, pkg }}
      areaOptions={areaOptions}
      packageOptions={packageOptions}
      packages={packages ?? []}
      technicians={technicians ?? []}
      canWrite={hasPermission(session, "customers.write")}
    />
  );
}
