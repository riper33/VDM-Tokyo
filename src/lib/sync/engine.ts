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
    // 2. Get existing state & Supabase customer checksums (never delete on read error!)
    const [{ data: existingState }, { data: existingCustomers }] =
      await Promise.all([
        admin
          .from("synchronization_state")
          .select("*")
          .eq("source_name", sourceName)
          .maybeSingle(),
        admin
          .from("customers")
          .select("id, customer_code, sync_checksum, source_updated_at")
          .is("deleted_at", null),
      ]);

    const existingMap = new Map<
      string,
      { id: string; checksum: string | null; sourceUpdatedAt: string | null }
    >();
    for (const c of existingCustomers ?? []) {
      existingMap.set(c.customer_code, {
        id: c.id,
        checksum: c.sync_checksum,
        sourceUpdatedAt: c.source_updated_at,
      });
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

      for (const row of sheetData.rows) {
        const raw = rowToRawObject(row.headers, row.values, row.tabName);
        const mapped = mapRawObjectToCustomer(raw);

        if (!mapped.ok) {
          failed++;
          await admin.from("synchronization_failed_records").insert({
            sync_log_id: logId,
            source_name: sourceName,
            external_record_id: mapped.externalId,
            source_row_number: row.rowNumber,
            raw_payload: raw as NonNullable<Json>,
            error_message: mapped.error,
            status: "PENDING",
          });
          continue;
        }

        const existing = existingMap.get(mapped.data.customer_code);

        // Incremental skip logic: if unchanged checksum and not newer than cursor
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

        const { error: upsertErr } = await admin.from("customers").upsert(
          {
            ...mapped.data,
            source_system: "GOOGLE_SHEETS",
            source_row_number: row.rowNumber,
            sync_checksum: mapped.checksum,
            last_synced_at: new Date().toISOString(),
          },
          { onConflict: "customer_code" }
        );

        if (upsertErr) {
          failed++;
          await admin.from("synchronization_failed_records").insert({
            sync_log_id: logId,
            source_name: sourceName,
            external_record_id: mapped.data.customer_code,
            source_row_number: row.rowNumber,
            raw_payload: raw as NonNullable<Json>,
            error_message: upsertErr.message,
            status: "PENDING",
          });
        } else {
          if (existing) updated++;
          else inserted++;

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
