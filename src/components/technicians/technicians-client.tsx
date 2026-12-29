"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Wrench, X, Loader2, Pencil } from "lucide-react";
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
  role_label?: string;
  work_orders_count: number;
}

const ROLE_OPTIONS = [
  "Super Admin",
  "Admin",
  "Admin Remote",
  "Customer Service",
  "Finance",
  "Warehouse",
  "Affiliate",
];

const EMPTY_FORM = {
  technician_code: "",
  full_name: "",
  whatsapp_number: "",
  work_area: "",
  role_label: "Admin Remote",
  status: "ACTIVE",
  work_schedule: "Senin–Sabtu 08:00–17:00",
};

export function TechniciansClient({
  technicians,
  canWrite,
}: {
  technicians: TechRow[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);

  function openCreate() {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setOpen(true);
  }

  function openEdit(t: TechRow) {
    setEditingId(t.id);
    setForm({
      technician_code: t.technician_code,
      full_name: t.full_name,
      whatsapp_number: t.whatsapp_number === "—" ? "" : t.whatsapp_number,
      work_area: t.work_area ?? "",
      role_label: t.role_label ?? "Admin Remote",
      status: t.status,
      work_schedule: t.work_schedule ?? "",
    });
    setOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const url = editingId ? `/api/technicians/${editingId}` : "/api/technicians";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan data admin staf.");
        return;
      }
      toast.success(
        editingId
          ? "Data admin staf berhasil diperbarui."
          : "Admin staf berhasil ditambahkan."
      );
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
            Kelola data, kontak WhatsApp, role/jabatan, dan jadwal setiap staf operasional.
          </p>
        </div>
        {canWrite && (
          <Button variant="electric" onClick={openCreate}>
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
              Belum ada admin staf terdaftar.
            </p>
          ) : (
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">ID Staf</th>
                  <th className="py-2.5 pr-4 font-medium">Nama &amp; WA</th>
                  <th className="py-2.5 pr-4 font-medium">Role / Jabatan</th>
                  <th className="py-2.5 pr-4 font-medium">Wilayah Kerja</th>
                  <th className="py-2.5 pr-4 font-medium">Jadwal</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  {canWrite && (
                    <th className="py-2.5 text-right font-medium">Aksi</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {technicians.map((t) => (
                  <tr key={t.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-mono font-semibold text-navy-900">
                      {t.technician_code}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium text-slate-900">{t.full_name}</p>
                      <p className="text-slate-500">{t.whatsapp_number}</p>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="info">{t.role_label ?? "Admin Remote"}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">{t.work_area ?? "—"}</td>
                    <td className="py-3 pr-4 text-slate-600">{t.work_schedule ?? "—"}</td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          t.status === "ACTIVE"
                            ? "success"
                            : t.status === "ON_LEAVE"
                              ? "warning"
                              : "default"
                        }
                      >
                        {t.status}
                      </Badge>
                    </td>
                    {canWrite && (
                      <td className="py-3 text-right">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEdit(t)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                {editingId ? "Edit Admin Staf" : "Tambah Admin Staf"}
              </h3>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="space-y-1">
                <Label>ID Staf *</Label>
                <Input
                  required
                  value={form.technician_code}
                  onChange={(e) =>
                    setForm({ ...form, technician_code: e.target.value })
                  }
                  placeholder="STAF-01"
                />
              </div>
              <div className="space-y-1">
                <Label>Nama Lengkap *</Label>
                <Input
                  required
                  value={form.full_name}
                  onChange={(e) =>
                    setForm({ ...form, full_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Role / Jabatan</Label>
                <select
                  value={form.role_label}
                  onChange={(e) =>
                    setForm({ ...form, role_label: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                >
                  {ROLE_OPTIONS.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label>Nomor WhatsApp</Label>
                <Input
                  value={form.whatsapp_number}
                  onChange={(e) =>
                    setForm({ ...form, whatsapp_number: e.target.value })
                  }
                  placeholder="8180xxxx / 62812xxxx"
                />
              </div>
              <div className="space-y-1">
                <Label>Wilayah Kerja</Label>
                <Input
                  value={form.work_area}
                  onChange={(e) =>
                    setForm({ ...form, work_area: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Jadwal Kerja</Label>
                <Input
                  value={form.work_schedule}
                  onChange={(e) =>
                    setForm({ ...form, work_schedule: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1">
                <Label>Status</Label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="ON_LEAVE">ON_LEAVE</option>
                  <option value="INACTIVE">INACTIVE</option>
                </select>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
