"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, ClipboardList, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export interface WorkOrderRow {
  id: string;
  work_order_number: string;
  order_type: string;
  scheduled_date: string | null;
  status: string;
  priority: string;
  description: string;
  customers: { customer_code: string; full_name: string } | null;
  technicians: { technician_code: string; full_name: string } | null;
}

export function WorkOrdersClient({
  orders,
  customers,
  technicians,
  canWrite,
  canUpdateStatus,
}: {
  orders: WorkOrderRow[];
  customers: { id: string; customer_code: string; full_name: string }[];
  technicians: { id: string; technician_code: string; full_name: string }[];
  canWrite: boolean;
  canUpdateStatus: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    order_type: "INSTALLATION",
    customer_id: "",
    technician_id: "",
    scheduled_date: "",
    priority: "NORMAL",
    description: "",
  });

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/work-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_id: form.customer_id || null,
          technician_id: form.technician_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat work order.");
        return;
      }
      toast.success("Work order berhasil dibuat.");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: string) {
    const res = await fetch(`/api/work-orders/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      toast.error("Gagal memperbarui status.");
      return;
    }
    toast.success(`Status work order diperbarui menjadi ${status}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">Work Orders</h2>
          <p className="text-sm text-slate-500">
            Installation, Maintenance, Repair, dan Dismantle request untuk teknisi.
          </p>
        </div>
        {canWrite && (
          <Button variant="electric" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Buat Work Order
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-electric-500" />
            Daftar Work Order ({orders.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {orders.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Belum ada work order.
            </p>
          ) : (
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">No. WO</th>
                  <th className="py-2.5 pr-4 font-medium">Tipe / Prioritas</th>
                  <th className="py-2.5 pr-4 font-medium">Pelanggan</th>
                  <th className="py-2.5 pr-4 font-medium">Teknisi</th>
                  <th className="py-2.5 pr-4 font-medium">Jadwal</th>
                  <th className="py-2.5 pr-4 font-medium">Deskripsi</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((wo) => (
                  <tr key={wo.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-navy-900">{wo.work_order_number}</td>
                    <td className="py-3 pr-4">
                      <Badge variant="navy">{wo.order_type}</Badge>
                      <p className="mt-1 text-[11px] text-slate-500">{wo.priority}</p>
                    </td>
                    <td className="py-3 pr-4">{wo.customers?.full_name ?? "—"}</td>
                    <td className="py-3 pr-4">{wo.technicians?.full_name ?? "Belum ditugaskan"}</td>
                    <td className="py-3 pr-4 text-slate-600">{wo.scheduled_date ?? "—"}</td>
                    <td className="py-3 pr-4 max-w-[220px] truncate text-slate-600">{wo.description}</td>
                    <td className="py-3">
                      {canUpdateStatus ? (
                        <select
                          value={wo.status}
                          onChange={(e) => handleStatusChange(wo.id, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="PENDING">PENDING</option>
                          <option value="ASSIGNED">ASSIGNED</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="COMPLETED">COMPLETED</option>
                          <option value="CANCELLED">CANCELLED</option>
                        </select>
                      ) : (
                        <Badge variant={wo.status === "COMPLETED" ? "success" : "info"}>
                          {wo.status}
                        </Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Buat Work Order Baru</h3>
              <button onClick={() => setOpen(false)} className="p-1 text-slate-500"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Jenis Pekerjaan</Label>
                  <select value={form.order_type} onChange={(e) => setForm({ ...form, order_type: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                    <option value="INSTALLATION">INSTALLATION</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                    <option value="REPAIR">REPAIR</option>
                    <option value="DISMANTLE">DISMANTLE</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Prioritas</Label>
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                    <option value="LOW">LOW</option><option value="NORMAL">NORMAL</option>
                    <option value="HIGH">HIGH</option><option value="URGENT">URGENT</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Pelanggan</Label>
                <select value={form.customer_id} onChange={(e) => setForm({ ...form, customer_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— Pilih Pelanggan —</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.customer_code} — {c.full_name}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Assign Teknisi</Label>
                <select value={form.technician_id} onChange={(e) => setForm({ ...form, technician_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— Belum ditugaskan —</option>
                  {technicians.map((t) => <option key={t.id} value={t.id}>{t.technician_code} — {t.full_name}</option>)}
                </select>
              </div>
              <div className="space-y-1"><Label>Jadwal Tanggal</Label><Input type="date" value={form.scheduled_date} onChange={(e) => setForm({ ...form, scheduled_date: e.target.value })} /></div>
              <div className="space-y-1"><Label>Deskripsi Pekerjaan *</Label><Input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Buat WO</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
