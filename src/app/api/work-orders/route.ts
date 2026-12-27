import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { normalizeNullable } from "@/lib/validation/phase2";
import { WorkOrderCreateSchema } from "@/lib/validation/phase4_5";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "technicians.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = WorkOrderCreateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data work order tidak lengkap atau tidak valid." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const workOrderNumber = `WO-VDM-${Date.now().toString().slice(-8)}`;
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("work_orders")
    .insert({
      work_order_number: workOrderNumber,
      order_type: d.order_type,
      customer_id: d.customer_id ?? null,
      technician_id: d.technician_id ?? null,
      scheduled_date: normalizeNullable(d.scheduled_date),
      status: d.technician_id && d.status === "PENDING" ? "ASSIGNED" : d.status,
      priority: d.priority,
      description: d.description,
      technician_notes: normalizeNullable(d.technician_notes),
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WORK_ORDER_CREATED",
    entityType: "work_orders",
    entityId: data.id,
    newValue: { work_order_number: workOrderNumber, order_type: d.order_type },
  });

  return NextResponse.json({ workOrder: data }, { status: 201 });
}
