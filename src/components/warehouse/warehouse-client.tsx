"use client";

import { useState, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  ArrowLeftRight,
  Download,
  AlertTriangle,
  QrCode,
  Building2,
  X,
  Loader2,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { formatCurrencyIDR, formatDateTimeID } from "@/lib/utils";

export interface WarehouseItemRow {
  id: string;
  item_code: string;
  name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  mac_address: string | null;
  stock_quantity: number;
  min_stock_threshold: number;
  unit: string;
  condition: string;
  storage_location: string | null;
  purchase_price: number;
  status: string;
  qr_code_value: string | null;
  warehouse_categories: { id: string; code: string; name: string } | null;
  suppliers: { id: string; supplier_code: string; name: string } | null;
}

export interface WarehouseTxRow {
  id: string;
  transaction_number: string;
  transaction_type: string;
  quantity: number;
  previous_quantity: number;
  new_quantity: number;
  from_location: string | null;
  to_location: string | null;
  usage_notes: string | null;
  transaction_date: string;
  warehouse_items: { item_code: string; name: string } | null;
  customers: { customer_code: string; full_name: string } | null;
  technicians: { technician_code: string; full_name: string } | null;
}

interface LookupOption {
  id: string;
  code?: string;
  name?: string;
  full_name?: string;
  customer_code?: string;
  technician_code?: string;
}

export function WarehouseClient({
  items,
  transactions,
  categories,
  suppliers,
  customers,
  technicians,
  canWrite,
}: {
  items: WarehouseItemRow[];
  transactions: WarehouseTxRow[];
  categories: LookupOption[];
  suppliers: LookupOption[];
  customers: LookupOption[];
  technicians: LookupOption[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [itemOpen, setItemOpen] = useState(false);
  const [txItem, setTxItem] = useState<WarehouseItemRow | null>(null);
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [itemForm, setItemForm] = useState({
    item_code: "",
    name: "",
    category_id: categories[0]?.id ?? "",
    brand: "",
    model: "",
    serial_number: "",
    mac_address: "",
    stock_quantity: "0",
    min_stock_threshold: "5",
    unit: "PCS",
    condition: "NEW",
    storage_location: "",
    purchase_price: "0",
    supplier_id: "",
    status: "AVAILABLE",
  });

  const [txForm, setTxForm] = useState({
    transaction_type: "STOCK_OUT",
    quantity: "1",
    customer_id: "",
    technician_id: "",
    to_location: "",
    usage_notes: "",
  });

  const [supForm, setSupForm] = useState({
    supplier_code: "",
    name: "",
    contact_person: "",
    phone: "",
    email: "",
  });

  const lowStockItems = useMemo(
    () => items.filter((i) => i.stock_quantity <= i.min_stock_threshold),
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((i) => {
      if (statusFilter && i.status !== statusFilter) return false;
      if (!q) return true;
      return (
        i.item_code.toLowerCase().includes(q) ||
        i.name.toLowerCase().includes(q) ||
        (i.serial_number ?? "").toLowerCase().includes(q) ||
        (i.brand ?? "").toLowerCase().includes(q) ||
        (i.storage_location ?? "").toLowerCase().includes(q)
      );
    });
  }, [items, search, statusFilter]);

  function statusBadge(status: string) {
    if (status === "AVAILABLE") return "success";
    if (status === "INSTALLED") return "info";
    if (status === "DAMAGED" || status === "LOST") return "danger";
    return "warning";
  }

  async function handleCreateItem(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/warehouse/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...itemForm,
          category_id: itemForm.category_id || null,
          supplier_id: itemForm.supplier_id || null,
          stock_quantity: Number(itemForm.stock_quantity || 0),
          min_stock_threshold: Number(itemForm.min_stock_threshold || 0),
          purchase_price: Number(itemForm.purchase_price || 0),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menambah perangkat.");
        return;
      }
      toast.success("Perangkat warehouse berhasil ditambahkan.");
      setItemOpen(false);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateTx(e: FormEvent) {
    e.preventDefault();
    if (!txItem) return;
    setSaving(true);
    try {
      const res = await fetch("/api/warehouse/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          item_id: txItem.id,
          transaction_type: txForm.transaction_type,
          quantity: Number(txForm.quantity),
          customer_id: txForm.customer_id || null,
          technician_id: txForm.technician_id || null,
          to_location: txForm.to_location || null,
          usage_notes: txForm.usage_notes || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mencatat mutasi stok.");
        return;
      }
      toast.success(
        `Mutasi ${txForm.transaction_type} berhasil. Stok baru: ${json.new_quantity}.`
      );
      setTxItem(null);
      setTxForm({
        transaction_type: "STOCK_OUT",
        quantity: "1",
        customer_id: "",
        technician_id: "",
        to_location: "",
        usage_notes: "",
      });
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCreateSupplier(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/warehouse/suppliers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(supForm),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menambah supplier.");
        return;
      }
      toast.success("Supplier berhasil ditambahkan.");
      setSupplierOpen(false);
      setSupForm({
        supplier_code: "",
        name: "",
        contact_person: "",
        phone: "",
        email: "",
      });
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Warehouse & Inventory Management
          </h2>
          <p className="text-sm text-slate-500">
            {items.length} jenis perangkat · {lowStockItems.length} peringatan
            stok menipis · {suppliers.length} supplier.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              window.location.href = "/api/warehouse/export";
            }}
          >
            <Download className="h-4 w-4" />
            Export Inventory CSV
          </Button>
          {canWrite && (
            <>
              <Button variant="outline" onClick={() => setSupplierOpen(true)}>
                <Building2 className="h-4 w-4" />
                Supplier
              </Button>
              <Button variant="electric" onClick={() => setItemOpen(true)}>
                <Plus className="h-4 w-4" />
                Tambah Perangkat
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Low Stock Alert */}
      {lowStockItems.length > 0 && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-semibold">
              Low Stock Alert ({lowStockItems.length} perangkat)
            </p>
            <p className="mt-1 text-amber-800">
              {lowStockItems
                .slice(0, 6)
                .map((i) => `${i.name} (${i.stock_quantity}/${i.min_stock_threshold})`)
                .join(" · ")}
            </p>
          </div>
        </div>
      )}

      {/* Filter */}
      <Card>
        <CardContent className="grid gap-3 p-4 md:grid-cols-3">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
            <Input
              placeholder="Cari kode, nama perangkat, serial number, brand, lokasi..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">Semua Status</option>
            <option value="AVAILABLE">AVAILABLE</option>
            <option value="INSTALLED">INSTALLED</option>
            <option value="RESERVED">RESERVED</option>
            <option value="DAMAGED">DAMAGED</option>
            <option value="MAINTENANCE">MAINTENANCE</option>
            <option value="LOST">LOST</option>
          </select>
        </CardContent>
      </Card>

      {/* Inventory table */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Perangkat Warehouse ({filtered.length})</CardTitle>
          <CardDescription>
            Setiap pengeluaran mencatat penerima (pelanggan / teknisi) dan
            histori stok.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Belum ada perangkat di warehouse.
            </p>
          ) : (
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Item / QR</th>
                  <th className="py-2.5 pr-4 font-medium">Perangkat & Kategori</th>
                  <th className="py-2.5 pr-4 font-medium">SN / Lokasi</th>
                  <th className="py-2.5 pr-4 font-medium">Stok</th>
                  <th className="py-2.5 pr-4 font-medium">Harga Beli</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Mutasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => {
                  const isLow = item.stock_quantity <= item.min_stock_threshold;
                  return (
                    <tr key={item.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-navy-900">
                          {item.item_code}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-slate-400">
                          <QrCode className="h-3 w-3" />
                          {item.qr_code_value ?? item.item_code}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{item.name}</p>
                        <p className="text-slate-500">
                          {item.warehouse_categories?.name ?? "—"} ·{" "}
                          {item.brand ?? ""} {item.model ?? ""}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">
                        <p>{item.serial_number ?? "—"}</p>
                        <p className="text-[11px] text-slate-400">
                          {item.storage_location ?? "—"}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <span
                          className={`font-bold ${
                            isLow ? "text-amber-700" : "text-navy-900"
                          }`}
                        >
                          {item.stock_quantity} {item.unit}
                        </span>
                        <p className="text-[11px] text-slate-400">
                          Min: {item.min_stock_threshold}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        {formatCurrencyIDR(item.purchase_price)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={statusBadge(item.status)}>
                          {item.status}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        {canWrite && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setTxItem(item)}
                          >
                            <ArrowLeftRight className="h-3.5 w-3.5" />
                            Mutasi
                          </Button>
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

      {/* Inventory History */}
      <Card>
        <CardHeader>
          <CardTitle>Riwayat Mutasi Stok ({transactions.length})</CardTitle>
          <CardDescription>
            Stock In, Stock Out, Transfer, Adjustment, dan Stock Opname terbaru.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {transactions.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Belum ada mutasi stok tercatat.
            </p>
          ) : (
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-4 font-medium">No. Transaksi</th>
                  <th className="py-2 pr-4 font-medium">Perangkat</th>
                  <th className="py-2 pr-4 font-medium">Tipe</th>
                  <th className="py-2 pr-4 font-medium">Perubahan</th>
                  <th className="py-2 pr-4 font-medium">Penerima / Tujuan</th>
                  <th className="py-2 font-medium">Waktu</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {transactions.map((tx) => (
                  <tr key={tx.id}>
                    <td className="py-2.5 pr-4 font-semibold text-navy-900">
                      {tx.transaction_number}
                    </td>
                    <td className="py-2.5 pr-4">
                      {tx.warehouse_items?.item_code} — {tx.warehouse_items?.name}
                    </td>
                    <td className="py-2.5 pr-4">
                      <Badge variant="navy">{tx.transaction_type}</Badge>
                    </td>
                    <td className="py-2.5 pr-4">
                      {tx.previous_quantity} → <strong>{tx.new_quantity}</strong>
                    </td>
                    <td className="py-2.5 pr-4 text-slate-600">
                      {tx.customers?.full_name ||
                        tx.technicians?.full_name ||
                        tx.to_location ||
                        tx.usage_notes ||
                        "—"}
                    </td>
                    <td className="py-2.5 text-slate-500">
                      {formatDateTimeID(tx.transaction_date)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Modal Tambah Perangkat */}
      {itemOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Tambah Perangkat Warehouse
              </h3>
              <button onClick={() => setItemOpen(false)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateItem} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label>Item ID *</Label>
                <Input required value={itemForm.item_code} onChange={(e) => setItemForm({ ...itemForm, item_code: e.target.value })} placeholder="ONT-0001" />
              </div>
              <div className="space-y-1">
                <Label>Nama Perangkat *</Label>
                <Input required value={itemForm.name} onChange={(e) => setItemForm({ ...itemForm, name: e.target.value })} placeholder="ZTE F609 V3" />
              </div>
              <div className="space-y-1">
                <Label>Kategori</Label>
                <select value={itemForm.category_id} onChange={(e) => setItemForm({ ...itemForm, category_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Supplier</Label>
                <select value={itemForm.supplier_id} onChange={(e) => setItemForm({ ...itemForm, supplier_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— Pilih Supplier —</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Brand</Label>
                <Input value={itemForm.brand} onChange={(e) => setItemForm({ ...itemForm, brand: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Serial Number</Label>
                <Input value={itemForm.serial_number} onChange={(e) => setItemForm({ ...itemForm, serial_number: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Stok Awal</Label>
                <Input type="number" min={0} value={itemForm.stock_quantity} onChange={(e) => setItemForm({ ...itemForm, stock_quantity: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Min Stok (Alert)</Label>
                <Input type="number" min={0} value={itemForm.min_stock_threshold} onChange={(e) => setItemForm({ ...itemForm, min_stock_threshold: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Lokasi Penyimpanan</Label>
                <Input value={itemForm.storage_location} onChange={(e) => setItemForm({ ...itemForm, storage_location: e.target.value })} placeholder="Rak A-01" />
              </div>
              <div className="space-y-1">
                <Label>Harga Beli (IDR)</Label>
                <Input type="number" min={0} value={itemForm.purchase_price} onChange={(e) => setItemForm({ ...itemForm, purchase_price: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
                <Button type="button" variant="outline" onClick={() => setItemOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Mutasi Stok */}
      {txItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Mutasi Stok — {txItem.item_code}
              </h3>
              <button onClick={() => setTxItem(null)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-3 text-xs text-slate-500">
              Stok saat ini: <strong>{txItem.stock_quantity} {txItem.unit}</strong>
            </p>
            <form onSubmit={handleCreateTx} className="space-y-3">
              <div className="space-y-1">
                <Label>Jenis Mutasi</Label>
                <select value={txForm.transaction_type} onChange={(e) => setTxForm({ ...txForm, transaction_type: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="STOCK_IN">STOCK_IN (Masuk)</option>
                  <option value="STOCK_OUT">STOCK_OUT (Keluar)</option>
                  <option value="TRANSFER">TRANSFER (Pindah Lokasi)</option>
                  <option value="ADJUSTMENT">ADJUSTMENT (Koreksi Stok)</option>
                  <option value="OPNAME">OPNAME (Stock Opname)</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Jumlah *</Label>
                <Input type="number" min={0} required value={txForm.quantity} onChange={(e) => setTxForm({ ...txForm, quantity: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Pelanggan Penerima (opsional)</Label>
                <select value={txForm.customer_id} onChange={(e) => setTxForm({ ...txForm, customer_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— Tidak ada —</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.customer_code} — {c.full_name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Teknisi Penerima (opsional)</Label>
                <select value={txForm.technician_id} onChange={(e) => setTxForm({ ...txForm, technician_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— Tidak ada —</option>
                  {technicians.map((t) => <option key={t.id} value={t.id}>{t.technician_code} — {t.full_name}</option>)}
                </select>
              </div>
              {txForm.transaction_type === "TRANSFER" && (
                <div className="space-y-1">
                  <Label>Lokasi Tujuan</Label>
                  <Input value={txForm.to_location} onChange={(e) => setTxForm({ ...txForm, to_location: e.target.value })} placeholder="Rak B-02" />
                </div>
              )}
              <div className="space-y-1">
                <Label>Catatan Penggunaan</Label>
                <Input value={txForm.usage_notes} onChange={(e) => setTxForm({ ...txForm, usage_notes: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setTxItem(null)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Catat Mutasi
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Tambah Supplier */}
      {supplierOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Tambah Supplier</h3>
              <button onClick={() => setSupplierOpen(false)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateSupplier} className="space-y-3">
              <div className="space-y-1">
                <Label>Kode Supplier *</Label>
                <Input required value={supForm.supplier_code} onChange={(e) => setSupForm({ ...supForm, supplier_code: e.target.value })} placeholder="SUP-001" />
              </div>
              <div className="space-y-1">
                <Label>Nama Supplier *</Label>
                <Input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>PIC / Kontak</Label>
                <Input value={supForm.contact_person} onChange={(e) => setSupForm({ ...supForm, contact_person: e.target.value })} />
              </div>
              <div className="space-y-1">
                <Label>Telepon</Label>
                <Input value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setSupplierOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Supplier
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
