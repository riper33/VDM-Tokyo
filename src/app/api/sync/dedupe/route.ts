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
  updated_at: string;
}

function scoreCustomer(c: CustRow): number {
  let score = 0;
  const digits = c.customer_code.replace(/[^\d]/g, "");
  // Prefer official 12-13 digit SMARTPIT codes over temporary short IDs / "Bulan-Tahun-No" fallbacks
  if (digits.length >= 12) score += 100;
  else if (/^[A-Za-z]+-\d{4}-\d+$/.test(c.customer_code)) score -= 50;
  else score += digits.length;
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
        "id, customer_code, full_name, whatsapp_number, area_zone, device_serial_number, updated_at"
      )
      .is("deleted_at", null)
      .range(offset, offset + CHUNK - 1);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data || data.length === 0) break;
    all.push(...(data as CustRow[]));
    if (data.length < CHUNK) break;
    offset += CHUNK;
  }

  const groups = new Map<string, CustRow[]>();
  for (const c of all) {
    const cleanName = (c.full_name ?? "").trim().toLowerCase();
    const cleanWa = (c.whatsapp_number ?? "").replace(/[^\d]/g, "");
    const cleanArea = (c.area_zone ?? "").trim().toLowerCase();
    if (!cleanArea || cleanName.length < 3 || cleanWa.length < 7) continue;

    const key = `${cleanArea}|${cleanName}|${cleanWa}`;
    const list = groups.get(key) ?? [];
    list.push(c);
    groups.set(key, list);
  }

  const idsToArchive: string[] = [];
  const mergedExamples: { kept: string; archived: string; name: string }[] = [];

  for (const list of groups.values()) {
    if (list.length <= 1) continue;
    list.sort((a, b) => {
      const diff = scoreCustomer(b) - scoreCustomer(a);
      if (diff !== 0) return diff;
      return b.updated_at.localeCompare(a.updated_at);
    });
    const keeper = list[0];
    for (let i = 1; i < list.length; i++) {
      idsToArchive.push(list[i].id);
      if (mergedExamples.length < 20) {
        mergedExamples.push({
          kept: keeper.customer_code,
          archived: list[i].customer_code,
          name: keeper.full_name,
        });
      }
    }
  }

  const nowIso = new Date().toISOString();
  const DEL_CHUNK = 200;
  for (let i = 0; i < idsToArchive.length; i += DEL_CHUNK) {
    const batch = idsToArchive.slice(i, i + DEL_CHUNK);
    await admin
      .from("customers")
      .update({ deleted_at: nowIso })
      .in("id", batch);
  }

  if (idsToArchive.length > 0) {
    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "CUSTOMERS_DEDUPLICATED",
      entityType: "customers",
      newValue: {
        archivedCount: idsToArchive.length,
        examples: mergedExamples,
      },
    });
  }

  return NextResponse.json({
    ok: true,
    scanned: all.length,
    archivedCount: idsToArchive.length,
    examples: mergedExamples,
  });
}
