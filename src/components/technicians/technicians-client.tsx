"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Wrench, X, Loader2, Pencil, CheckCircle2, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleSwitch } from "@/components/ui/switch";
import { formatDateTimeID } from "@/lib/utils";

interface RoleOption {
  id: string;
  code: string;
  name: string;
}

interface PermissionOption {
  id: string;
  code: string;
  module: string;
  description: string | null;
}

interface TechRow {
  id: string;
  technician_code: string;
  full_name: string;
  whatsapp_number: string;
  work_area: string | null;
  status: string;
  work_schedule: string | null;
  email?: string | null;
  profile_id?: string | null;
  role_id?: string | null;
  role_label?: string;
  has_login_account?: boolean;
  account_status?: string;
  last_login_at?: string | null;
  work_orders_count: number;
}

const EMPTY_FORM = {
  technician_code: "",
  full_name: "",
  email: "",
  role_id: "",
  role_label: "Admin Remote",
  temp_password: "",
  whatsapp_number: "",
  work_area: "",
  status: "ACTIVE",
  work_schedule: "Senin–Sabtu 08:00–17:00",
};

export function TechniciansClient({
  technicians,
  roles,
  permissions,
  rolePermMap,
  userOverrideMap,
  canWrite,
}: {
  technicians: TechRow[];
  roles: RoleOption[];
  permissions: PermissionOption[];
  rolePermMap: Record<string, string[]>;
  userOverrideMap: Record<string, Record<string, boolean>>;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [permToggles, setPermToggles] = useState<Record<string, boolean>>({});

  function buildInitialPerms(roleId: string, profileId?: string | null): Record<string, boolean> {
    const result: Record<string, boolean> = {};
    const defaults = new Set(rolePermMap[roleId] ?? []);
    const overrides = profileId ? userOverrideMap[profileId] ?? {} : {};
    for (const p of permissions) {
      result[p.id] = p.id in overrides ? overrides[p.id] : defaults.has(p.id);
    }
    return result;
  }

  function openCreate() {
    setEditingId(null);
    const defaultRole =
      roles.find((r) => r.code === "STAFF_VIEWER") ??
      roles.find((r) => r.code === "ADMIN") ??
      roles[0];
    setForm({
      ...EMPTY_FORM,
      role_id: defaultRole?.id ?? "",
      role_label: defaultRole?.name ?? "Staff (Read Only)",
    });
    setPermToggles(buildInitialPerms(defaultRole?.id ?? ""));
    setOpen(true);
  }

  function openEdit(t: TechRow) {
    setEditingId(t.id);
    const matchedRole =
      roles.find((r) => r.id === t.role_id) ??
      roles.find((r) => r.name.toLowerCase() === (t.role_label ?? "").toLowerCase()) ??
      roles.find((r) => r.code === "STAFF_VIEWER") ??
      roles.find((r) => r.code === "ADMIN");
    setForm({
      technician_code: t.technician_code,
      full_name: t.full_name,
      email: t.email ?? "",
      role_id: matchedRole?.id ?? "",
      role_label: matchedRole?.name ?? t.role_label ?? "Staff (Read Only)",
      temp_password: "",
      whatsapp_number: t.whatsapp_number === "—" ? "" : t.whatsapp_number,
      work_area: t.work_area ?? "",
      status: t.status,
      work_schedule: t.work_schedule ?? "",
    });
    setPermToggles(buildInitialPerms(matchedRole?.id ?? "", t.profile_id));
    setOpen(true);
  }

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const permission_overrides = permissions.map((p) => ({
        permission_id: p.id,
        granted: Boolean(permToggles[p.id]),
      }));
      const url = editingId ? `/api/technicians/${editingId}` : "/api/technicians";
      const method = editingId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, permission_overrides }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan data admin staf.");
        return;
      }
      toast.success(
        json.message ||
          (editingId
            ? "Data admin staf berhasil diperbarui."
            : "Admin staf berhasil ditambahkan.")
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
            Kelola data, email login, role sistem (RBAC), dan kontak setiap admin staf.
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
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">ID Staf</th>
                  <th className="py-2.5 pr-4 font-medium">Nama &amp; WA</th>
                  <th className="py-2.5 pr-4 font-medium">Email &amp; Login</th>
                  <th className="py-2.5 pr-4 font-medium">Role Sistem</th>
                  <th className="py-2.5 pr-4 font-medium">Wilayah / Jadwal</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 pr-4 font-medium">Last Login</th>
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
                      {t.email ? (
                        <div className="space-y-0.5">
                          <p className="flex items-center gap-1 text-slate-700">
                            <Mail className="h-3 w-3 text-slate-400" />
                            {t.email}
                          </p>
                          {t.has_login_account && (
                            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700">
                              <CheckCircle2 className="h-3 w-3" />
                              Akun Login Aktif
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          Belum ada email login
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant="info">{t.role_label ?? "Admin Remote"}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p>{t.work_area ?? "—"}</p>
                      <p className="text-[11px] text-slate-400">
                        {t.work_schedule ?? "—"}
                      </p>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          t.account_status === "BLOCKED"
                            ? "danger"
                            : t.status === "ACTIVE"
                              ? "success"
                              : t.status === "ON_LEAVE"
                                ? "warning"
                                : "default"
                        }
                      >
                        {t.account_status === "BLOCKED" ? "DIBLOKIR" : t.status}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-500">
                      {formatDateTimeID(t.last_login_at)}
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
                          Edit &amp; Akses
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
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                {editingId ? "Edit Admin Staf & Akses Login" : "Tambah Admin Staf"}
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
              <div className="grid grid-cols-2 gap-3">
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

              <div className="rounded-lg border border-electric-100 bg-electric-50/40 p-3 space-y-2.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-electric-800">
                  Akses Login (Terhubung ke User Management)
                </p>
                <div className="space-y-1">
                  <Label>Email Login</Label>
                  <Input
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="staff@vdm-tokyo.id"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Role Sistem (RBAC)</Label>
                  <select
                    value={form.role_id}
                    onChange={(e) => {
                      const picked = roles.find((r) => r.id === e.target.value);
                      setForm({
                        ...form,
                        role_id: e.target.value,
                        role_label: picked?.name ?? form.role_label,
                      });
                      setPermToggles(buildInitialPerms(e.target.value));
                    }}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                  >
                    <option value="">— Pilih Role —</option>
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({r.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Password Awal (min. 8 karakter)</Label>
                  <Input
                    type="password"
                    value={form.temp_password}
                    onChange={(e) =>
                      setForm({ ...form, temp_password: e.target.value })
                    }
                    placeholder="Wajib untuk akun baru"
                  />
                </div>
              </div>

              {/* Custom ON/OFF Permission Switches */}
              <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                  Atur Hak Akses Khusus (ON / OFF)
                </p>
                <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                  {permissions.map((perm) => {
                    const isOn = Boolean(permToggles[perm.id]);
                    return (
                      <div
                        key={perm.id}
                        className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                          isOn
                            ? "border-emerald-200 bg-emerald-50/50"
                            : "border-slate-200 bg-white"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-[11px] font-semibold text-navy-900">
                            {perm.code}
                          </p>
                          <p className="truncate text-[10px] text-slate-500">
                            {perm.description}
                          </p>
                        </div>
                        <ToggleSwitch
                          checked={isOn}
                          label={perm.code}
                          onChange={(next) =>
                            setPermToggles((prev) => ({
                              ...prev,
                              [perm.id]: next,
                            }))
                          }
                        />
                      </div>
                    );
                  })}
                </div>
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
