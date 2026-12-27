"use client";

import { useState, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, LifeBuoy, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTimeID } from "@/lib/utils";

export interface TicketRow {
  id: string;
  ticket_number: string;
  category: string;
  priority: string;
  status: string;
  subject: string;
  description: string;
  resolution_notes: string | null;
  reported_at: string;
  customers: { customer_code: string; full_name: string } | null;
  technicians: { technician_code: string; full_name: string } | null;
}

export function TicketsClient({
  tickets,
  customers,
  technicians,
  canWrite,
  canUpdateStatus,
}: {
  tickets: TicketRow[];
  customers: { id: string; customer_code: string; full_name: string }[];
  technicians: { id: string; technician_code: string; full_name: string }[];
  canWrite: boolean;
  canUpdateStatus: boolean;
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    customer_id: "",
    category: "INTERNET_DOWN",
    priority: "HIGH",
    subject: "",
    description: "",
    assigned_technician_id: "",
  });

  const filtered = useMemo(() => {
    if (!statusFilter) return tickets;
    return tickets.filter((t) => t.status === statusFilter);
  }, [tickets, statusFilter]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_id: form.customer_id || null,
          assigned_technician_id: form.assigned_technician_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat tiket gangguan.");
        return;
      }
      toast.success("Tiket gangguan berhasil dibuat.");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusChange(id: string, status: string) {
    const res = await fetch(`/api/tickets/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    if (!res.ok) {
      toast.error("Gagal memperbarui status tiket.");
      return;
    }
    toast.success(`Status tiket diperbarui menjadi ${status}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Customer Support & Ticket Management
          </h2>
          <p className="text-sm text-slate-500">
            Kelola tiket gangguan pelanggan dari OPEN hingga RESOLVED / CLOSED.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">Semua Status</option>
            <option value="OPEN">OPEN</option>
            <option value="IN_PROGRESS">IN_PROGRESS</option>
            <option value="WAITING">WAITING</option>
            <option value="RESOLVED">RESOLVED</option>
            <option value="CLOSED">CLOSED</option>
          </select>
          {canWrite && (
            <Button variant="electric" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Buat Tiket
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <LifeBuoy className="h-4 w-4 text-electric-500" />
            Daftar Tiket Gangguan ({filtered.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Tidak ada tiket gangguan untuk filter ini.
            </p>
          ) : (
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Ticket ID</th>
                  <th className="py-2.5 pr-4 font-medium">Pelanggan</th>
                  <th className="py-2.5 pr-4 font-medium">Kategori / Prioritas</th>
                  <th className="py-2.5 pr-4 font-medium">Subjek</th>
                  <th className="py-2.5 pr-4 font-medium">Teknisi</th>
                  <th className="py-2.5 pr-4 font-medium">Laporan</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-navy-900">{t.ticket_number}</td>
                    <td className="py-3 pr-4">{t.customers?.full_name ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <Badge variant="navy">{t.category}</Badge>
                      <p className="mt-1 text-[11px] font-medium text-slate-500">{t.priority}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{t.subject}</p>
                      <p className="max-w-[240px] truncate text-slate-500">{t.description}</p>
                    </td>
                    <td className="py-3 pr-4">{t.technicians?.full_name ?? "Belum ditugaskan"}</td>
                    <td className="py-3 pr-4 text-slate-500">{formatDateTimeID(t.reported_at)}</td>
                    <td className="py-3">
                      {canUpdateStatus ? (
                        <select
                          value={t.status}
                          onChange={(e) => handleStatusChange(t.id, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="OPEN">OPEN</option>
                          <option value="IN_PROGRESS">IN_PROGRESS</option>
                          <option value="WAITING">WAITING</option>
                          <option value="RESOLVED">RESOLVED</option>
                          <option value="CLOSED">CLOSED</option>
                        </select>
                      ) : (
                        <Badge variant={t.status === "RESOLVED" || t.status === "CLOSED" ? "success" : "warning"}>
                          {t.status}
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
              <h3 className="text-base font-bold text-navy-900">Buat Tiket Gangguan</h3>
              <button onClick={() => setOpen(false)} className="p-1 text-slate-500"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Kategori</Label>
                  <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                    <option value="INTERNET_DOWN">INTERNET_DOWN</option>
                    <option value="SLOW_CONNECTION">SLOW_CONNECTION</option>
                    <option value="LOS">LOS</option>
                    <option value="ROUTER_PROBLEM">ROUTER_PROBLEM</option>
                    <option value="FIBER_OPTIC_PROBLEM">FIBER_OPTIC_PROBLEM</option>
                    <option value="BILLING_COMPLAINT">BILLING_COMPLAINT</option>
                    <option value="INSTALLATION_REQUEST">INSTALLATION_REQUEST</option>
                    <option value="OTHER">OTHER</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Prioritas</Label>
                  <select value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                    <option value="LOW">LOW</option><option value="NORMAL">NORMAL</option>
                    <option value="HIGH">HIGH</option><option value="CRITICAL">CRITICAL</option>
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
                <select value={form.assigned_technician_id} onChange={(e) => setForm({ ...form, assigned_technician_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— Belum ditugaskan —</option>
                  {technicians.map((t) => <option key={t.id} value={t.id}>{t.technician_code} — {t.full_name}</option>)}
                </select>
              </div>
              <div className="space-y-1"><Label>Subjek *</Label><Input required value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} placeholder="Contoh: Lampu LOS merah berkedip" /></div>
              <div className="space-y-1"><Label>Deskripsi Masalah *</Label><Input required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Simpan Tiket</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
