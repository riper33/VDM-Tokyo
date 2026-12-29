"use client";

import { useState, useEffect, useTransition, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Plus,
  Search,
  Download,
  Eye,
  Pencil,
  Archive,
  X,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import {
  buildWhatsAppUrl,
  BILLING_CYCLE_PRESETS,
  extractBillingCycle,
  splitCustomerCode,
  ADMIN_STAFF_OPTIONS,
  extractAdminStaff,
} from "@/lib/utils";
import type { Database } from "@/types/database";

type CustomerRow = Database["public"]["Tables"]["customers"]["Row"];
type PackageRow = Pick<
  Database["public"]["Tables"]["internet_packages"]["Row"],
  "id" | "name" | "bandwidth_down_mbps" | "monthly_price"
>;
type TechnicianRow = Pick<
  Database["public"]["Tables"]["technicians"]["Row"],
  "id" | "full_name" | "technician_code"
>;

interface CustomersClientProps {
  initialCustomers: CustomerRow[];
  totalCount: number;
  currentPage: number;
  pageSize: number;
  initialFilters: {
    q: string;
    status: string;
    payment: string;
    area: string;
    pkg: string;
  };
  areaOptions: string[];
  packageOptions: string[];
  packages: PackageRow[];
  technicians: TechnicianRow[];
  canWrite: boolean;
}

function extractEmail(notes: string | null): string | null {
  if (!notes) return null;
  const m = notes.match(/Email:\s*([^|\s]+)/i);
  return m ? m[1] : null;
}

function extractShipment(notes: string | null): string | null {
  if (!notes) return null;
  const m = notes.match(/Pengiriman:\s*([^|]+)/i);
  return m ? m[1].trim() : null;
}

function toWaHref(raw: string): string | null {
  return buildWhatsAppUrl(raw);
}

const EMPTY_FORM = {
  customer_code: "",
  full_name: "",
  whatsapp_number: "",
  installation_address: "",
  area_zone: "",
  latitude: "",
  longitude: "",
  package_id: "",
  package_name: "",
  bandwidth_label: "",
  monthly_price: "0",
  installation_date: "",
  billing_due_day: "10",
  billing_cycle: "",
  customer_status: "ACTIVE",
  payment_status: "UNPAID",
  installed_by_technician_id: "",
  admin_staff_name: "",
  device_serial_number: "",
  device_mac_address: "",
  ip_address: "",
  odp_odc_code: "",
  notes: "",
};

export function CustomersClient({
  initialCustomers,
  totalCount,
  currentPage,
  pageSize,
  initialFilters,
  areaOptions,
  packageOptions,
  packages,
  technicians,
  canWrite,
}: CustomersClientProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [customers, setCustomers] = useState<CustomerRow[]>(initialCustomers);
  const [search, setSearch] = useState(initialFilters.q);
  const [statusFilter, setStatusFilter] = useState(initialFilters.status);
  const [paymentFilter, setPaymentFilter] = useState(initialFilters.payment);
  const [areaFilter, setAreaFilter] = useState(initialFilters.area);
  const [packageFilter, setPackageFilter] = useState(initialFilters.pkg);

  useEffect(() => {
    setCustomers(initialCustomers);
  }, [initialCustomers]);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

  function navigateWithFilters(next: {
    page?: number;
    q?: string;
    status?: string;
    payment?: string;
    area?: string;
    pkg?: string;
  }) {
    const params = new URLSearchParams();
    const p = next.page ?? 1;
    const qVal = (next.q ?? search).trim();
    const sVal = next.status ?? statusFilter;
    const payVal = next.payment ?? paymentFilter;
    const aVal = next.area ?? areaFilter;
    const pkgVal = next.pkg ?? packageFilter;
    if (p > 1) params.set("page", String(p));
    if (qVal) params.set("q", qVal);
    if (sVal) params.set("status", sVal);
    if (payVal) params.set("payment", payVal);
    if (aVal) params.set("area", aVal);
    if (pkgVal) params.set("pkg", pkgVal);
    const qs = params.toString();
    startTransition(() => {
      router.push(qs ? `/customers?${qs}` : "/customers");
    });
  }

  function handleSearchSubmit(e: FormEvent) {
    e.preventDefault();
    navigateWithFilters({ page: 1, q: search });
  }

  function resetFilters() {
    setSearch("");
    setStatusFilter("");
    setPaymentFilter("");
    setAreaFilter("");
    setPackageFilter("");
    startTransition(() => {
      router.push("/customers");
    });
  }

  const filtered = customers;

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  }

  function openEdit(c: CustomerRow) {
    setEditingId(c.id);
    setForm({
      customer_code: c.customer_code,
      full_name: c.full_name,
      whatsapp_number: c.whatsapp_number,
      installation_address: c.installation_address,
      area_zone: c.area_zone ?? "",
      latitude: c.latitude !== null ? String(c.latitude) : "",
      longitude: c.longitude !== null ? String(c.longitude) : "",
      package_id: c.package_id ?? "",
      package_name: c.package_name ?? "",
      bandwidth_label: c.bandwidth_label ?? "",
      monthly_price: String(c.monthly_price ?? 0),
      installation_date: c.installation_date ?? "",
      billing_due_day: c.billing_due_day ? String(c.billing_due_day) : "",
      billing_cycle: extractBillingCycle(c.notes) ?? "",
      customer_status: c.customer_status,
      payment_status: c.payment_status,
      installed_by_technician_id: c.installed_by_technician_id ?? "",
      admin_staff_name: extractAdminStaff(c.notes) ?? "",
      device_serial_number: c.device_serial_number ?? "",
      device_mac_address: c.device_mac_address ?? "",
      ip_address: c.ip_address ?? "",
      odp_odc_code: c.odp_odc_code ?? "",
      notes: c.notes ?? "",
    });
    setModalOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedNotes = (form.notes || "")
        .replace(/\s*\|\s*Siklus:\s*[0-9]{1,2}\s*[-–]\s*[0-9]{1,2}/gi, "")
        .replace(/^Siklus:\s*[0-9]{1,2}\s*[-–]\s*[0-9]{1,2}\s*\|\s*/i, "")
        .replace(/^Siklus:\s*[0-9]{1,2}\s*[-–]\s*[0-9]{1,2}$/i, "")
        .replace(/\s*\|\s*Admin\s*Staf:\s*[^|]+/gi, "")
        .replace(/^Admin\s*Staf:\s*[^|]+\|\s*/i, "")
        .replace(/^Admin\s*Staf:\s*[^|]+$/i, "")
        .trim();
      const noteExtras: string[] = [];
      if (form.billing_cycle) noteExtras.push(`Siklus: ${form.billing_cycle}`);
      if (form.admin_staff_name) noteExtras.push(`Admin Staf: ${form.admin_staff_name}`);
      const mergedNotes = [cleanedNotes, ...noteExtras].filter(Boolean).join(" | ");

      // Support end-of-month cycle like "31-1" cleanly by storing due_day = 1 when cycle is 31-1
      const derivedDueDay =
        form.billing_cycle === "31-1"
          ? 1
          : form.billing_due_day
            ? Number(form.billing_due_day)
            : null;

      const payload = {
        ...form,
        notes: mergedNotes,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        package_id: form.package_id || null,
        installed_by_technician_id: form.installed_by_technician_id || null,
        monthly_price: Number(form.monthly_price || 0),
        billing_due_day: derivedDueDay,
      };
      delete (payload as Record<string, unknown>).billing_cycle;
      delete (payload as Record<string, unknown>).admin_staff_name;

      const url = editingId ? `/api/customers/${editingId}` : "/api/customers";
      const method = editingId ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();

      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan data pelanggan.");
        return;
      }

      if (editingId) {
        setCustomers((prev) =>
          prev.map((c) => (c.id === editingId ? json.customer : c))
        );
        toast.success("Data pelanggan berhasil diperbarui.");
      } else {
        setCustomers((prev) => [json.customer, ...prev]);
        toast.success("Pelanggan baru berhasil ditambahkan.");
      }
      setModalOpen(false);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleArchive(c: CustomerRow) {
    const ok = window.confirm(
      `Arsipkan pelanggan ${c.customer_code} (${c.full_name})?`
    );
    if (!ok) return;

    try {
      const res = await fetch(`/api/customers/${c.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengarsipkan pelanggan.");
        return;
      }
      setCustomers((prev) => prev.filter((item) => item.id !== c.id));
      toast.success("Pelanggan berhasil diarsipkan.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    }
  }

  function handleExportCsv() {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (areaFilter) params.set("area", areaFilter);
    window.location.href = `/api/customers/export?${params.toString()}`;
  }

  function customerBadge(status: string) {
    if (status === "ACTIVE") return "success";
    if (status === "SUSPENDED") return "danger";
    if (status === "PENDING_INSTALL") return "info";
    return "default";
  }

  function paymentBadge(status: string) {
    if (status === "PAID") return "success";
    if (status === "OVERDUE") return "danger";
    if (status === "PARTIALLY_PAID") return "warning";
    return "default";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Customer Management
          </h2>
          <p className="text-sm text-slate-500">
            Total{" "}
            <span className="font-semibold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(totalCount)}
            </span>{" "}
            pelanggan · Halaman {currentPage} dari {totalPages}.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={handleExportCsv}>
            <Download className="h-4 w-4" />
            Export CSV / Excel
          </Button>
          {canWrite && (
            <Button variant="electric" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Tambah Pelanggan
            </Button>
          )}
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <form
            onSubmit={handleSearchSubmit}
            className="grid gap-3 md:grid-cols-6"
          >
            <div className="relative md:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Cari SMARTPIT, nama, email, WA, resi... (Enter)"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                navigateWithFilters({ page: 1, status: e.target.value });
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">Semua Status</option>
              <option value="ACTIVE">ACTIVE</option>
              <option value="INACTIVE">INACTIVE</option>
              <option value="SUSPENDED">SUSPENDED</option>
              <option value="PENDING_INSTALL">PENDING_INSTALL</option>
            </select>
            <select
              value={paymentFilter}
              onChange={(e) => {
                setPaymentFilter(e.target.value);
                navigateWithFilters({ page: 1, payment: e.target.value });
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">Semua Pembayaran</option>
              <option value="PAID">PAID</option>
              <option value="UNPAID">UNPAID</option>
              <option value="OVERDUE">OVERDUE</option>
            </select>
            <select
              value={packageFilter}
              onChange={(e) => {
                setPackageFilter(e.target.value);
                navigateWithFilters({ page: 1, pkg: e.target.value });
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">Semua Paket</option>
              {packageOptions.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              value={areaFilter}
              onChange={(e) => {
                setAreaFilter(e.target.value);
                navigateWithFilters({ page: 1, area: e.target.value });
              }}
              className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
            >
              <option value="">Semua Bulan Order</option>
              {areaOptions.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
            {(search || statusFilter || paymentFilter || packageFilter || areaFilter) && (
              <div className="md:col-span-6 flex items-center justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={resetFilters}>
                  Reset Filter
                </Button>
                <Button type="submit" variant="electric" size="sm">
                  Terapkan Pencarian
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <CardTitle>Daftar Pelanggan</CardTitle>
            <CardDescription>
              Menampilkan {filtered.length} baris (server-side pagination dari{" "}
              {new Intl.NumberFormat("id-ID").format(totalCount)} total data di Supabase).
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            {isPending && (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-electric-600">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Memuat...
              </span>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage <= 1 || isPending}
              onClick={() => navigateWithFilters({ page: currentPage - 1 })}
            >
              <ChevronLeft className="h-4 w-4" />
              Sebelumnya
            </Button>
            <span className="text-xs font-medium text-slate-600">
              {currentPage} / {totalPages}
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={currentPage >= totalPages}
              onClick={() => navigateWithFilters({ page: currentPage + 1 })}
            >
              Berikutnya
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent
          className={`overflow-x-auto transition-opacity ${isPending ? "opacity-60" : "opacity-100"}`}
        >
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Tidak ada pelanggan yang cocok dengan filter / kata kunci tersebut.
            </div>
          ) : (
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">SMARTPIT / ID</th>
                  <th className="py-2.5 pr-4 font-medium">Pelanggan & Email</th>
                  <th className="py-2.5 pr-4 font-medium">WhatsApp</th>
                  <th className="py-2.5 pr-4 font-medium">Paket</th>
                  <th className="py-2.5 pr-4 font-medium">Bulan & Tgl Order</th>
                  <th className="py-2.5 pr-4 font-medium">Resi / Pengiriman</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Pembayaran</th>
                  <th className="py-2.5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => {
                  const email = extractEmail(c.notes);
                  const ship = extractShipment(c.notes);
                  const waHref = toWaHref(c.whatsapp_number);
                  const { baseId, tag } = splitCustomerCode(c.customer_code);
                  return (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4">
                      <div className="flex flex-col items-start gap-1">
                        <span className="font-mono text-[11px] font-semibold text-navy-900">
                          {baseId}
                        </span>
                        {tag && (
                          <span className="inline-flex rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-amber-800">
                            {tag}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{c.full_name}</p>
                      {email && (
                        <p className="truncate max-w-[200px] text-[11px] text-slate-400">
                          {email}
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      {waHref ? (
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-emerald-700 hover:underline"
                        >
                          {c.whatsapp_number}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-slate-400">{c.whatsapp_number}</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 font-medium text-slate-800">
                      {c.package_name ?? "—"}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p>{c.area_zone ?? "—"}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.installation_date ?? "—"}
                        {extractBillingCycle(c.notes)
                          ? ` · Siklus ${extractBillingCycle(c.notes)}`
                          : c.billing_due_day
                            ? ` · Tgl ${c.billing_due_day}`
                            : ""}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p className="font-mono text-[11px]">
                        {c.odp_odc_code ?? "—"}
                      </p>
                      {ship && (
                        <p className="text-[11px] text-slate-400">{ship}</p>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={customerBadge(c.customer_status)}>
                        {c.customer_status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={paymentBadge(c.payment_status)}>
                        {c.payment_status}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          href={`/customers/${c.id}`}
                          className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                          title="Detail"
                        >
                          <Eye className="h-4 w-4" />
                        </Link>
                        {canWrite && (
                          <>
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              className="rounded-lg p-1.5 text-electric-600 hover:bg-electric-50"
                              title="Edit"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleArchive(c)}
                              className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                              title="Arsipkan"
                            >
                              <Archive className="h-4 w-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Modal Add / Edit */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-navy-900">
                {editingId ? "Edit Pelanggan" : "Tambah Pelanggan Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Customer ID *</Label>
                <Input
                  required
                  value={form.customer_code}
                  onChange={(e) =>
                    setForm({ ...form, customer_code: e.target.value })
                  }
                  placeholder="VDM-0001"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nama Pelanggan *</Label>
                <Input
                  required
                  value={form.full_name}
                  onChange={(e) =>
                    setForm({ ...form, full_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Nomor WhatsApp *</Label>
                <Input
                  required
                  value={form.whatsapp_number}
                  onChange={(e) =>
                    setForm({ ...form, whatsapp_number: e.target.value })
                  }
                  placeholder="6281234567890"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Wilayah</Label>
                <Input
                  value={form.area_zone}
                  onChange={(e) =>
                    setForm({ ...form, area_zone: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Alamat Pemasangan *</Label>
                <Input
                  required
                  value={form.installation_address}
                  onChange={(e) =>
                    setForm({ ...form, installation_address: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Paket Internet</Label>
                <Input
                  value={form.package_name}
                  onChange={(e) =>
                    setForm({ ...form, package_name: e.target.value })
                  }
                  placeholder="Home 50 Mbps"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Bandwidth</Label>
                <Input
                  value={form.bandwidth_label}
                  onChange={(e) =>
                    setForm({ ...form, bandwidth_label: e.target.value })
                  }
                  placeholder="50 Mbps"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Harga Bulanan (JPY / ¥) *</Label>
                <Input
                  type="number"
                  min={0}
                  required
                  value={form.monthly_price}
                  onChange={(e) =>
                    setForm({ ...form, monthly_price: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Siklus Jatuh Tempo (1–31 / 31–1)</Label>
                <select
                  value={form.billing_cycle}
                  onChange={(e) =>
                    setForm({ ...form, billing_cycle: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                >
                  {BILLING_CYCLE_PRESETS.map((preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Tanggal Jatuh Tempo (1–31)</Label>
                <Input
                  type="number"
                  min={1}
                  max={31}
                  value={form.billing_due_day}
                  onChange={(e) =>
                    setForm({ ...form, billing_due_day: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status Pelanggan</Label>
                <select
                  value={form.customer_status}
                  onChange={(e) =>
                    setForm({ ...form, customer_status: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                  <option value="SUSPENDED">SUSPENDED</option>
                  <option value="PENDING_INSTALL">PENDING_INSTALL</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Admin Staf</Label>
                <select
                  value={form.admin_staff_name}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      admin_staff_name: e.target.value,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">— Pilih Admin Staf —</option>
                  {ADMIN_STAFF_OPTIONS.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                  {technicians
                    .filter(
                      (t) =>
                        !ADMIN_STAFF_OPTIONS.some(
                          (n) => n.toLowerCase() === t.full_name.toLowerCase()
                        )
                    )
                    .map((t) => (
                      <option key={t.id} value={t.full_name}>
                        {t.full_name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Serial Number Perangkat</Label>
                <Input
                  value={form.device_serial_number}
                  onChange={(e) =>
                    setForm({ ...form, device_serial_number: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>MAC Address</Label>
                <Input
                  value={form.device_mac_address}
                  onChange={(e) =>
                    setForm({ ...form, device_mac_address: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>IP Address</Label>
                <Input
                  value={form.ip_address}
                  onChange={(e) =>
                    setForm({ ...form, ip_address: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label>ODP / ODC</Label>
                <Input
                  value={form.odp_odc_code}
                  onChange={(e) =>
                    setForm({ ...form, odp_odc_code: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label>Catatan Tambahan</Label>
                <Input
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {editingId ? "Simpan Perubahan" : "Tambah Pelanggan"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
