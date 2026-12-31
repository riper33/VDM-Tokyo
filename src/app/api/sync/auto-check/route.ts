import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionContext } from "@/lib/auth/session";
import { runCustomerSync } from "@/lib/sync/engine";
import { runCustomerDedupe } from "@/lib/sync/dedupe";

const MIN_INTERVAL_MS = 55_000; // Rate-limit across multiple open tabs (max 1 auto-sync per minute)

export async function POST() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: state } = await admin
    .from("synchronization_state")
    .select("last_attempted_sync_at, connection_status")
    .eq("source_name", "customers")
    .maybeSingle();

  if (state?.last_attempted_sync_at) {
    const elapsed = Date.now() - new Date(state.last_attempted_sync_at).getTime();
    if (elapsed < MIN_INTERVAL_MS) {
      return NextResponse.json({
        skipped: true,
        reason: "recently_synced",
        nextCheckInMs: MIN_INTERVAL_MS - elapsed,
      });
    }
  }

  const result = await runCustomerSync({
    mode: "INCREMENTAL",
    triggerType: "SYSTEM",
    triggeredByUserId: session.userId,
    triggeredByEmail: session.email,
  });

  // Automatically archive any lingering short-ID / fallback duplicates replaced by official SMARTPIT codes
  let deduped = 0;
  try {
    const dedupeRes = await runCustomerDedupe({
      userId: session.userId,
      email: session.email,
    });
    deduped = dedupeRes.archivedCount;
  } catch {
    // Non-fatal
  }

  return NextResponse.json({
    skipped: false,
    changed: result.inserted > 0 || result.updated > 0 || deduped > 0,
    inserted: result.inserted,
    updated: result.updated,
    deduped,
    skippedRows: result.skipped,
    status: result.status,
  });
}
