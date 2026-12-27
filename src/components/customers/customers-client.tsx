"use client";

import { useState, useMemo, type FormEvent } from "react";
import Link from "next/link";
import {
  Plus,
  Search,
  Download,
  Eye,
  Pencil,
  Archive,
  X,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { formatCurrencyIDR } from "@/lib/utils";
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
  packages: PackageRow[];
  technicians: TechnicianRow[];
  canWrite: boolean;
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
  customer_status: "ACTIVE",
  payment_status: "UNPAID",
  installed_by_technician_id: "",
  device_serial_number: "",
  device_mac_address: "",
  ip_address: "",
  odp_odc_code: "",
  notes: "",
};

export function CustomersClient({
  initialCustomers,
  packages,
  technicians,
  canWrite,
}: CustomersClientProps) {
  const [customers, setCustomers] = useState<CustomerRow[]>(initialCustomers);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [areaFilter, setAreaFilter] = useState("");
  const [packageFilter, setPackageFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const areaOptions = useMemo(() => {
    const set = new Set<string>();
    customers.forEach((c) => {
      if (c.area_zone) set.add(c.area_zone);
    });
    return Array.from(set).sort();
  }, [customers]);

  const packageOptions = useMemo(() => {
    const set = new Set<string>();
    customers.forEach((c) => {
      if (c.package_name) set.add(c.package_name);
    });
    packages.forEach((p) => set.add(p.name));
    return Array.from(set).sort();
  }, [customers, packages]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (statusFilter && c.customer_status !== statusFilter) return false;
      if (areaFilter && c.area_zone !== areaFilter) return false;
      if (packageFilter && c.package_name !== packageFilter) return false;
      if (!q) return true;
      return (
        c.customer_code.toLowerCase().includes(q) ||
        c.full_name.toLowerCase().includes(q) ||
        c.whatsapp_number.toLowerCase().includes(q) ||
        (c.odp_odc_code ?? "").toLowerCase().includes(q) ||
        (c.installation_address ?? "").toLowerCase().includes(q)
      );
    });
  }, [customers, search, statusFilter, areaFilter, packageFilter]);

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
      customer_status: c.customer_status,
      payment_status: c.payment_status,
      installed_by_technician_id: c.installed_by_technician_id ?? "",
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
      const payload = {
        ...form,
        latitude: form.latitude ? Number(form.latitude) : null,
        longitude: form.longitude ? Number(form.longitude) : null,
        package_id: form.package_id || null,
        installed_by_technician_id: form.installed_by_technician_id || null,
        monthly_price: Number(form.monthly_price || 0),
        billing_due_day: form.billing_due_day
          ? Number(form.billing_due_day)
          : null,
      };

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
            Kelola pelanggan VDM-Tokyo ({filtered.length} dari{" "}
            {customers.length} ditampilkan).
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
        <CardContent className="grid gap-3 p-4 md:grid-cols-4">
          <div className="relative md:col-span-1">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Cari ID, nama, WA, ODP..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">Semua Status</option>
            <option value="ACTIVE">ACTIVE</option>
            <option value="INACTIVE">INACTIVE</option>
            <option value="SUSPENDED">SUSPENDED</option>
            <option value="PENDING_INSTALL">PENDING_INSTALL</option>
          </select>
          <select
            value={packageFilter}
            onChange={(e) => setPackageFilter(e.target.value)}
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
            onChange={(e) => setAreaFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
          >
            <option value="">Semua Wilayah</option>
            {areaOptions.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Pelanggan</CardTitle>
          <CardDescription>
            Data berasal dari Supabase (hasil sinkronisasi Google Sheets dan input aplikasi).
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Belum ada data pelanggan yang cocok. Tambahkan pelanggan baru atau
              jalankan sinkronisasi di Data Synchronization Center.
            </div>
          ) : (
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Customer ID</th>
                  <th className="py-2.5 pr-4 font-medium">Nama & WA</th>
                  <th className="py-2.5 pr-4 font-medium">Wilayah / ODP</th>
                  <th className="py-2.5 pr-4 font-medium">Paket / Harga</th>
                  <th className="py-2.5 pr-4 font-medium">Jatuh Tempo</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Pembayaran</th>
                  <th className="py-2.5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-navy-900">
                      {c.customer_code}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{c.full_name}</p>
                      <p className="text-slate-500">{c.whatsapp_number}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p>{c.area_zone ?? "—"}</p>
                      <p className="text-[11px] text-slate-400">
                        {c.odp_odc_code ?? "—"}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{c.package_name ?? "—"}</p>
                      <p className="text-slate-500">
                        {formatCurrencyIDR(c.monthly_price)}
                      </p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {c.billing_due_day ? `Tgl ${c.billing_due_day}` : "—"}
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
                ))}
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
                <Label>Harga Bulanan (IDR) *</Label>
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
                <Label>Teknisi Pemasangan</Label>
                <select
                  value={form.installed_by_technician_id}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      installed_by_technician_id: e.target.value,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">— Pilih Teknisi —</option>
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.technician_code} — {t.full_name}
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
