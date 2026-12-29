import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatCurrencyJPY(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return "¥0";
  return new Intl.NumberFormat("ja-JP", {
    style: "currency",
    currency: "JPY",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatCurrencyIDR(amount: number | string | null | undefined): string {
  const num = Number(amount ?? 0);
  if (Number.isNaN(num)) return "Rp0";
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(num);
}

export function formatDateTimeID(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Jakarta",
  }).format(date);
}

export function maskSpreadsheetId(id: string | undefined): string | null {
  if (!id) return null;
  if (id.length <= 10) return "****";
  return `${id.slice(0, 6)}...${id.slice(-4)}`;
}

/**
 * Normalize Indonesian (+62) and Japanese (+81) WhatsApp phone numbers
 * so wa.me direct chat links always open the right recipient.
 *
 * Examples:
 * - "895-3672-55098"   -> "62895367255098" (Indonesia)
 * - "0812-2329-8018"   -> "6281223298018"  (Indonesia)
 * - "81268300852"      -> "6281268300852"  (Indonesia, 11 digits)
 * - "80-4204-0990"     -> "818042040990"   (Japan 080, 10 digits)
 * - "7093610165"       -> "817093610165"   (Japan 070, 10 digits)
 * - "9060779316"       -> "819060779316"   (Japan 090, 10 digits)
 * - "080-4204-0990"    -> "818042040990"   (Japan 080 with leading 0)
 * - "817091145282"     -> "817091145282"   (Already Japan +81)
 * - "6281234567890"    -> "6281234567890"  (Already Indonesia +62)
 */
export function normalizeWhatsAppDigits(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7) return null;

  // Strip international 00 prefix
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  }

  // Already has Indonesia country code (62...)
  if (digits.startsWith("62") && digits.length >= 10) {
    return digits;
  }

  // Already has Japan country code (81 + 70/80/90 + 8 digits = 12 digits)
  if (/^81[789]0\d{8}$/.test(digits)) {
    return digits;
  }

  // Leading 0: check Japan mobile (070/080/090 + 8 digits = 11 digits) vs Indonesia
  if (digits.startsWith("0")) {
    if (/^0[789]0\d{8}$/.test(digits)) {
      return `81${digits.slice(1)}`;
    }
    return `62${digits.slice(1)}`;
  }

  // Japan mobile without leading 0 (70/80/90 + 8 digits = 10 digits)
  if (/^[789]0\d{8}$/.test(digits)) {
    return `81${digits}`;
  }

  // Indonesian mobile without leading 0 (8xxxxxxxxx, 9–13 digits)
  if (digits.startsWith("8") && digits.length >= 9 && digits.length <= 13) {
    return `62${digits}`;
  }

  // Fallback: return digits as-is
  return digits;
}

export function buildWhatsAppUrl(
  rawPhone: string | null | undefined,
  message?: string
): string | null {
  const digits = normalizeWhatsAppDigits(rawPhone);
  if (!digits) return null;
  if (message && message.trim()) {
    return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
  }
  return `https://wa.me/${digits}`;
}

export const BILLING_CYCLE_PRESETS = [
  { value: "", label: "Ikuti tanggal / otomatis" },
  { value: "31-1", label: "31–1 (Akhir ke Awal Bulan)" },
  { value: "1-31", label: "1–31 (Full Bulan)" },
  { value: "26-5", label: "26–5 (Siklus Tgl 5)" },
  { value: "6-15", label: "6–15 (Siklus Tgl 15)" },
  { value: "16-25", label: "16–25 (Siklus Tgl 25)" },
] as const;

export function extractBillingCycle(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const m = notes.match(/Siklus:\s*([0-9]{1,2}\s*[-–]\s*[0-9]{1,2})/i);
  return m ? m[1].replace(/\s+/g, "") : null;
}

/**
 * Splits "2082715404036 (REISSUE)" into { baseId: "2082715404036", tag: "REISSUE" }.
 * Leaves plain IDs unchanged with tag: null.
 */
export function splitCustomerCode(code: string | null | undefined): {
  baseId: string;
  tag: string | null;
} {
  const raw = (code ?? "").trim();
  const match = raw.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
  if (!match) return { baseId: raw || "—", tag: null };
  return {
    baseId: match[1].trim() || raw,
    tag: match[2].trim() || null,
  };
}

export const ADMIN_STAFF_OPTIONS = [
  "Ian san",
  "Darius san",
  "Rini san",
  "Iky san",
  "Steven san",
] as const;

export function extractAdminStaff(notes: string | null | undefined): string | null {
  if (!notes) return null;
  const m = notes.match(/Admin\s*Staf:\s*([^|]+)/i);
  return m ? m[1].trim() : null;
}
