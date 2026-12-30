import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { createApprovalRequest, requiresApproval } from "@/lib/approvals";
import { normalizeNullable } from "@/lib/validation/phase2";
import { SupportTicketCreateSchema } from "@/lib/validation/phase4_5";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "tickets.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = SupportTicketCreateSchema.safeParse(body);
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

  if (requiresApproval(session)) {
    const cust = d.customer_id
      ? (
          await supabase
            .from("customers")
            .select("customer_code, full_name")
            .eq("id", d.customer_id)
            .maybeSingle()
        ).data
      : null;

    const req = await createApprovalRequest({
      request_type: "UNIT_EXCHANGE_TICKET",
      customer_id: d.customer_id ?? null,
      customer_code: cust?.customer_code ?? null,
      customer_name: cust?.full_name ?? null,
      summary: `Permintaan tukar/kendala: ${d.subject}`,
      payload: {
        category: d.category,
        priority: d.priority,
        subject: d.subject,
        description: d.description,
        assigned_technician_id: d.assigned_technician_id ?? null,
      },
      requested_by_id: session.userId,
      requested_by_name: session.fullName || session.email,
      requested_by_email: session.email,
      requested_by_role: session.roleCode,
    });

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "APPROVAL_REQUESTED_UNIT_EXCHANGE",
      entityType: "approvals",
      entityId: req.id,
      newValue: {
        customer_code: cust?.customer_code ?? null,
        category: d.category,
        subject: d.subject,
      },
    });

    return NextResponse.json(
      {
        pendingApproval: true,
        approval: req,
        message: "Permintaan penukaran unit dikirim dan menunggu persetujuan Admin Staf.",
      },
      { status: 202 }
    );
  }

  const ticketNumber = `TKT-VDM-${Date.now().toString().slice(-8)}`;

  const { data, error } = await supabase
    .from("support_tickets")
    .insert({
      ticket_number: ticketNumber,
      customer_id: d.customer_id ?? null,
      category: d.category,
      priority: d.priority,
      status: d.status,
      subject: d.subject,
      description: d.description,
      assigned_technician_id: d.assigned_technician_id ?? null,
      resolution_notes: normalizeNullable(d.resolution_notes),
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "SUPPORT_TICKET_CREATED",
    entityType: "support_tickets",
    entityId: data.id,
    newValue: { ticket_number: ticketNumber, category: d.category, priority: d.priority },
  });

  return NextResponse.json({ ticket: data }, { status: 201 });
}
