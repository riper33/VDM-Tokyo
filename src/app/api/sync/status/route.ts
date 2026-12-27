import { NextResponse } from "next/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { getGoogleSheetsEnv, getServerSupabaseSecretKey } from "@/lib/env";

export async function GET() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "sync.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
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

  return NextResponse.json({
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
  });
}
