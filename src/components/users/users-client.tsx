"use client";

import { useState, type FormEvent } from "react";
import {
  UserPlus,
  X,
  Loader2,
  Trash2,
  ShieldAlert,
  Ban,
  KeyRound,
  ShieldCheck,
  LogOut,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  Pencil,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ToggleSwitch } from "@/components/ui/switch";
import { formatDateTimeID } from "@/lib/utils";

interface RoleItem {
  id: string;
  code: string;
  name: string;
  description: string | null;
}

interface PermissionItem {
  id: string;
  code: string;
  module: string;
  description: string | null;
}

interface ProfileItem {
  id: string;
  email: string;
  username: string | null;
  full_name: string;
  is_active: boolean;
  account_type?: string;
  account_status?: string;
  last_login_at?: string | null;
  role_id: string | null;
  roles: { id: string; code: string; name: string } | null;
}

export function UsersClient({
  initialProfiles,
  roles,
  permissions,
  currentUserId,
  currentRoleCode,
}: {
  initialProfiles: ProfileItem[];
  roles: RoleItem[];
  permissions: PermissionItem[];
  currentUserId: string;
  currentRoleCode: string | null;
}) {
  const isSuperAdmin = currentRoleCode === "SUPER_ADMIN";
  const [profiles, setProfiles] = useState<ProfileItem[]>(initialProfiles);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // Create/Invite Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [accountType, setAccountType] = useState<"SYSTEM" | "STAFF" | "AFFILIATE">("STAFF");
  const [roleId, setRoleId] = useState(
    roles.find((r) => r.code === "STAFF_VIEWER")?.id ??
      roles.find((r) => r.code === "ADMIN")?.id ??
      roles[0]?.id ??
      ""
  );
  const [tempPassword, setTempPassword] = useState("");
  const [showCreatePw, setShowCreatePw] = useState(false);
  const [saving, setSaving] = useState(false);

  // Reset Password Modal
  const [pwUser, setPwUser] = useState<ProfileItem | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [showResetPw, setShowResetPw] = useState(false);
  const [savingPw, setSavingPw] = useState(false);

  // Edit Profile (Name, Username, Email) Modal (Super Admin)
  const [emailUser, setEmailUser] = useState<ProfileItem | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editUsername, setEditUsername] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [savingEmail, setSavingEmail] = useState(false);

  async function handleChangeEmail(e: FormEvent) {
    e.preventDefault();
    if (!emailUser) return;
    setSavingEmail(true);
    try {
      const res = await fetch(`/api/users/${emailUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "change_email",
          full_name: editFullName.trim(),
          username: editUsername.trim(),
          email: newEmail.trim().toLowerCase(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memperbarui profil.");
        return;
      }
      if (json.profile) {
        setProfiles((prev) =>
          prev.map((row) => (row.id === emailUser.id ? json.profile : row))
        );
      }
      toast.success(json.message || "Profil berhasil diperbarui.");
      const changedSelf = emailUser.id === currentUserId;
      const emailWasChanged = Boolean(json.emailChanged);
      setEmailUser(null);
      setEditFullName("");
      setEditUsername("");
      setNewEmail("");
      if (changedSelf && emailWasChanged) {
        window.location.href = "/login";
      }
    } catch {
      toast.error("Koneksi gagal saat memperbarui profil.");
    } finally {
      setSavingEmail(false);
    }
  }

  // Password History Modal (Super Admin)
  const [historyUser, setHistoryUser] = useState<ProfileItem | null>(null);
  const [historyRows, setHistoryRows] = useState<
    {
      id: string;
      action: string;
      actor_email: string | null;
      created_at: string;
    }[]
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  async function openPasswordHistory(user: ProfileItem) {
    setHistoryUser(user);
    setHistoryRows([]);
    setLoadingHistory(true);
    try {
      const res = await fetch(`/api/users/${user.id}/password-history`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memuat riwayat password.");
        return;
      }
      setHistoryRows(json.history ?? []);
    } catch {
      toast.error("Koneksi gagal saat memuat riwayat password.");
    } finally {
      setLoadingHistory(false);
    }
  }

  // Permission Override Modal (simple ON/OFF toggle switches per user)
  const [permUser, setPermUser] = useState<ProfileItem | null>(null);
  const [permState, setPermState] = useState<Record<string, boolean>>({});
  const [loadingPerms, setLoadingPerms] = useState(false);
  const [savingPerms, setSavingPerms] = useState(false);

  function openCreateModal() {
    setAccountType("STAFF");
    const found =
      roles.find((r) => r.code === "STAFF_VIEWER") ??
      roles.find((r) => r.code === "ADMIN") ??
      roles[0];
    if (found) setRoleId(found.id);
    setFullName("");
    setUsername("");
    setEmail("");
    setTempPassword("");
    setModalOpen(true);
  }

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/users/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim(),
          username: username.trim(),
          full_name: fullName.trim(),
          role_id: roleId,
          account_type: accountType,
          mode: "direct",
          temp_password: tempPassword,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menambahkan pengguna.");
        return;
      }
      setProfiles((prev) => [json.profile as ProfileItem, ...prev]);
      toast.success(json.message || "Pengguna berhasil ditambahkan.");
      setModalOpen(false);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function handleAccountAction(
    p: ProfileItem,
    action: "activate" | "deactivate" | "block" | "force_logout"
  ) {
    if (action === "block") {
      const ok = window.confirm(
        `BLOKIR AKSES untuk "${p.full_name}" (${p.email})?\nPengguna akan langsung logout dan tidak dapat login kembali sampai diaktifkan oleh Super Admin.`
      );
      if (!ok) return;
    }
    setUpdatingId(p.id);
    try {
      const res = await fetch(`/api/users/${p.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Aksi gagal.");
        return;
      }
      if (json.profile) {
        setProfiles((prev) =>
          prev.map((item) => (item.id === p.id ? (json.profile as ProfileItem) : item))
        );
      }
      toast.success(json.message || "Berhasil diperbarui.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setUpdatingId(null);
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
      toast.success("Role berhasil diperbarui.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleResetPassword(e: FormEvent) {
    e.preventDefault();
    if (!pwUser) return;
    setSavingPw(true);
    try {
      const res = await fetch(`/api/users/${pwUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reset_password", new_password: newPassword }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal reset password.");
        return;
      }
      toast.success(json.message || "Password berhasil diubah.");
      setPwUser(null);
      setNewPassword("");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSavingPw(false);
    }
  }

  async function openPermissionsModal(p: ProfileItem) {
    setPermUser(p);
    setLoadingPerms(true);
    const initial: Record<string, boolean> = {};
    permissions.forEach((perm) => {
      initial[perm.id] = false;
    });
    try {
      const res = await fetch(`/api/users/${p.id}`);
      const json = await res.json();
      if (res.ok && Array.isArray(json.effectivePermissionIds)) {
        for (const pid of json.effectivePermissionIds as string[]) {
          initial[pid] = true;
        }
      }
      if (res.ok && Array.isArray(json.overrides)) {
        for (const ov of json.overrides as { permission_id: string; granted: boolean }[]) {
          initial[ov.permission_id] = ov.granted;
        }
      }
    } finally {
      setPermState(initial);
      setLoadingPerms(false);
    }
  }

  async function handleSavePermissions() {
    if (!permUser) return;
    setSavingPerms(true);
    try {
      // Save explicit ON/OFF state for every permission so this user's access is fully custom
      const overrides = permissions.map((perm) => ({
        permission_id: perm.id,
        granted: Boolean(permState[perm.id]),
      }));

      const res = await fetch(`/api/users/${permUser.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_permissions", overrides }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan permission.");
        return;
      }
      toast.success(json.message || "Permission berhasil diperbarui.");
      setPermUser(null);
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSavingPerms(false);
    }
  }

  async function handleDeleteUser(p: ProfileItem) {
    const confirmed = window.confirm(
      `Hapus permanen akun "${p.full_name}" (${p.email})?\nTindakan ini tidak dapat dibatalkan dan tercatat di Audit Logs.`
    );
    if (!confirmed) return;

    setUpdatingId(p.id);
    try {
      const res = await fetch(`/api/users/${p.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menghapus akun.");
        return;
      }
      setProfiles((prev) => prev.filter((item) => item.id !== p.id));
      toast.success(json.message || "Akun berhasil dihapus.");
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setUpdatingId(null);
    }
  }

  function statusBadge(p: ProfileItem) {
    const st = p.account_status ?? (p.is_active ? "ACTIVE" : "INACTIVE");
    if (st === "BLOCKED") return <Badge variant="danger">DIBLOKIR</Badge>;
    if (st === "INACTIVE" || !p.is_active) return <Badge variant="warning">NONAKTIF</Badge>;
    return <Badge variant="success">AKTIF</Badge>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">User &amp; Role Management</h2>
          <p className="text-sm text-slate-500">
            Kontrol penuh Super Admin atas akun Staff, Affiliate, role RBAC, permission, dan pemblokiran.
          </p>
        </div>
        <Button variant="electric" onClick={openCreateModal}>
          <UserPlus className="h-4 w-4" />
          Tambah User
        </Button>
      </div>

      {/* Security Policy */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <p>
          <strong>Kebijakan Keamanan RBAC:</strong> Staff dan Affiliate tidak dapat
          mengubah email, password, username, atau role sendiri. Saat akun{" "}
          <strong>Diblokir</strong>, sesi aktif langsung dicabut dan login/API/RLS
          otomatis ditolak.
        </p>
      </div>

      {/* Role Cards */}
      <Card>
        <CardHeader>
          <CardTitle>Role Sistem ({roles.length} Role RBAC)</CardTitle>
          <CardDescription>
            Hak akses ditegakkan langsung melalui Row Level Security di PostgreSQL.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {roles.map((r) => (
            <div key={r.code} className="rounded-lg border border-slate-200 p-3 text-xs">
              <Badge variant={r.code === "AFFILIATE_VIEWER" ? "warning" : r.code === "STAFF_VIEWER" ? "info" : "navy"}>
                {r.code}
              </Badge>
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
          <table className="w-full min-w-[1040px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-slate-500">
                <th className="py-2.5 pr-3 font-medium">Nama</th>
                <th className="py-2.5 pr-3 font-medium">Username</th>
                <th className="py-2.5 pr-3 font-medium">Email Login</th>
                <th className="py-2.5 pr-3 font-medium">Role</th>
                <th className="py-2.5 pr-3 font-medium">Status</th>
                <th className="py-2.5 pr-3 font-medium">Last Login</th>
                <th className="py-2.5 text-right font-medium">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {profiles.map((p) => {
                const isSelf = p.id === currentUserId;
                const isTargetSuper = p.roles?.code === "SUPER_ADMIN";
                const isBlocked = p.account_status === "BLOCKED";
                const isInactive = !p.is_active || p.account_status === "INACTIVE";
                return (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-3 font-semibold text-navy-900">
                      {p.full_name}
                      {isSelf && <span className="ml-1 text-[10px] text-slate-400">(Anda)</span>}
                      {p.account_type && p.account_type !== "SYSTEM" && (
                        <span className="ml-1.5 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                          {p.account_type}
                        </span>
                      )}
                    </td>
                    <td className="py-3 pr-3 font-mono text-slate-600">{p.username ?? "—"}</td>
                    <td className="py-3 pr-3 text-slate-600">{p.email}</td>
                    <td className="py-3 pr-3">
                      <select
                        disabled={updatingId === p.id || isSelf}
                        value={p.role_id ?? ""}
                        onChange={(e) => handleRoleChange(p.id, e.target.value)}
                        className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs text-slate-700 disabled:opacity-60"
                      >
                        {roles.map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 pr-3">{statusBadge(p)}</td>
                    <td className="py-3 pr-3 text-slate-500">
                      {formatDateTimeID(p.last_login_at)}
                    </td>
                    <td className="py-3 text-right">
                      {isSuperAdmin && (
                        <div className="inline-flex flex-wrap items-center justify-end gap-1">
                          {!isSelf && !isTargetSuper && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => openPermissionsModal(p)}
                              title="Edit Permission"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setEmailUser(p);
                              setEditFullName(p.full_name);
                              setEditUsername(p.username ?? "");
                              setNewEmail(p.email);
                            }}
                            title="Edit Nama, Username & Email"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setPwUser(p);
                              setNewPassword("");
                              setShowResetPw(false);
                            }}
                            title="Reset / Ganti Password"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => void openPasswordHistory(p)}
                            title="Riwayat Perubahan Password"
                          >
                            <History className="h-3.5 w-3.5" />
                          </Button>
                          {!isSelf && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={updatingId === p.id}
                              onClick={() => handleAccountAction(p, "force_logout")}
                              title="Paksa Logout Semua Perangkat"
                            >
                              <LogOut className="h-3.5 w-3.5" />
                            </Button>
                          )}
                          {!isSelf && !isTargetSuper && (
                            <>
                              {isInactive || isBlocked ? (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  disabled={updatingId === p.id}
                                  onClick={() => handleAccountAction(p, "activate")}
                                  className="border-emerald-200 text-emerald-700 hover:bg-emerald-50"
                                >
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  Aktifkan
                                </Button>
                              ) : (
                                <>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={updatingId === p.id}
                                    onClick={() => handleAccountAction(p, "deactivate")}
                                  >
                                    Nonaktifkan
                                  </Button>
                                  <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    disabled={updatingId === p.id}
                                    onClick={() => handleAccountAction(p, "block")}
                                    className="border-amber-300 text-amber-700 hover:bg-amber-50"
                                    title="Blokir Akses"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                    Blokir
                                  </Button>
                                </>
                              )}
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={updatingId === p.id}
                                onClick={() => handleDeleteUser(p)}
                                className="border-red-200 text-red-600 hover:bg-red-50"
                                title="Hapus Permanen"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </CardContent>
      </Card>

      {/* Create User Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Tambah Pengguna Baru
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Nama Lengkap *</Label>
                  <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Ian VDM" />
                </div>
                <div className="space-y-1">
                  <Label>Username</Label>
                  <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ian.vdm" />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Email Login *</Label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ian@vdm-tokyo.local" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label>Tipe Akun</Label>
                  <select
                    value={accountType}
                    onChange={(e) => setAccountType(e.target.value as "SYSTEM" | "STAFF" | "AFFILIATE")}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="STAFF">STAFF</option>
                    <option value="AFFILIATE">AFFILIATE</option>
                    <option value="SYSTEM">SYSTEM</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Role RBAC *</Label>
                  <select
                    value={roleId}
                    onChange={(e) => setRoleId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    required
                  >
                    {roles.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="space-y-1">
                <Label>Password Awal (min. 8 karakter) *</Label>
                <div className="relative">
                  <Input
                    type={showCreatePw ? "text" : "password"}
                    required
                    minLength={8}
                    value={tempPassword}
                    onChange={(e) => setTempPassword(e.target.value)}
                    placeholder="Minimal 8 karakter"
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCreatePw((v) => !v)}
                    aria-label={showCreatePw ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-navy-900"
                  >
                    {showCreatePw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModalOpen(false)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Buat Akun
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Profile & Email Modal (Super Admin) */}
      {emailUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setEmailUser(null)}
        >
          <div
            className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <Pencil className="h-4 w-4 text-electric-500" />
                Edit Nama, Username &amp; Email
              </h3>
              <button
                type="button"
                onClick={() => setEmailUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-500">
              Ubah nama, username, atau email login untuk{" "}
              <strong>{emailUser.full_name}</strong>.
              {emailUser.id === currentUserId && (
                <span className="mt-1 block font-medium text-amber-700">
                  Jika email Anda sendiri diubah, Anda akan diarahkan login ulang dengan email baru.
                </span>
              )}
            </p>
            <form onSubmit={handleChangeEmail} className="space-y-3">
              <div className="space-y-1">
                <Label>Nama Lengkap *</Label>
                <Input
                  type="text"
                  required
                  minLength={2}
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  placeholder="Nama lengkap"
                />
              </div>
              <div className="space-y-1">
                <Label>Username</Label>
                <Input
                  type="text"
                  value={editUsername}
                  onChange={(e) => setEditUsername(e.target.value)}
                  placeholder="username"
                />
              </div>
              <div className="space-y-1">
                <Label>Email Login *</Label>
                <Input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="emailbaru@domain.com"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setEmailUser(null)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={savingEmail}>
                  {savingEmail && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Reset Password Modal */}
      {pwUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Reset Password</h3>
              <button type="button" onClick={() => setPwUser(null)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-500">
              Ubah password untuk <strong>{pwUser.full_name}</strong> ({pwUser.email}). Semua sesi login lama otomatis dikeluarkan.
            </p>
            <form onSubmit={handleResetPassword} className="space-y-3">
              <div className="space-y-1">
                <Label>Password Baru (min. 8 karakter)</Label>
                <div className="relative">
                  <Input
                    type={showResetPw ? "text" : "password"}
                    required
                    minLength={8}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowResetPw((v) => !v)}
                    aria-label={showResetPw ? "Sembunyikan password" : "Lihat password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 transition hover:text-navy-900"
                  >
                    {showResetPw ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setPwUser(null)}>Batal</Button>
                <Button type="submit" variant="electric" disabled={savingPw}>
                  {savingPw && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Password
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password History Modal (Super Admin) */}
      {historyUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setHistoryUser(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-base font-bold text-navy-900">
                <History className="h-4 w-4 text-electric-500" />
                Riwayat Perubahan Password
              </h3>
              <button
                type="button"
                onClick={() => setHistoryUser(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-xs text-slate-500">
              Akun: <strong>{historyUser.full_name}</strong> ({historyUser.email}). Password disimpan terenkripsi (tidak ditampilkan dalam bentuk teks biasa).
            </p>
            {loadingHistory ? (
              <div className="flex items-center justify-center py-8 text-xs text-slate-500">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Memuat riwayat...
              </div>
            ) : historyRows.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
                Belum ada riwayat perubahan password tercatat untuk akun ini.
              </p>
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto">
                {historyRows.map((row) => {
                  const label =
                    row.action === "USER_PASSWORD_RESET"
                      ? "Reset / Ganti Password"
                      : row.action === "USER_CREATED"
                        ? "Password Awal Dibuat"
                        : "Akun Diundang";
                  return (
                    <div
                      key={row.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge
                          variant={
                            row.action === "USER_PASSWORD_RESET"
                              ? "warning"
                              : "info"
                          }
                        >
                          {label}
                        </Badge>
                        <span className="text-[11px] text-slate-500">
                          {formatDateTimeID(row.created_at)}
                        </span>
                      </div>
                      <p className="mt-1.5 text-[11px] text-slate-600">
                        Oleh: <strong>{row.actor_email ?? "SYSTEM"}</strong>
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-4 flex justify-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setHistoryUser(null)}
              >
                Tutup
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Permission Modal */}
      {permUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[85vh] w-full max-w-xl flex-col rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Edit Permission — {permUser.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  Override izin khusus di atas role default ({permUser.roles?.name ?? "—"}).
                </p>
              </div>
              <button type="button" onClick={() => setPermUser(null)} className="p-1 text-slate-400">
                <X className="h-5 w-5" />
              </button>
            </div>
            {loadingPerms ? (
              <div className="flex items-center justify-center py-8 text-xs text-slate-400">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Memuat permission...
              </div>
            ) : (
              <div className="flex-1 space-y-2 overflow-y-auto pr-1">
                {permissions.map((perm) => {
                  const isOn = Boolean(permState[perm.id]);
                  return (
                    <div
                      key={perm.id}
                      className={`flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-xs transition ${
                        isOn
                          ? "border-emerald-200 bg-emerald-50/40"
                          : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-semibold text-navy-900">{perm.code}</p>
                        <p className="truncate text-[11px] text-slate-500">{perm.description}</p>
                      </div>
                      <ToggleSwitch
                        checked={isOn}
                        label={perm.code}
                        onChange={(next) =>
                          setPermState((prev) => ({
                            ...prev,
                            [perm.id]: next,
                          }))
                        }
                      />
                    </div>
                  );
                })}
              </div>
            )}
            <div className="mt-4 flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button type="button" variant="outline" onClick={() => setPermUser(null)}>Batal</Button>
              <Button type="button" variant="electric" disabled={savingPerms} onClick={handleSavePermissions}>
                {savingPerms && <Loader2 className="h-4 w-4 animate-spin" />}
                Simpan Permission
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
