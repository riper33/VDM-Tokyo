"use client";

import { useState, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Plus, Network, X, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatDateTimeID } from "@/lib/utils";

interface NetworkDeviceRow {
  id: string;
  device_code: string;
  hostname: string;
  ip_address: unknown;
  mac_address: string | null;
  device_type: string;
  brand: string | null;
  model: string | null;
  location: string | null;
  parent_device_id: string | null;
  status: string;
  firmware_version: string | null;
  last_seen_at: string | null;
}

export function NetworkDevicesClient({
  devices,
  canWrite,
}: {
  devices: NetworkDeviceRow[];
  canWrite: boolean;
}) {
  const router = useRouter();
  const [typeFilter, setTypeFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    device_code: "",
    hostname: "",
    ip_address: "",
    mac_address: "",
    device_type: "ODP",
    brand: "",
    model: "",
    location: "",
    parent_device_id: "",
    status: "ONLINE",
    firmware_version: "",
  });

  const filtered = useMemo(() => {
    if (!typeFilter) return devices;
    return devices.filter((d) => d.device_type === typeFilter);
  }, [devices, typeFilter]);

  const counts = useMemo(
    () => ({
      online: devices.filter((d) => d.status === "ONLINE").length,
      offline: devices.filter((d) => d.status === "OFFLINE").length,
      degraded: devices.filter((d) => d.status === "DEGRADED").length,
      maintenance: devices.filter((d) => d.status === "MAINTENANCE").length,
    }),
    [devices]
  );

  const deviceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    devices.forEach((d) => map.set(d.id, `${d.device_code} (${d.device_type})`));
    return map;
  }, [devices]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/network-devices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          parent_device_id: form.parent_device_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menambah perangkat jaringan.");
        return;
      }
      toast.success("Perangkat jaringan berhasil ditambahkan.");
      setOpen(false);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  async function toggleStatus(d: NetworkDeviceRow, nextStatus: string) {
    const res = await fetch(`/api/network-devices/${d.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: nextStatus }),
    });
    if (!res.ok) {
      toast.error("Gagal memperbarui status perangkat.");
      return;
    }
    toast.success(`Status ${d.hostname} diubah ke ${nextStatus}.`);
    router.refresh();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Network Device Management
          </h2>
          <p className="text-sm text-slate-500">
            Inventori perangkat jaringan, relasi OLT → ODC → ODP, dan status
            operasional.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-10 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            <option value="">Semua Tipe</option>
            <option value="OLT">OLT</option>
            <option value="ODC">ODC</option>
            <option value="ODP">ODP</option>
            <option value="ROUTER">ROUTER</option>
            <option value="SWITCH">SWITCH</option>
            <option value="ACCESS_POINT">ACCESS_POINT</option>
            <option value="ONT">ONT</option>
            <option value="SERVER">SERVER</option>
          </select>
          {canWrite && (
            <Button variant="electric" onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" />
              Tambah Perangkat
            </Button>
          )}
        </div>
      </div>

      {/* Monitoring KPI */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><CardContent className="p-4"><p className="text-xs text-slate-500">ONLINE</p><p className="text-2xl font-bold text-emerald-700">{counts.online}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-slate-500">OFFLINE</p><p className="text-2xl font-bold text-red-700">{counts.offline}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-slate-500">DEGRADED</p><p className="text-2xl font-bold text-amber-700">{counts.degraded}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-xs text-slate-500">MAINTENANCE</p><p className="text-2xl font-bold text-electric-700">{counts.maintenance}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Network className="h-4 w-4 text-electric-500" />
            Daftar Perangkat Jaringan ({filtered.length})
          </CardTitle>
          <CardDescription>
            Siap diperluas ke polling API MikroTik / SNMP eksternal.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Belum ada perangkat jaringan terdaftar.
            </p>
          ) : (
            <table className="w-full min-w-[860px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">Device ID</th>
                  <th className="py-2.5 pr-4 font-medium">Hostname / Tipe</th>
                  <th className="py-2.5 pr-4 font-medium">IP / MAC</th>
                  <th className="py-2.5 pr-4 font-medium">Parent (Topologi)</th>
                  <th className="py-2.5 pr-4 font-medium">Lokasi / FW</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium">Last Seen</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-navy-900">{d.device_code}</td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{d.hostname}</p>
                      <Badge variant="navy">{d.device_type}</Badge>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p>{d.ip_address ? String(d.ip_address) : "—"}</p>
                      <p className="text-[11px] text-slate-400">{d.mac_address ?? "—"}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {d.parent_device_id ? deviceNameMap.get(d.parent_device_id) ?? "—" : "ROOT"}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      <p>{d.location ?? "—"}</p>
                      <p className="text-[11px] text-slate-400">FW: {d.firmware_version ?? "—"}</p>
                    </td>
                    <td className="py-3 pr-4">
                      {canWrite ? (
                        <select
                          value={d.status}
                          onChange={(e) => toggleStatus(d, e.target.value)}
                          className="rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                        >
                          <option value="ONLINE">ONLINE</option>
                          <option value="OFFLINE">OFFLINE</option>
                          <option value="DEGRADED">DEGRADED</option>
                          <option value="MAINTENANCE">MAINTENANCE</option>
                        </select>
                      ) : (
                        <Badge variant={d.status === "ONLINE" ? "success" : d.status === "OFFLINE" ? "danger" : "warning"}>
                          {d.status}
                        </Badge>
                      )}
                    </td>
                    <td className="py-3 text-slate-500">{formatDateTimeID(d.last_seen_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">Tambah Perangkat Jaringan</h3>
              <button onClick={() => setOpen(false)} className="p-1 text-slate-500"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1"><Label>Device ID *</Label><Input required value={form.device_code} onChange={(e) => setForm({ ...form, device_code: e.target.value })} placeholder="ODP-TKY-01" /></div>
              <div className="space-y-1"><Label>Hostname *</Label><Input required value={form.hostname} onChange={(e) => setForm({ ...form, hostname: e.target.value })} placeholder="odp-sector-a-01" /></div>
              <div className="space-y-1">
                <Label>Device Type</Label>
                <select value={form.device_type} onChange={(e) => setForm({ ...form, device_type: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="OLT">OLT</option><option value="ODC">ODC</option><option value="ODP">ODP</option>
                  <option value="ROUTER">ROUTER</option><option value="SWITCH">SWITCH</option>
                  <option value="ACCESS_POINT">ACCESS_POINT</option><option value="ONT">ONT</option><option value="SERVER">SERVER</option>
                </select>
              </div>
              <div className="space-y-1">
                <Label>Parent Device (ODC/OLT)</Label>
                <select value={form.parent_device_id} onChange={(e) => setForm({ ...form, parent_device_id: e.target.value })} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm">
                  <option value="">— ROOT —</option>
                  {devices.map((d) => <option key={d.id} value={d.id}>{d.device_code} ({d.device_type})</option>)}
                </select>
              </div>
              <div className="space-y-1"><Label>IP Address</Label><Input value={form.ip_address} onChange={(e) => setForm({ ...form, ip_address: e.target.value })} placeholder="10.10.0.1" /></div>
              <div className="space-y-1"><Label>MAC Address</Label><Input value={form.mac_address} onChange={(e) => setForm({ ...form, mac_address: e.target.value })} /></div>
              <div className="space-y-1"><Label>Brand</Label><Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} /></div>
              <div className="space-y-1"><Label>Model</Label><Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} /></div>
              <div className="space-y-1"><Label>Lokasi</Label><Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} /></div>
              <div className="space-y-1"><Label>Firmware Version</Label><Input value={form.firmware_version} onChange={(e) => setForm({ ...form, firmware_version: e.target.value })} /></div>
              <div className="flex justify-end gap-2 pt-2 sm:col-span-2">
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
