import { createHmac, timingSafeEqual } from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getWhatsAppEnv } from "@/lib/whatsapp/cloud-api";

export async function GET(request: NextRequest) {
  const env = getWhatsAppEnv();
  const mode = request.nextUrl.searchParams.get("hub.mode");
  const token = request.nextUrl.searchParams.get("hub.verify_token");
  const challenge = request.nextUrl.searchParams.get("hub.challenge");

  if (
    mode === "subscribe" &&
    env.webhookVerifyToken &&
    token === env.webhookVerifyToken &&
    challenge
  ) {
    return new NextResponse(challenge, { status: 200 });
  }

  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

interface MetaWebhookPayload {
  entry?: {
    changes?: {
      value?: {
        statuses?: {
          id?: string;
          status?: string;
          timestamp?: string;
          errors?: { code?: number; title?: string; message?: string }[];
        }[];
      };
    }[];
  }[];
}

export async function POST(request: NextRequest) {
  const env = getWhatsAppEnv();
  const rawBody = await request.text();

  // Verify X-Hub-Signature-256 when WHATSAPP_APP_SECRET is configured
  if (env.appSecret) {
    const sigHeader = request.headers.get("x-hub-signature-256") ?? "";
    const expected =
      "sha256=" +
      createHmac("sha256", env.appSecret).update(rawBody).digest("hex");

    const sigBuf = Buffer.from(sigHeader);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !timingSafeEqual(sigBuf, expBuf)) {
      return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
    }
  }

  let payload: MetaWebhookPayload;
  try {
    payload = JSON.parse(rawBody) as MetaWebhookPayload;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const admin = createAdminClient();
  const statuses = (payload.entry ?? []).flatMap((e) =>
    (e.changes ?? []).flatMap((c) => c.value?.statuses ?? [])
  );

  for (const st of statuses) {
    if (!st.id || !st.status) continue;
    const mapped = st.status.toUpperCase();
    const update: Record<string, unknown> = {};

    if (mapped === "SENT") {
      update.delivery_status = "SENT";
      update.sent_at = new Date().toISOString();
    } else if (mapped === "DELIVERED") {
      update.delivery_status = "DELIVERED";
      update.delivered_at = new Date().toISOString();
    } else if (mapped === "READ") {
      update.delivery_status = "READ";
      update.read_at = new Date().toISOString();
    } else if (mapped === "FAILED") {
      update.delivery_status = "FAILED";
      update.error_code = String(st.errors?.[0]?.code ?? "WEBHOOK_FAILED");
      update.error_message =
        st.errors?.[0]?.message ?? st.errors?.[0]?.title ?? "Delivery failed";
    } else {
      continue;
    }

    await admin
      .from("whatsapp_messages")
      .update(update)
      .eq("provider_message_id", st.id);
  }

  return NextResponse.json({ received: true, processed: statuses.length });
}
