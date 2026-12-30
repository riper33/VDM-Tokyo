import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { csvEscapeCell } from "@/lib/validation/phase2";

export async function GET(request: NextRequest) {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (
    !hasPermission(session, "customers.write") &&
    !hasPermission(session, "reports.read")
  ) {
    return NextResponse.json(
      { error: "Akun Read-Only / Affiliate tidak diizinkan mengekspor data pelanggan." },
      { status: 403 }
    );
  }

  const sp = request.nextUrl.searchParams;
  const status = sp.get("status")?.trim() ?? "";
  const area = sp.get("area")?.trim() ?? "";

  const supabase = await createClient();
  let query = supabase
    .from("customers")
    .select("*")
    .is("deleted_at", null)
    .order("customer_code", { ascending: true });

  if (status) query = query.eq("customer_status", status);
  if (area) query = query.eq("area_zone", area);

  const { data, error } = await query;
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const headers = [
    "Customer ID",
    "Nama Pelanggan",
    "WhatsApp",
    "Alamat Pemasangan",
    "Wilayah",
    "Paket Internet",
    "Bandwidth",
    "Harga Bulanan",
    "Tgl Pemasangan",
    "Tgl Jatuh Tempo",
    "Status Pelanggan",
    "Status Pembayaran",
    "Serial Number",
    "MAC Address",
    "IP Address",
    "ODP/ODC",
    "Catatan",
  ];

  const rows = (data ?? []).map((c) =>
    [
      c.customer_code,
      c.full_name,
      c.whatsapp_number,
      c.installation_address,
      c.area_zone ?? "",
      c.package_name ?? "",
      c.bandwidth_label ?? "",
      c.monthly_price,
      c.installation_date ?? "",
      c.billing_due_day ?? "",
      c.customer_status,
      c.payment_status,
      c.device_serial_number ?? "",
      c.device_mac_address ?? "",
      c.ip_address ?? "",
      c.odp_odc_code ?? "",
      c.notes ?? "",
    ]
      .map(csvEscapeCell)
      .join(",")
  );

  // UTF-8 BOM makes Excel open Indonesian characters properly
  const csv = "\uFEFF" + [headers.map(csvEscapeCell).join(","), ...rows].join("\r\n");

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="vdm-tokyo-customers-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
