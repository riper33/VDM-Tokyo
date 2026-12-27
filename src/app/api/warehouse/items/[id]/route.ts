import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { normalizeNullable } from "@/lib/validation/phase2";
import { WarehouseItemUpdateSchema } from "@/lib/validation/phase4_5";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "warehouse.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = WarehouseItemUpdateSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Data pembaruan perangkat tidak valid." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const payload: Record<string, unknown> = {};
  if (d.name !== undefined) payload.name = d.name;
  if (d.category_id !== undefined) payload.category_id = d.category_id;
  if (d.brand !== undefined) payload.brand = normalizeNullable(d.brand);
  if (d.model !== undefined) payload.model = normalizeNullable(d.model);
  if (d.serial_number !== undefined) payload.serial_number = normalizeNullable(d.serial_number);
  if (d.mac_address !== undefined) payload.mac_address = normalizeNullable(d.mac_address);
  if (d.min_stock_threshold !== undefined) payload.min_stock_threshold = d.min_stock_threshold;
  if (d.unit !== undefined) payload.unit = d.unit;
  if (d.condition !== undefined) payload.condition = d.condition;
  if (d.storage_location !== undefined) payload.storage_location = normalizeNullable(d.storage_location);
  if (d.purchase_price !== undefined) payload.purchase_price = d.purchase_price;
  if (d.supplier_id !== undefined) payload.supplier_id = d.supplier_id;
  if (d.purchase_date !== undefined) payload.purchase_date = normalizeNullable(d.purchase_date);
  if (d.status !== undefined) payload.status = d.status;
  if (d.notes !== undefined) payload.notes = normalizeNullable(d.notes);

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("warehouse_items")
    .update(payload)
    .eq("id", id)
    .is("deleted_at", null)
    .select(
      `
      *,
      warehouse_categories ( id, code, name ),
      suppliers ( id, supplier_code, name )
    `
    )
    .single();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WAREHOUSE_ITEM_UPDATED",
    entityType: "warehouse_items",
    entityId: id,
    newValue: payload,
  });

  return NextResponse.json({ item: data });
}
