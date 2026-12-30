"use client";

import { useState, useEffect, useRef } from "react";
import { Search, Loader2, X, User } from "lucide-react";
import { splitCustomerCode, formatCurrencyJPY } from "@/lib/utils";

export interface PickedCustomer {
  id: string;
  customer_code: string;
  full_name: string;
  whatsapp_number?: string | null;
  package_name?: string | null;
  monthly_price?: number | null;
  payment_status?: string | null;
  area_zone?: string | null;
}

export function CustomerPicker({
  value,
  onChange,
  initialQuery = "",
  placeholder = "Ketik nama, nomor SMARTPIT, atau WhatsApp...",
  required = false,
}: {
  value: PickedCustomer | null;
  onChange: (customer: PickedCustomer | null) => void;
  initialQuery?: string;
  placeholder?: string;
  required?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<PickedCustomer[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  useEffect(() => {
    if (value) return;
    const trimmed = query.trim();
    if (!open && !trimmed) return;

    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/customers?q=${encodeURIComponent(trimmed)}`,
          { cache: "no-store" }
        );
        if (!res.ok) return;
        const json = await res.json();
        const list = Array.isArray(json.customers)
          ? (json.customers.slice(0, 15) as PickedCustomer[])
          : [];
        setResults(list);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 220);

    return () => clearTimeout(timer);
  }, [query, open, value]);

  if (value) {
    const { baseId, tag } = splitCustomerCode(value.customer_code);
    return (
      <div className="flex items-center justify-between gap-2 rounded-xl border border-electric-200 bg-electric-50/70 px-3 py-2 text-xs dark:border-blue-500/40 dark:bg-blue-500/15">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-electric-500 text-white">
            <User className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="truncate font-bold text-navy-900 dark:text-slate-100">
                {value.full_name}
              </span>
              {tag && (
                <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  {tag}
                </span>
              )}
            </div>
            <p className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-300">
              {baseId}
              {value.package_name ? ` · ${value.package_name}` : ""}
              {value.monthly_price ? ` · ${formatCurrencyJPY(value.monthly_price)}` : ""}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(null);
            setQuery("");
            setOpen(true);
          }}
          className="rounded-lg p-1 text-slate-500 transition hover:bg-white hover:text-navy-900 dark:hover:bg-slate-800"
          title="Ganti pelanggan"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          required={required}
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          className="h-10 w-full rounded-lg border border-slate-200 bg-white pl-9 pr-9 text-sm text-slate-800 focus:border-electric-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-electric-500" />
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-11 z-50 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white p-1 shadow-xl dark:border-slate-700 dark:bg-slate-900">
          {loading && results.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-500">
              Mencari pelanggan...
            </p>
          ) : results.length === 0 ? (
            <p className="px-3 py-4 text-center text-xs text-slate-500">
              {query.trim()
                ? "Pelanggan tidak ditemukan. Coba kata kunci lain."
                : "Ketik nama atau nomor SMARTPIT untuk mencari."}
            </p>
          ) : (
            results.map((c) => {
              const { baseId, tag } = splitCustomerCode(c.customer_code);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onChange(c);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs transition hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-semibold text-navy-900 dark:text-slate-100">
                        {c.full_name}
                      </span>
                      {tag && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {tag}
                        </span>
                      )}
                    </div>
                    <p className="truncate font-mono text-[11px] text-slate-500 dark:text-slate-400">
                      {baseId}
                      {c.whatsapp_number ? ` · ${c.whatsapp_number}` : ""}
                      {c.package_name ? ` · ${c.package_name}` : ""}
                    </p>
                  </div>
                  {c.payment_status && (
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        c.payment_status === "PAID"
                          ? "bg-emerald-50 text-emerald-700"
                          : "bg-amber-50 text-amber-700"
                      }`}
                    >
                      {c.payment_status}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
