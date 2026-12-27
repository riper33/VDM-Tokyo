import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { NetworkDevicesClient } from "@/components/network/network-devices-client";

export const dynamic = "force-dynamic";

export default async function NetworkDevicesPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "network.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>network.read</code>) untuk melihat
        Network Devices.
      </div>
    );
  }

  const supabase = await createClient();
  const { data } = await supabase
    .from("network_devices")
    .select(
      "id, device_code, hostname, ip_address, mac_address, device_type, brand, model, location, parent_device_id, status, firmware_version, last_seen_at"
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);

  return (
    <NetworkDevicesClient
      devices={data ?? []}
      canWrite={hasPermission(session, "network.write")}
    />
  );
}
