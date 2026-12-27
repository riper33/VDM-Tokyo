import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { CancelInvoiceSchema } from "@/lib/validation/phase2";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "billing.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = CancelInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Alasan pembatalan wajib diisi." },
      { status: 400 }
    );
  }

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("invoices")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!existing) {
    return NextResponse.json({ error: "Invoice tidak ditemukan." }, { status: 404 });
  }
  if (existing.status === "PAID") {
    return NextResponse.json(
      { error: "Invoice yang sudah lunas tidak dapat dibatalkan." },
      { status: 400 }
    );
  }

  const { data, error } = await supabase
    .from("invoices")
    .update({
      status: "CANCELLED",
      cancelled_reason: parsed.data.reason,
      cancelled_by: session.userId,
      cancelled_at: new Date().toISOString(),
    })
    .eq("id", id)
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "INVOICE_CANCELLED",
    entityType: "invoices",
    entityId: id,
    oldValue: { status: existing.status, invoice_number: existing.invoice_number },
    newValue: { status: "CANCELLED", reason: parsed.data.reason },
  });

  return NextResponse.json({ invoice: data });
}
