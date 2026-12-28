import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { csvEscapeCell } from "@/lib/validation/phase2";

const ALLOWED_TYPES = new Set([
  "customers",
  "revenue",
  "payments",
  "overdue",
  "warehouse",
  "stock_movement",
  "technicians",
  "installations",
  "tickets",
  "whatsapp",
  "sync",
]);

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasPermission(session, "reports.read")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const sp = request.nextUrl.searchParams;
  const type = sp.get("type") ?? "customers";
  const format = (sp.get("format") ?? "csv").toLowerCase();
  const from = sp.get("from")?.trim() || "";
  const to = sp.get("to")?.trim() || "";

  if (!ALLOWED_TYPES.has(type)) {
    return NextResponse.json({ error: "Jenis laporan tidak dikenal." }, { status: 400 });
  }

  const supabase = await createClient();
  let headers: string[] = [];
  let rows: unknown[][] = [];

  if (type === "customers") {
    let q = supabase
      .from("customers")
      .select("customer_code, full_name, whatsapp_number, area_zone, package_name, installation_date, customer_status, payment_status")
      .is("deleted_at", null)
      .order("installation_date", { ascending: false, nullsFirst: false });
    if (from) q = q.gte("installation_date", from);
    if (to) q = q.lte("installation_date", to);
    const { data } = await q.limit(format === "json" ? 2000 : 20000);
    headers = ["SMARTPIT / ID", "Nama", "WhatsApp", "Bulan Order", "Paket", "Tgl Order", "Status", "Pembayaran"];
    rows = (data ?? []).map((r) => [r.customer_code, r.full_name, r.whatsapp_number, r.area_zone, r.package_name, r.installation_date, r.customer_status, r.payment_status]);
  } else if (type === "revenue" || type === "overdue") {
    let q = supabase
      .from("invoices")
      .select("invoice_number, billing_period_start, due_date, amount_due, amount_paid, status")
      .is("deleted_at", null)
      .order("due_date", { ascending: false });
    if (type === "overdue") q = q.eq("status", "OVERDUE");
    if (from) q = q.gte("due_date", from);
    if (to) q = q.lte("due_date", to);
    const { data } = await q;
    headers = ["Invoice", "Periode", "Jatuh Tempo", "Tagihan", "Dibayar", "Status"];
    rows = (data ?? []).map((r) => [r.invoice_number, r.billing_period_start, r.due_date, r.amount_due, r.amount_paid, r.status]);
  } else if (type === "payments") {
    let q = supabase
      .from("payments")
      .select("payment_number, amount, payment_date, verification_status, reference_number")
      .order("payment_date", { ascending: false });
    if (from) q = q.gte("payment_date", from);
    if (to) q = q.lte("payment_date", `${to}T23:59:59Z`);
    const { data } = await q;
    headers = ["No Pembayaran", "Nominal", "Tanggal", "Status Verifikasi", "Referensi"];
    rows = (data ?? []).map((r) => [r.payment_number, r.amount, r.payment_date, r.verification_status, r.reference_number]);
  } else if (type === "warehouse") {
    const { data } = await supabase
      .from("warehouse_items")
      .select("item_code, name, brand, serial_number, stock_quantity, min_stock_threshold, status, storage_location, purchase_price")
      .is("deleted_at", null)
      .order("item_code");
    headers = ["Item ID", "Nama", "Brand", "SN", "Stok", "Min Stok", "Status", "Lokasi", "Harga Beli"];
    rows = (data ?? []).map((r) => [r.item_code, r.name, r.brand, r.serial_number, r.stock_quantity, r.min_stock_threshold, r.status, r.storage_location, r.purchase_price]);
  } else if (type === "stock_movement") {
    let q = supabase
      .from("warehouse_transactions")
      .select("transaction_number, transaction_type, quantity, previous_quantity, new_quantity, transaction_date, usage_notes")
      .order("transaction_date", { ascending: false });
    if (from) q = q.gte("transaction_date", from);
    if (to) q = q.lte("transaction_date", `${to}T23:59:59Z`);
    const { data } = await q;
    headers = ["No Transaksi", "Tipe", "Jumlah", "Stok Awal", "Stok Akhir", "Tanggal", "Catatan"];
    rows = (data ?? []).map((r) => [r.transaction_number, r.transaction_type, r.quantity, r.previous_quantity, r.new_quantity, r.transaction_date, r.usage_notes]);
  } else if (type === "technicians") {
    const { data } = await supabase
      .from("technicians")
      .select("technician_code, full_name, whatsapp_number, work_area, status")
      .is("deleted_at", null)
      .order("full_name");
    headers = ["Technician ID", "Nama", "WhatsApp", "Wilayah", "Status"];
    rows = (data ?? []).map((r) => [r.technician_code, r.full_name, r.whatsapp_number, r.work_area, r.status]);
  } else if (type === "installations") {
    const { data } = await supabase
      .from("work_orders")
      .select("work_order_number, order_type, scheduled_date, status, priority, description")
      .eq("order_type", "INSTALLATION")
      .is("deleted_at", null)
      .order("created_at", { ascending: false });
    headers = ["No WO", "Tipe", "Jadwal", "Status", "Prioritas", "Deskripsi"];
    rows = (data ?? []).map((r) => [r.work_order_number, r.order_type, r.scheduled_date, r.status, r.priority, r.description]);
  } else if (type === "tickets") {
    let q = supabase
      .from("support_tickets")
      .select("ticket_number, category, priority, status, subject, reported_at, resolved_at")
      .is("deleted_at", null)
      .order("reported_at", { ascending: false });
    if (from) q = q.gte("reported_at", from);
    if (to) q = q.lte("reported_at", `${to}T23:59:59Z`);
    const { data } = await q;
    headers = ["No Tiket", "Kategori", "Prioritas", "Status", "Subjek", "Dilaporkan", "Selesai"];
    rows = (data ?? []).map((r) => [r.ticket_number, r.category, r.priority, r.status, r.subject, r.reported_at, r.resolved_at]);
  } else if (type === "whatsapp") {
    let q = supabase
      .from("whatsapp_messages")
      .select("recipient_phone, trigger_type, delivery_status, provider_message_id, created_at, error_message")
      .order("created_at", { ascending: false });
    if (from) q = q.gte("created_at", from);
    if (to) q = q.lte("created_at", `${to}T23:59:59Z`);
    const { data } = await q;
    headers = ["Nomor Tujuan", "Trigger", "Status", "Message ID", "Waktu", "Error"];
    rows = (data ?? []).map((r) => [r.recipient_phone, r.trigger_type, r.delivery_status, r.provider_message_id, r.created_at, r.error_message]);
  } else if (type === "sync") {
    const { data } = await supabase
      .from("synchronization_logs")
      .select("sync_mode, trigger_type, status, total_spreadsheet_rows, total_supabase_rows, records_inserted, records_updated, records_failed, started_at")
      .order("started_at", { ascending: false });
    headers = ["Mode", "Trigger", "Status", "Sheet Rows", "Supabase Rows", "Inserted", "Updated", "Failed", "Waktu"];
    rows = (data ?? []).map((r) => [r.sync_mode, r.trigger_type, r.status, r.total_spreadsheet_rows, r.total_supabase_rows, r.records_inserted, r.records_updated, r.records_failed, r.started_at]);
  }

  if (format === "json") {
    return NextResponse.json(
      {
        type,
        from: from || null,
        to: to || null,
        headers,
        rows,
        total: rows.length,
        generatedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  }

  const csv =
    "\uFEFF" +
    [
      headers.map(csvEscapeCell).join(","),
      ...rows.map((line) => line.map(csvEscapeCell).join(",")),
    ].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vdm-tokyo-report-${type}-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
