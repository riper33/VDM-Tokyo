"use client";

import { useState, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  MessageSquare,
  ExternalLink,
  Copy,
  CheckCircle2,
  SkipForward,
  X,
  Search,
  Send,
  Loader2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  normalizeWhatsAppDigits,
  buildWhatsAppUrl,
  splitCustomerCode,
} from "@/lib/utils";

export interface WaCustomerItem {
  id: string;
  customer_code: string;
  full_name: string;
  whatsapp_number: string;
  package_name: string | null;
  area_zone: string | null;
  installation_date: string | null;
  billing_due_day: number | null;
  payment_status: string;
  monthly_price: number;
  days_overdue: number;
  whatsapp_opt_out: boolean;
}

type CategoryKey =
  | "ALL"
  | "D1_7"
  | "D8_14"
  | "D15_30"
  | "D31_60"
  | "GT_60";

interface TemplateCategory {
  key: CategoryKey;
  label: string;
  badge: string;
  defaultTemplate: string;
}

const TEMPLATE_CATEGORIES: TemplateCategory[] = [
  {
    key: "ALL",
    label: "Semua",
    badge: "Umum",
    defaultTemplate:
      "Yth. {{customer_name}},\n\nKami dari *VDM-Tokyo* mengingatkan pembayaran layanan *{{package_name}}* (ID: {{customer_code}}).\n\nMohon segera melakukan pembayaran agar layanan tetap aktif. Terima kasih.",
  },
  {
    key: "D1_7",
    label: "1–7 Hari",
    badge: "Pengingat",
    defaultTemplate:
      "Yth. {{customer_name}},\n\nPengingat pembayaran layanan *{{package_name}}* (ID: {{customer_code}}) sudah berjalan {{days}} hari.\n\nMohon segera melakukan pembayaran agar koneksi tetap lancar. Terima kasih.",
  },
  {
    key: "D8_14",
    label: "8–14 Hari",
    badge: "Tagihan",
    defaultTemplate:
      "Yth. {{customer_name}},\n\nTagihan layanan *{{package_name}}* (ID: {{customer_code}}) belum terverifikasi selama {{days}} hari.\n\nMohon segera konfirmasi pembayaran Anda. Terima kasih.",
  },
  {
    key: "D15_30",
    label: "15–30 Hari",
    badge: "Peringatan",
    defaultTemplate:
      "Yth. {{customer_name}},\n\n*Peringatan Tunggakan VDM-Tokyo*\nPaket: {{package_name}} (ID: {{customer_code}})\nKeterlambatan: {{days}} hari.\n\nMohon segera menyelesaikan pembayaran untuk menghindari penonaktifan layanan.",
  },
  {
    key: "D31_60",
    label: "31–60 Hari",
    badge: "Eskalasi",
    defaultTemplate:
      "Yth. {{customer_name}},\n\n*Pemberitahuan Eskalasi VDM-Tokyo*\nTagihan *{{package_name}}* (ID: {{customer_code}}) telah menunggak {{days}} hari.\n\nMohon segera menghubungi admin kami untuk penyelesaian layanan.",
  },
  {
    key: "GT_60",
    label: "> 60 Hari",
    badge: "Tunggakan Berat",
    defaultTemplate:
      "Yth. {{customer_name}},\n\n*Tunggakan > 60 Hari — VDM-Tokyo*\nPaket: {{package_name}} (ID: {{customer_code}})\nPeriode: {{area_zone}} ({{days}} hari).\n\nHarap segera konfirmasi pembayaran atau status layanan Anda kepada admin VDM-Tokyo.",
  },
];

const PAGE_SIZE = 50;

function renderTemplate(template: string, item: WaCustomerItem): string {
  return template
    .replaceAll("{{customer_name}}", item.full_name)
    .replaceAll("{{customer_code}}", item.customer_code)
    .replaceAll("{{package_name}}", item.package_name ?? "Internet / SIM")
    .replaceAll("{{area_zone}}", item.area_zone ?? "-")
    .replaceAll("{{days}}", String(item.days_overdue))
    .replaceAll("{{due_date}}", item.installation_date ?? "-");
}

function getWaUrl(item: WaCustomerItem, message: string): string | null {
  return buildWhatsAppUrl(item.whatsapp_number, message);
}

function formatWaPhone(raw: string): string | null {
  return normalizeWhatsAppDigits(raw);
}

export function WhatsAppQuickClient({
  items,
  totalUnpaidCount,
  areaOptions,
  packageOptions,
  initialArea,
  initialPkg,
}: {
  items: WaCustomerItem[];
  totalUnpaidCount: number;
  areaOptions: string[];
  packageOptions: string[];
  initialArea: string;
  initialPkg: string;
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [category, setCategory] = useState<CategoryKey>("ALL");
  const [search, setSearch] = useState("");
  const [area, setArea] = useState(initialArea);
  const [pkg, setPkg] = useState(initialPkg);
  const [page, setPage] = useState(1);

  const [templates, setTemplates] = useState<Record<CategoryKey, string>>(() =>
    TEMPLATE_CATEGORIES.reduce(
      (acc, t) => ({ ...acc, [t.key]: t.defaultTemplate }),
      {} as Record<CategoryKey, string>
    )
  );

  const [openedIds, setOpenedIds] = useState<string[]>([]);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkIndex, setBulkIndex] = useState(0);

  function applyServerFilter(nextArea: string, nextPkg: string) {
    const params = new URLSearchParams();
    if (nextArea) params.set("area", nextArea);
    if (nextPkg) params.set("pkg", nextPkg);
    const qs = params.toString();
    setPage(1);
    startTransition(() => {
      router.push(qs ? `/whatsapp?${qs}` : "/whatsapp");
    });
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (category === "D1_7" && !(item.days_overdue >= 1 && item.days_overdue <= 7)) return false;
      if (category === "D8_14" && !(item.days_overdue >= 8 && item.days_overdue <= 14)) return false;
      if (category === "D15_30" && !(item.days_overdue >= 15 && item.days_overdue <= 30)) return false;
      if (category === "D31_60" && !(item.days_overdue >= 31 && item.days_overdue <= 60)) return false;
      if (category === "GT_60" && !(item.days_overdue > 60)) return false;
      if (!q) return true;
      return (
        item.full_name.toLowerCase().includes(q) ||
        item.customer_code.toLowerCase().includes(q) ||
        item.whatsapp_number.toLowerCase().includes(q)
      );
    });
  }, [items, category, search]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const pageItems = useMemo(
    () => filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE),
    [filtered, currentPage]
  );

  const sendableItems = useMemo(
    () =>
      filtered.filter(
        (i) => !i.whatsapp_opt_out && Boolean(formatWaPhone(i.whatsapp_number))
      ),
    [filtered]
  );

  const counts = useMemo(() => {
    const c: Record<CategoryKey, number> = {
      ALL: items.length,
      D1_7: 0,
      D8_14: 0,
      D15_30: 0,
      D31_60: 0,
      GT_60: 0,
    };
    items.forEach((i) => {
      if (i.days_overdue >= 1 && i.days_overdue <= 7) c.D1_7 += 1;
      else if (i.days_overdue >= 8 && i.days_overdue <= 14) c.D8_14 += 1;
      else if (i.days_overdue >= 15 && i.days_overdue <= 30) c.D15_30 += 1;
      else if (i.days_overdue >= 31 && i.days_overdue <= 60) c.D31_60 += 1;
      else if (i.days_overdue > 60) c.GT_60 += 1;
    });
    return c;
  }, [items]);

  const activeTemplate = templates[category];

  function openSingleWa(item: WaCustomerItem) {
    const msg = renderTemplate(activeTemplate, item);
    const url = getWaUrl(item, msg);
    if (!url) {
      toast.error(`Nomor WA tidak valid untuk ${item.full_name}`);
      return;
    }
    window.open(url, "_blank", "noopener,noreferrer");
    setOpenedIds((prev) => (prev.includes(item.id) ? prev : [...prev, item.id]));
  }

  async function copyMessage(item: WaCustomerItem) {
    const msg = renderTemplate(activeTemplate, item);
    await navigator.clipboard.writeText(msg);
    toast.success(`Pesan untuk ${item.full_name} disalin.`);
  }

  function startBulk() {
    if (sendableItems.length === 0) {
      toast.error("Tidak ada nomor WA valid di kategori ini.");
      return;
    }
    setBulkIndex(0);
    setBulkOpen(true);
  }

  const currentBulkItem = sendableItems[bulkIndex];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">WhatsApp Center</h2>
          <p className="text-sm text-slate-500">
            Total{" "}
            <strong className="text-navy-900">
              {new Intl.NumberFormat("id-ID").format(totalUnpaidCount)}
            </strong>{" "}
            pelanggan belum bayar
          </p>
        </div>
        <Button
          type="button"
          onClick={startBulk}
          className="bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
        >
          <Send className="h-4 w-4" />
          Kirim WA Sekaligus ({new Intl.NumberFormat("id-ID").format(sendableItems.length)})
        </Button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {TEMPLATE_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => {
              setCategory(cat.key);
              setPage(1);
            }}
            className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
              category === cat.key
                ? "bg-navy-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {cat.label} ({new Intl.NumberFormat("id-ID").format(counts[cat.key])})
          </button>
        ))}
      </div>

      {/* Template + Filters */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">
              Template —{" "}
              <span className="text-electric-600">
                {TEMPLATE_CATEGORIES.find((c) => c.key === category)?.badge}
              </span>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5">
            <textarea
              rows={5}
              value={activeTemplate}
              onChange={(e) =>
                setTemplates((prev) => ({
                  ...prev,
                  [category]: e.target.value,
                }))
              }
              className="w-full rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs leading-relaxed text-slate-800 focus:border-electric-500 focus:bg-white focus:outline-none"
            />
            <p className="text-[11px] text-slate-400">
              Tag: {"{{customer_name}}"} · {"{{customer_code}}"} ·{" "}
              {"{{package_name}}"} · {"{{area_zone}}"} · {"{{days}}"}
            </p>
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Filter</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Cari nama, ID, WA..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select
                value={area}
                onChange={(e) => {
                  setArea(e.target.value);
                  applyServerFilter(e.target.value, pkg);
                }}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"
              >
                <option value="">Semua Bulan</option>
                {areaOptions.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
              <select
                value={pkg}
                onChange={(e) => {
                  setPkg(e.target.value);
                  applyServerFilter(area, e.target.value);
                }}
                className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"
              >
                <option value="">Semua Paket</option>
                {packageOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            {isPending && (
              <p className="flex items-center gap-1.5 text-xs text-electric-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memuat...
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Customer Cards List with Pagination */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-emerald-600" />
            Daftar Pelanggan ({new Intl.NumberFormat("id-ID").format(filtered.length)})
            {openedIds.length > 0 && (
              <span className="text-xs font-normal text-emerald-700">
                · {openedIds.length} dibuka
              </span>
            )}
          </CardTitle>
          {totalPages > 1 && (
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage <= 1}
                onClick={() => setPage(currentPage - 1)}
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <span className="text-xs font-medium text-slate-600">
                {currentPage} / {totalPages}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={currentPage >= totalPages}
                onClick={() => setPage(currentPage + 1)}
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          )}
        </CardHeader>
        <CardContent className="space-y-2.5">
          {pageItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Tidak ada pelanggan pada filter ini.
            </div>
          ) : (
            pageItems.map((item) => {
              const hasPhone = Boolean(formatWaPhone(item.whatsapp_number));
              const wasOpened = openedIds.includes(item.id);
              const { baseId, tag } = splitCustomerCode(item.customer_code);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-3.5 transition hover:border-emerald-200 sm:flex-row sm:items-center"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-navy-900">
                        {item.full_name}
                      </p>
                      <Badge
                        variant={
                          item.days_overdue > 60
                            ? "danger"
                            : item.days_overdue > 14
                              ? "warning"
                              : "default"
                        }
                      >
                        {item.days_overdue} hari
                      </Badge>
                      {tag && (
                        <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          {tag}
                        </span>
                      )}
                      {wasOpened && (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          Dibuka
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{baseId}</span> ·{" "}
                      {item.package_name ?? "—"} · {item.area_zone ?? "—"} ·{" "}
                      <strong className="text-slate-700">
                        {item.whatsapp_number}
                      </strong>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => copyMessage(item)}
                    >
                      <Copy className="h-3.5 w-3.5" />
                      Salin
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      disabled={!hasPhone || item.whatsapp_opt_out}
                      onClick={() => openSingleWa(item)}
                      className="bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50"
                    >
                      Tagih via WA
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              );
            })
          )}
        </CardContent>
      </Card>

      {/* Bulk Queue Modal */}
      {bulkOpen && currentBulkItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Antrean WA ({bulkIndex + 1} /{" "}
                  {new Intl.NumberFormat("id-ID").format(sendableItems.length)})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mb-4 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full bg-emerald-500 transition-all"
                style={{
                  width: `${Math.round(((bulkIndex + 1) / sendableItems.length) * 100)}%`,
                }}
              />
            </div>

            <div className="mb-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <p className="text-sm font-bold text-navy-900">
                {currentBulkItem.full_name}
              </p>
              <p className="mt-0.5 text-xs text-slate-600">
                {currentBulkItem.whatsapp_number} ·{" "}
                {currentBulkItem.package_name ?? "—"} ·{" "}
                {currentBulkItem.days_overdue} hari
              </p>
              <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-200 bg-white p-3 font-sans text-xs leading-relaxed text-slate-700">
                {renderTemplate(activeTemplate, currentBulkItem)}
              </pre>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  if (bulkIndex + 1 < sendableItems.length) {
                    setBulkIndex(bulkIndex + 1);
                  } else {
                    setBulkOpen(false);
                    toast.success("Semua antrean selesai.");
                  }
                }}
              >
                <SkipForward className="h-4 w-4" />
                Lewati
              </Button>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => copyMessage(currentBulkItem)}
                >
                  <Copy className="h-4 w-4" />
                  Salin
                </Button>
                <Button
                  type="button"
                  size="sm"
                  className="bg-emerald-600 text-white hover:bg-emerald-700"
                  onClick={() => {
                    openSingleWa(currentBulkItem);
                    if (bulkIndex + 1 < sendableItems.length) {
                      setBulkIndex(bulkIndex + 1);
                    } else {
                      setBulkOpen(false);
                      toast.success("Semua antrean telah dibuka.");
                    }
                  }}
                >
                  Buka WA &amp; Lanjut
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
