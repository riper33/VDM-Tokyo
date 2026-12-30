import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { TrackingClient } from "@/components/tracking/tracking-client";

export const dynamic = "force-dynamic";

export default async function TrackingPage({
  searchParams,
}: {
  searchParams: Promise<{ no?: string }>;
}) {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "tracking.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>tracking.read</code>) untuk melihat halaman tracking.
      </div>
    );
  }

  const sp = await searchParams;
  const supabase = await createClient();

  // Safe RPC only returns tracking-related fields (no sensitive phone/email/billing)
  const { data } = await supabase.rpc(
    "get_tracking_shipments" as never,
    { p_limit: 25, p_search: null } as never
  );

  const recentShipments = (
    (data ?? []) as unknown as {
      customer_id: string;
      customer_code: string;
      full_name: string;
      package_name: string | null;
      area_zone: string | null;
      tracking_number: string;
      sheet_status: string | null;
    }[]
  ).map((c) => ({
    id: c.customer_id,
    full_name: c.full_name,
    customer_code: c.customer_code,
    package_name: c.package_name,
    tracking_number: c.tracking_number.trim(),
    sheet_status: c.sheet_status ? c.sheet_status.trim() : null,
    area_zone: c.area_zone,
  }));

  return (
    <TrackingClient
      recentShipments={recentShipments}
      initialTrackingNo={(sp.no ?? "").replace(/[^\d]/g, "")}
      canViewCustomerDetail={hasPermission(session, "customers.read")}
    />
  );
}
