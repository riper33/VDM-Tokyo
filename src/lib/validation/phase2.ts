import { z } from "zod";

export const CustomerCreateSchema = z.object({
  customer_code: z.string().trim().min(2, "Customer ID wajib diisi").max(64),
  full_name: z.string().trim().min(2, "Nama pelanggan wajib diisi").max(160),
  whatsapp_number: z
    .string()
    .trim()
    .min(8, "Nomor WhatsApp minimal 8 digit")
    .max(30),
  installation_address: z
    .string()
    .trim()
    .min(4, "Alamat pemasangan wajib diisi")
    .max(500),
  area_zone: z.string().trim().max(120).optional().nullable(),
  latitude: z.coerce.number().min(-90).max(90).optional().nullable(),
  longitude: z.coerce.number().min(-180).max(180).optional().nullable(),
  package_id: z.string().uuid().optional().nullable(),
  package_name: z.string().trim().max(120).optional().nullable(),
  bandwidth_label: z.string().trim().max(60).optional().nullable(),
  monthly_price: z.coerce.number().min(0, "Harga bulanan tidak boleh negatif"),
  installation_date: z.string().trim().optional().nullable(),
  billing_due_day: z.coerce.number().int().min(1).max(31).optional().nullable(),
  next_due_date: z.string().trim().optional().nullable(),
  customer_status: z
    .enum(["ACTIVE", "INACTIVE", "SUSPENDED", "PENDING_INSTALL", "ARCHIVED"])
    .default("ACTIVE"),
  payment_status: z
    .enum(["PAID", "UNPAID", "OVERDUE", "PARTIALLY_PAID", "PENDING"])
    .default("UNPAID"),
  installed_by_technician_id: z.string().uuid().optional().nullable(),
  device_serial_number: z.string().trim().max(120).optional().nullable(),
  device_mac_address: z.string().trim().max(64).optional().nullable(),
  ip_address: z.string().trim().max(64).optional().nullable(),
  odp_odc_code: z.string().trim().max(80).optional().nullable(),
  whatsapp_opt_out: z.boolean().default(false),
  notes: z.string().trim().max(1000).optional().nullable(),
});

export const CustomerUpdateSchema = CustomerCreateSchema.partial();

export const GenerateInvoicesSchema = z.object({
  year: z.coerce.number().int().min(2020).max(2100),
  month: z.coerce.number().int().min(1).max(12),
  due_day_override: z.coerce.number().int().min(1).max(31).optional().nullable(),
});

export const CreatePaymentSchema = z.object({
  invoice_id: z.string().uuid("Invoice tidak valid"),
  payment_method_id: z.string().uuid().optional().nullable(),
  amount: z.coerce.number().positive("Nominal pembayaran harus lebih dari 0"),
  payment_date: z.string().trim().optional().nullable(),
  reference_number: z.string().trim().max(120).optional().nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
  proof_storage_path: z.string().trim().max(500).optional().nullable(),
});

export const VerifyPaymentSchema = z.object({
  decision: z.enum(["VERIFIED", "REJECTED"]),
  notes: z.string().trim().max(500).optional().nullable(),
});

export const CancelInvoiceSchema = z.object({
  reason: z.string().trim().min(3, "Alasan pembatalan wajib diisi").max(500),
});

/**
 * Prevents CSV/Excel formula injection (DDE) by prefixing dangerous leading chars.
 */
export function csvEscapeCell(value: unknown): string {
  const str = String(value ?? "");
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function normalizeNullable(value: string | null | undefined): string | null {
  if (value === undefined || value === null) return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}
