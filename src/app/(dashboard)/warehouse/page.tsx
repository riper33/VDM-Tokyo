import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import {
  WarehouseClient,
  type WarehouseItemRow,
  type WarehouseTxRow,
} from "@/components/warehouse/warehouse-client";

export const dynamic = "force-dynamic";

export default async function WarehousePage() {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "warehouse.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin (<code>warehouse.read</code>) untuk mengakses
        modul Warehouse.
      </div>
    );
  }

  const supabase = await createClient();
  const [itemsRes, txRes, catRes, supRes, custRes, techRes] = await Promise.all([
    supabase
      .from("warehouse_items")
      .select(
        `
        id, item_code, name, brand, model, serial_number, mac_address,
        stock_quantity, min_stock_threshold, unit, condition,
        storage_location, purchase_price, status, qr_code_value,
        warehouse_categories ( id, code, name ),
        suppliers ( id, supplier_code, name )
      `
      )
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase
      .from("warehouse_transactions")
      .select(
        `
        id, transaction_number, transaction_type, quantity,
        previous_quantity, new_quantity, from_location, to_location,
        usage_notes, transaction_date,
        warehouse_items ( item_code, name ),
        customers ( customer_code, full_name ),
        technicians ( technician_code, full_name )
      `
      )
      .order("transaction_date", { ascending: false })
      .limit(50),
    supabase.from("warehouse_categories").select("id, code, name").order("name"),
    supabase.from("suppliers").select("id, name").is("deleted_at", null).order("name"),
    supabase
      .from("customers")
      .select("id, customer_code, full_name")
      .is("deleted_at", null)
      .order("customer_code")
      .limit(200),
    supabase
      .from("technicians")
      .select("id, technician_code, full_name")
      .is("deleted_at", null)
      .order("full_name"),
  ]);

  return (
    <WarehouseClient
      items={(itemsRes.data ?? []) as unknown as WarehouseItemRow[]}
      transactions={(txRes.data ?? []) as unknown as WarehouseTxRow[]}
      categories={catRes.data ?? []}
      suppliers={supRes.data ?? []}
      customers={custRes.data ?? []}
      technicians={techRes.data ?? []}
      canWrite={hasPermission(session, "warehouse.write")}
    />
  );
}
