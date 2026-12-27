import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { VerifyPaymentSchema } from "@/lib/validation/phase2";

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

  const parsed = VerifyPaymentSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Keputusan verifikasi tidak valid." }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: payment } = await supabase
    .from("payments")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (!payment) {
    return NextResponse.json({ error: "Pembayaran tidak ditemukan." }, { status: 404 });
  }

  const { data: updatedPayment, error: payErr } = await supabase
    .from("payments")
    .update({
      verification_status: parsed.data.decision,
      verified_by: session.userId,
      verified_at: new Date().toISOString(),
      notes: parsed.data.notes ?? payment.notes,
    })
    .eq("id", id)
    .select("*")
    .single();

  if (payErr) return NextResponse.json({ error: payErr.message }, { status: 500 });

  // Recalculate invoice amount_paid and status from all verified payments
  const [{ data: invoice }, { data: verifiedPayments }] = await Promise.all([
    supabase
      .from("invoices")
      .select("id, customer_id, amount_due, due_date, status")
      .eq("id", payment.invoice_id)
      .single(),
    supabase
      .from("payments")
      .select("amount")
      .eq("invoice_id", payment.invoice_id)
      .eq("verification_status", "VERIFIED"),
  ]);

  if (invoice && invoice.status !== "CANCELLED") {
    const totalPaid = (verifiedPayments ?? []).reduce(
      (sum, p) => sum + Number(p.amount),
      0
    );
    const amountDue = Number(invoice.amount_due);
    const today = new Date().toISOString().slice(0, 10);

    let nextInvoiceStatus = invoice.status;
    let nextCustomerPayStatus = "UNPAID";

    if (totalPaid >= amountDue) {
      nextInvoiceStatus = "PAID";
      nextCustomerPayStatus = "PAID";
    } else if (totalPaid > 0) {
      nextInvoiceStatus = "PARTIALLY_PAID";
      nextCustomerPayStatus = "PARTIALLY_PAID";
    } else if (invoice.due_date < today) {
      nextInvoiceStatus = "OVERDUE";
      nextCustomerPayStatus = "OVERDUE";
    } else {
      nextInvoiceStatus = "UNPAID";
      nextCustomerPayStatus = "UNPAID";
    }

    await Promise.all([
      supabase
        .from("invoices")
        .update({
          amount_paid: totalPaid,
          status: nextInvoiceStatus,
        })
        .eq("id", invoice.id),
      supabase
        .from("customers")
        .update({ payment_status: nextCustomerPayStatus })
        .eq("id", invoice.customer_id),
    ]);
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: `PAYMENT_${parsed.data.decision}`,
    entityType: "payments",
    entityId: id,
    oldValue: { verification_status: payment.verification_status },
    newValue: { verification_status: parsed.data.decision, notes: parsed.data.notes },
  });

  return NextResponse.json({ payment: updatedPayment });
}
