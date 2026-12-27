import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { UpdateRuleSchema } from "@/lib/validation/phase3";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "whatsapp.send")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = UpdateRuleSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Pengaturan aturan tidak valid." }, { status: 400 });
  }

  const supabase = await createClient();
  const payload: Record<string, unknown> = {
    is_enabled: parsed.data.is_enabled,
  };
  if (parsed.data.send_window_start) {
    payload.send_window_start = parsed.data.send_window_start;
  }
  if (parsed.data.send_window_end) {
    payload.send_window_end = parsed.data.send_window_end;
  }
  if (parsed.data.template_id !== undefined) {
    payload.template_id = parsed.data.template_id;
  }

  const { data, error } = await supabase
    .from("whatsapp_automation_rules")
    .update(payload)
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WHATSAPP_RULE_UPDATED",
    entityType: "whatsapp_automation_rules",
    entityId: id,
    newValue: payload,
  });

  return NextResponse.json({ rule: data });
}
