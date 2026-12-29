"use client";

import { useState, type FormEvent } from "react";
import { UserPlus, Mail, X, Loader2, Trash2, ShieldAlert } from "lucide-react";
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

interface RoleItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

interface ProfileItem {
  id: string;
  email: string;
  full_name: string;
  is_active: boolean;
  role_id: string | null;
  roles: { id: string; code: string; name: string } | null;
}

export function UsersClient({
  initialProfiles,
  roles,
  currentUserId,
  currentRoleCode,
}: {
  initialProfiles: ProfileItem[];
  roles: RoleItem[];
  currentUserId: string;
  currentRoleCode: string | null;
}) {
  const isSuperAdmin = currentRoleCode === "SUPER_ADMIN";
  const [profiles, setProfiles] = useState<ProfileItem[]>(initialProfiles);
  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [roleId, setRoleId] = useState(roles.find((r) => r.code === "ADMIN")?.id ?? roles[0]?.id ?? "");
  const [createMode, setCreateMode] = useState<"invite" | "direct">("invite");
  const [tempPassword, setTempPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  async function handleInvite(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/users/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          full_name: fullName.trim(),
          role_id: roleId,
          mode: createMode,
          ...(createMode === "direct" ? { temp_password: tempPassword } : {}),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        if (json.rateLimited) {
          setCreateMode("direct");
        }
        toast.error(json.error || "Gagal menambahkan pengguna.");
        return;
      }
      setProfiles((prev) => [json.profile as ProfileItem, ...prev]);
      toast.success(json.message || "Pengguna berhasil ditambahkan!");
      setFullName("");
      setEmail("");
      setTempPassword("");
      setModalOpen(false);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleRoleChange(userId: string, nextRoleId: string) {
    setUpdatingId(userId);
    try {
      const res = await fetch(`/api/users/${userId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role_id: nextRoleId }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengubah role.");
        return;
      }
      setProfiles((prev) =>
        prev.map((p) => (p.id === userId ? (json.profile as ProfileItem) : p))
      );
      toast.success("Role pengguna berhasil diperbarui.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleToggleActive(p: ProfileItem) {
    setUpdatingId(p.id);
    try {
      const res = await fetch(`/api/users/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !p.is_active }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengubah status.");
        return;
      }
      setProfiles((prev) =>
        prev.map((item) => (item.id === p.id ? (json.profile as ProfileItem) : item))
      );
      toast.success(`Akun ${p.email} ${!p.is_active ? "diaktifkan" : "dinonaktifkan"}.`);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDeleteUser(p: ProfileItem) {
    const confirmed = window.confirm(
      `Hapus permanen akun "${p.full_name}" (${p.email})?\n\nTindakan ini tidak dapat dibatalkan dan akan tercatat di Audit Logs.`
    );
    if (!confirmed) return;

    setUpdatingId(p.id);
    try {
      const res = await fetch(`/api/users/${p.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menghapus akun pengguna.");
        return;
      }
      setProfiles((prev) => prev.filter((item) => item.id !== p.id));
      toast.success(json.message || `Akun ${p.email} berhasil dihapus.`);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            User & Role Management
          </h2>
          <p className="text-sm text-slate-500">
            Undang tim baru via email — pengguna akan menerima tautan untuk
            membuat password sendiri.
          </p>
        </div>
        <Button variant="electric" onClick={() => setModalOpen(true)}>
          <UserPlus className="h-4 w-4" />
          Tambah & Undang Pengguna
        </Button>
      </div>

      {/* Delete Permission Policy Banner */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p>
          <strong>Aturan Keamanan Hapus Pengguna:</strong> Hanya{" "}
          <strong>Super Admin</strong> yang dapat menghapus akun secara permanen.
          Akun sendiri dan sesama <strong>Super Admin</strong> dilindungi dari
          penghapusan tidak sengaja (semua aktivitas tercatat di Audit Logs).
        </p>
      </div>

      {/* Role Cards */}
      <Card>
        <CardHeader>
          <CardTitle>Role Sistem (RBAC)</CardTitle>
          <CardDescription>
            Hak akses ditegakkan langsung melalui Row Level Security di PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roles.map((r) => (
            <div
              key={r.code}
              className="rounded-lg border border-slate-200 p-3 text-xs"
            >
              <Badge variant="navy">{r.code}</Badge>
              <p className="mt-2 font-semibold text-navy-900">{r.name}</p>
              <p className="mt-0.5 text-slate-500">{r.description}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Users Table */}
      <Card>
        <CardHeader>
          <CardTitle>Daftar Pengguna Terdaftar ({profiles.length})</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {profiles.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Belum ada profil pengguna terdaftar.
            </p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Nama</th>
                  <th className="py-2.5 pr-4 font-medium">Email</th>
                  <th className="py-2.5 pr-4 font-medium">Role</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 text-right font-medium">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {profiles.map((p) => {
                  const isSelf = p.id === currentUserId;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-medium text-navy-900">
                        {p.full_name}{" "}
                        {isSelf && (
                          <span className="ml-1 text-[10px] text-slate-400">
                            (Anda)
                          </span>
                        )}
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{p.email}</td>
                      <td className="py-3 pr-4">
                        <select
                          disabled={updatingId === p.id || isSelf}
                          value={p.role_id ?? ""}
                          onChange={(e) => handleRoleChange(p.id, e.target.value)}
                          className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 disabled:opacity-60"
                        >
                          <option value="" disabled>
                            Pilih role...
                          </option>
                          {roles.map((r) => (
                            <option key={r.id} value={r.id}>
                              {r.name}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={p.is_active ? "success" : "danger"}>
                          {p.is_active ? "AKTIF" : "NONAKTIF"}
                        </Badge>
                      </td>
                      <td className="py-3 text-right">
                        {!isSelf && (
                          <div className="inline-flex items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={updatingId === p.id}
                              onClick={() => handleToggleActive(p)}
                            >
                              {updatingId === p.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : p.is_active ? (
                                "Nonaktifkan"
                              ) : (
                                "Aktifkan"
                              )}
                            </Button>
                            {isSuperAdmin && p.roles?.code !== "SUPER_ADMIN" && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={updatingId === p.id}
                                onClick={() => handleDeleteUser(p)}
                                className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
                                title="Hapus permanen (khusus Super Admin)"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                Hapus
                              </Button>
                            )}
                          </div>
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

      {/* Invite Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Mail className="h-4 w-4 text-electric-500" />
                Undang Pengguna Baru
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-lg bg-slate-100 p-1 text-xs font-medium">
              <button
                type="button"
                onClick={() => setCreateMode("invite")}
                className={`rounded-md py-1.5 transition ${
                  createMode === "invite"
                    ? "bg-white text-navy-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Kirim Email Undangan
              </button>
              <button
                type="button"
                onClick={() => setCreateMode("direct")}
                className={`rounded-md py-1.5 transition ${
                  createMode === "direct"
                    ? "bg-white text-navy-900 shadow-sm"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                Buat Langsung
              </button>
            </div>
            <form onSubmit={handleInvite} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="invite-name">Nama Lengkap</Label>
                <Input
                  id="invite-name"
                  placeholder="Contoh: Budi Santoso"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-email">Email</Label>
                <Input
                  id="invite-email"
                  type="email"
                  placeholder="nama@vdm-tokyo.id"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="invite-role">Role / Hak Akses</Label>
                <select
                  id="invite-role"
                  value={roleId}
                  onChange={(e) => setRoleId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-700"
                  required
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name} ({r.code})
                    </option>
                  ))}
                </select>
              </div>
              {createMode === "direct" && (
                <div className="space-y-1.5">
                  <Label htmlFor="temp-password">Password Sementara</Label>
                  <Input
                    id="temp-password"
                    type="password"
                    placeholder="Minimal 8 karakter"
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    minLength={8}
                    required
                  />
                  <p className="text-[11px] text-slate-500">
                    Aktif instan tanpa batas email. User bisa langsung login lalu ganti password kapan saja.
                  </p>
                </div>
              )}
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setModalOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  {createMode === "direct" ? "Buat Akun" : "Kirim Undangan"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
