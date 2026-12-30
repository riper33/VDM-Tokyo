import { createHash } from "crypto";
import { z } from "zod";

const CustomerStatusEnum = z.enum([
  "ACTIVE",
  "INACTIVE",
  "SUSPENDED",
  "PENDING_INSTALL",
  "ARCHIVED",
]);

const PaymentStatusEnum = z.enum([
  "PAID",
  "UNPAID",
  "OVERDUE",
  "PARTIALLY_PAID",
  "PENDING",
]);

export const SheetCustomerSchema = z.object({
  customer_code: z.string().min(1, "customer_code wajib diisi"),
  full_name: z.string().min(1, "full_name wajib diisi"),
  whatsapp_number: z.string().min(1, "whatsapp_number wajib diisi"),
  installation_address: z.string().min(1, "installation_address wajib diisi"),
  area_zone: z.string().nullable(),
  package_name: z.string().nullable(),
  bandwidth_label: z.string().nullable(),
  monthly_price: z.number().nonnegative(),
  installation_date: z.string().nullable(),
  billing_due_day: z.number().int().min(1).max(31).nullable(),
  next_due_date: z.string().nullable(),
  customer_status: CustomerStatusEnum,
  payment_status: PaymentStatusEnum,
  device_serial_number: z.string().nullable(),
  device_mac_address: z.string().nullable(),
  ip_address: z.string().nullable(),
  odp_odc_code: z.string().nullable(),
  notes: z.string().nullable(),
  source_updated_at: z.string().nullable(),
});

export type NormalizedSheetCustomer = z.infer<typeof SheetCustomerSchema>;

function normalizeHeader(header: string): string {
  return header
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function getValue(
  record: Record<string, string>,
  aliases: string[]
): string {
  for (const key of aliases) {
    const val = record[key];
    if (val !== undefined && val.trim() !== "") return val.trim();
  }
  return "";
}

function parsePrice(raw: string): number {
  if (!raw) return 0;
  const cleaned = raw.replace(/[^\d.,-]/g, "").replace(/\./g, "").replace(",", ".");
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

function parseDateIso(raw: string): string | null {
  if (!raw) return null;
  // Support M/D/YYYY from Google Sheets (e.g. 12/1/2026)
  const mdy = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mdy) {
    const month = mdy[1].padStart(2, "0");
    const day = mdy[2].padStart(2, "0");
    return `${mdy[3]}-${month}-${day}`;
  }
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function parseTimestampIso(raw: string): string | null {
  if (!raw) return null;
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString();
}

function normalizeCustomerStatus(
  raw: string
): z.infer<typeof CustomerStatusEnum> {
  const v = raw.trim().toUpperCase().replace(/\s+/g, "_");
  if (
    v === "AKTIF" ||
    v === "ACTIVE" ||
    v === "TERKIRIM" ||
    v === "DIKIRIM"
  ) {
    return "ACTIVE";
  }
  if (
    v === "KEMBALI_KE_KANTOR" ||
    v === "RETURN" ||
    v === "RETUR" ||
    v === "CANCEL" ||
    v === "CANCELLED"
  ) {
    return "INACTIVE";
  }
  if (v === "NONAKTIF" || v === "TIDAK_AKTIF" || v === "INACTIVE") {
    return "INACTIVE";
  }
  if (v === "SUSPEND" || v === "SUSPENDED" || v === "ISOLIR") {
    return "SUSPENDED";
  }
  if (v === "PENDING" || v === "PENDING_INSTALL") return "PENDING_INSTALL";
  if (v === "ARCHIVED" || v === "ARSIP") return "ARCHIVED";
  return "ACTIVE";
}

function normalizePaymentStatus(
  raw: string,
  billingFlags: string[]
): z.infer<typeof PaymentStatusEnum> {
  const v = raw.trim().toUpperCase().replace(/\s+/g, "_");
  if (v === "LUNAS" || v === "PAID") return "PAID";
  if (v === "BELUM_BAYAR" || v === "UNPAID") return "UNPAID";
  if (v === "TERLAMBAT" || v === "OVERDUE" || v === "TUNGGAKAN") return "OVERDUE";
  if (v === "SEBAGIAN" || v === "PARTIAL" || v === "PARTIALLY_PAID") {
    return "PARTIALLY_PAID";
  }
  if (v === "PENDING") return "PENDING";

  // Infer from month checkbox columns (Jan 2027 .. Apr 2027) if present
  if (billingFlags.some((f) => f === "TRUE")) return "PAID";
  return "UNPAID";
}

export function rowToRawObject(
  headers: string[],
  row: string[],
  tabName?: string
): Record<string, string> {
  const obj: Record<string, string> = {};
  headers.forEach((h, idx) => {
    const key = normalizeHeader(h);
    if (key) obj[key] = (row[idx] ?? "").toString().trim();
  });
  if (tabName) obj._sheet_tab = tabName;
  return obj;
}

function cleanCode(val: string): string {
  return val
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u00A0]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function mapRawObjectToCustomer(
  raw: Record<string, string>
):
  | { ok: true; data: NormalizedSheetCustomer; checksum: string }
  | { ok: false; error: string; externalId: string | null } {
  const sheetTab = raw._sheet_tab || "";

  // Real sheet uses SMARTPIT as unique account ID; fallback to customer_id / tab+no
  const smartpit = cleanCode(getValue(raw, ["smartpit"]));
  const rowNo = cleanCode(getValue(raw, ["no"]));
  const explicitCode = cleanCode(
    getValue(raw, [
      "customer_id",
      "customer_code",
      "id_pelanggan",
      "kode_pelanggan",
    ])
  );
  const customerCode =
    explicitCode ||
    smartpit ||
    (sheetTab && rowNo ? `${cleanCode(sheetTab).replace(/\s+/g, "-")}-${rowNo}` : "");

  const phoneRaw = getValue(raw, [
    "whatsapp_number",
    "nomor_whatsapp",
    "partner_no_wa",
    "no_wa",
    "whatsapp",
    "phone",
    "partner",
  ]);
  const cleanedPhone = phoneRaw
    ? phoneRaw.replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\u00A0\s\u2010-\u2015]/g, "")
    : "-";

  const email = getValue(raw, ["email"]);
  const msnNumber = getValue(raw, ["nomor_msn", "msn"]);
  const trackingNumber = getValue(raw, ["tracking_number", "resi", "no_resi"]);
  const deliveryStatus = getValue(raw, ["status_pengiriman"]);

  const billingFlags = Object.entries(raw)
    .filter(([k]) => /^(jan|feb|mar|apr|mei|may|jun|jul|agu|aug|sep|okt|oct|nov|des|dec)_\d{4}$/.test(k))
    .map(([, v]) => v.toUpperCase());

  const orderDate = parseDateIso(
    getValue(raw, [
      "installation_date",
      "tanggal_pemasangan",
      "tgl_pasang",
      "tanggal_order",
      "tgl_order",
    ])
  );

  // Derive billing cycle day from order date (matches sheet legend: 26-5, 6-15, 16-25)
  let billingDueDay: number | null = null;
  const dueDayRaw = getValue(raw, [
    "billing_due_day",
    "tanggal_jatuh_tempo",
    "tgl_jatuh_tempo",
  ]);
  if (dueDayRaw && Number.isInteger(Number(dueDayRaw))) {
    billingDueDay = Number(dueDayRaw);
  } else if (orderDate) {
    const day = Number(orderDate.slice(8, 10));
    if (day >= 26 || day <= 5) billingDueDay = 5;
    else if (day >= 6 && day <= 15) billingDueDay = 15;
    else billingDueDay = 25;
  }

  const packageName =
    getValue(raw, ["package_name", "paket_internet", "paket", "package"]) ||
    null;

  const extraNotes = [
    sheetTab ? `Sheet: ${sheetTab}` : null,
    email ? `Email: ${email}` : null,
    msnNumber ? `MSN: ${msnNumber}` : null,
    trackingNumber ? `Tracking: ${trackingNumber}` : null,
    deliveryStatus ? `Pengiriman: ${deliveryStatus}` : null,
    getValue(raw, ["notes", "catatan_tambahan", "catatan"]) || null,
  ]
    .filter(Boolean)
    .join(" | ");

  const candidate = {
    customer_code: customerCode,
    full_name: getValue(raw, ["full_name", "nama_pelanggan", "nama", "name"]),
    whatsapp_number: cleanedPhone,
    installation_address:
      getValue(raw, [
        "installation_address",
        "alamat_pemasangan",
        "alamat",
        "address",
      ]) || (sheetTab ? `Order ${sheetTab}` : "Japan / Partner MUR"),
    area_zone:
      getValue(raw, ["area_zone", "wilayah", "area", "zone"]) ||
      sheetTab ||
      null,
    package_name: packageName,
    bandwidth_label:
      getValue(raw, ["bandwidth_label", "bandwidth", "kecepatan"]) ||
      packageName,
    monthly_price: parsePrice(
      getValue(raw, ["monthly_price", "harga_bulanan", "harga", "price"])
    ),
    installation_date: orderDate,
    billing_due_day: billingDueDay,
    next_due_date: parseDateIso(
      getValue(raw, ["next_due_date", "jatuh_tempo_berikutnya", "due_date"])
    ),
    customer_status: normalizeCustomerStatus(
      getValue(raw, ["customer_status", "status_pelanggan", "status_pengiriman", "status"])
    ),
    payment_status: normalizePaymentStatus(
      getValue(raw, ["payment_status", "status_pembayaran"]),
      billingFlags
    ),
    device_serial_number:
      smartpit ||
      getValue(raw, ["device_serial_number", "serial_number", "sn"]) ||
      null,
    device_mac_address:
      getValue(raw, ["device_mac_address", "mac_address", "mac"]) || null,
    ip_address: getValue(raw, ["ip_address", "ip"]) || null,
    odp_odc_code:
      trackingNumber ||
      getValue(raw, ["odp_odc_code", "odp_odc", "odp", "odc"]) ||
      null,
    notes: extraNotes || null,
    source_updated_at: parseTimestampIso(
      getValue(raw, ["updated_at", "last_updated", "terakhir_diubah"])
    ),
  };

  const parsed = SheetCustomerSchema.safeParse(candidate);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; "),
      externalId: customerCode || null,
    };
  }

  const checksum = computeCustomerChecksum(parsed.data);
  return { ok: true, data: parsed.data, checksum };
}

export function computeCustomerChecksum(data: NormalizedSheetCustomer): string {
  const canonical = JSON.stringify(data, Object.keys(data).sort());
  return createHash("sha256").update(canonical).digest("hex");
}
