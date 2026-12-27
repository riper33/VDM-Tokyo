import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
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
  const ticketNumber = `TKT-VDM-${Date.now().toString().slice(-8)}`;
  const supabase = await createClient();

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
