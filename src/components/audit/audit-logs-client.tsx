"use client";

import { useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import {
  Download,
  Search,
  CheckCircle2,
  XCircle,
  Clock,
  ShieldCheck,
  Loader2,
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
import type { ApprovalRequestItem } from "@/lib/approvals";

export interface AuditLogRow {
  id: string;
  actor_email: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  old_value: unknown;
  new_value: unknown;
  ip_address: string | null;
  created_at: string;
}

const ACTION_LABELS: Record<string, string> = {
  CUSTOMER_CREATED: "Tambah Pelanggan",
  CUSTOMER_UPDATED: "Edit Data Pelanggan",
  CUSTOMER_DELETED: "Hapus Pelanggan",
  "invoice.manual_create": "Buat Invoice Manual",
  "invoice.manual_paid_create": "Input Pembayaran & Lunas",
  SUPPORT_TICKET_CREATED: "Buat Tiket / Tukar Unit",
  APPROVAL_REQUESTED_CUSTOMER_EDIT: "Ajukan Edit Pelanggan (Menunggu Approve)",
  APPROVAL_REQUESTED_PAYMENT_INPUT: "Ajukan Input Bayar (Menunggu Approve)",
  APPROVAL_REQUESTED_UNIT_EXCHANGE: "Ajukan Tukar Unit (Menunggu Approve)",
  APPROVAL_APPROVED_CUSTOMER_EDIT: "Approve Edit Pelanggan",
  APPROVAL_APPROVED_PAYMENT_INPUT: "Approve Input Pembayaran",
  APPROVAL_APPROVED_UNIT_EXCHANGE_TICKET: "Approve Tukar Unit",
  APPROVAL_REJECTED_CUSTOMER_EDIT: "Tolak Edit Pelanggan",
  APPROVAL_REJECTED_PAYMENT_INPUT: "Tolak Input Pembayaran",
  APPROVAL_REJECTED_UNIT_EXCHANGE_TICKET: "Tolak Tukar Unit",
};

function formatActionLabel(action: string): string {
  if (ACTION_LABELS[action]) return ACTION_LABELS[action];
  if (action.startsWith("SYNC_")) return `Sinkronisasi (${action.replace("SYNC_", "")})`;
  return action.replace(/[._]/g, " ");
}

function summarizeJson(val: unknown): string {
  if (!val || typeof val !== "object") return "—";
  const entries = Object.entries(val as Record<string, unknown>)
    .filter(([, v]) => v !== null && v !== undefined && v !== "")
    .slice(0, 5)
    .map(([k, v]) => `${k}: ${typeof v === "object" ? JSON.stringify(v) : String(v)}`);
  return entries.length > 0 ? entries.join(" · ") : "—";
}

function csvCell(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export function AuditLogsClient({
  logs,
  initialApprovals,
  canApprove,
}: {
  logs: AuditLogRow[];
  initialApprovals: ApprovalRequestItem[];
  canApprove: boolean;
}) {
  const router = useRouter();
  const [approvals, setApprovals] = useState<ApprovalRequestItem[]>(initialApprovals);
  const [reviewingId, setReviewingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState("");

  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === "PENDING"),
    [approvals]
  );

  const uniqueActions = useMemo(
    () => Array.from(new Set(logs.map((l) => l.action))).sort(),
    [logs]
  );

  const filteredLogs = useMemo(() => {
    return logs.filter((l) => {
      if (actionFilter && l.action !== actionFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${l.actor_email ?? ""} ${l.action} ${formatActionLabel(l.action)} ${l.entity_type} ${summarizeJson(l.old_value)} ${summarizeJson(l.new_value)}`.toLowerCase();
        return hay.includes(q);
      }
      return true;
    });
  }, [logs, actionFilter, search]);

  async function handleReview(id: string, decision: "APPROVE" | "REJECT") {
    setReviewingId(id);
    try {
      const res = await fetch("/api/approvals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memproses persetujuan.");
        return;
      }
      setApprovals(json.requests ?? approvals);
      toast.success(
        decision === "APPROVE"
          ? "Perubahan disetujui & langsung diterapkan."
          : "Permintaan ditolak."
      );
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setReviewingId(null);
    }
  }

  function handleDownloadCsv() {
    const header = [
      "Waktu",
      "Aktor",
      "Aksi",
      "Kode Aksi",
      "Entitas",
      "Data Lama",
      "Data Baru",
      "IP Address",
    ];
    const rows = filteredLogs.map((l) => [
      formatDateTimeID(l.created_at),
      l.actor_email ?? "SYSTEM",
      formatActionLabel(l.action),
      l.action,
      `${l.entity_type}${l.entity_id ? ` (${l.entity_id})` : ""}`,
      summarizeJson(l.old_value),
      summarizeJson(l.new_value),
      l.ip_address ?? "",
    ]);

    const csv =
      "\uFEFF" +
      [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `audit-logs-vdm-tokyo-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`${filteredLogs.length} baris Audit Log berhasil diunduh.`);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Audit Logs &amp; Persetujuan Perubahan
          </h2>
          <p className="text-sm text-slate-500">
            Pantau setiap perubahan data, setujui pengajuan dari Affiliate (Watiah), dan unduh laporan audit.
          </p>
        </div>
        <Button variant="electric" size="sm" onClick={handleDownloadCsv}>
          <Download className="h-4 w-4" />
          Download Audit CSV
        </Button>
      </div>

      {/* Pending Approvals Panel */}
      <Card className={pendingApprovals.length > 0 ? "border-amber-300" : ""}>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Clock className="h-4 w-4 text-amber-500" />
            Menunggu Persetujuan ({pendingApprovals.length})
          </CardTitle>
          <CardDescription>
            Perubahan data pelanggan, input pembayaran, atau request tukar unit dari Watiah (Affiliate) memerlukan persetujuan Ian, Darius, Rini, Steven, Iky, atau akun dengan izin Approve.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2.5">
          {pendingApprovals.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Tidak ada permintaan yang menunggu persetujuan.
            </p>
          ) : (
            pendingApprovals.map((req) => (
              <div
                key={req.id}
                className="flex flex-col justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="warning">{req.request_type.replace(/_/g, " ")}</Badge>
                    <span className="font-bold text-navy-900">{req.summary}</span>
                  </div>
                  <p className="text-slate-600">
                    Diajukan oleh <strong>{req.requested_by_name}</strong> ({req.requested_by_email}) · {formatDateTimeID(req.requested_at)}
                  </p>
                  <p className="truncate font-mono text-[11px] text-slate-500">
                    {summarizeJson(req.payload)}
                  </p>
                </div>
                {canApprove && (
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="electric"
                      disabled={reviewingId === req.id}
                      onClick={() => void handleReview(req.id, "APPROVE")}
                    >
                      {reviewingId === req.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      )}
                      Approve
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={reviewingId === req.id}
                      onClick={() => void handleReview(req.id, "REJECT")}
                    >
                      <XCircle className="h-3.5 w-3.5 text-red-500" />
                      Tolak
                    </Button>
                  </div>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      {/* Detailed Audit Logs Table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldCheck className="h-4 w-4 text-electric-500" />
              Riwayat Aktivitas Lengkap ({filteredLogs.length})
            </CardTitle>
            <CardDescription>
              Log bersifat append-only dengan detail perubahan sebelum dan sesudah.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari aktor, aksi, pelanggan..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs focus:border-electric-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              <option value="">Semua Aksi</option>
              {uniqueActions.map((a) => (
                <option key={a} value={a}>
                  {formatActionLabel(a)}
                </option>
              ))}
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filteredLogs.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Tidak ada log audit yang cocok dengan filter.
            </p>
          ) : (
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Aktor</th>
                  <th className="py-2.5 pr-4 font-medium">Aktivitas</th>
                  <th className="py-2.5 pr-4 font-medium">Data Lama</th>
                  <th className="py-2.5 pr-4 font-medium">Data Baru</th>
                  <th className="py-2.5 font-medium">IP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="align-top hover:bg-slate-50">
                    <td className="whitespace-nowrap py-3 pr-4 text-slate-600">
                      {formatDateTimeID(log.created_at)}
                    </td>
                    <td className="py-3 pr-4 font-medium text-navy-900">
                      {log.actor_email ?? "SYSTEM"}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="navy">{formatActionLabel(log.action)}</Badge>
                      <p className="mt-1 font-mono text-[10px] text-slate-400">
                        {log.entity_type}
                        {log.entity_id ? ` · ${log.entity_id.slice(0, 8)}…` : ""}
                      </p>
                    </td>
                    <td className="max-w-[200px] break-words py-3 pr-4 text-[11px] text-slate-500">
                      {summarizeJson(log.old_value)}
                    </td>
                    <td className="max-w-[240px] break-words py-3 pr-4 text-[11px] text-slate-700">
                      {summarizeJson(log.new_value)}
                    </td>
                    <td className="whitespace-nowrap py-3 text-slate-500">
                      {log.ip_address ?? "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
