"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Receipt, LifeBuoy, Pencil, X, Loader2, Camera } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  PAYMENT_METHOD_OPTIONS,
  TICKET_CATEGORY_OPTIONS,
} from "@/lib/constants/operations";

interface CustomerSummary {
  id: string;
  customer_code: string;
  full_name: string;
  whatsapp_number: string;
  installation_address: string;
  area_zone: string | null;
  package_name: string | null;
  bandwidth_label: string | null;
  monthly_price: number;
  customer_status: string;
  payment_status: string;
  device_serial_number: string | null;
  device_mac_address: string | null;
  ip_address: string | null;
  odp_odc_code: string | null;
  notes: string | null;
}

async function uploadProofPhoto(file: File, kind: string): Promise<string> {
  const fd = new FormData();
  fd.append("file", file);
  fd.append("kind", kind);
  const res = await fetch("/api/proofs", { method: "POST", body: fd });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || "Gagal mengunggah foto bukti.");
  return json.url as string;
}

export function CustomerDetailActions({
  customer,
  paymentMethods,
  technicians,
  canEditCustomer,
  canInputBilling,
  canCreateTicket,
}: {
  customer: CustomerSummary;
  paymentMethods: { id: string; name: string }[];
  technicians: { id: string; technician_code: string; full_name: string }[];
  canEditCustomer: boolean;
  canInputBilling: boolean;
  canCreateTicket: boolean;
}) {
  const router = useRouter();
  const [modal, setModal] = useState<"pay" | "ticket" | "edit" | null>(null);
  const [saving, setSaving] = useState(false);

  // Payment form state
  const [payAmount, setPayAmount] = useState(
    customer.monthly_price > 0 ? String(customer.monthly_price) : ""
  );
  const [payDueDate, setPayDueDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [payMarkPaid, setPayMarkPaid] = useState(true);
  const [payMethodLabel, setPayMethodLabel] = useState<string>(
    PAYMENT_METHOD_OPTIONS[0].label
  );
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [payProof, setPayProof] = useState<File | null>(null);

  // Ticket form state
  const [tCategory, setTCategory] = useState<string>(
    TICKET_CATEGORY_OPTIONS[0].code
  );
  const [tCategoryLabel, setTCategoryLabel] = useState<string>(
    TICKET_CATEGORY_OPTIONS[0].label
  );
  const [tPriority, setTPriority] = useState("HIGH");
  const [tTechId, setTTechId] = useState("");
  const [tSubject, setTSubject] = useState("");
  const [tDesc, setTDesc] = useState("");
  const [tProof, setTProof] = useState<File | null>(null);

  // Edit customer form state
  const [eForm, setEForm] = useState({
    full_name: customer.full_name,
    whatsapp_number: customer.whatsapp_number,
    installation_address: customer.installation_address,
    area_zone: customer.area_zone ?? "",
    package_name: customer.package_name ?? "",
    bandwidth_label: customer.bandwidth_label ?? "",
    monthly_price: String(customer.monthly_price ?? 0),
    customer_status: customer.customer_status,
    payment_status: customer.payment_status,
    device_serial_number: customer.device_serial_number ?? "",
    device_mac_address: customer.device_mac_address ?? "",
    ip_address: customer.ip_address ?? "",
    odp_odc_code: customer.odp_odc_code ?? "",
    notes: customer.notes ?? "",
  });

  if (!canEditCustomer && !canInputBilling && !canCreateTicket) return null;

  async function handleSavePayment(e: FormEvent) {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Nominal harus lebih dari 0.");
      return;
    }
    setSaving(true);
    try {
      let proofUrl: string | undefined;
      if (payProof) {
        proofUrl = await uploadProofPhoto(payProof, "payment");
      }
      const res = await fetch("/api/billing/manual-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customer.id,
          amount_due: amt,
          due_date: payDueDate,
          mark_paid: payMarkPaid,
          payment_method_label: payMarkPaid ? payMethodLabel : null,
          reference_number: payRef.trim() || undefined,
          notes: payNotes.trim() || undefined,
          proof_storage_path: proofUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan pembayaran.");
        return;
      }
      if (json.pendingApproval) {
        toast.info(json.message || "Menunggu persetujuan Admin Staf.");
      } else {
        toast.success(
          payMarkPaid
            ? "Pembayaran & invoice lunas berhasil dicatat."
            : "Invoice baru berhasil dibuat."
        );
      }
      setModal(null);
      setPayProof(null);
      setPayRef("");
      setPayNotes("");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal menyimpan.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveTicket(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      let finalDesc = tDesc.trim();
      if (tProof) {
        const proofUrl = await uploadProofPhoto(tProof, "ticket");
        finalDesc = `${finalDesc}\n\n[Bukti: ${proofUrl}]`;
      }
      const res = await fetch("/api/tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: customer.id,
          category: tCategory,
          priority: tPriority,
          assigned_technician_id: tTechId || null,
          subject: tSubject.trim() || tCategoryLabel,
          description: `[Kategori: ${tCategoryLabel}]\n${finalDesc}`,
          status: "OPEN",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membuat tiket kendala.");
        return;
      }
      if (json.pendingApproval) {
        toast.info(json.message || "Menunggu persetujuan Admin Staf.");
      } else {
        toast.success("Tiket kendala / tukar unit berhasil disimpan.");
      }
      setModal(null);
      setTSubject("");
      setTDesc("");
      setTProof(null);
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Gagal membuat tiket.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`/api/customers/${customer.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: eForm.full_name.trim(),
          whatsapp_number: eForm.whatsapp_number.trim(),
          installation_address: eForm.installation_address.trim(),
          area_zone: eForm.area_zone.trim() || null,
          package_name: eForm.package_name.trim() || null,
          bandwidth_label: eForm.bandwidth_label.trim() || null,
          monthly_price: Number(eForm.monthly_price) || 0,
          customer_status: eForm.customer_status,
          payment_status: eForm.payment_status,
          device_serial_number: eForm.device_serial_number.trim() || null,
          device_mac_address: eForm.device_mac_address.trim() || null,
          ip_address: eForm.ip_address.trim() || null,
          odp_odc_code: eForm.odp_odc_code.trim() || null,
          notes: eForm.notes.trim() || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memperbarui data pelanggan.");
        return;
      }
      if (json.pendingApproval) {
        toast.info(json.message || "Perubahan dikirim & menunggu persetujuan Admin Staf.");
      } else {
        toast.success("Data pelanggan berhasil diperbarui.");
      }
      setModal(null);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {canInputBilling && (
          <button
            type="button"
            onClick={() => setModal("pay")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
          >
            <Receipt className="h-3.5 w-3.5" />
            Input Pembayaran
          </button>
        )}
        {canCreateTicket && (
          <button
            type="button"
            onClick={() => setModal("ticket")}
            className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600"
          >
            <LifeBuoy className="h-3.5 w-3.5" />
            Lapor Kendala / Tukar Unit
          </button>
        )}
        {canEditCustomer && (
          <button
            type="button"
            onClick={() => setModal("edit")}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 shadow-sm transition hover:bg-slate-50"
          >
            <Pencil className="h-3.5 w-3.5" />
            Edit Pelanggan
          </button>
        )}
      </div>

      {/* Inline Payment Modal */}
      {modal === "pay" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Input Pembayaran — {customer.full_name}
                </h3>
                <p className="text-xs text-slate-500">
                  {customer.customer_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSavePayment} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Nominal (¥ JPY) *</Label>
                  <Input
                    type="number"
                    min={1}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Contoh: 3500"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Tanggal Jatuh Tempo *</Label>
                  <Input
                    type="date"
                    required
                    value={payDueDate}
                    onChange={(e) => setPayDueDate(e.target.value)}
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800">
                <input
                  type="checkbox"
                  checked={payMarkPaid}
                  onChange={(e) => setPayMarkPaid(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Langsung tandai sudah dibayar (PAID)
              </label>
              {payMarkPaid && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Metode Pembayaran</Label>
                    <select
                      value={payMethodLabel}
                      onChange={(e) => setPayMethodLabel(e.target.value)}
                      className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                    >
                      {PAYMENT_METHOD_OPTIONS.map((m) => (
                        <option key={m.code} value={m.label}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <Label>No. Referensi (Opsional)</Label>
                    <Input
                      value={payRef}
                      onChange={(e) => setPayRef(e.target.value)}
                    />
                  </div>
                </div>
              )}
              <div className="space-y-1">
                <Label>Bukti Foto Pembayaran (Opsional)</Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:bg-slate-100">
                  <Camera className="h-4 w-4 text-electric-500" />
                  <span className="truncate">
                    {payProof ? payProof.name : "Pilih foto bukti transfer / struk (maks 5 MB)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setPayProof(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              <div className="space-y-1">
                <Label>Catatan (Opsional)</Label>
                <Input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Pembayaran
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inline Ticket Modal */}
      {modal === "ticket" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Lapor Kendala / Tukar Unit
                </h3>
                <p className="text-xs text-slate-500">
                  {customer.full_name} ({customer.customer_code})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveTicket} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Kategori</Label>
                  <select
                    value={tCategoryLabel}
                    onChange={(e) => {
                      const opt = TICKET_CATEGORY_OPTIONS.find(
                        (o) => o.label === e.target.value
                      );
                      setTCategoryLabel(e.target.value);
                      setTCategory(opt?.code ?? "OTHER");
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
                    value={tPriority}
                    onChange={(e) => setTPriority(e.target.value)}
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
                  value={tTechId}
                  onChange={(e) => setTTechId(e.target.value)}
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
                  value={tSubject}
                  onChange={(e) => setTSubject(e.target.value)}
                  placeholder="Contoh: Unit SIM / Router perlu ditukar (REISSUE)"
                />
              </div>
              <div className="space-y-1">
                <Label>Deskripsi Masalah *</Label>
                <textarea
                  required
                  rows={3}
                  value={tDesc}
                  onChange={(e) => setTDesc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-electric-500 focus:outline-none"
                />
              </div>
              <div className="space-y-1">
                <Label>Bukti Foto Kendala / Unit (Opsional)</Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:bg-slate-100">
                  <Camera className="h-4 w-4 text-amber-500" />
                  <span className="truncate">
                    {tProof ? tProof.name : "Pilih foto unit rusak / screenshot kendala (maks 5 MB)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setTProof(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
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

      {/* Inline Edit Customer Modal (stays right on /customers/[id]) */}
      {modal === "edit" && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setModal(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Edit Data Pelanggan
                </h3>
                <p className="text-xs text-slate-500">
                  {customer.customer_code}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModal(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Nama Pelanggan *</Label>
                  <Input
                    required
                    value={eForm.full_name}
                    onChange={(e) => setEForm({ ...eForm, full_name: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>WhatsApp *</Label>
                  <Input
                    required
                    value={eForm.whatsapp_number}
                    onChange={(e) =>
                      setEForm({ ...eForm, whatsapp_number: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Alamat / Keterangan Order *</Label>
                <Input
                  required
                  value={eForm.installation_address}
                  onChange={(e) =>
                    setEForm({ ...eForm, installation_address: e.target.value })
                  }
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label>Wilayah / Bulan</Label>
                  <Input
                    value={eForm.area_zone}
                    onChange={(e) => setEForm({ ...eForm, area_zone: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label>Paket</Label>
                  <Input
                    value={eForm.package_name}
                    onChange={(e) =>
                      setEForm({ ...eForm, package_name: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>Harga Bulanan (¥)</Label>
                  <Input
                    type="number"
                    min={0}
                    value={eForm.monthly_price}
                    onChange={(e) =>
                      setEForm({ ...eForm, monthly_price: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Status Pelanggan</Label>
                  <select
                    value={eForm.customer_status}
                    onChange={(e) =>
                      setEForm({ ...eForm, customer_status: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                    <option value="SUSPENDED">SUSPENDED</option>
                    <option value="TERMINATED">TERMINATED</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label>Status Pembayaran</Label>
                  <select
                    value={eForm.payment_status}
                    onChange={(e) =>
                      setEForm({ ...eForm, payment_status: e.target.value })
                    }
                    className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                  >
                    <option value="PAID">PAID</option>
                    <option value="UNPAID">UNPAID</option>
                    <option value="OVERDUE">OVERDUE</option>
                    <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Serial Number</Label>
                  <Input
                    value={eForm.device_serial_number}
                    onChange={(e) =>
                      setEForm({ ...eForm, device_serial_number: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>No. Resi / ODP / ODC</Label>
                  <Input
                    value={eForm.odp_odc_code}
                    onChange={(e) =>
                      setEForm({ ...eForm, odp_odc_code: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>MAC Address</Label>
                  <Input
                    value={eForm.device_mac_address}
                    onChange={(e) =>
                      setEForm({ ...eForm, device_mac_address: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1">
                  <Label>IP Address</Label>
                  <Input
                    value={eForm.ip_address}
                    onChange={(e) =>
                      setEForm({ ...eForm, ip_address: e.target.value })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Catatan</Label>
                <textarea
                  rows={2}
                  value={eForm.notes}
                  onChange={(e) => setEForm({ ...eForm, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-electric-500 focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Perubahan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
