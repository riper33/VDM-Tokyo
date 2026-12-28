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
    label: "Semua UNPAID",
    badge: "Umum",
    defaultTemplate:
      "Yth. {{customer_name}},\n\nKami dari *VDM-Tokyo* mengingatkan pembayaran layanan internet paket *{{package_name}}* (ID: {{customer_code}}).\n\nMohon segera melakukan pembayaran agar layanan Anda tetap aktif. Jika sudah membayar, silakan abaikan pesan ini.\n\nTerima kasih.\nVDM-Tokyo Customer Service",
  },
  {
    key: "D1_7",
    label: "1–7 Hari",
    badge: "Pengingat Ramah",
    defaultTemplate:
      "Yth. {{customer_name}},\n\nPengingat ramah dari *VDM-Tokyo*. Tagihan paket *{{package_name}}* (ID: {{customer_code}}) sudah berjalan {{days}} hari.\n\nMohon segera melakukan pembayaran agar koneksi tetap lancar. Terima kasih.\nVDM-Tokyo Customer Service",
  },
  {
    key: "D8_14",
    label: "8–14 Hari",
    badge: "Pengingat Tagihan",
    defaultTemplate:
      "Yth. {{customer_name}},\n\nKami dari *VDM-Tokyo* menginformasikan bahwa tagihan paket *{{package_name}}* (ID: {{customer_code}}) belum terverifikasi selama {{days}} hari.\n\nMohon segera konfirmasi pembayaran Anda. Terima kasih.\nVDM-Tokyo Customer Service",
  },
  {
    key: "D15_30",
    label: "15–30 Hari",
    badge: "Peringatan",
    defaultTemplate:
      "Yth. {{customer_name}},\n\n*Peringatan Tunggakan VDM-Tokyo*\nPaket: {{package_name}} (ID: {{customer_code}})\nKeterlambatan: {{days}} hari.\n\nMohon segera menyelesaikan pembayaran untuk menghindari penonaktifan layanan sementara.\nVDM-Tokyo Customer Service",
  },
  {
    key: "D31_60",
    label: "31–60 Hari",
    badge: "Eskalasi",
    defaultTemplate:
      "Yth. {{customer_name}},\n\n*Pemberitahuan Eskalasi VDM-Tokyo*\nTagihan paket *{{package_name}}* (ID: {{customer_code}}) telah menunggak selama {{days}} hari.\n\nMohon segera menghubungi admin kami untuk penyelesaian atau penonaktifan layanan.\nVDM-Tokyo Customer Service",
  },
  {
    key: "GT_60",
    label: "> 60 Hari",
    badge: "Tunggakan Berat",
    defaultTemplate:
      "Yth. {{customer_name}},\n\n*Pemberitahuan Tunggakan Berat (> 60 Hari) — VDM-Tokyo*\nPaket: {{package_name}} (ID: {{customer_code}})\nPeriode order: {{area_zone}} ({{days}} hari).\n\nHarap segera konfirmasi pembayaran atau status layanan Anda kepada tim admin VDM-Tokyo. Terima kasih.",
  },
];

function formatWaPhone(raw: string): string | null {
  const digits = raw.replace(/[^\d]/g, "");
  if (digits.length < 7) return null;
  if (digits.startsWith("0")) return `62${digits.slice(1)}`;
  return digits;
}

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
  const phone = formatWaPhone(item.whatsapp_number);
  if (!phone) return null;
  return `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;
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

  const [templates, setTemplates] = useState<Record<CategoryKey, string>>(() =>
    TEMPLATE_CATEGORIES.reduce(
      (acc, t) => ({ ...acc, [t.key]: t.defaultTemplate }),
      {} as Record<CategoryKey, string>
    )
  );

  // Track items opened via wa.me in current session
  const [openedIds, setOpenedIds] = useState<string[]>([]);

  // Bulk queue modal state
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkIndex, setBulkIndex] = useState(0);

  function applyServerFilter(nextArea: string, nextPkg: string) {
    const params = new URLSearchParams();
    if (nextArea) params.set("area", nextArea);
    if (nextPkg) params.set("pkg", nextPkg);
    const qs = params.toString();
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
      toast.error("Tidak ada pelanggan dengan nomor WA valid di kategori ini.");
      return;
    }
    setBulkIndex(0);
    setBulkOpen(true);
  }

  const currentBulkItem = sendableItems[bulkIndex];

  return (
    <div className="space-y-6">
      {/* Header matching TEC Keuangan style */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            WhatsApp Center
          </h2>
          <p className="text-sm text-slate-500">
            Kirim pengingat langsung via WhatsApp Web / Aplikasi{" "}
            <strong>tanpa setup API</strong> · Total{" "}
            {new Intl.NumberFormat("id-ID").format(totalUnpaidCount)} pelanggan
            UNPAID (menampilkan {items.length} terbaru).
          </p>
        </div>
        <Button
          type="button"
          onClick={startBulk}
          className="bg-emerald-600 text-white shadow-sm hover:bg-emerald-700"
        >
          <Send className="h-4 w-4" />
          Kirim WA Sekaligus ({sendableItems.length})
        </Button>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {TEMPLATE_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setCategory(cat.key)}
            className={`rounded-full px-4 py-1.5 text-xs font-medium transition ${
              category === cat.key
                ? "bg-navy-900 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            {cat.label} ({counts[cat.key]})
          </button>
        ))}
      </div>

      {/* Filters + Template Editor */}
      <div className="grid gap-4 lg:grid-cols-12">
        <Card className="lg:col-span-7">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">
              Template Pesan —{" "}
              <span className="text-electric-600">
                {TEMPLATE_CATEGORIES.find((c) => c.key === category)?.badge}
              </span>
            </CardTitle>
            <CardDescription>
              Variabel otomatis: <code>{"{{customer_name}}"}</code>,{" "}
              <code>{"{{customer_code}}"}</code>,{" "}
              <code>{"{{package_name}}"}</code>, <code>{"{{area_zone}}"}</code>,{" "}
              <code>{"{{days}}"}</code>.
            </CardDescription>
          </CardHeader>
          <CardContent>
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
          </CardContent>
        </Card>

        <Card className="lg:col-span-5">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm">Filter Daftar Pelanggan</CardTitle>
            <CardDescription>
              Pilih bulan order, paket, atau cari nama / nomor WA.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Cari nama, SMARTPIT, WA..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
                <option value="">Semua Bulan Order</option>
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
                Memuat ulang daftar...
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Customer Cards List (matching TEC Keuangan layout) */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <MessageSquare className="h-4 w-4 text-emerald-600" />
              Daftar Pelanggan Belum Bayar ({filtered.length})
            </CardTitle>
            <CardDescription>
              {openedIds.length} pesan dibuka via WhatsApp pada sesi ini.
            </CardDescription>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Tidak ada pelanggan UNPAID pada filter / kategori ini.
            </div>
          ) : (
            filtered.map((item) => {
              const hasPhone = Boolean(formatWaPhone(item.whatsapp_number));
              const wasOpened = openedIds.includes(item.id);
              return (
                <div
                  key={item.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-emerald-200 sm:flex-row sm:items-center"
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
                      {wasOpened && (
                        <Badge variant="success">
                          <CheckCircle2 className="mr-1 h-3 w-3" />
                          WA Dibuka
                        </Badge>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">
                      <span className="font-mono">{item.customer_code}</span> ·{" "}
                      {item.package_name ?? "—"} · {item.area_zone ?? "—"} · WA:{" "}
                      <strong>{item.whatsapp_number}</strong>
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

      {/* Bulk Sequential Queue Modal */}
      {bulkOpen && currentBulkItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Kirim WA Sekaligus ({bulkIndex + 1} / {sendableItems.length})
                </h3>
                <p className="text-xs text-slate-500">
                  Klik &ldquo;Buka WA &amp; Lanjut&rdquo; untuk membuka WhatsApp Web
                  satu per satu dengan pesan otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBulkOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Progress bar */}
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
                WA: <strong>{currentBulkItem.whatsapp_number}</strong> ·{" "}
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
                    toast.success("Semua antrean WA selesai!");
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
                      toast.success("Seluruh antrean WA telah dibuka!");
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
