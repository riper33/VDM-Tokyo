"use client";

import { useState, useEffect } from "react";
import { RefreshCw, ArrowLeftRight, X } from "lucide-react";
import { formatCurrencyIDR, formatCurrencyJPY } from "@/lib/utils";

interface RateData {
  rate: number;
  updatedAt: string;
  source: string;
}

export function ExchangeRateBadge() {
  const [data, setData] = useState<RateData | null>(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [yenInput, setYenInput] = useState("1000");

  async function loadRate() {
    setLoading(true);
    try {
      const res = await fetch("/api/exchange-rate");
      if (!res.ok) return;
      const json = await res.json();
      if (json.rate) {
        setData({
          rate: Number(json.rate),
          updatedAt: json.updatedAt,
          source: json.source,
        });
      }
    } catch {
      // Silently ignore network hiccup; user can click refresh
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRate();
  }, []);

  const yenNum = Number(yenInput) || 0;
  const convertedIdr = data ? Math.round(yenNum * data.rate) : 0;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-900 transition hover:bg-amber-100 sm:gap-1.5 sm:px-3 sm:text-xs"
        title="Klik untuk kalkulator konversi live JPY → IDR"
      >
        <ArrowLeftRight className="h-3 w-3 shrink-0 text-amber-600 sm:h-3.5 sm:w-3.5" />
        {data ? (
          <span>
            ¥1 ≈ {formatCurrencyIDR(data.rate)}
          </span>
        ) : (
          <span>JPY/IDR</span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-[min(18rem,calc(100vw-1.5rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-xl">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-navy-900">
                Kurs Live JPY → IDR
              </p>
              <p className="text-[10px] text-slate-400">
                {data?.source ?? "open.er-api.com"}
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={loadRate}
                disabled={loading}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
                title="Perbarui kurs"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                />
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {data ? (
            <div className="space-y-3">
              <div className="rounded-lg bg-amber-50 p-2.5 text-center">
                <p className="text-[10px] font-medium text-amber-700">
                  Nilai Tukar Saat Ini
                </p>
                <p className="text-base font-bold text-navy-900">
                  ¥1 = Rp{data.rate.toFixed(2)}
                </p>
              </div>

              <div className="space-y-1">
                <label className="text-[11px] font-medium text-slate-600">
                  Konversi Yen (JPY) ke Rupiah (IDR)
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-500">¥</span>
                  <input
                    type="number"
                    min={0}
                    value={yenInput}
                    onChange={(e) => setYenInput(e.target.value)}
                    className="h-9 w-full rounded-lg border border-slate-200 px-2.5 text-xs font-medium text-navy-900 focus:border-electric-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                <span className="text-slate-500">
                  {formatCurrencyJPY(yenNum)}
                </span>
                <span className="font-bold text-emerald-700">
                  = {formatCurrencyIDR(convertedIdr)}
                </span>
              </div>

              <p className="text-[10px] text-slate-400">
                Update: {new Date(data.updatedAt).toLocaleString("id-ID")}
              </p>
            </div>
          ) : (
            <p className="py-4 text-center text-xs text-slate-500">
              {loading ? "Mengambil kurs live..." : "Kurs belum tersedia. Klik refresh."}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
