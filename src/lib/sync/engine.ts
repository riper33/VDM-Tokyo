import { createAdminClient } from "@/lib/supabase/admin";
import { getGoogleSheetsEnv } from "@/lib/env";
import { readCustomerSheetRows } from "@/lib/google-sheets/client";
import {
  mapRawObjectToCustomer,
  rowToRawObject,
} from "@/lib/google-sheets/mapper";
import { writeAuditLog } from "@/lib/audit";
import { maskSpreadsheetId } from "@/lib/utils";
import type { Json } from "@/types/database";

export type SyncMode = "FULL" | "INCREMENTAL" | "RETRY";
export type TriggerType = "MANUAL" | "CRON" | "SYSTEM";

export interface SyncRunResult {
  logId: string;
  status: "COMPLETED" | "PARTIAL" | "FAILED";
  mode: SyncMode;
  totalSpreadsheetRows: number;
  totalSupabaseRows: number;
  inserted: number;
  updated: number;
  skipped: number;
  failed: number;
  durationMs: number;
  errorSummary?: string | null;
}

export async function runCustomerSync(options: {
  mode: SyncMode;
  triggerType: TriggerType;
  triggeredByUserId?: string | null;
  triggeredByEmail?: string | null;
}): Promise<SyncRunResult> {
  const startedAt = Date.now();
  const admin = createAdminClient();
  const sheetsEnv = getGoogleSheetsEnv();
  const sourceName = "customers";

  // 1. Create running log entry
  const { data: logRow, error: logInsertErr } = await admin
    .from("synchronization_logs")
    .insert({
      source_name: sourceName,
      sync_mode: options.mode,
      trigger_type: options.triggerType,
      status: "RUNNING",
      triggered_by: options.triggeredByUserId ?? null,
    })
    .select("id")
    .single();

  if (logInsertErr || !logRow) {
    throw new Error(
      `Gagal membuat log sinkronisasi: ${logInsertErr?.message ?? "unknown"}`
    );
  }

  const logId = logRow.id;
  let totalSpreadsheetRows = 0;
  let inserted = 0;
  let updated = 0;
  let skipped = 0;
  let failed = 0;

  try {
    // 2. Get existing state & ALL Supabase customer checksums (paginate past 1,000-row API default)
    const { data: existingState } = await admin
      .from("synchronization_state")
      .select("*")
      .eq("source_name", sourceName)
      .maybeSingle();

    const existingMap = new Map<
      string,
      { id: string; customerCode: string; checksum: string | null; sourceUpdatedAt: string | null; sourceSystem: string | null; odpOdcCode: string | null }
    >();
    const existingByLower = new Map<string, string>();
    const existingBySerial = new Map<string, string>();
    const existingByNameWa = new Map<string, string>();
    const existingByTabRow = new Map<string, string>();
    const existingByTabNameWa = new Map<string, string>();
    let offset = 0;
    const FETCH_CHUNK = 1000;
    while (true) {
      const { data: chunk, error: fetchErr } = await admin
        .from("customers")
        .select("id, customer_code, full_name, whatsapp_number, sync_checksum, source_updated_at, source_system, odp_odc_code, device_serial_number, area_zone, source_row_number")
        .is("deleted_at", null)
        .range(offset, offset + FETCH_CHUNK - 1);
      if (fetchErr) throw fetchErr;
      if (!chunk || chunk.length === 0) break;
      for (const c of chunk) {
        existingMap.set(c.customer_code, {
          id: c.id,
          customerCode: c.customer_code,
          checksum: c.sync_checksum,
          sourceUpdatedAt: c.source_updated_at,
          sourceSystem: c.source_system,
          odpOdcCode: c.odp_odc_code,
        });
        existingByLower.set(c.customer_code.trim().toLowerCase(), c.customer_code);
        if (c.device_serial_number && c.device_serial_number.trim().length >= 8) {
          existingBySerial.set(c.device_serial_number.trim().toLowerCase(), c.customer_code);
        }
        if (c.area_zone && c.source_row_number) {
          existingByTabRow.set(`${c.area_zone.trim().toLowerCase()}#${c.source_row_number}`, c.customer_code);
        }
        const cleanName = (c.full_name ?? "").trim().toLowerCase();
        const cleanWa = (c.whatsapp_number ?? "").replace(/[^\d]/g, "");
        if (cleanName.length >= 3 && cleanWa.length >= 7) {
          const prev = existingByNameWa.get(`${cleanName}|${cleanWa}`);
          const curDigits = c.customer_code.replace(/[^\d]/g, "").length;
          const prevDigits = prev ? prev.replace(/[^\d]/g, "").length : -1;
          if (!prev || curDigits > prevDigits) {
            existingByNameWa.set(`${cleanName}|${cleanWa}`, c.customer_code);
          }
          if (c.area_zone) {
            existingByTabNameWa.set(
              `${c.area_zone.trim().toLowerCase()}|${cleanName}|${cleanWa}`,
              c.customer_code
            );
          }
        }
      }
      if (chunk.length < FETCH_CHUNK) break;
      offset += FETCH_CHUNK;
    }

    const cursorTime = existingState?.cursor_updated_at
      ? new Date(existingState.cursor_updated_at).getTime()
      : 0;

    let maxSourceUpdatedAt: string | null =
      existingState?.cursor_updated_at ?? null;

    if (options.mode === "RETRY") {
      // Retry pending failed records without wiping existing Supabase records
      const { data: failedRecords, error: fetchFailedErr } = await admin
        .from("synchronization_failed_records")
        .select("*")
        .eq("source_name", sourceName)
        .eq("status", "PENDING")
        .order("created_at", { ascending: true });

      if (fetchFailedErr) throw fetchFailedErr;
      totalSpreadsheetRows = failedRecords?.length ?? 0;

      for (const rec of failedRecords ?? []) {
        const raw = (rec.raw_payload ?? {}) as Record<string, string>;
        const mapped = mapRawObjectToCustomer(raw);
        if (!mapped.ok) {
          failed++;
          await admin
            .from("synchronization_failed_records")
            .update({
              retry_count: rec.retry_count + 1,
              error_message: mapped.error,
            })
            .eq("id", rec.id);
          continue;
        }

        const existed = existingMap.has(mapped.data.customer_code);
        const { error: upsertErr } = await admin.from("customers").upsert(
          {
            ...mapped.data,
            source_system: "GOOGLE_SHEETS",
            source_row_number: rec.source_row_number,
            sync_checksum: mapped.checksum,
            last_synced_at: new Date().toISOString(),
          },
          { onConflict: "customer_code" }
        );

        if (upsertErr) {
          failed++;
          await admin
            .from("synchronization_failed_records")
            .update({
              retry_count: rec.retry_count + 1,
              error_message: upsertErr.message,
            })
            .eq("id", rec.id);
        } else {
          if (existed) updated++;
          else inserted++;
          await admin
            .from("synchronization_failed_records")
            .update({
              status: "RESOLVED",
              resolved_at: new Date().toISOString(),
            })
            .eq("id", rec.id);
        }
      }
    } else {
      // FULL or INCREMENTAL sync from Google Sheets
      if (!sheetsEnv.isConfigured) {
        const msg =
          "Google Sheets API belum dikonfigurasi di environment server. Aplikasi tetap membaca data dari Supabase.";
        await admin
          .from("synchronization_state")
          .upsert(
            {
              source_name: sourceName,
              sheet_tab_name: sheetsEnv.tabName,
              spreadsheet_id_masked: maskSpreadsheetId(sheetsEnv.spreadsheetId),
              connection_status: "NOT_CONFIGURED",
              last_sync_mode: options.mode,
              last_attempted_sync_at: new Date().toISOString(),
              last_supabase_count: existingMap.size,
              last_error_message: msg,
            },
            { onConflict: "source_name" }
          );
        throw new Error(msg);
      }

      const sheetData = await readCustomerSheetRows();
      totalSpreadsheetRows = sheetData.rows.length;

      // Deduplicate by customer_code (sheetData.rows is sorted oldest -> newest tab)
      const dedupedToUpsert = new Map<
        string,
        {
          payload: Record<string, unknown>;
          existed: boolean;
          rowNumber: number;
          raw: Record<string, string>;
        }
      >();
      const failedInserts: {
        sync_log_id: string;
        source_name: string;
        external_record_id: string | null;
        source_row_number: number;
        raw_payload: NonNullable<Json>;
        error_message: string;
        status: string;
      }[] = [];

      const nowSyncIso = new Date().toISOString();

      for (const row of sheetData.rows) {
        const raw = rowToRawObject(row.headers, row.values, row.tabName);
        const mapped = mapRawObjectToCustomer(raw);

        if (!mapped.ok) {
          failed++;
          if (failedInserts.length < 200) {
            failedInserts.push({
              sync_log_id: logId,
              source_name: sourceName,
              external_record_id: mapped.externalId,
              source_row_number: row.rowNumber,
              raw_payload: raw as NonNullable<Json>,
              error_message: mapped.error,
              status: "PENDING",
            });
          }
          continue;
        }

        // Prevent duplicates across web edits & sheet edits:
        // Match by exact code -> case-insensitive code -> serial number -> tab+name+WA -> tab+row fallback
        const lowerCode = mapped.data.customer_code.trim().toLowerCase();
        const serialKey = mapped.data.device_serial_number?.trim().toLowerCase() ?? "";
        const tabRowKey = mapped.data.area_zone
          ? `${mapped.data.area_zone.trim().toLowerCase()}#${row.rowNumber}`
          : "";
        const cleanName = mapped.data.full_name.trim().toLowerCase();
        const cleanWa = mapped.data.whatsapp_number.replace(/[^\d]/g, "");
        const nameWaKey =
          cleanName.length >= 3 && cleanWa.length >= 7
            ? `${cleanName}|${cleanWa}`
            : "";
        const tabNameWaKey =
          mapped.data.area_zone && nameWaKey
            ? `${mapped.data.area_zone.trim().toLowerCase()}|${nameWaKey}`
            : "";
        const matchedCode =
          (existingMap.has(mapped.data.customer_code) ? mapped.data.customer_code : null) ??
          existingByLower.get(lowerCode) ??
          (serialKey.length >= 8 ? existingBySerial.get(serialKey) : null) ??
          (tabNameWaKey ? existingByTabNameWa.get(tabNameWaKey) : null) ??
          (nameWaKey ? existingByNameWa.get(nameWaKey) : null) ??
          (tabRowKey ? existingByTabRow.get(tabRowKey) : null) ??
          null;
        const effectiveCode = matchedCode ?? mapped.data.customer_code;
        const existing = existingMap.get(effectiveCode);

        if (options.mode === "INCREMENTAL" && existing) {
          const rowTime = mapped.data.source_updated_at
            ? new Date(mapped.data.source_updated_at).getTime()
            : 0;
          const checksumMatches = existing.checksum === mapped.checksum;
          const notNewerThanCursor =
            rowTime === 0 || (cursorTime > 0 && rowTime <= cursorTime);

          if (checksumMatches && notNewerThanCursor) {
            skipped++;
            continue;
          }
        } else if (options.mode === "FULL" && existing?.checksum === mapped.checksum) {
          skipped++;
          continue;
        }

        // Preserve existing customer_code if matched by serial/case/tab+row so we update instead of duplicating
        dedupedToUpsert.set(effectiveCode, {
          payload: {
            ...mapped.data,
            customer_code: effectiveCode,
            source_system: "GOOGLE_SHEETS",
            source_row_number: row.rowNumber,
            sync_checksum: mapped.checksum,
            last_synced_at: nowSyncIso,
          },
          existed: Boolean(existing),
          rowNumber: row.rowNumber,
          raw,
        });

        if (mapped.data.source_updated_at) {
          if (
            !maxSourceUpdatedAt ||
            new Date(mapped.data.source_updated_at).getTime() >
              new Date(maxSourceUpdatedAt).getTime()
          ) {
            maxSourceUpdatedAt = mapped.data.source_updated_at;
          }
        }
      }

      if (failedInserts.length > 0) {
        await admin.from("synchronization_failed_records").insert(failedInserts);
      }

      // Batch upsert in chunks of 500 rows for high speed on 15k+ rows
      const upsertItems = Array.from(dedupedToUpsert.values());
      const UPSERT_CHUNK = 500;
      for (let i = 0; i < upsertItems.length; i += UPSERT_CHUNK) {
        const batch = upsertItems.slice(i, i + UPSERT_CHUNK);
        const { error: batchErr } = await admin
          .from("customers")
          .upsert(
            batch.map((b) => b.payload) as never[],
            { onConflict: "customer_code" }
          );

        if (batchErr) {
          failed += batch.length;
          await admin.from("synchronization_failed_records").insert({
            sync_log_id: logId,
            source_name: sourceName,
            external_record_id: `batch_${i}_${i + batch.length}`,
            source_row_number: batch[0]?.rowNumber ?? 0,
            raw_payload: { error: batchErr.message, count: batch.length } as NonNullable<Json>,
            error_message: batchErr.message,
            status: "PENDING",
          });
        } else {
          for (const b of batch) {
            if (b.existed) updated++;
            else inserted++;
          }
        }
      }
    }

    const { count: finalSupabaseCount } = await admin
      .from("customers")
      .select("id", { count: "exact", head: true })
      .is("deleted_at", null);

    const durationMs = Date.now() - startedAt;
    const status: "COMPLETED" | "PARTIAL" | "FAILED" =
      failed === 0
        ? "COMPLETED"
        : inserted + updated + skipped > 0
          ? "PARTIAL"
          : "FAILED";

    const nowIso = new Date().toISOString();

    await Promise.all([
      admin
        .from("synchronization_logs")
        .update({
          status,
          total_spreadsheet_rows: totalSpreadsheetRows,
          total_supabase_rows: finalSupabaseCount ?? 0,
          records_inserted: inserted,
          records_updated: updated,
          records_skipped: skipped,
          records_failed: failed,
          duration_ms: durationMs,
          completed_at: nowIso,
        })
        .eq("id", logId),
      admin
        .from("synchronization_state")
        .upsert(
          {
            source_name: sourceName,
            sheet_tab_name: sheetsEnv.tabName,
            spreadsheet_id_masked: maskSpreadsheetId(sheetsEnv.spreadsheetId),
            connection_status: sheetsEnv.isConfigured
              ? failed > 0
                ? "DEGRADED"
                : "CONNECTED"
              : "NOT_CONFIGURED",
            last_sync_mode: options.mode,
            last_attempted_sync_at: nowIso,
            last_successful_sync_at:
              status === "FAILED"
                ? existingState?.last_successful_sync_at ?? null
                : nowIso,
            last_row_count: totalSpreadsheetRows,
            last_supabase_count: finalSupabaseCount ?? 0,
            last_synced_count: inserted + updated,
            last_failed_count: failed,
            last_changed_count: inserted + updated,
            last_error_message:
              failed > 0 ? `${failed} baris gagal disinkronkan.` : null,
            cursor_updated_at: maxSourceUpdatedAt,
          },
          { onConflict: "source_name" }
        ),
    ]);

    await writeAuditLog({
      actorId: options.triggeredByUserId ?? null,
      actorEmail: options.triggeredByEmail ?? options.triggerType,
      action: `SYNC_${options.mode}_${status}`,
      entityType: "synchronization_logs",
      entityId: logId,
      newValue: {
        totalSpreadsheetRows,
        totalSupabaseRows: finalSupabaseCount ?? 0,
        inserted,
        updated,
        skipped,
        failed,
        durationMs,
      },
    });

    return {
      logId,
      status,
      mode: options.mode,
      totalSpreadsheetRows,
      totalSupabaseRows: finalSupabaseCount ?? 0,
      inserted,
      updated,
      skipped,
      failed,
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    const errorSummary =
      err instanceof Error ? err.message : "Terjadi kesalahan sinkronisasi.";

    await admin
      .from("synchronization_logs")
      .update({
        status: "FAILED",
        duration_ms: durationMs,
        error_summary: errorSummary,
        completed_at: new Date().toISOString(),
      })
      .eq("id", logId);

    if (sheetsEnv.isConfigured) {
      await admin
        .from("synchronization_state")
        .update({
          connection_status: "DISCONNECTED",
          last_attempted_sync_at: new Date().toISOString(),
          last_error_message: errorSummary,
        })
        .eq("source_name", sourceName);
    }

    await writeAuditLog({
      actorId: options.triggeredByUserId ?? null,
      actorEmail: options.triggeredByEmail ?? options.triggerType,
      action: `SYNC_${options.mode}_FAILED`,
      entityType: "synchronization_logs",
      entityId: logId,
      newValue: { errorSummary, durationMs },
    });

    return {
      logId,
      status: "FAILED",
      mode: options.mode,
      totalSpreadsheetRows,
      totalSupabaseRows: 0,
      inserted,
      updated,
      skipped,
      failed,
      durationMs,
      errorSummary,
    };
  }
}
