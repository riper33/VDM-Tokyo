import { NextResponse } from "next/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWhatsAppCloudMessage } from "@/lib/whatsapp/cloud-api";

export async function POST() {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "whatsapp.send")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const admin = createAdminClient();
    const { data: failedMessages, error } = await admin
      .from("whatsapp_messages")
      .select("id, recipient_phone, message_body, retry_count")
      .eq("delivery_status", "FAILED")
      .order("created_at", { ascending: true })
      .limit(50);

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    let recovered = 0;
    let stillFailed = 0;
    let lastError: string | null = null;

    for (const msg of failedMessages ?? []) {
      const result = await sendWhatsAppCloudMessage({
        to: msg.recipient_phone,
        type: "text",
        bodyText: msg.message_body,
      });

      if (result.ok && result.providerMessageId) {
        recovered++;
        await admin
          .from("whatsapp_messages")
          .update({
            provider_message_id: result.providerMessageId,
            delivery_status: "SENT",
            sent_at: new Date().toISOString(),
            error_code: null,
            error_message: null,
            retry_count: msg.retry_count + 1,
          })
          .eq("id", msg.id);
      } else {
        stillFailed++;
        lastError = result.errorMessage ?? "Retry gagal.";
        await admin
          .from("whatsapp_messages")
          .update({
            error_code: result.errorCode ?? "RETRY_FAILED",
            error_message: lastError,
            retry_count: msg.retry_count + 1,
          })
          .eq("id", msg.id);
      }
    }

    return NextResponse.json(
      { recovered, stillFailed, lastError },
      { status: stillFailed > 0 && recovered === 0 ? 502 : 200 }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Gagal retry pesan WhatsApp (pastikan SUPABASE_SECRET_KEY terisi).",
      },
      { status: 500 }
    );
  }
}
