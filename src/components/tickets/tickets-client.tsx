"use client";

import { useState, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, LifeBuoy, X, Loader2, Search, Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CustomerPicker,
  type PickedCustomer,
} from "@/components/customers/customer-picker";
import { formatDateTimeID, splitCustomerCode } from "@/lib/utils";
import { TICKET_CATEGORY_OPTIONS } from "@/lib/constants/operations";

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
  technicians,
  initialSearch = "",
  initialCustomer = null,
  canWrite,
  canUpdateStatus,
}: {
  tickets: TicketRow[];
  technicians: { id: string; technician_code: string; full_name: string }[];
  initialSearch?: string;
  initialCustomer?: PickedCustomer | null;
  canWrite: boolean;
  canUpdateStatus: boolean;
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [open, setOpen] = useState(Boolean(initialCustomer && canWrite));
  const [saving, setSaving] = useState(false);
  const [pickedCustomer, setPickedCustomer] = useState<PickedCustomer | null>(
    initialCustomer
  );
  const [ticketProof, setTicketProof] = useState<File | null>(null);
  const [categoryLabel, setCategoryLabel] = useState<string>(
    TICKET_CATEGORY_OPTIONS[0].label
  );
  const [form, setForm] = useState({
    category: TICKET_CATEGORY_OPTIONS[0].code as string,
    priority: "HIGH",
    subject: "",
    description: "",
    assigned_technician_id: "",
  });

  const stats = useMemo(() => {
    const openCount = tickets.filter((t) => t.status === "OPEN").length;
    const progressCount = tickets.filter(
      (t) => t.status === "IN_PROGRESS" || t.status === "WAITING"
    ).length;
    const doneCount = tickets.filter(
      (t) => t.status === "RESOLVED" || t.status === "CLOSED"
    ).length;
    return {
      total: tickets.length,
      open: openCount,
      progress: progressCount,
      done: doneCount,
    };
  }, [tickets]);

  const filtered = useMemo(() => {
    return tickets.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          t.ticket_number.toLowerCase().includes(q) ||
          t.subject.toLowerCase().includes(q) ||
          t.description.toLowerCase().includes(q) ||
          (t.customers?.full_name ?? "").toLowerCase().includes(q) ||
          (t.customers?.customer_code ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [tickets, statusFilter, searchQuery]);

  function openNewTicket() {
    setForm({
      category: "ROUTER_PROBLEM",
      priority: "HIGH",
      subject: "",
      description: "",
      assigned_technician_id: "",
    });
    setPickedCustomer(null);
    setTicketProof(null);
    setOpen(true);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    if (!pickedCustomer) {
      toast.error("Silakan cari dan pilih pelanggan terlebih dahulu.");
      return;
    }
    setSaving(true);
    try {
      let finalDescription = `[Kategori: ${categoryLabel}]\n${form.description.trim()}`;
      if (ticketProof) {
        const fd = new FormData();
        fd.append("file", ticketProof);
        fd.append("kind", "ticket");
        const upRes = await fetch("/api/proofs", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          toast.error(upJson.error || "Gagal mengunggah foto bukti.");
          return;
        }
        finalDescription = `${finalDescription}\n\n[Bukti: ${upJson.url}]`;
      }
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          description: finalDescription,
          customer_id: pickedCustomer.id,
          assigned_technician_id: form.assigned_technician_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat tiket gangguan.");
        return;
      }
      if (json.pendingApproval) {
        toast.info(json.message || "Menunggu persetujuan Admin Staf.");
      } else {
        toast.success("Tiket gangguan berhasil dibuat.");
      }
      setOpen(false);
      setTicketProof(null);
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
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Support Tickets &amp; Kendala Unit
          </h2>
          <p className="text-sm text-slate-500">
            Catat gangguan layanan, keluhan pelanggan, dan permintaan tukar unit.
          </p>
        </div>
        {canWrite && (
          <Button variant="electric" onClick={openNewTicket} className="shrink-0">
            <Plus className="h-4 w-4" />
            Buat Tiket
          </Button>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Total Tiket</p>
            <p className="mt-1 text-2xl font-bold text-navy-900">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">OPEN</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats.open}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Diproses / Menunggu</p>
            <p className="mt-1 text-2xl font-bold text-electric-600">{stats.progress}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Selesai (Resolved)</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.done}</p>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <LifeBuoy className="h-4 w-4 text-electric-500" />
            Daftar Tiket ({filtered.length})
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari ticket, nama, SMARTPIT..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs focus:border-electric-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs"
            >
              <option value="">Semua Status</option>
              <option value="OPEN">OPEN</option>
              <option value="IN_PROGRESS">IN_PROGRESS</option>
              <option value="WAITING">WAITING</option>
              <option value="RESOLVED">RESOLVED</option>
              <option value="CLOSED">CLOSED</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-10 text-center text-xs text-slate-500">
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
                  <th className="py-2.5 pr-4 font-medium">Admin Staf / Teknisi</th>
                  <th className="py-2.5 pr-4 font-medium">Laporan</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((t) => {
                  const cust = t.customers
                    ? splitCustomerCode(t.customers.customer_code)
                    : null;
                  return (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-mono font-semibold text-navy-900">
                        {t.ticket_number}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-semibold text-navy-900">
                          {t.customers?.full_name ?? "—"}
                        </p>
                        {cust && (
                          <p className="font-mono text-[11px] text-slate-500">
                            {cust.baseId}
                            {cust.tag ? ` (${cust.tag})` : ""}
                          </p>
                        )}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant="navy">{t.category}</Badge>
                        <p className="mt-1 text-[11px] font-medium text-slate-500">
                          {t.priority}
                        </p>
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium text-slate-900">{t.subject}</p>
                        <p className="max-w-[240px] truncate text-slate-500">
                          {t.description.replace(/\[Bukti:[^\]]+\]/i, "").trim()}
                        </p>
                        {(() => {
                          const match = t.description?.match(/\[Bukti:\s*(\/api\/proofs\?id=[0-9a-f-]+)\]/i);
                          return match ? (
                            <a
                              href={match[1]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="mt-0.5 inline-block text-[11px] font-medium text-electric-600 hover:underline"
                            >
                              Lihat Foto Bukti
                            </a>
                          ) : null;
                        })()}
                      </td>
                      <td className="py-3 pr-4">
                        {t.technicians?.full_name ?? "Belum ditugaskan"}
                      </td>
                      <td className="py-3 pr-4 text-slate-500">
                        {formatDateTimeID(t.reported_at)}
                      </td>
                      <td className="py-3">
                        {canUpdateStatus ? (
                          <select
                            value={t.status}
                            onChange={(e) => handleStatusChange(t.id, e.target.value)}
                            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
                          >
                            <option value="OPEN">OPEN</option>
                            <option value="IN_PROGRESS">IN_PROGRESS</option>
                            <option value="WAITING">WAITING</option>
                            <option value="RESOLVED">RESOLVED</option>
                            <option value="CLOSED">CLOSED</option>
                          </select>
                        ) : (
                          <Badge
                            variant={
                              t.status === "RESOLVED" || t.status === "CLOSED"
                                ? "success"
                                : "warning"
                            }
                          >
                            {t.status}
                          </Badge>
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

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Buat Tiket Gangguan / Tukar Unit
                </h3>
                <p className="text-xs text-slate-500">
                  Cari pelanggan berdasarkan nama, SMARTPIT, atau nomor WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3.5">
              <div className="space-y-1">
                <Label>Pelanggan (Cari Nama / SMARTPIT / WA) *</Label>
                <CustomerPicker
                  value={pickedCustomer}
                  onChange={setPickedCustomer}
                  placeholder="Contoh: Muhammad Rifki atau 2082715..."
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Kategori</Label>
                  <select
                    value={categoryLabel}
                    onChange={(e) => {
                      const opt = TICKET_CATEGORY_OPTIONS.find(
                        (o) => o.label === e.target.value
                      );
                      setCategoryLabel(e.target.value);
                      setForm({ ...form, category: opt?.code ?? "OTHER" });
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    {TICKET_CATEGORY_OPTIONS.map((opt) => (
                      <option key={opt.label} value={opt.label}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Prioritas</Label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm({ ...form, priority: e.target.value })}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="LOW">LOW</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="CRITICAL">CRITICAL</option>
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Assign Admin Staf / Teknisi</Label>
                <select
                  value={form.assigned_technician_id}
                  onChange={(e) =>
                    setForm({ ...form, assigned_technician_id: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="">— Belum ditugaskan —</option>
                  {technicians.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.technician_code} — {t.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Subjek *</Label>
                <Input
                  required
                  value={form.subject}
                  onChange={(e) => setForm({ ...form, subject: e.target.value })}
                  placeholder="Contoh: Unit SIM / Router perlu ditukar (REISSUE)"
                />
              </div>
              <div className="space-y-1">
                <Label>Deskripsi Masalah *</Label>
                <textarea
                  required
                  rows={3}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="Tulis kronologi kendala, nomor seri lama, atau catatan pengiriman..."
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-electric-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <Label>Bukti Foto Kendala / Unit (Opsional)</Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:bg-slate-100">
                  <Camera className="h-4 w-4 text-amber-500" />
                  <span className="truncate">
                    {ticketProof
                      ? ticketProof.name
                      : "Pilih foto unit rusak / screenshot kendala (maks 5 MB)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setTicketProof(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Tiket
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
