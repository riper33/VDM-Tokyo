import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { GenerateInvoicesSchema } from "@/lib/validation/phase2";

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "billing.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const status = request.nextUrl.searchParams.get("status")?.trim() ?? "";
  const supabase = await createClient();
  let query = supabase
    .from("invoices")
    .select(
      `
      *,
      customers ( id, customer_code, full_name, whatsapp_number, package_name )
    `
    )
    .is("deleted_at", null)
    .order("due_date", { ascending: false })
    .limit(200);

  if (status) query = query.eq("status", status);

  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ invoices: data ?? [] });
}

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

  const parsed = GenerateInvoicesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Parameter tahun/bulan tidak valid." },
      { status: 400 }
    );
  }

  const { year, month, due_day_override } = parsed.data;
  const periodStart = `${year}-${String(month).padStart(2, "0")}-01`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const periodEnd = `${year}-${String(month).padStart(2, "0")}-${String(lastDay).padStart(2, "0")}`;
  const ym = `${year}${String(month).padStart(2, "0")}`;

  const supabase = await createClient();

  const [{ data: activeCustomers, error: custErr }, { data: existingInvoices }] =
    await Promise.all([
      supabase
        .from("customers")
        .select("id, customer_code, full_name, monthly_price, billing_due_day")
        .eq("customer_status", "ACTIVE")
        .is("deleted_at", null),
      supabase
        .from("invoices")
        .select("customer_id, invoice_number")
        .eq("billing_period_start", periodStart)
        .is("deleted_at", null),
    ]);

  if (custErr) {
    return NextResponse.json({ error: custErr.message }, { status: 500 });
  }

  const alreadyBilled = new Set(
    (existingInvoices ?? []).map((i) => i.customer_id)
  );
  let seq = (existingInvoices ?? []).length;

  const toInsert = (activeCustomers ?? [])
    .filter((c) => !alreadyBilled.has(c.id) && Number(c.monthly_price) > 0)
    .map((c) => {
      seq++;
      const dueDay = Math.min(
        Math.max(due_day_override ?? c.billing_due_day ?? 10, 1),
        lastDay
      );
      const dueDate = `${year}-${String(month).padStart(2, "0")}-${String(dueDay).padStart(2, "0")}`;
      const isAlreadyPastDue = dueDate < new Date().toISOString().slice(0, 10);

      return {
        invoice_number: `INV-VDM-${ym}-${String(seq).padStart(4, "0")}`,
        customer_id: c.id,
        billing_period_start: periodStart,
        billing_period_end: periodEnd,
        issue_date: new Date().toISOString().slice(0, 10),
        due_date: dueDate,
        amount_due: c.monthly_price,
        amount_paid: 0,
        status: isAlreadyPastDue ? "OVERDUE" : "UNPAID",
        created_by: session.userId,
      };
    });

  if (toInsert.length === 0) {
    return NextResponse.json({
      createdCount: 0,
      skippedCount: (activeCustomers ?? []).length,
      message:
        "Tidak ada invoice baru yang dibuat (semua pelanggan aktif sudah memiliki tagihan periode ini atau belum ada pelanggan aktif).",
    });
  }

  const { data: created, error: insertErr } = await supabase
    .from("invoices")
    .insert(toInsert)
    .select("*");

  if (insertErr) {
    return NextResponse.json({ error: insertErr.message }, { status: 500 });
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "INVOICES_GENERATED",
    entityType: "invoices",
    newValue: {
      period: ym,
      createdCount: (created ?? []).length,
    },
  });

  return NextResponse.json(
    {
      createdCount: (created ?? []).length,
      skippedCount: alreadyBilled.size,
      invoices: created ?? [],
    },
    { status: 201 }
  );
}
