import { NextResponse, type NextRequest } from "next/server";
import { runCustomerSync } from "@/lib/sync/engine";
import { cleanupExpiredChatFiles } from "@/lib/chat/cleanup";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const result = await runCustomerSync({
      mode: "INCREMENTAL",
      triggerType: "CRON",
      triggeredByUserId: null,
      triggeredByEmail: "cron@vdm-tokyo.local",
    });

    // Piggyback daily 2-month chat file cleanup so vercel.json stays within 2 cron jobs (Hobby plan)
    let chatFileCleanup: unknown = null;
    try {
      chatFileCleanup = await cleanupExpiredChatFiles();
    } catch (cleanupErr) {
      chatFileCleanup = {
        error: cleanupErr instanceof Error ? cleanupErr.message : "Cleanup gagal",
      };
    }

    return NextResponse.json(
      { ...result, chatFileCleanup },
      { status: result.status === "FAILED" ? 502 : 200 }
    );
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Cron sinkronisasi gagal.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
