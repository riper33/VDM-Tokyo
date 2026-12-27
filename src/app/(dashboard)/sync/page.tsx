import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { getGoogleSheetsEnv, getServerSupabaseSecretKey } from "@/lib/env";
import {
  SyncCenterClient,
  type SyncStatusPayload,
} from "@/components/sync/sync-center-client";

export const dynamic = "force-dynamic";

export default async function SyncPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "sync.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>sync.read</code>) untuk mengakses Data
        Synchronization Center.
      </div>
    );
  }

  const supabase = await createClient();
  const sheetsEnv = getGoogleSheetsEnv();

  const [stateRes, logsRes, failedRes, customersCountRes, backupsRes] =
    await Promise.all([
      supabase
        .from("synchronization_state")
        .select("*")
        .eq("source_name", "customers")
        .maybeSingle(),
      supabase
        .from("synchronization_logs")
        .select("*")
        .order("started_at", { ascending: false })
        .limit(20),
      supabase
        .from("synchronization_failed_records")
        .select("*")
        .eq("status", "PENDING")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase
        .from("customers")
        .select("id", { count: "exact", head: true })
        .is("deleted_at", null),
      supabase
        .from("backup_snapshots")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(10),
    ]);

  const initialData: SyncStatusPayload = {
    config: {
      googleSheetsConfigured: sheetsEnv.isConfigured,
      sheetTabName: sheetsEnv.tabName,
      supabaseSecretConfigured: Boolean(getServerSupabaseSecretKey()),
    },
    supabaseConnection: customersCountRes.error ? "DISCONNECTED" : "CONNECTED",
    totalSupabaseCustomers: customersCountRes.count ?? 0,
    state: stateRes.data,
    logs: logsRes.data ?? [],
    pendingFailedRecords: failedRes.data ?? [],
    backups: backupsRes.data ?? [],
  };

  return (
    <SyncCenterClient
      initialData={initialData}
      canRunSync={hasPermission(session, "sync.run")}
    />
  );
}
