import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { createApprovalRequest, requiresApproval } from "@/lib/approvals";

const ManualInvoiceSchema = z.object({
  customer_id: z.string().uuid("Pelanggan wajib dipilih."),
  amount_due: z.number().positive("Nominal tagihan harus lebih dari 0."),
  due_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid."),
  notes: z.string().max(300).optional(),
  mark_paid: z.boolean().optional(),
  payment_method_id: z.string().uuid().optional().nullable(),
  payment_method_label: z.string().max(100).optional().nullable(),
  reference_number: z.string().max(120).optional(),
  proof_storage_path: z.string().max(300).optional().nullable(),
});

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

  const parsed = ManualInvoiceSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Data invoice tidak valid." },
      { status: 400 }
    );
  }

  const {
    customer_id,
    amount_due,
    due_date,
    notes,
    mark_paid,
    payment_method_id,
    payment_method_label,
    reference_number,
    proof_storage_path,
  } = parsed.data;

  const supabase = await createClient();
  const { data: customer, error: custErr } = await supabase
    .from("customers")
    .select("id, customer_code, full_name")
    .eq("id", customer_id)
    .is("deleted_at", null)
    .maybeSingle();

  if (custErr || !customer) {
    return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
  }

  if (requiresApproval(session)) {
    const req = await createApprovalRequest({
      request_type: "PAYMENT_INPUT",
      customer_id,
      customer_code: customer.customer_code,
      customer_name: customer.full_name,
      summary: `Input pembayaran ¥${amount_due} (${payment_method_label ?? "—"}) untuk ${customer.full_name}`,
      payload: {
        amount_due,
        due_date,
        mark_paid: Boolean(mark_paid),
        payment_method_label: payment_method_label ?? null,
        reference_number: reference_number?.trim() || null,
        notes: notes?.trim() || null,
        proof_storage_path: proof_storage_path?.trim() || null,
      },
      requested_by_id: session.userId,
      requested_by_name: session.fullName || session.email,
      requested_by_email: session.email,
      requested_by_role: session.roleCode,
    });

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "APPROVAL_REQUESTED_PAYMENT_INPUT",
      entityType: "approvals",
      entityId: req.id,
      newValue: {
        customer_code: customer.customer_code,
        amount_due,
        payment_method_label: payment_method_label ?? null,
      },
    });

    return NextResponse.json({
      pendingApproval: true,
      approval: req,
      message: "Input pembayaran dikirim dan menunggu persetujuan Admin Staf.",
    });
  }

  const now = new Date();
  const todayIso = now.toISOString().slice(0, 10);
  const ym = due_date.slice(0, 7).replace("-", "");
  const suffix = String(Math.floor(1000 + Math.random() * 9000));
  const invoiceNumber = `INV-VDM-${ym}-${suffix}`;
  const periodStart = `${due_date.slice(0, 7)}-01`;
  const [y, m] = due_date.slice(0, 7).split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const periodEnd = `${due_date.slice(0, 7)}-${String(lastDay).padStart(2, "0")}`;

  const isPaidNow = Boolean(mark_paid);
  const status = isPaidNow
    ? "PAID"
    : due_date < todayIso
      ? "OVERDUE"
      : "UNPAID";

  const { data: invoice, error: invErr } = await supabase
    .from("invoices")
    .insert({
      invoice_number: invoiceNumber,
      customer_id,
      billing_period_start: periodStart,
      billing_period_end: periodEnd,
      issue_date: todayIso,
      due_date,
      amount_due,
      amount_paid: isPaidNow ? amount_due : 0,
      status,
      notes: notes?.trim() || null,
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (invErr || !invoice) {
    return NextResponse.json(
      { error: invErr?.message ?? "Gagal membuat invoice." },
      { status: 500 }
    );
  }

  if (isPaidNow) {
    const payNumber = `PAY-VDM-${ym}-${suffix}`;
    await supabase.from("payments").insert({
      payment_number: payNumber,
      invoice_id: invoice.id,
      customer_id,
      payment_method_id: payment_method_id || null,
      amount: amount_due,
      payment_date: now.toISOString(),
      reference_number: reference_number?.trim() || null,
      proof_storage_path: proof_storage_path?.trim() || null,
      notes: [
        payment_method_label ? `Metode: ${payment_method_label}` : null,
        notes?.trim() || "Pembayaran dicatat langsung saat buat invoice",
      ]
        .filter(Boolean)
        .join(" | "),
      verification_status: "VERIFIED",
      verified_by: session.userId,
      verified_at: now.toISOString(),
      created_by: session.userId,
    });

    await supabase
      .from("customers")
      .update({ payment_status: "PAID" })
      .eq("id", customer_id);
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: isPaidNow ? "invoice.manual_paid_create" : "invoice.manual_create",
    entityType: "invoices",
    entityId: invoice.id,
    newValue: {
      invoice_number: invoiceNumber,
      customer_code: customer.customer_code,
      amount_due,
      status,
    },
  });

  return NextResponse.json({ ok: true, invoice });
}
