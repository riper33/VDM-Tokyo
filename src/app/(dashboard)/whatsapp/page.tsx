import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { getWhatsAppEnv } from "@/lib/whatsapp/cloud-api";
import { WhatsAppCenterClient } from "@/components/whatsapp/whatsapp-center-client";
import type { OverdueRow } from "@/components/billing/overdue-client";

export const dynamic = "force-dynamic";

export default async function WhatsAppPage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "whatsapp.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>whatsapp.read</code>) untuk mengakses
        WhatsApp Center.
      </div>
    );
  }

  const supabase = await createClient();
  const [overdueRes, templatesRes, rulesRes, messagesRes] = await Promise.all([
    supabase
      .from("v_overdue_invoices")
      .select("*")
      .order("days_overdue", { ascending: false })
      .limit(100),
    supabase
      .from("whatsapp_templates")
      .select("*")
      .order("created_at", { ascending: false }),
    supabase
      .from("whatsapp_automation_rules")
      .select("*")
      .order("days_offset", { ascending: true }),
    supabase
      .from("whatsapp_messages")
      .select(
        "id, recipient_phone, trigger_type, provider_message_id, delivery_status, error_message, created_at"
      )
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  return (
    <WhatsAppCenterClient
      isConfigured={getWhatsAppEnv().isConfigured}
      overdueRows={(overdueRes.data ?? []) as OverdueRow[]}
      templates={templatesRes.data ?? []}
      rules={rulesRes.data ?? []}
      messages={messagesRes.data ?? []}
      canSend={hasPermission(session, "whatsapp.send")}
    />
  );
}
