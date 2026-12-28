import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { WhatsAppQuickClient, type WaCustomerItem } from "@/components/whatsapp/whatsapp-quick-client";

export const dynamic = "force-dynamic";

export default async function WhatsAppPage({
  searchParams,
}: {
  searchParams: Promise<{ area?: string; pkg?: string }>;
}) {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "whatsapp.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>whatsapp.read</code>) untuk mengakses
        WhatsApp Center.
      </div>
    );
  }

  const sp = await searchParams;
  const area = (sp.area ?? "").trim();
  const pkg = (sp.pkg ?? "").trim();

  const supabase = await createClient();

  let custQuery = supabase
    .from("customers")
    .select(
      "id, customer_code, full_name, whatsapp_number, package_name, area_zone, installation_date, billing_due_day, payment_status, monthly_price, whatsapp_opt_out",
      { count: "exact" }
    )
    .is("deleted_at", null)
    .eq("customer_status", "ACTIVE")
    .in("payment_status", ["UNPAID", "OVERDUE"]);

  if (area) custQuery = custQuery.eq("area_zone", area);
  if (pkg) custQuery = custQuery.eq("package_name", pkg);

  const [{ data: customers, count }, { data: areaRows }, { data: pkgRows }] =
    await Promise.all([
      custQuery
        .order("installation_date", { ascending: false, nullsFirst: false })
        .limit(200),
      supabase
        .from("v_customer_area_options" as never)
        .select("area_zone")
        .limit(40),
      supabase
        .from("v_package_distribution" as never)
        .select("package_name")
        .limit(30),
    ]);

  const today = Date.now();
  const items: WaCustomerItem[] = (customers ?? []).map((c) => {
    const dt = c.installation_date ? new Date(c.installation_date) : null;
    const daysSinceOrder = dt
      ? Math.max(0, Math.floor((today - dt.getTime()) / 86_400_000))
      : 0;
    return {
      id: c.id,
      customer_code: c.customer_code,
      full_name: c.full_name,
      whatsapp_number: c.whatsapp_number,
      package_name: c.package_name,
      area_zone: c.area_zone,
      installation_date: c.installation_date,
      billing_due_day: c.billing_due_day,
      payment_status: c.payment_status,
      monthly_price: Number(c.monthly_price ?? 0),
      days_overdue: daysSinceOrder,
      whatsapp_opt_out: Boolean(c.whatsapp_opt_out),
    };
  });

  const areaOptions = ((areaRows ?? []) as unknown as { area_zone: string }[]).map(
    (r) => r.area_zone
  );
  const packageOptions = ((pkgRows ?? []) as unknown as { package_name: string }[])
    .map((r) => r.package_name)
    .filter((p) => p && p !== "Lainnya");

  return (
    <WhatsAppQuickClient
      items={items}
      totalUnpaidCount={count ?? items.length}
      areaOptions={areaOptions}
      packageOptions={packageOptions}
      initialArea={area}
      initialPkg={pkg}
    />
  );
}
