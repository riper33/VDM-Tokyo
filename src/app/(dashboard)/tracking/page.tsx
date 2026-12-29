import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
import { TrackingClient } from "@/components/tracking/tracking-client";

export const dynamic = "force-dynamic";

export default async function TrackingPage({
  searchParams,
}: {
  searchParams: Promise<{ no?: string }>;
}) {
  const session = await getSessionContext();
  if (!session) redirect("/login");

  const sp = await searchParams;
  const supabase = await createClient();

  const { data } = await supabase
    .from("customers")
    .select("id, customer_code, full_name, package_name, odp_odc_code, area_zone, notes")
    .is("deleted_at", null)
    .not("odp_odc_code", "is", null)
    .order("installation_date", { ascending: false, nullsFirst: false })
    .limit(25);

  const recentShipments = (data ?? [])
    .filter((c) => c.odp_odc_code && /\d{8,}/.test(c.odp_odc_code))
    .map((c) => {
      const shipMatch = c.notes?.match(/Pengiriman:\s*([^|]+)/i);
      return {
        id: c.id,
        full_name: c.full_name,
        customer_code: c.customer_code,
        package_name: c.package_name,
        tracking_number: c.odp_odc_code!.trim(),
        sheet_status: shipMatch ? shipMatch[1].trim() : null,
        area_zone: c.area_zone,
      };
    });

  return (
    <TrackingClient
      recentShipments={recentShipments}
      initialTrackingNo={(sp.no ?? "").replace(/[^\d]/g, "")}
    />
  );
}
