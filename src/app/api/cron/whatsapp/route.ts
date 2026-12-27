import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  isWithinSendWindowWIB,
  renderTemplateBody,
  sendWhatsAppCloudMessage,
} from "@/lib/whatsapp/cloud-api";
import { formatCurrencyIDR } from "@/lib/utils";

export async function GET(request: NextRequest) {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = request.headers.get("authorization");

  if (!cronSecret || authHeader !== `Bearer ${cronSecret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createAdminClient();
  const { data: rules } = await admin
    .from("whatsapp_automation_rules")
    .select(
      `
      *,
      whatsapp_templates ( id, meta_template_name, language_code, approval_status, body_text )
    `
    )
    .eq("is_enabled", true);

  let sent = 0;
  let failed = 0;
  let skipped = 0;
  const todayStr = new Date().toISOString().slice(0, 10);

  for (const rule of rules ?? []) {
    if (!isWithinSendWindowWIB(rule.send_window_start, rule.send_window_end)) {
      skipped++;
      continue;
    }

    // days_offset: -3 means due_date is 3 days ahead; +1 means due_date was 1 day ago
    const targetDate = new Date();
    targetDate.setUTCDate(targetDate.getUTCDate() - rule.days_offset);
    const targetDueDateStr = targetDate.toISOString().slice(0, 10);

    const { data: invoices } = await admin
      .from("invoices")
      .select(
        `
        id, invoice_number, due_date, amount_due, amount_paid, customer_id,
        customers ( id, full_name, whatsapp_number, whatsapp_opt_out )
      `
      )
      .eq("due_date", targetDueDateStr)
      .in("status", ["UNPAID", "OVERDUE", "PARTIALLY_PAID"])
      .is("deleted_at", null);

    const tpl = rule.whatsapp_templates as {
      id: string;
      meta_template_name: string;
      language_code: string;
      approval_status: string;
      body_text: string;
    } | null;

    // Business-initiated messages outside the customer service window require approved templates
    if (!tpl || tpl.approval_status !== "APPROVED") {
      skipped++;
      continue;
    }

    for (const inv of invoices ?? []) {
      const customer = inv.customers as {
        id: string;
        full_name: string;
        whatsapp_number: string;
        whatsapp_opt_out: boolean;
      } | null;
      if (!customer || rule.recipient_type !== "CUSTOMER") continue;

      const idempotencyKey = `AUTO:${rule.rule_code}:${inv.id}:${todayStr}`;
      const { data: existing } = await admin
        .from("whatsapp_messages")
        .select("id")
        .eq("idempotency_key", idempotencyKey)
        .maybeSingle();

      if (existing) {
        skipped++;
        continue;
      }

      const balance = Math.max(Number(inv.amount_due) - Number(inv.amount_paid), 0);
      const vars = {
        customer_name: customer.full_name,
        amount: formatCurrencyIDR(balance).replace(/^Rp\s?/, ""),
        due_date: inv.due_date,
        invoice_number: inv.invoice_number,
      };
      const bodyText = renderTemplateBody(tpl.body_text, vars);

      if (customer.whatsapp_opt_out) {
        await admin.from("whatsapp_messages").insert({
          idempotency_key: idempotencyKey,
          customer_id: customer.id,
          invoice_id: inv.id,
          template_id: tpl.id,
          rule_id: rule.id,
          recipient_phone: customer.whatsapp_number,
          trigger_type: "AUTOMATIC",
          message_body: bodyText,
          delivery_status: "SKIPPED_OPT_OUT",
        });
        skipped++;
        continue;
      }

      const res = await sendWhatsAppCloudMessage({
        to: customer.whatsapp_number,
        type: "template",
        templateName: tpl.meta_template_name,
        languageCode: tpl.language_code,
        templateParameters: [vars.customer_name, vars.amount, vars.due_date],
      });

      if (res.ok && res.providerMessageId) {
        sent++;
        await admin.from("whatsapp_messages").insert({
          idempotency_key: idempotencyKey,
          customer_id: customer.id,
          invoice_id: inv.id,
          template_id: tpl.id,
          rule_id: rule.id,
          recipient_phone: customer.whatsapp_number,
          trigger_type: "AUTOMATIC",
          message_body: bodyText,
          provider_message_id: res.providerMessageId,
          delivery_status: "SENT",
          sent_at: new Date().toISOString(),
        });
      } else {
        failed++;
        await admin.from("whatsapp_messages").insert({
          idempotency_key: idempotencyKey,
          customer_id: customer.id,
          invoice_id: inv.id,
          template_id: tpl.id,
          rule_id: rule.id,
          recipient_phone: customer.whatsapp_number,
          trigger_type: "AUTOMATIC",
          message_body: bodyText,
          delivery_status: "FAILED",
          error_code: res.errorCode ?? "AUTO_SEND_FAILED",
          error_message: res.errorMessage ?? "Gagal kirim otomatis.",
        });
      }
    }
  }

  return NextResponse.json({ sent, failed, skipped });
}
