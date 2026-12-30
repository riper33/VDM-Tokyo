"use client";

import { useState, useMemo, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  FilePlus2,
  Plus,
  Search,
  CreditCard,
  CheckCircle2,
  XCircle,
  Ban,
  X,
  Loader2,
  Upload,
  Camera,
} from "lucide-react";
import { toast } from "sonner";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  CustomerPicker,
  type PickedCustomer,
} from "@/components/customers/customer-picker";
import { formatCurrencyJPY, formatDateTimeID, splitCustomerCode } from "@/lib/utils";
import { PAYMENT_METHOD_OPTIONS } from "@/lib/constants/operations";

export interface InvoiceItem {
  id: string;
  invoice_number: string;
  customer_id: string;
  billing_period_start: string;
  due_date: string;
  amount_due: number;
  amount_paid: number;
  status: string;
  customers: {
    id: string;
    customer_code: string;
    full_name: string;
    whatsapp_number: string;
  } | null;
}

export interface PaymentItem {
  id: string;
  payment_number: string;
  invoice_id: string;
  amount: number;
  payment_date: string;
  reference_number: string | null;
  proof_storage_path: string | null;
  verification_status: string;
  invoices: { invoice_number: string } | null;
  customers: { customer_code: string; full_name: string } | null;
  payment_methods: { name: string } | null;
}

export interface PaymentMethodItem {
  id: string;
  code: string;
  name: string;
}

export function BillingClient({
  invoices,
  payments,
  paymentMethods,
  initialSearch = "",
  initialCustomer = null,
  canWrite,
}: {
  invoices: InvoiceItem[];
  payments: PaymentItem[];
  paymentMethods: PaymentMethodItem[];
  initialSearch?: string;
  initialCustomer?: PickedCustomer | null;
  canWrite: boolean;
}) {
  const router = useRouter();
  const [statusFilter, setStatusFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [genOpen, setGenOpen] = useState(false);
  const [genYear, setGenYear] = useState(String(new Date().getFullYear()));
  const [genMonth, setGenMonth] = useState(String(new Date().getMonth() + 1));
  const [generating, setGenerating] = useState(false);

  // Manual single invoice / direct payment modal
  const [manualOpen, setManualOpen] = useState(Boolean(initialCustomer && canWrite));
  const [manualCustomer, setManualCustomer] = useState<PickedCustomer | null>(
    initialCustomer
  );
  const [manualAmount, setManualAmount] = useState(
    initialCustomer?.monthly_price ? String(initialCustomer.monthly_price) : ""
  );
  const [manualDueDate, setManualDueDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [manualMarkPaid, setManualMarkPaid] = useState(true);
  const [manualMethodLabel, setManualMethodLabel] = useState<string>(
    PAYMENT_METHOD_OPTIONS[0].label
  );
  const [manualRef, setManualRef] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [manualProof, setManualProof] = useState<File | null>(null);
  const [savingManual, setSavingManual] = useState(false);

  const [payInvoice, setPayInvoice] = useState<InvoiceItem | null>(null);
  const [payAmount, setPayAmount] = useState("");
  const [payMethodId, setPayMethodId] = useState(paymentMethods[0]?.id ?? "");
  const [payRef, setPayRef] = useState("");
  const [payNotes, setPayNotes] = useState("");
  const [proofFile, setProofFile] = useState<File | null>(null);
  const [savingPay, setSavingPay] = useState(false);

  const [cancelInvoice, setCancelInvoice] = useState<InvoiceItem | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  const stats = useMemo(() => {
    const unpaid = invoices.filter(
      (i) => i.status === "UNPAID" || i.status === "OVERDUE" || i.status === "PARTIALLY_PAID"
    ).length;
    const paid = invoices.filter((i) => i.status === "PAID").length;
    const verifiedTotal = payments
      .filter((p) => p.verification_status === "VERIFIED")
      .reduce((sum, p) => sum + Number(p.amount || 0), 0);
    return {
      total: invoices.length,
      unpaid,
      paid,
      verifiedTotal,
    };
  }, [invoices, payments]);

  const filteredInvoices = useMemo(() => {
    return invoices.filter((i) => {
      if (statusFilter && i.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          i.invoice_number.toLowerCase().includes(q) ||
          (i.customers?.full_name ?? "").toLowerCase().includes(q) ||
          (i.customers?.customer_code ?? "").toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [invoices, statusFilter, searchQuery]);

  async function handleManualCreate(e: FormEvent) {
    e.preventDefault();
    if (!manualCustomer) {
      toast.error("Silakan cari dan pilih pelanggan terlebih dahulu.");
      return;
    }
    const amt = Number(manualAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Nominal tagihan harus lebih dari 0.");
      return;
    }
    setSavingManual(true);
    try {
      let proofUrl: string | undefined;
      if (manualProof) {
        const fd = new FormData();
        fd.append("file", manualProof);
        fd.append("kind", "payment");
        const upRes = await fetch("/api/proofs", { method: "POST", body: fd });
        const upJson = await upRes.json();
        if (!upRes.ok) {
          toast.error(upJson.error || "Gagal mengunggah foto bukti.");
          return;
        }
        proofUrl = upJson.url as string;
      }
      const res = await fetch("/api/billing/manual-invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer_id: manualCustomer.id,
          amount_due: amt,
          due_date: manualDueDate,
          mark_paid: manualMarkPaid,
          payment_method_label: manualMarkPaid ? manualMethodLabel : null,
          reference_number: manualRef.trim() || undefined,
          notes: manualNotes.trim() || undefined,
          proof_storage_path: proofUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan invoice.");
        return;
      }
      if (json.pendingApproval) {
        toast.info(json.message || "Menunggu persetujuan Admin Staf.");
      } else {
        toast.success(
          manualMarkPaid
            ? "Invoice & pembayaran terverifikasi berhasil dicatat."
            : "Invoice baru berhasil dibuat."
        );
      }
      setManualOpen(false);
      setManualCustomer(null);
      setManualAmount("");
      setManualRef("");
      setManualNotes("");
      setManualProof(null);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSavingManual(false);
    }
  }

  function invoiceBadge(status: string) {
    if (status === "PAID") return "success";
    if (status === "OVERDUE" || status === "CANCELLED") return "danger";
    if (status === "PARTIALLY_PAID" || status === "PENDING") return "warning";
    return "info";
  }

  async function handleGenerate(e: FormEvent) {
    e.preventDefault();
    setGenerating(true);
    try {
      const res = await fetch("/api/billing/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          year: Number(genYear),
          month: Number(genMonth),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal generate invoice.");
        return;
      }
      toast.success(
        json.message ||
          `Berhasil membuat ${json.createdCount} invoice baru (${json.skippedCount} dilewati).`
      );
      setGenOpen(false);
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setGenerating(false);
    }
  }

  async function handleCreatePayment(e: FormEvent) {
    e.preventDefault();
    if (!payInvoice) return;
    setSavingPay(true);

    try {
      let proofStoragePath: string | null = null;
      if (proofFile) {
        const supabase = createClient();
        const ext = proofFile.name.split(".").pop() || "bin";
        const path = `${payInvoice.customer_id}/${Date.now()}.${ext}`;
        const { error: uploadErr } = await supabase.storage
          .from("payment-proofs")
          .upload(path, proofFile, { upsert: false });

        if (uploadErr) {
          toast.error(`Gagal upload bukti pembayaran: ${uploadErr.message}`);
          return;
        }
        proofStoragePath = path;
      }

      const res = await fetch("/api/billing/payments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_id: payInvoice.id,
          payment_method_id: payMethodId || null,
          amount: Number(payAmount),
          reference_number: payRef || null,
          notes: payNotes || null,
          proof_storage_path: proofStoragePath,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mencatat pembayaran.");
        return;
      }
      toast.success("Pembayaran berhasil dicatat (status: PENDING verifikasi).");
      setPayInvoice(null);
      setProofFile(null);
      setPayRef("");
      setPayNotes("");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setSavingPay(false);
    }
  }

  async function handleVerify(paymentId: string, decision: "VERIFIED" | "REJECTED") {
    setVerifyingId(paymentId);
    try {
      const res = await fetch(`/api/billing/payments/${paymentId}/verify`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memverifikasi pembayaran.");
        return;
      }
      toast.success(
        decision === "VERIFIED"
          ? "Pembayaran diverifikasi & status invoice diperbarui."
          : "Pembayaran ditolak."
      );
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setVerifyingId(null);
    }
  }

  async function handleCancelInvoice(e: FormEvent) {
    e.preventDefault();
    if (!cancelInvoice) return;
    setCancelling(true);
    try {
      const res = await fetch(
        `/api/billing/invoices/${cancelInvoice.id}/cancel`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason: cancelReason }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal membatalkan invoice.");
        return;
      }
      toast.success("Invoice dibatalkan dan tercatat di Audit Logs.");
      setCancelInvoice(null);
      setCancelReason("");
      router.refresh();
    } catch {
      toast.error("Terjadi kesalahan koneksi.");
    } finally {
      setCancelling(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Billing &amp; Payments
          </h2>
          <p className="text-sm text-slate-500">
            Buat invoice manual / catat pembayaran, generate tagihan bulanan, dan verifikasi bukti bayar.
          </p>
        </div>
        {canWrite && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setGenOpen(true)}>
              <FilePlus2 className="h-4 w-4" />
              Generate Massal
            </Button>
            <Button
              variant="electric"
              onClick={() => {
                setManualCustomer(null);
                setManualAmount("");
                setManualMarkPaid(true);
                setManualRef("");
                setManualNotes("");
                setManualOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Buat Invoice / Input Bayar
            </Button>
          </div>
        )}
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Total Invoice</p>
            <p className="mt-1 text-2xl font-bold text-navy-900">{stats.total}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Belum Lunas</p>
            <p className="mt-1 text-2xl font-bold text-amber-600">{stats.unpaid}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Lunas (PAID)</p>
            <p className="mt-1 text-2xl font-bold text-emerald-600">{stats.paid}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] font-medium text-slate-500">Terverifikasi</p>
            <p className="mt-1 text-2xl font-bold text-electric-600">
              {formatCurrencyJPY(stats.verifiedTotal)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Invoices table */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Daftar Invoice ({filteredInvoices.length})</CardTitle>
            <CardDescription>Format otomatis INV-VDM-YYYYMM-XXXX.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari invoice, nama, SMARTPIT..."
                className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-8 pr-3 text-xs focus:border-electric-500 focus:bg-white focus:outline-none"
              />
            </div>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs text-slate-700"
            >
              <option value="">Semua Status</option>
              <option value="UNPAID">UNPAID</option>
              <option value="PENDING">PENDING</option>
              <option value="PAID">PAID</option>
              <option value="OVERDUE">OVERDUE</option>
              <option value="PARTIALLY_PAID">PARTIALLY_PAID</option>
              <option value="CANCELLED">CANCELLED</option>
            </select>
          </div>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {filteredInvoices.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-8 text-center text-xs text-slate-500">
              Belum ada invoice untuk filter ini.
            </p>
          ) : (
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">No. Invoice</th>
                  <th className="py-2.5 pr-4 font-medium">Pelanggan</th>
                  <th className="py-2.5 pr-4 font-medium">Jatuh Tempo</th>
                  <th className="py-2.5 pr-4 font-medium">Tagihan</th>
                  <th className="py-2.5 pr-4 font-medium">Dibayar</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredInvoices.map((inv) => {
                  const balance = Math.max(
                    Number(inv.amount_due) - Number(inv.amount_paid),
                    0
                  );
                  return (
                    <tr key={inv.id} className="hover:bg-slate-50">
                      <td className="py-3 pr-4 font-semibold text-navy-900">
                        {inv.invoice_number}
                      </td>
                      <td className="py-3 pr-4">
                        <p className="font-medium">{inv.customers?.full_name ?? "—"}</p>
                        <p className="font-mono text-[11px] text-slate-500">
                          {inv.customers ? splitCustomerCode(inv.customers.customer_code).baseId : "—"}
                        </p>
                      </td>
                      <td className="py-3 pr-4 text-slate-600">{inv.due_date}</td>
                      <td className="py-3 pr-4 font-medium">
                        {formatCurrencyJPY(inv.amount_due)}
                      </td>
                      <td className="py-3 pr-4 text-emerald-700">
                        {formatCurrencyJPY(inv.amount_paid)}
                      </td>
                      <td className="py-3 pr-4">
                        <Badge variant={invoiceBadge(inv.status)}>{inv.status}</Badge>
                      </td>
                      <td className="py-3 text-right">
                        {canWrite &&
                          inv.status !== "PAID" &&
                          inv.status !== "CANCELLED" && (
                            <div className="inline-flex items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setPayInvoice(inv);
                                  setPayAmount(String(balance));
                                }}
                              >
                                <CreditCard className="h-3.5 w-3.5" />
                                Bayar
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setCancelInvoice(inv)}
                                title="Batalkan Invoice"
                              >
                                <Ban className="h-3.5 w-3.5 text-red-600" />
                              </Button>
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

      {/* Payments verification table */}
      <Card>
        <CardHeader>
          <CardTitle>Riwayat & Verifikasi Pembayaran ({payments.length})</CardTitle>
          <CardDescription>
            Saat pembayaran diverifikasi (VERIFIED), saldo terbayar dan status
            invoice otomatis diperbarui.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          {payments.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Belum ada pembayaran tercatat.
            </p>
          ) : (
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2.5 pr-4 font-medium">No. Pembayaran</th>
                  <th className="py-2.5 pr-4 font-medium">Invoice / Pelanggan</th>
                  <th className="py-2.5 pr-4 font-medium">Metode</th>
                  <th className="py-2.5 pr-4 font-medium">Nominal</th>
                  <th className="py-2.5 pr-4 font-medium">Waktu</th>
                  <th className="py-2.5 pr-4 font-medium">Status</th>
                  <th className="py-2.5 font-medium text-right">Verifikasi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-3 pr-4 font-semibold text-navy-900">
                      {p.payment_number}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="font-medium">{p.invoices?.invoice_number ?? "—"}</p>
                      <p className="text-slate-500">{p.customers?.full_name ?? "—"}</p>
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {p.payment_methods?.name ?? "—"}
                    </td>
                    <td className="py-3 pr-4 font-medium">
                      {formatCurrencyJPY(p.amount)}
                    </td>
                    <td className="py-3 pr-4 text-slate-500">
                      {formatDateTimeID(p.payment_date)}
                    </td>
                    <td className="py-3 pr-4">
                      <Badge
                        variant={
                          p.verification_status === "VERIFIED"
                            ? "success"
                            : p.verification_status === "REJECTED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {p.verification_status}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      {canWrite && p.verification_status === "PENDING" && (
                        <div className="inline-flex gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={verifyingId === p.id}
                            onClick={() => handleVerify(p.id, "VERIFIED")}
                          >
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            Terima
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={verifyingId === p.id}
                            onClick={() => handleVerify(p.id, "REJECTED")}
                          >
                            <XCircle className="h-3.5 w-3.5 text-red-600" />
                            Tolak
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

      {/* Manual Single Invoice / Direct Payment Modal */}
      {manualOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={() => setManualOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-navy-900">
                  Buat Invoice / Input Pembayaran
                </h3>
                <p className="text-xs text-slate-500">
                  Cari pelanggan berdasarkan nama, SMARTPIT, atau WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleManualCreate} className="space-y-3.5">
              <div className="space-y-1">
                <Label>Pelanggan *</Label>
                <CustomerPicker
                  value={manualCustomer}
                  onChange={(c) => {
                    setManualCustomer(c);
                    if (c?.monthly_price && !manualAmount) {
                      setManualAmount(String(c.monthly_price));
                    }
                  }}
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label>Nominal Tagihan (¥ JPY) *</Label>
                  <Input
                    type="number"
                    min={1}
                    required
                    value={manualAmount}
                    onChange={(e) => setManualAmount(e.target.value)}
                    placeholder="Contoh: 3500"
                  />
                </div>
                <div className="space-y-1">
                  <Label>Tanggal Jatuh Tempo *</Label>
                  <Input
                    type="date"
                    required
                    value={manualDueDate}
                    onChange={(e) => setManualDueDate(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-xs font-medium text-emerald-800">
                <input
                  type="checkbox"
                  checked={manualMarkPaid}
                  onChange={(e) => setManualMarkPaid(e.target.checked)}
                  className="h-4 w-4 accent-emerald-600"
                />
                Langsung tandai sudah dibayar (PAID) &amp; catat pembayaran terverifikasi
              </label>

              {manualMarkPaid && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label>Metode Pembayaran</Label>
                    <select
                      value={manualMethodLabel}
                      onChange={(e) => setManualMethodLabel(e.target.value)}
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
                      value={manualRef}
                      onChange={(e) => setManualRef(e.target.value)}
                      placeholder="Contoh: TRF-20261230"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1">
                <Label>Bukti Foto Pembayaran (Opsional)</Label>
                <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs text-slate-600 hover:bg-slate-100">
                  <Camera className="h-4 w-4 text-electric-500" />
                  <span className="truncate">
                    {manualProof
                      ? manualProof.name
                      : "Pilih foto bukti transfer / struk (maks 5 MB)"}
                  </span>
                  <input
                    type="file"
                    accept="image/*,.pdf"
                    className="hidden"
                    onChange={(e) => setManualProof(e.target.files?.[0] ?? null)}
                  />
                </label>
              </div>

              <div className="space-y-1">
                <Label>Catatan (Opsional)</Label>
                <Input
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  placeholder="Contoh: Pembayaran paket bulan Desember 2026"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setManualOpen(false)}
                >
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={savingManual}>
                  {savingManual && <Loader2 className="h-4 w-4 animate-spin" />}
                  {manualMarkPaid ? "Simpan & Tandai Lunas" : "Buat Invoice"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Generate Invoice Modal */}
      {genOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Generate Invoice Bulanan
              </h3>
              <button onClick={() => setGenOpen(false)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleGenerate} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Tahun</Label>
                  <Input
                    type="number"
                    min={2020}
                    max={2100}
                    value={genYear}
                    onChange={(e) => setGenYear(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Bulan (1–12)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    value={genMonth}
                    onChange={(e) => setGenMonth(e.target.value)}
                    required
                  />
                </div>
              </div>
              <p className="text-xs text-slate-500">
                Sistem hanya membuat invoice untuk pelanggan berstatus{" "}
                <strong>ACTIVE</strong> yang belum memiliki tagihan di periode
                tersebut (anti-duplikat).
              </p>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setGenOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={generating}>
                  {generating && <Loader2 className="h-4 w-4 animate-spin" />}
                  Generate
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Catat Pembayaran — {payInvoice.invoice_number}
              </h3>
              <button onClick={() => setPayInvoice(null)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreatePayment} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Nominal Pembayaran (IDR) *</Label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Metode Pembayaran</Label>
                <select
                  value={payMethodId}
                  onChange={(e) => setPayMethodId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {paymentMethods.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Nomor Referensi / Transfer</Label>
                <Input
                  value={payRef}
                  onChange={(e) => setPayRef(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="flex items-center gap-1.5">
                  <Upload className="h-3.5 w-3.5" />
                  Bukti Pembayaran (opsional, bucket privat)
                </Label>
                <Input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setProofFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Catatan</Label>
                <Input
                  value={payNotes}
                  onChange={(e) => setPayNotes(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPayInvoice(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={savingPay}>
                  {savingPay && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Pembayaran
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Cancel Invoice Modal */}
      {cancelInvoice && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Batalkan Invoice {cancelInvoice.invoice_number}
              </h3>
              <button onClick={() => setCancelInvoice(null)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCancelInvoice} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Alasan Pembatalan *</Label>
                <Input
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="Contoh: Tagihan duplikat / salah nominal"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setCancelInvoice(null)}>
                  Batal
                </Button>
                <Button type="submit" variant="destructive" disabled={cancelling}>
                  {cancelling && <Loader2 className="h-4 w-4 animate-spin" />}
                  Konfirmasi Batalkan
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
