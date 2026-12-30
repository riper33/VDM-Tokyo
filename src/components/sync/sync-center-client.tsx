"use client";

import { useState, useCallback } from "react";
import {
  RefreshCw,
  Database,
  FileSpreadsheet,
  RotateCcw,
  HardDriveDownload,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ShieldAlert,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatDateTimeID } from "@/lib/utils";

interface SyncStateRow {
  source_name: string;
  sheet_tab_name: string;
  spreadsheet_id_masked: string | null;
  connection_status: string;
  last_sync_mode: string | null;
  last_successful_sync_at: string | null;
  last_attempted_sync_at: string | null;
  last_row_count: number;
  last_supabase_count: number;
  last_synced_count: number;
  last_failed_count: number;
  last_changed_count: number;
  last_error_message: string | null;
}

interface SyncLogRow {
  id: string;
  sync_mode: string;
  trigger_type: string;
  status: string;
  total_spreadsheet_rows: number;
  total_supabase_rows: number;
  records_inserted: number;
  records_updated: number;
  records_skipped: number;
  records_failed: number;
  duration_ms: number | null;
  error_summary: string | null;
  started_at: string;
}

interface FailedRecordRow {
  id: string;
  external_record_id: string | null;
  source_row_number: number | null;
  error_message: string;
  retry_count: number;
  created_at: string;
}

interface BackupSnapshotRow {
  id: string;
  snapshot_code: string;
  backup_type: string;
  total_records: number;
  file_size_bytes: number | null;
  status: string;
  created_at: string;
}

export interface SyncStatusPayload {
  config: {
    googleSheetsConfigured: boolean;
    sheetTabName: string;
    supabaseSecretConfigured: boolean;
  };
  supabaseConnection: "CONNECTED" | "DISCONNECTED";
  totalSupabaseCustomers: number;
  state: SyncStateRow | null;
  logs: SyncLogRow[];
  pendingFailedRecords: FailedRecordRow[];
  backups: BackupSnapshotRow[];
}

export function SyncCenterClient({
  initialData,
  canRunSync,
}: {
  initialData: SyncStatusPayload;
  canRunSync: boolean;
}) {
  const [data, setData] = useState<SyncStatusPayload>(initialData);
  const [busyAction, setBusyAction] = useState<
    null | "FULL" | "INCREMENTAL" | "RETRY" | "BACKUP" | "REFRESH" | "DEDUPE"
  >(null);

  const refreshStatus = useCallback(async () => {
    setBusyAction("REFRESH");
    try {
      const res = await fetch("/api/sync/status", { cache: "no-store" });
      if (!res.ok) throw new Error("Gagal memuat status sinkronisasi.");
      const json = (await res.json()) as SyncStatusPayload;
      setData(json);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal refresh status.");
    } finally {
      setBusyAction(null);
    }
  }, []);

  async function triggerSync(mode: "FULL" | "INCREMENTAL") {
    setBusyAction(mode);
    try {
      const res = await fetch("/api/sync/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(
          json.errorSummary || json.error || `Sinkronisasi ${mode} gagal.`
        );
      } else {
        toast.success(
          `Sync ${mode} selesai: +${json.inserted} baru, ${json.updated} diubah, ${json.skipped} dilewati, ${json.failed} gagal.`
        );
      }
      await refreshStatus();
    } catch {
      toast.error("Koneksi ke server gagal saat sinkronisasi.");
    } finally {
      setBusyAction(null);
    }
  }

  async function triggerDedupe() {
    setBusyAction("DEDUPE");
    try {
      const res = await fetch("/api/sync/dedupe", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membersihkan data duplikat.");
      } else if (json.archivedCount === 0) {
        toast.info(`Tidak ditemukan data duplikat (${json.scanned} data dipindai).`);
      } else {
        toast.success(
          `${json.archivedCount} data duplikat berhasil dibersihkan (kode SMARTPIT terbaru dipertahankan).`
        );
      }
      await refreshStatus();
    } catch {
      toast.error("Koneksi gagal saat membersihkan duplikat.");
    } finally {
      setBusyAction(null);
    }
  }

  async function triggerRetry() {
    setBusyAction("RETRY");
    try {
      const res = await fetch("/api/sync/retry", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.errorSummary || json.error || "Retry gagal.");
      } else {
        toast.success(
          `Retry selesai: ${json.inserted + json.updated} pulih, ${json.failed} masih gagal.`
        );
      }
      await refreshStatus();
    } catch {
      toast.error("Koneksi ke server gagal saat retry.");
    } finally {
      setBusyAction(null);
    }
  }

  async function triggerBackup() {
    setBusyAction("BACKUP");
    try {
      const res = await fetch("/api/backups", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat snapshot backup.");
      } else {
        toast.success(
          `Backup historis ${json.snapshot.snapshot_code} berhasil disimpan.`
        );
      }
      await refreshStatus();
    } catch {
      toast.error("Koneksi ke server gagal saat backup.");
    } finally {
      setBusyAction(null);
    }
  }

  const state = data.state;
  const gsStatus = state?.connection_status ?? "NOT_CONFIGURED";
  const gsBadge =
    gsStatus === "CONNECTED"
      ? "success"
      : gsStatus === "DEGRADED"
        ? "warning"
        : gsStatus === "DISCONNECTED"
          ? "danger"
          : "info";

  return (
    <div className="space-y-6">
      {/* Header actions */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Data Synchronization Center
          </h2>
          <p className="text-sm text-slate-500">
            Sinkronisasi Google Sheets (Primary) → Supabase PostgreSQL (Replica),
            beserta Backup Historis terpisah.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={refreshStatus}
            disabled={busyAction !== null}
          >
            {busyAction === "REFRESH" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <RefreshCw className="h-4 w-4" />
            )}
            Refresh
          </Button>
          {canRunSync && (
            <>
              <Button
                variant="electric"
                onClick={() => triggerSync("INCREMENTAL")}
                disabled={busyAction !== null}
              >
                {busyAction === "INCREMENTAL" && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Incremental Sync
              </Button>
              <Button
                variant="default"
                onClick={() => triggerSync("FULL")}
                disabled={busyAction !== null}
              >
                {busyAction === "FULL" && (
                  <Loader2 className="h-4 w-4 animate-spin" />
                )}
                Full Sync
              </Button>
              <Button
                variant="outline"
                onClick={triggerRetry}
                disabled={
                  busyAction !== null || data.pendingFailedRecords.length === 0
                }
              >
                {busyAction === "RETRY" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                Retry Failed ({data.pendingFailedRecords.length})
              </Button>
              <Button
                variant="outline"
                onClick={triggerDedupe}
                disabled={busyAction !== null}
                title="Gabungkan / arsipkan baris duplikat (nama + WA + tab sama), pertahankan ID SMARTPIT terbaru"
              >
                {busyAction === "DEDUPE" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                Bersihkan Duplikat
              </Button>
              <Button
                variant="secondary"
                onClick={triggerBackup}
                disabled={busyAction !== null}
              >
                {busyAction === "BACKUP" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <HardDriveDownload className="h-4 w-4" />
                )}
                Snapshot Backup
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Warning if env vars not filled */}
      {(!data.config.googleSheetsConfigured ||
        !data.config.supabaseSecretConfigured) && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">Konfigurasi Server Belum Lengkap</p>
            <p className="text-xs text-amber-800">
              {!data.config.supabaseSecretConfigured &&
                "SUPABASE_SECRET_KEY belum diisi di .env.local. "}
              {!data.config.googleSheetsConfigured &&
                "Kredensial Google Sheets API (SPREADSHEET_ID, SERVICE_ACCOUNT_EMAIL, PRIVATE_KEY) belum diisi. "}
              Selama Google Sheets belum terhubung, VDM-Tokyo tetap aman membaca
              data terakhir dari Supabase tanpa menghapus data apa pun.
            </p>
          </div>
        </div>
      )}

      {/* Connection & metrics grid */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-slate-500">
              Status Google Sheets
            </CardTitle>
            <FileSpreadsheet className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent className="space-y-1">
            <Badge variant={gsBadge}>{gsStatus.replace(/_/g, " ")}</Badge>
            <p className="text-xs text-slate-500">
              Tab: {data.config.sheetTabName}{" "}
              {state?.spreadsheet_id_masked
                ? `(${state.spreadsheet_id_masked})`
                : ""}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-slate-500">
              Status Supabase
            </CardTitle>
            <Database className="h-4 w-4 text-electric-500" />
          </CardHeader>
          <CardContent className="space-y-1">
            <Badge
              variant={
                data.supabaseConnection === "CONNECTED" ? "success" : "danger"
              }
            >
              {data.supabaseConnection}
            </Badge>
            <p className="text-xs text-slate-500">
              Total pelanggan: {data.totalSupabaseCustomers}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-slate-500">
              Last Successful Sync
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1">
            <p className="text-sm font-semibold text-navy-900">
              {formatDateTimeID(state?.last_successful_sync_at)}
            </p>
            <p className="text-xs text-slate-500">
              Mode terakhir: {state?.last_sync_mode ?? "—"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-xs font-medium text-slate-500">
              Ringkasan Sync Terakhir
            </CardTitle>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-1 text-xs">
            <span className="text-slate-500">Spreadsheet:</span>
            <span className="font-semibold text-right">
              {state?.last_row_count ?? 0}
            </span>
            <span className="text-slate-500">Berhasil:</span>
            <span className="font-semibold text-right text-emerald-700">
              {state?.last_synced_count ?? 0}
            </span>
            <span className="text-slate-500">Berubah:</span>
            <span className="font-semibold text-right text-electric-700">
              {state?.last_changed_count ?? 0}
            </span>
            <span className="text-slate-500">Gagal:</span>
            <span className="font-semibold text-right text-red-600">
              {state?.last_failed_count ?? 0}
            </span>
          </CardContent>
        </Card>
      </div>

      {/* Sync Progress bar indicator when running */}
      {busyAction && (
        <Card className="border-electric-200 bg-electric-50/50">
          <CardContent className="flex items-center gap-3 p-4 text-sm text-electric-700">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span>
              Sedang memproses <strong>{busyAction}</strong>... Mohon tunggu.
            </span>
          </CardContent>
        </Card>
      )}

      {/* Synchronization Logs */}
      <Card>
        <CardHeader>
          <CardTitle>Synchronization Logs</CardTitle>
          <CardDescription>
            Riwayat aktivitas sinkronisasi manual, cron otomatis, dan retry.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {data.logs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Belum ada aktivitas sinkronisasi tercatat.
            </p>
          ) : (
            <table className="w-full min-w-[720px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Mode</th>
                  <th className="py-2.5 pr-4 font-medium">Trigger</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Sheet</th>
                  <th className="py-2.5 pr-4 font-medium">Insert / Update / Skip</th>
                  <th className="py-2.5 pr-4 font-medium">Gagal</th>
                  <th className="py-2.5 font-medium">Durasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.logs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 whitespace-nowrap text-slate-700">
                      {formatDateTimeID(log.started_at)}
                    </td>
                    <td className="py-2.5 pr-4 font-medium">{log.sync_mode}</td>
                    <td className="py-2.5 pr-4 text-slate-500">
                      {log.trigger_type}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge
                        variant={
                          log.status === "COMPLETED"
                            ? "success"
                            : log.status === "PARTIAL"
                              ? "warning"
                              : log.status === "FAILED"
                                ? "danger"
                                : "info"
                        }
                      >
                        {log.status}
                      </Badge>
                    </td>
                    <td className="py-2.5 pr-4">{log.total_spreadsheet_rows}</td>
                    <td className="py-2.5 pr-4">
                      +{log.records_inserted} / ~{log.records_updated} /{" "}
                      {log.records_skipped}
                    </td>
                    <td className="py-2.5 pr-4 text-red-600 font-medium">
                      {log.records_failed}
                    </td>
                    <td className="py-2.5 text-slate-500">
                      {log.duration_ms ? `${log.duration_ms} ms` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Failed Records & Historical Backups side by side */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Failed Records Queue ({data.pendingFailedRecords.length})
            </CardTitle>
            <CardDescription>
              Baris spreadsheet yang gagal divalidasi/UPSERT. Gunakan Retry
              Failed setelah data diperbaiki.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.pendingFailedRecords.length === 0 ? (
              <div className="flex items-center gap-2 rounded-lg border border-dashed border-emerald-200 bg-emerald-50/50 p-4 text-xs text-emerald-700">
                <CheckCircle2 className="h-4 w-4" />
                Tidak ada data gagal yang menunggu retry.
              </div>
            ) : (
              <div className="space-y-2">
                {data.pendingFailedRecords.map((rec) => (
                  <div
                    key={rec.id}
                    className="rounded-lg border border-red-100 bg-red-50/40 p-3 text-xs"
                  >
                    <p className="font-semibold text-red-900">
                      ID: {rec.external_record_id ?? "—"} · Baris{" "}
                      {rec.source_row_number ?? "—"} (Retry: {rec.retry_count})
                    </p>
                    <p className="mt-1 text-red-700">{rec.error_message}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <HardDriveDownload className="h-4 w-4 text-navy-900" />
              Historical Backup Snapshots
            </CardTitle>
            <CardDescription>
              Terpisah dari replikasi! Snapshot JSON tersimpan di bucket privat{" "}
              <code>backups</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {data.backups.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
                Belum ada snapshot backup historis.
              </p>
            ) : (
              <div className="space-y-2">
                {data.backups.map((snap) => (
                  <div
                    key={snap.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold text-navy-900">
                        {snap.snapshot_code}
                      </p>
                      <p className="text-slate-500">
                        {snap.total_records} record ·{" "}
                        {formatDateTimeID(snap.created_at)}
                      </p>
                    </div>
                    <Badge variant={snap.status === "COMPLETED" ? "success" : "danger"}>
                      {snap.status}
                    </Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
