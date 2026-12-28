"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { AlertTriangle, MessageSquare } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrencyIDR } from "@/lib/utils";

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

type BucketKey = "ALL" | "1_7" | "8_14" | "15_30" | "GT_30";

const BUCKETS: { key: BucketKey; label: string }[] = [
  { key: "ALL", label: "Semua" },
  { key: "1_7", label: "1–7 Hari" },
  { key: "8_14", label: "8–14 Hari" },
  { key: "15_30", label: "15–30 Hari" },
  { key: "GT_30", label: "> 30 Hari" },
];

export function OverdueClient({ rows }: { rows: OverdueRow[] }) {
  const [bucket, setBucket] = useState<BucketKey>("ALL");

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      const days = Number(r.days_overdue ?? 0);
      if (bucket === "1_7") return days >= 1 && days <= 7;
      if (bucket === "8_14") return days >= 8 && days <= 14;
      if (bucket === "15_30") return days >= 15 && days <= 30;
      if (bucket === "GT_30") return days > 30;
      return true;
    });
  }, [rows, bucket]);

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
              {formatCurrencyIDR(totalBalance)}
            </strong>
            ).
          </p>
        </div>
        <Link
          href="/whatsapp"
          className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-4 py-2 text-xs font-medium text-white hover:bg-navy-800"
        >
          <MessageSquare className="h-4 w-4" />
          WhatsApp Center (Phase 3)
        </Link>
      </div>

      {/* Bucket filter buttons */}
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
            {b.label}
          </button>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-red-600" />
            Daftar Keterlambatan ({filtered.length})
          </CardTitle>
          <CardDescription>
            Data dihitung real-time dari view <code>v_overdue_invoices</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-emerald-200 bg-emerald-50/50 p-8 text-center text-xs text-emerald-700">
              Tidak ada pelanggan yang terlambat membayar pada kategori ini.
            </p>
          ) : (
            <table className="w-full min-w-[920px] text-left text-xs">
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
                  <th className="py-2.5 font-medium">Notifikasi WA</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((r) => {
                  const days = Number(r.days_overdue ?? 0);
                  return (
                    <tr key={r.invoice_id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-semibold text-navy-900">
                        <Link
                          href={`/customers/${r.customer_id}`}
                          className="hover:underline text-electric-700"
                        >
                          {r.customer_code}
                        </Link>
                      </td>
                      <td className="py-3 pr-4 font-medium">{r.customer_name}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.whatsapp_number}</td>
                      <td className="py-3 pr-4 text-slate-600">{r.package_name ?? "—"}</td>
                      <td className="py-3 pr-4 font-semibold text-red-700">
                        {formatCurrencyIDR(r.balance_due)}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{r.due_date}</td>
                      <td className="py-3 pr-4">
                        <Badge variant={days > 14 ? "danger" : "warning"}>
                          {days} hari
                        </Badge>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="danger">
                          {r.customer_payment_status ?? "OVERDUE"}
                        </Badge>
                      </td>
                      <td className="py-3">
                        <Badge variant="default">
                          {r.last_notification_status ?? "BELUM DIKIRIM"}
                        </Badge>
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
