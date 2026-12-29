"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Wrench, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface TechRow {
  id: string;
  technician_code: string;
  full_name: string;
  whatsapp_number: string;
  work_area: string | null;
  status: string;
  work_schedule: string | null;
  work_orders_count: number;
}

export function TechniciansClient({
  technicians,
  canWrite,
}: {
  technicians: TechRow[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    technician_code: "",
    full_name: "",
    whatsapp_number: "",
    work_area: "",
    status: "ACTIVE",
    work_schedule: "Senin–Sabtu 08:00–17:00",
  });

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/technicians", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menambah teknisi.");
        return;
      }
      toast.success("Teknisi berhasil ditambahkan.");
      setOpen(false);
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
          <h2 className="text-xl font-bold text-navy-900">Admin Staf</h2>
          <p className="text-sm text-slate-500">
            Data admin staf operasional, kontak, jadwal, dan penugasan.
          </p>
        </div>
        {canWrite && (
          <Button variant="electric" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" />
            Tambah Admin Staf
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Wrench className="h-4 w-4 text-electric-500" />
            Daftar Admin Staf ({technicians.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {technicians.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Belum ada admin staf tambahan terdaftar. Daftar default: Ian san, Darius san, Rini san, Iky san, Steven san.
            </p>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">ID Staf</th>
                  <th className="py-2.5 pr-4 font-medium">Nama & WA</th>
                  <th className="py-2.5 pr-4 font-medium">Wilayah Kerja</th>
                  <th className="py-2.5 pr-4 font-medium">Jadwal</th>
                  <th className="py-2.5 pr-4 font-medium">Total Work Order</th>
                  <th className="py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {technicians.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-navy-900">{t.technician_code}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{t.full_name}</p>
                      <p className="text-slate-500">{t.whatsapp_number}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{t.work_area ?? "—"}</td>
                    <td className="py-3 pr-4 text-slate-600">{t.work_schedule ?? "—"}</td>
                    <td className="py-3 pr-4 font-semibold">{t.work_orders_count}</td>
                    <td className="py-3">
                      <Badge variant={t.status === "ACTIVE" ? "success" : t.status === "ON_LEAVE" ? "warning" : "default"}>
                        {t.status}
                      </Badge>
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
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Tambah Admin Staf</h3>
              <button onClick={() => setOpen(false)} className="p-1 text-slate-500"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="space-y-1"><Label>ID Staf *</Label><Input required value={form.technician_code} onChange={(e) => setForm({ ...form, technician_code: e.target.value })} placeholder="STAF-01" /></div>
              <div className="space-y-1"><Label>Nama Lengkap *</Label><Input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></div>
              <div className="space-y-1"><Label>Nomor WhatsApp *</Label><Input required value={form.whatsapp_number} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} placeholder="6281234567890" /></div>
              <div className="space-y-1"><Label>Wilayah Kerja</Label><Input value={form.work_area} onChange={(e) => setForm({ ...form, work_area: e.target.value })} /></div>
              <div className="space-y-1"><Label>Jadwal Kerja</Label><Input value={form.work_schedule} onChange={(e) => setForm({ ...form, work_schedule: e.target.value })} /></div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Simpan</Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
