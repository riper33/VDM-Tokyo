"use client";

import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import {
  Truck,
  Search,
  Loader2,
  MapPin,
  ExternalLink,
  AlertCircle,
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

export interface TrackingResult {
  trackingNumber: string;
  formattedNumber: string;
  yamatoTitle: string;
  yamatoStatus: string | null;
  yamatoNote?: string | null;
  yamatoEvents: { status: string; date: string; branch: string }[];
  officialUrl: string;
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
  canViewCustomerDetail = true,
}: {
  recentShipments: RecentShipment[];
  initialTrackingNo: string;
  canViewCustomerDetail?: boolean;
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

  useEffect(() => {
    if (initialTrackingNo && initialTrackingNo.length >= 8) {
      void runTrack(initialTrackingNo);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialTrackingNo]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runTrack(trackingNo);
  }

  const isDelivered = /delivered|complete/i.test(result?.yamatoStatus ?? "");

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-navy-900">Tracking Paket</h2>
        <p className="text-sm text-slate-500">
          Status langsung dari Kuroneko Yamato Transport (format tampilan resmi).
        </p>
      </div>

      {/* Search Bar */}
      <Card>
        <CardContent className="p-5">
          <form onSubmit={handleSubmit} className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Masukkan nomor resi Yamato (contoh: 769141137192)"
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

      {/* Official Yamato-style Tracking Card */}
      {result && (
        <Card className="overflow-hidden border-slate-200 shadow-md">
          <CardContent className="p-6 space-y-5">
            {/* Header line matching "1st : 7691-4113-7192" */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-bold tracking-tight text-navy-900">
                {result.yamatoTitle || `1st : ${result.formattedNumber}`}
              </h3>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-slate-400">
                  Dicek {new Date(result.checkedAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                </span>
                <a
                  href={result.officialUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                >
                  Yamato Official
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>

            {/* Big Status Bar matching Yamato UI */}
            {result.yamatoStatus && (
              <div
                className={`rounded-lg px-4 py-3 text-sm font-bold ${
                  isDelivered
                    ? "bg-slate-200/80 text-slate-700"
                    : "bg-electric-50 text-electric-800 border border-electric-200"
                }`}
              >
                {result.yamatoStatus}
                {result.yamatoNote && (
                  <p className="mt-1 text-xs font-normal text-slate-600">
                    {result.yamatoNote}
                  </p>
                )}
              </div>
            )}

            {/* Vertical Stepper Timeline matching screenshot */}
            {result.yamatoEvents.length > 0 ? (
              <div className="relative pl-1">
                {result.yamatoEvents.map((ev, idx) => {
                  const isLast = idx === result.yamatoEvents.length - 1;
                  return (
                    <div key={`${ev.status}-${ev.date}-${idx}`} className="relative">
                      <div className="flex items-center justify-between gap-4 rounded-lg border border-slate-200 bg-white px-4 py-3.5 text-sm shadow-sm">
                        <div className="min-w-0">
                          <p className={`font-semibold ${isLast && isDelivered ? "text-navy-900" : "text-slate-800"}`}>
                            {ev.status}
                          </p>
                          {ev.branch && (
                            <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                              <MapPin className="h-3 w-3 shrink-0" />
                              {ev.branch}
                            </p>
                          )}
                        </div>
                        <span className="shrink-0 font-mono text-xs font-medium text-slate-600 sm:text-sm">
                          {ev.date}
                        </span>
                      </div>
                      {!isLast && (
                        <div className="ml-6 h-3 w-0.5 bg-slate-300" />
                      )}
                    </div>
                  );
                })}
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
                    Salin nomor resi ({result.formattedNumber})
                  </button>
                </div>
              </div>
            ) : null}

            {/* Matched Customers in VDM-Tokyo */}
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
                        {canViewCustomerDetail ? (
                          <Link
                            href={`/customers/${c.id}`}
                            className="font-semibold text-electric-700 hover:underline"
                          >
                            {c.full_name}
                          </Link>
                        ) : (
                          <span className="font-semibold text-navy-900">
                            {c.full_name}
                          </span>
                        )}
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
          </CardContent>
        </Card>
      )}

      {/* Recent Shipments */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Resi Pengiriman Terbaru ({recentShipments.length})
          </CardTitle>
          <CardDescription>
            Klik <strong>Lacak</strong> untuk melihat status live dari Kuroneko Yamato.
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
                      <Badge
                        variant={
                          s.sheet_status?.toUpperCase().includes("TERKIRIM")
                            ? "success"
                            : "default"
                        }
                      >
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
