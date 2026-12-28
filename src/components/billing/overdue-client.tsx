"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, MessageSquare, ExternalLink, Search } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { formatCurrencyJPY, buildWhatsAppUrl, splitCustomerCode } from "@/lib/utils";

export interface OverdueRow {
  invoice_id: string | null;
  invoice_number: string | null;
  customer_id: string | null;
  customer_code: string | null;
  customer_name: string | null;
  whatsapp_number: string | null;
  package_name: string | null;
  balance_due: number | null;
  due_date: string | null;
  days_overdue: number | null;
  customer_payment_status: string | null;
  last_notification_status: string | null;
  whatsapp_opt_out?: boolean | null;
}

type BucketKey = "ALL" | "1_7" | "8_14" | "15_30" | "31_60" | "GT_60";

const BUCKETS: { key: BucketKey; label: string }[] = [
  { key: "ALL", label: "Semua" },
  { key: "1_7", label: "1–7 Hari" },
  { key: "8_14", label: "8–14 Hari" },
  { key: "15_30", label: "15–30 Hari" },
  { key: "31_60", label: "31–60 Hari" },
  { key: "GT_60", label: "> 60 Hari" },
];

function buildQuickWaUrl(row: OverdueRow): string | null {
  const name = row.customer_name || "Pelanggan";
  const pkg = row.package_name || "layanan internet";
  const days = Number(row.days_overdue ?? 0);
  const amount = row.balance_due ? ` sebesar ${formatCurrencyJPY(row.balance_due)}` : "";
  const msg = `Yth. ${name},\n\nKami dari VDM-Tokyo mengingatkan bahwa tagihan paket *${pkg}*${amount} telah melewati jatuh tempo (${days} hari).\n\nMohon segera melakukan pembayaran agar layanan tetap aktif. Terima kasih.\n\nVDM-Tokyo Customer Service`;
  return buildWhatsAppUrl(row.whatsapp_number, msg);
}

export function OverdueClient({ rows }: { rows: OverdueRow[] }) {
  const [bucket, setBucket] = useState<BucketKey>("ALL");
  const [search, setSearch] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      const days = Number(r.days_overdue ?? 0);
      if (bucket === "1_7" && !(days >= 1 && days <= 7)) return false;
      if (bucket === "8_14" && !(days >= 8 && days <= 14)) return false;
      if (bucket === "15_30" && !(days >= 15 && days <= 30)) return false;
      if (bucket === "31_60" && !(days >= 31 && days <= 60)) return false;
      if (bucket === "GT_60" && !(days > 60)) return false;
      if (!q) return true;
      return (
        (r.customer_code ?? "").toLowerCase().includes(q) ||
        (r.customer_name ?? "").toLowerCase().includes(q) ||
        (r.whatsapp_number ?? "").toLowerCase().includes(q) ||
        (r.package_name ?? "").toLowerCase().includes(q)
      );
    });
  }, [rows, bucket, search]);

  const counts = useMemo(() => {
    const c = { ALL: rows.length, "1_7": 0, "8_14": 0, "15_30": 0, "31_60": 0, GT_60: 0 };
    rows.forEach((r) => {
      const days = Number(r.days_overdue ?? 0);
      if (days >= 1 && days <= 7) c["1_7"] += 1;
      else if (days >= 8 && days <= 14) c["8_14"] += 1;
      else if (days >= 15 && days <= 30) c["15_30"] += 1;
      else if (days >= 31 && days <= 60) c["31_60"] += 1;
      else if (days > 60) c.GT_60 += 1;
    });
    return c;
  }, [rows]);

  const totalBalance = useMemo(
    () => filtered.reduce((sum, r) => sum + Number(r.balance_due ?? 0), 0),
    [filtered]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Overdue Customers</h2>
          <p className="text-sm text-slate-500">
            Pelanggan yang melewati tanggal jatuh tempo (total tunggakan:{" "}
            <strong className="text-red-700">
              {formatCurrencyJPY(totalBalance)}
            </strong>
            ).
          </p>
        </div>
        <Link
          href="/whatsapp"
          className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
        >
          <MessageSquare className="h-4 w-4" />
          Kirim WA Sekaligus (WhatsApp Center)
        </Link>
      </div>

      {/* Bucket filter buttons + search */}
      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
        <div className="flex flex-wrap gap-2">
          {BUCKETS.map((b) => (
            <button
              key={b.key}
              type="button"
              onClick={() => setBucket(b.key)}
              className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
                bucket === b.key
                  ? "bg-electric-500 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
              }`}
            >
              {b.label} ({counts[b.key]})
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
          <Input
            placeholder="Cari ID, REISSUE/CCS, nama, WA..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="bg-white pl-9"
          />
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Daftar Keterlambatan ({filtered.length})
          </CardTitle>
          <CardDescription>
            Menampilkan invoice overdue &amp; pelanggan UNPAID melewati jatuh tempo
            (termasuk kategori <strong>&gt; 60 hari</strong>).
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/50 p-8 text-center text-xs text-emerald-700">
              Tidak ada pelanggan yang terlambat membayar pada kategori ini.
            </p>
          ) : (
            <table className="w-full min-w-[980px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Customer ID</th>
                  <th className="py-2.5 pr-4 font-medium">Nama Pelanggan</th>
                  <th className="py-2.5 pr-4 font-medium">WhatsApp</th>
                  <th className="py-2.5 pr-4 font-medium">Paket</th>
                  <th className="py-2.5 pr-4 font-medium">Nominal Tagihan</th>
                  <th className="py-2.5 pr-4 font-medium">Jatuh Tempo</th>
                  <th className="py-2.5 pr-4 font-medium">Terlambat</th>
                  <th className="py-2.5 pr-4 font-medium">Status Bayar</th>
                  <th className="py-2.5 text-right font-medium">Aksi WA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r, idx) => {
                  const days = Number(r.days_overdue ?? 0);
                  const waUrl = buildQuickWaUrl(r);
                  const { baseId, tag } = splitCustomerCode(r.customer_code);
                  return (
                    <tr
                      key={r.invoice_id || `${r.customer_id}-${idx}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-3 pr-4">
                        <div className="flex flex-col items-start gap-1">
                          {r.customer_id ? (
                            <Link
                              href={`/customers/${r.customer_id}`}
                              className="font-mono text-[11px] font-semibold text-electric-700 hover:underline"
                            >
                              {baseId}
                            </Link>
                          ) : (
                            <span className="font-mono text-[11px] font-semibold text-navy-900">
                              {baseId}
                            </span>
                          )}
                          {tag && (
                            <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800">
                              {tag}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 pr-4 font-medium">{r.customer_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.whatsapp_number}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.package_name ?? "—"}</td>
                      <td className="py-3 pr-4 font-semibold text-red-700">
                        {r.balance_due ? formatCurrencyJPY(r.balance_due) : "—"}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{r.due_date ?? "—"}</td>
                      <td className="py-3 pr-4">
                        <Badge
                          variant={
                            days > 60
                              ? "danger"
                              : days > 14
                                ? "danger"
                                : "warning"
                          }
                        >
                          {days} hari
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="danger">
                          {r.customer_payment_status ?? "OVERDUE"}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        {waUrl ? (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-[11px] font-semibold text-white transition hover:bg-emerald-700"
                          >
                            Tagih via WA
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ) : (
                          <span className="text-slate-400">No WA</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
