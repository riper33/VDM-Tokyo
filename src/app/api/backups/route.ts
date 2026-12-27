import { createHash } from "crypto";
import { NextResponse } from "next/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { createAdminClient } from "@/lib/supabase/admin";
import { writeAuditLog } from "@/lib/audit";

const BACKUP_TABLES = [
  "customers",
  "internet_packages",
  "invoices",
  "payments",
  "warehouse_items",
  "warehouse_transactions",
  "network_devices",
  "technicians",
  "work_orders",
  "support_tickets",
] as const;

export async function POST() {
  const session = await getSessionContext();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  if (!hasPermission(session, "sync.run")) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const admin = createAdminClient();
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
    const snapshotCode = `SNAP-${timestamp}`;
    const storagePath = `snapshots/${snapshotCode}.json`;

    const snapshotPayload: Record<string, unknown[]> = {};
    let totalRecords = 0;

    for (const table of BACKUP_TABLES) {
      const { data, error } = await admin.from(table).select("*");
      if (error) throw new Error(`Gagal ekspor tabel ${table}: ${error.message}`);
      snapshotPayload[table] = data ?? [];
      totalRecords += (data ?? []).length;
    }

    const jsonString = JSON.stringify({
      snapshotCode,
      createdAt: new Date().toISOString(),
      backupType: "HISTORICAL_SNAPSHOT",
      tables: snapshotPayload,
    });

    const buffer = Buffer.from(jsonString, "utf-8");
    const checksum = createHash("sha256").update(buffer).digest("hex");

    const { error: uploadErr } = await admin.storage
      .from("backups")
      .upload(storagePath, buffer, {
        contentType: "application/json",
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Gagal upload snapshot ke storage: ${uploadErr.message}`);
    }

    const { data: meta, error: metaErr } = await admin
      .from("backup_snapshots")
      .insert({
        snapshot_code: snapshotCode,
        backup_type: "HISTORICAL_SNAPSHOT",
        storage_bucket: "backups",
        storage_path: storagePath,
        tables_included: [...BACKUP_TABLES],
        total_records: totalRecords,
        file_size_bytes: buffer.byteLength,
        checksum_sha256: checksum,
        status: "COMPLETED",
        created_by: session.userId,
      })
      .select("*")
      .single();

    if (metaErr) throw metaErr;

    await writeAuditLog({
      actorId: session.userId,
      actorEmail: session.email,
      action: "BACKUP_SNAPSHOT_CREATED",
      entityType: "backup_snapshots",
      entityId: meta.id,
      newValue: { snapshotCode, totalRecords, fileSizeBytes: buffer.byteLength },
    });

    return NextResponse.json({ snapshot: meta });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Gagal membuat backup snapshot.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
