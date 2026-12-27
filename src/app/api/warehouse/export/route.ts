import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { csvEscapeCell } from "@/lib/validation/phase2";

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
      item_code, name, brand, model, serial_number, mac_address,
      stock_quantity, min_stock_threshold, unit, condition,
      storage_location, purchase_price, purchase_date, status, qr_code_value,
      warehouse_categories ( name ),
      suppliers ( name )
    `
    )
    .is("deleted_at", null)
    .order("item_code");

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const headers = [
    "Item ID",
    "Nama Perangkat",
    "Kategori",
    "Brand",
    "Model",
    "Serial Number",
    "MAC Address",
    "Stok",
    "Min Stok",
    "Unit",
    "Kondisi",
    "Lokasi",
    "Harga Beli",
    "Supplier",
    "Status",
    "QR Code",
  ];

  const rows = (data ?? []).map((item) => {
    const cat = item.warehouse_categories as { name: string } | null;
    const sup = item.suppliers as { name: string } | null;
    return [
      item.item_code,
      item.name,
      cat?.name ?? "",
      item.brand ?? "",
      item.model ?? "",
      item.serial_number ?? "",
      item.mac_address ?? "",
      item.stock_quantity,
      item.min_stock_threshold,
      item.unit,
      item.condition,
      item.storage_location ?? "",
      item.purchase_price,
      sup?.name ?? "",
      item.status,
      item.qr_code_value ?? "",
    ]
      .map(csvEscapeCell)
      .join(",");
  });

  const csv = "\uFEFF" + [headers.map(csvEscapeCell).join(","), ...rows].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vdm-tokyo-warehouse-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
