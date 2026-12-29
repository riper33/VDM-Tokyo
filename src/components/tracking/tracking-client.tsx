"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Truck,
  Search,
  Loader2,
  Package,
  MapPin,
  ExternalLink,
  AlertCircle,
  CheckCircle2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface RecentShipment {
  id: string;
  full_name: string;
  customer_code: string;
  package_name: string | null;
  tracking_number: string;
  sheet_status: string | null;
  area_zone: string | null;
}

interface TrackingResult {
  trackingNumber: string;
  officialUrl: string;
  yamatoStatus: string | null;
  yamatoEvents: { status: string; date: string; branch: string }[];
  fetchWarning: string | null;
  customers: {
    id: string;
    customer_code: string;
    full_name: string;
    package_name: string | null;
    area_zone: string | null;
    sheet_status: string | null;
  }[];
  checkedAt: string;
}

export function TrackingClient({
  recentShipments,
  initialTrackingNo,
}: {
  recentShipments: RecentShipment[];
  initialTrackingNo: string;
}) {
  const [trackingNo, setTrackingNo] = useState(initialTrackingNo);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<TrackingResult | null>(null);

  async function runTrack(num: string) {
    const clean = num.replace(/[^\d]/g, "");
    if (clean.length < 8) {
      toast.error("Masukkan nomor resi Kuroneko Yamato (minimal 8 digit).");
      return;
    }
    setTrackingNo(clean);
    setLoading(true);
    try {
      const res = await fetch("/api/tracking", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingNumber: clean }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal melacak paket.");
        return;
      }
      setResult(json as TrackingResult);
    } catch {
      toast.error("Koneksi gagal saat melacak paket.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runTrack(trackingNo);
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-navy-900">Tracking Paket</h2>
        <p className="text-sm text-slate-500">
          Lacak resi Kuroneko Yamato langsung dari VDM-Tokyo tanpa berpindah halaman.
        </p>
      </div>

      {/* Search Bar */}
      <Card>
        <CardContent className="p-5">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Masukkan nomor resi Yamato (contoh: 769140525311)"
                value={trackingNo}
                onChange={(e) => setTrackingNo(e.target.value)}
                className="pl-9 font-mono"
              />
            </div>
            <Button type="submit" variant="electric" disabled={loading}>
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Truck className="h-4 w-4" />
              )}
              Lacak Paket
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Tracking Result */}
      {result && (
        <Card className="border-electric-200">
          <CardHeader className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
            <div>
              <CardTitle className="flex items-center gap-2 text-base">
                <Package className="h-4 w-4 text-electric-600" />
                Resi: <span className="font-mono">{result.trackingNumber}</span>
              </CardTitle>
              <CardDescription>
                Dicek: {new Date(result.checkedAt).toLocaleString("id-ID")}
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              {result.yamatoStatus && (
                <Badge
                  variant={
                    /delivered|completed/i.test(result.yamatoStatus)
                      ? "success"
                      : "info"
                  }
                >
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  {result.yamatoStatus}
                </Badge>
              )}
              <a
                href={result.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
              >
                Sumber
                <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Matched Customers in Supabase */}
            {result.customers.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Pelanggan Terkait di VDM-Tokyo
                </p>
                <div className="space-y-2">
                  {result.customers.map((c) => (
                    <div
                      key={c.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2.5 text-xs shadow-sm"
                    >
                      <div>
                        <Link
                          href={`/customers/${c.id}`}
                          className="font-semibold text-electric-700 hover:underline"
                        >
                          {c.full_name}
                        </Link>
                        <p className="text-slate-500">
                          {c.package_name ?? "—"} · {c.area_zone ?? "—"}
                        </p>
                      </div>
                      {c.sheet_status && (
                        <Badge variant="default">{c.sheet_status}</Badge>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Timeline events */}
            {result.yamatoEvents.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold text-navy-900">
                  Riwayat Perjalanan Paket
                </p>
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200">
                  {result.yamatoEvents.map((ev, idx) => (
                    <div
                      key={`${ev.date}-${idx}`}
                      className="grid gap-1 p-3 text-xs sm:grid-cols-12 sm:items-center"
                    >
                      <span className="font-semibold text-navy-900 sm:col-span-4">
                        {ev.status}
                      </span>
                      <span className="text-slate-600 sm:col-span-3">
                        {ev.date}
                      </span>
                      <span className="flex items-center gap-1 text-slate-500 sm:col-span-5">
                        <MapPin className="h-3 w-3 shrink-0" />
                        {ev.branch}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : result.fetchWarning ? (
              <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                <div>
                  <p>{result.fetchWarning}</p>
                  <button
                    type="button"
                    onClick={async () => {
                      await navigator.clipboard.writeText(result.trackingNumber);
                      toast.success("Nomor resi disalin.");
                    }}
                    className="mt-1.5 font-semibold text-amber-800 underline"
                  >
                    Salin nomor resi ({result.trackingNumber})
                  </button>
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      )}

      {/* Recent Shipments from Real Sheet Data */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Resi Pengiriman Terbaru ({recentShipments.length})
          </CardTitle>
          <CardDescription>
            Klik salah satu resi dari data Google Sheets untuk langsung melacak.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {recentShipments.length === 0 ? (
            <p className="py-6 text-center text-xs text-slate-500">
              Belum ada nomor resi tercatat.
            </p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">No Resi</th>
                  <th className="py-2 pr-4 font-medium">Pelanggan</th>
                  <th className="py-2 pr-4 font-medium">Paket</th>
                  <th className="py-2 pr-4 font-medium">Status Sheet</th>
                  <th className="py-2 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentShipments.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-4 font-mono font-semibold text-navy-900">
                      {s.tracking_number}
                    </td>
                    <td className="py-2.5 pr-4">
                      <p className="font-medium text-slate-900">{s.full_name}</p>
                      <p className="text-[11px] text-slate-400">{s.area_zone}</p>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {s.package_name ?? "—"}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant={s.sheet_status?.toUpperCase().includes("TERKIRIM") ? "success" : "default"}>
                        {s.sheet_status ?? "—"}
                      </Badge>
                    </td>
                    <td className="py-2.5 text-right">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => void runTrack(s.tracking_number)}
                      >
                        <Truck className="h-3.5 w-3.5" />
                        Lacak
                      </Button>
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
