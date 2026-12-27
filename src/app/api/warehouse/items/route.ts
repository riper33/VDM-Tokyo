import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";
import { normalizeNullable } from "@/lib/validation/phase2";
import { WarehouseItemCreateSchema } from "@/lib/validation/phase4_5";

export async function GET() {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "warehouse.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("warehouse_items")
    .select(
      `
      *,
      warehouse_categories ( id, code, name ),
      suppliers ( id, supplier_code, name )
    `
    )
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(300);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ items: data ?? [] });
}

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

  const parsed = WarehouseItemCreateSchema.safeParse(body);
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
  const qrValue = `VDM-WH:${d.item_code}`;

  const { data, error } = await supabase
    .from("warehouse_items")
    .insert({
      item_code: d.item_code,
      name: d.name,
      category_id: d.category_id ?? null,
      brand: normalizeNullable(d.brand),
      model: normalizeNullable(d.model),
      serial_number: normalizeNullable(d.serial_number),
      mac_address: normalizeNullable(d.mac_address),
      stock_quantity: d.stock_quantity,
      min_stock_threshold: d.min_stock_threshold,
      unit: d.unit,
      condition: d.condition,
      storage_location: normalizeNullable(d.storage_location),
      purchase_price: d.purchase_price,
      supplier_id: d.supplier_id ?? null,
      purchase_date: normalizeNullable(d.purchase_date),
      status: d.status,
      qr_code_value: qrValue,
      notes: normalizeNullable(d.notes),
    })
    .select(
      `
      *,
      warehouse_categories ( id, code, name ),
      suppliers ( id, supplier_code, name )
    `
    )
    .single();

  if (error) {
    const status = error.code === "23505" ? 409 : 500;
    return NextResponse.json(
      {
        error:
          error.code === "23505"
            ? "Item ID atau Serial Number sudah terdaftar."
            : error.message,
      },
      { status }
    );
  }

  await writeAuditLog({
    actorId: session.userId,
    actorEmail: session.email,
    action: "WAREHOUSE_ITEM_CREATED",
    entityType: "warehouse_items",
    entityId: data.id,
    newValue: {
      item_code: data.item_code,
      name: data.name,
      stock_quantity: data.stock_quantity,
    },
  });

  return NextResponse.json({ item: data }, { status: 201 });
}
