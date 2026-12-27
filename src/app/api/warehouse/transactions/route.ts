import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { normalizeNullable } from "@/lib/validation/phase2";
import { WarehouseTransactionSchema } from "@/lib/validation/phase4_5";

export async function POST(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "warehouse.write")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Payload JSON tidak valid." }, { status: 400 });
  }

  const parsed = WarehouseTransactionSchema.safeParse(body);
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

  const { data: item, error: itemErr } = await supabase
    .from("warehouse_items")
    .select("id, item_code, name, stock_quantity, storage_location, status")
    .eq("id", d.item_id)
    .is("deleted_at", null)
    .maybeSingle();

  if (itemErr || !item) {
    return NextResponse.json({ error: "Perangkat tidak ditemukan." }, { status: 404 });
  }

  const prevQty = Number(item.stock_quantity);
  let newQty = prevQty;
  let nextStatus = item.status;

  if (d.transaction_type === "STOCK_IN") {
    newQty = prevQty + d.quantity;
  } else if (d.transaction_type === "STOCK_OUT") {
    if (d.quantity > prevQty) {
      return NextResponse.json(
        { error: `Stok tidak cukup. Tersedia: ${prevQty}.` },
        { status: 400 }
      );
    }
    newQty = prevQty - d.quantity;
    if (newQty === 0 && d.customer_id) nextStatus = "INSTALLED";
  } else if (d.transaction_type === "ADJUSTMENT" || d.transaction_type === "OPNAME") {
    newQty = d.quantity;
  }

  const txNumber = `WH-${d.transaction_type === "STOCK_IN" ? "IN" : d.transaction_type === "STOCK_OUT" ? "OUT" : "TX"}-${Date.now().toString().slice(-8)}`;

  const { data: tx, error: txErr } = await supabase
    .from("warehouse_transactions")
    .insert({
      transaction_number: txNumber,
      item_id: item.id,
      transaction_type: d.transaction_type,
      quantity: d.quantity,
      previous_quantity: prevQty,
      new_quantity: newQty,
      customer_id: d.customer_id ?? null,
      technician_id: d.technician_id ?? null,
      from_location: normalizeNullable(d.from_location) ?? item.storage_location,
      to_location: normalizeNullable(d.to_location),
      usage_notes: normalizeNullable(d.usage_notes),
      created_by: session.userId,
    })
    .select("*")
    .single();

  if (txErr) return NextResponse.json({ error: txErr.message }, { status: 500 });

  const updateItemPayload: Record<string, unknown> = {
    stock_quantity: newQty,
    status: nextStatus,
  };
  if (d.transaction_type === "TRANSFER" && normalizeNullable(d.to_location)) {
    updateItemPayload.storage_location = normalizeNullable(d.to_location);
  }

  await supabase
    .from("warehouse_items")
    .update(updateItemPayload)
    .eq("id", item.id);

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: `WAREHOUSE_${d.transaction_type}`,
    entityType: "warehouse_transactions",
    entityId: tx.id,
    oldValue: { stock_quantity: prevQty, storage_location: item.storage_location },
    newValue: { stock_quantity: newQty, transaction_number: txNumber },
  });

  return NextResponse.json({ transaction: tx, new_quantity: newQty }, { status: 201 });
}
