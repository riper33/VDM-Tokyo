import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { CreatePaymentSchema, normalizeNullable } from "@/lib/validation/phase2";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "billing.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = CreatePaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues
          .map((i) => `${i.path.join(".")}: ${i.message}`)
          .join("; "),
      },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const supabase = await createClient();

  const { data: invoice } = await supabase
    .from("invoices")
    .select("id, customer_id, invoice_number, status, amount_due, amount_paid")
    .eq("id", d.invoice_id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!invoice) {
    return NextResponse.json({ error: "Invoice tidak ditemukan." }, { status: 404 });
  }
  if (invoice.status === "CANCELLED") {
    return NextResponse.json(
      { error: "Tidak dapat membayar invoice yang sudah dibatalkan." },
      { status: 400 }
    );
  }

  const paymentNumber = `PAY-VDM-${Date.now().toString().slice(-8)}`;

  const { data: payment, error } = await supabase
    .from("payments")
    .insert({
      payment_number: paymentNumber,
      invoice_id: invoice.id,
      customer_id: invoice.customer_id,
      payment_method_id: d.payment_method_id ?? null,
      amount: d.amount,
      payment_date: normalizeNullable(d.payment_date) ?? new Date().toISOString(),
      reference_number: normalizeNullable(d.reference_number),
      proof_storage_path: normalizeNullable(d.proof_storage_path),
      notes: normalizeNullable(d.notes),
      verification_status: "PENDING",
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  if (invoice.status === "UNPAID" || invoice.status === "OVERDUE") {
    await supabase
      .from("invoices")
      .update({ status: "PENDING" })
      .eq("id", invoice.id);
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "PAYMENT_RECORDED",
    entityType: "payments",
    entityId: payment.id,
    newValue: {
      payment_number: payment.payment_number,
      invoice_number: invoice.invoice_number,
      amount: payment.amount,
    },
  });

  return NextResponse.json({ payment }, { status: 201 });
}
