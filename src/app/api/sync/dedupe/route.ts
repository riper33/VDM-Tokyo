import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { writeAuditLog } from "@/lib/audit";

interface CustRow {
  id: string;
  customer_code: string;
  full_name: string;
  whatsapp_number: string;
  area_zone: string | null;
  device_serial_number: string | null;
  odp_odc_code: string | null;
  updated_at: string;
}

function scoreCustomer(c: CustRow): number {
  let score = 0;
  const digits = c.customer_code.replace(/[^\d]/g, "");
  // Strongly prefer official 12-13 digit SMARTPIT codes over temporary short IDs / "Bulan-Tahun-No" fallbacks
  if (digits.length >= 12) score += 200;
  else if (/^[A-Za-z]+-\d{4}-\d+$/.test(c.customer_code)) score -= 50;
  else score += digits.length;
  // Prefer rows whose area_zone is a month-year tab (directly synced from sheet)
  if (c.area_zone && /\d{4}/.test(c.area_zone)) score += 20;
  if (c.device_serial_number) score += 10;
  return score;
}

export async function POST() {
  const session = await getSessionContext();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (
    !hasPermission(session, "sync.execute") &&
    session.roleCode !== "SUPER_ADMIN" &&
    session.roleCode !== "ADMIN"
  ) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const admin = createAdminClient();
  const all: CustRow[] = [];
  let offset = 0;
  const CHUNK = 1000;

  while (true) {
    const { data, error } = await admin
      .from("customers")
      .select(
        "id, customer_code, full_name, whatsapp_number, area_zone, device_serial_number, odp_odc_code, updated_at"
      )
      .is("deleted_at", null)
      .range(offset, offset + CHUNK - 1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data || data.length === 0) break;
    all.push(...(data as CustRow[]));
    if (data.length < CHUNK) break;
    offset += CHUNK;
  }

  // Group by normalized name + WhatsApp REGARDLESS of area_zone (so edited wilayah like "kanagawa" still dedupes)
  const groups = new Map<string, CustRow[]>();
  for (const c of all) {
    const cleanName = (c.full_name ?? "").trim().toLowerCase();
    const cleanWa = (c.whatsapp_number ?? "").replace(/[^\d]/g, "");
    if (cleanName.length < 3 || cleanWa.length < 7) continue;

    const key = `${cleanName}|${cleanWa}`;
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }

  const idsToArchive = new Set<string>();
  const mergedExamples: { kept: string; archived: string; name: string }[] = [];

  for (const list of groups.values()) {
    if (list.length <= 1) continue;
    list.sort((a, b) => {
      const diff = scoreCustomer(b) - scoreCustomer(a);
      if (diff !== 0) return diff;
      return b.updated_at.localeCompare(a.updated_at);
    });
    const keeper = list[0];
    const keeperDigits = keeper.customer_code.replace(/[^\d]/g, "").length;
    for (let i = 1; i < list.length; i++) {
      const dup = list[i];
      const dupDigits = dup.customer_code.replace(/[^\d]/g, "").length;
      // Archive if same area_zone OR same tracking/resi OR dup is a short/fallback ID replaced by official 12+ digit SMARTPIT
      const sameArea =
        (keeper.area_zone ?? "").trim().toLowerCase() ===
        (dup.area_zone ?? "").trim().toLowerCase();
      const sameTracking =
        Boolean(keeper.odp_odc_code) &&
        keeper.odp_odc_code === dup.odp_odc_code;
      const replacedBySmartpit = keeperDigits >= 12 && dupDigits < 12;

      if (sameArea || sameTracking || replacedBySmartpit) {
        idsToArchive.add(dup.id);
        if (mergedExamples.length < 30) {
          mergedExamples.push({
            kept: keeper.customer_code,
            archived: dup.customer_code,
            name: keeper.full_name,
          });
        }
      }
    }
  }

  const idList = Array.from(idsToArchive);
  const nowIso = new Date().toISOString();
  const DEL_CHUNK = 200;
  for (let i = 0; i < idList.length; i += DEL_CHUNK) {
    const batch = idList.slice(i, i + DEL_CHUNK);
    await admin
      .from("customers")
      .update({ deleted_at: nowIso })
      .in("id", batch);
  }

  if (idList.length > 0) {
    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "CUSTOMERS_DEDUPLICATED",
      entityType: "customers",
      newValue: {
        archivedCount: idList.length,
        examples: mergedExamples,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    scanned: all.length,
    archivedCount: idList.length,
    examples: mergedExamples,
  });
}
