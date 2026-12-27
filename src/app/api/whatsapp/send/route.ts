import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { SendWhatsAppSchema } from "@/lib/validation/phase3";
import {
  renderTemplateBody,
  sendWhatsAppCloudMessage,
} from "@/lib/whatsapp/cloud-api";
import { formatCurrencyIDR } from "@/lib/utils";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "whatsapp.send")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = SendWhatsAppSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Pilih minimal 1 tagihan untuk dikirim pengingat." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const today = new Date().toISOString().slice(0, 10);

  let template: {
    id: string;
    meta_template_name: string;
    language_code: string;
    approval_status: string;
    body_text: string;
  } | null = null;

  if (parsed.data.template_id) {
    const { data: tpl } = await supabase
      .from("whatsapp_templates")
      .select("id, meta_template_name, language_code, approval_status, body_text")
      .eq("id", parsed.data.template_id)
      .maybeSingle();
    template = tpl;
  }

  const { data: invoices, error: invErr } = await supabase
    .from("invoices")
    .select(
      `
      id, invoice_number, due_date, amount_due, amount_paid, customer_id,
      customers ( id, full_name, whatsapp_number, whatsapp_opt_out )
    `
    )
    .in("id", parsed.data.invoice_ids)
    .is("deleted_at", null);

  if (invErr) return NextResponse.json({ error: invErr.message }, { status: 500 });

  let sentCount = 0;
  let failedCount = 0;
  let skippedOptOut = 0;
  let skippedDuplicate = 0;
  const errors: string[] = [];

  for (const inv of invoices ?? []) {
    const customer = inv.customers as {
      id: string;
      full_name: string;
      whatsapp_number: string;
      whatsapp_opt_out: boolean;
    } | null;
    if (!customer) continue;

    const idempotencyKey = `${parsed.data.trigger_type}:${inv.id}:${today}`;
    const { data: existing } = await supabase
      .from("whatsapp_messages")
      .select("id")
      .eq("idempotency_key", idempotencyKey)
      .maybeSingle();

    if (existing) {
      skippedDuplicate++;
      continue;
    }

    const balance = Math.max(Number(inv.amount_due) - Number(inv.amount_paid), 0);
    const vars = {
      customer_name: customer.full_name,
      amount: formatCurrencyIDR(balance).replace(/^Rp\s?/, ""),
      due_date: inv.due_date,
      invoice_number: inv.invoice_number,
    };

    const defaultBody =
      "Yth. {{customer_name}},\n\nKami dari VDM-Tokyo ingin mengingatkan bahwa tagihan internet Anda sebesar Rp{{amount}} telah melewati tanggal jatuh tempo {{due_date}}.\n\nMohon segera melakukan pembayaran agar layanan internet Anda tetap aktif.\n\nTerima kasih.\n\nVDM-Tokyo Customer Service.";

    const renderedText = renderTemplateBody(
      parsed.data.custom_message || template?.body_text || defaultBody,
      vars
    );

    if (customer.whatsapp_opt_out) {
      await supabase.from("whatsapp_messages").insert({
        idempotency_key: idempotencyKey,
        customer_id: customer.id,
        invoice_id: inv.id,
        template_id: template?.id ?? null,
        recipient_phone: customer.whatsapp_number,
        trigger_type: parsed.data.trigger_type,
        message_body: renderedText,
        delivery_status: "SKIPPED_OPT_OUT",
        error_message: "Pelanggan memilih opt-out dari notifikasi WhatsApp.",
        created_by: session.userId,
      });
      skippedOptOut++;
      continue;
    }

    const useTemplate = Boolean(
      template && template.approval_status === "APPROVED" && !parsed.data.custom_message
    );

    const apiResult = await sendWhatsAppCloudMessage(
      useTemplate && template
        ? {
            to: customer.whatsapp_number,
            type: "template",
            templateName: template.meta_template_name,
            languageCode: template.language_code,
            templateParameters: [
              vars.customer_name,
              vars.amount,
              vars.due_date,
            ],
          }
        : {
            to: customer.whatsapp_number,
            type: "text",
            bodyText: renderedText,
          }
    );

    if (apiResult.ok && apiResult.providerMessageId) {
      await supabase.from("whatsapp_messages").insert({
        idempotency_key: idempotencyKey,
        customer_id: customer.id,
        invoice_id: inv.id,
        template_id: template?.id ?? null,
        recipient_phone: customer.whatsapp_number,
        trigger_type: parsed.data.trigger_type,
        message_body: renderedText,
        provider_message_id: apiResult.providerMessageId,
        delivery_status: "SENT",
        sent_at: new Date().toISOString(),
        created_by: session.userId,
      });
      sentCount++;
    } else {
      await supabase.from("whatsapp_messages").insert({
        idempotency_key: idempotencyKey,
        customer_id: customer.id,
        invoice_id: inv.id,
        template_id: template?.id ?? null,
        recipient_phone: customer.whatsapp_number,
        trigger_type: parsed.data.trigger_type,
        message_body: renderedText,
        delivery_status: "FAILED",
        error_code: apiResult.errorCode ?? "SEND_FAILED",
        error_message: apiResult.errorMessage ?? "Gagal mengirim pesan.",
        created_by: session.userId,
      });
      failedCount++;
      if (apiResult.errorMessage) errors.push(apiResult.errorMessage);
    }
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WHATSAPP_REMINDER_TRIGGERED",
    entityType: "whatsapp_messages",
    newValue: {
      trigger_type: parsed.data.trigger_type,
      sentCount,
      failedCount,
      skippedOptOut,
      skippedDuplicate,
    },
  });

  return NextResponse.json(
    {
      sentCount,
      failedCount,
      skippedOptOut,
      skippedDuplicate,
      sampleError: errors[0] ?? null,
    },
    { status: failedCount > 0 && sentCount === 0 ? 502 : 200 }
  );
}
