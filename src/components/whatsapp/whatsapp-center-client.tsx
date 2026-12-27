"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  Send,
  RotateCcw,
  ShieldAlert,
  Loader2,
  Plus,
  X,
} from "lucide-react";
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
import { formatCurrencyIDR, formatDateTimeID } from "@/lib/utils";
import type { OverdueRow } from "@/components/billing/overdue-client";

interface TemplateRow {
  id: string;
  template_code: string;
  meta_template_name: string;
  language_code: string;
  category: string;
  approval_status: string;
  body_text: string;
}

interface RuleRow {
  id: string;
  rule_code: string;
  name: string;
  days_offset: number;
  template_id: string | null;
  recipient_type: string;
  send_window_start: string;
  send_window_end: string;
  is_enabled: boolean;
}

interface MessageRow {
  id: string;
  recipient_phone: string;
  trigger_type: string;
  provider_message_id: string | null;
  delivery_status: string;
  error_message: string | null;
  created_at: string;
}

export function WhatsAppCenterClient({
  isConfigured,
  overdueRows,
  templates,
  rules,
  messages,
  canSend,
}: {
  isConfigured: boolean;
  overdueRows: OverdueRow[];
  templates: TemplateRow[];
  rules: RuleRow[];
  messages: MessageRow[];
  canSend: boolean;
}) {
  const router = useRouter();
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>(
    templates.find((t) => t.approval_status === "APPROVED")?.id ?? ""
  );
  const [customMessage, setCustomMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [togglingRuleId, setTogglingRuleId] = useState<string | null>(null);

  const [tplOpen, setTplOpen] = useState(false);
  const [tplForm, setTplForm] = useState({
    template_code: "",
    meta_template_name: "",
    body_text:
      "Yth. {{customer_name}}, tagihan internet Anda sebesar Rp{{amount}} telah melewati tanggal jatuh tempo {{due_date}}. Mohon segera melakukan pembayaran agar layanan tetap aktif. Terima kasih, VDM-Tokyo.",
    approval_status: "DRAFT",
  });
  const [savingTpl, setSavingTpl] = useState(false);

  const failedCount = messages.filter((m) => m.delivery_status === "FAILED").length;

  function toggleInvoice(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function toggleAll() {
    const allIds = overdueRows
      .map((r) => r.invoice_id)
      .filter((id): id is string => Boolean(id));
    if (selectedIds.length === allIds.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(allIds);
    }
  }

  async function handleSend() {
    if (selectedIds.length === 0) {
      toast.error("Pilih minimal 1 pelanggan terlambat.");
      return;
    }
    setSending(true);
    try {
      const res = await fetch("/api/whatsapp/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          invoice_ids: selectedIds,
          template_id: selectedTemplateId || null,
          custom_message: customMessage.trim() || null,
          trigger_type: selectedIds.length > 1 ? "BULK" : "MANUAL",
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.sampleError || json.error || "Gagal mengirim pesan.");
      } else {
        toast.success(
          `Hasil: ${json.sentCount} terkirim, ${json.failedCount} gagal, ${json.skippedOptOut} opt-out, ${json.skippedDuplicate} duplikat dicegah.`
        );
        setSelectedIds([]);
      }
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setSending(false);
    }
  }

  async function handleRetryFailed() {
    setRetrying(true);
    try {
      const res = await fetch("/api/whatsapp/retry", { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.lastError || json.error || "Retry gagal.");
      } else {
        toast.success(
          `Retry selesai: ${json.recovered} terkirim, ${json.stillFailed} masih gagal.`
        );
      }
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setRetrying(false);
    }
  }

  async function handleToggleRule(rule: RuleRow) {
    setTogglingRuleId(rule.id);
    try {
      const res = await fetch(`/api/whatsapp/rules/${rule.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_enabled: !rule.is_enabled }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal memperbarui aturan.");
        return;
      }
      toast.success(
        `Aturan ${rule.name} ${!rule.is_enabled ? "diaktifkan" : "dinonaktifkan"}.`
      );
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setTogglingRuleId(null);
    }
  }

  async function handleCreateTemplate(e: FormEvent) {
    e.preventDefault();
    setSavingTpl(true);
    try {
      const res = await fetch("/api/whatsapp/templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...tplForm,
          language_code: "id",
          category: "UTILITY",
          variables: ["customer_name", "amount", "due_date"],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal menyimpan template.");
        return;
      }
      toast.success("Template berhasil ditambahkan.");
      setTplOpen(false);
      router.refresh();
    } catch {
      toast.error("Gagal menghubungi server.");
    } finally {
      setSavingTpl(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            WhatsApp Notification Center
          </h2>
          <p className="text-sm text-slate-500">
            Terintegrasi langsung dengan WhatsApp Business Cloud API resmi (tanpa
            simulasi pengiriman).
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canSend && (
            <>
              <Button variant="outline" onClick={() => setTplOpen(true)}>
                <Plus className="h-4 w-4" />
                Tambah Template
              </Button>
              <Button
                variant="outline"
                onClick={handleRetryFailed}
                disabled={retrying || failedCount === 0}
              >
                {retrying ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                Retry Failed ({failedCount})
              </Button>
            </>
          )}
        </div>
      </div>

      {!isConfigured && (
        <div className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div className="space-y-1">
            <p className="font-semibold">
              WhatsApp Business Cloud API Belum Dikonfigurasi
            </p>
            <p className="text-xs text-amber-800">
              Isi <code>WHATSAPP_PHONE_NUMBER_ID</code>,{" "}
              <code>WHATSAPP_ACCESS_TOKEN</code>, dan{" "}
              <code>WHATSAPP_WEBHOOK_VERIFY_TOKEN</code> di environment server.
              Sistem tidak akan berpura-pura mengirim pesan ketika kredensial
              belum aktif.
            </p>
          </div>
        </div>
      )}

      {/* Manual / Bulk trigger */}
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Manual & Bulk Reminder (Overdue Customers)</CardTitle>
            <CardDescription>
              Pilih pelanggan terlambat lalu tekan SEND WHATSAPP REMINDER.
              Pengiriman ganda pada hari yang sama dicegah otomatis.
            </CardDescription>
          </div>
          {canSend && (
            <Button
              variant="electric"
              onClick={handleSend}
              disabled={sending || selectedIds.length === 0}
            >
              {sending ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              SEND WHATSAPP REMINDER ({selectedIds.length})
            </Button>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1.5">
              <Label>Template (disarankan APPROVED untuk luar 24h window)</Label>
              <select
                value={selectedTemplateId}
                onChange={(e) => setSelectedTemplateId(e.target.value)}
                className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                <option value="">— Default Text Reminder —</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.meta_template_name} ({t.approval_status})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <Label>Custom Message (opsional, menimpa template)</Label>
              <Input
                value={customMessage}
                onChange={(e) => setCustomMessage(e.target.value)}
                placeholder="Kosongkan untuk memakai template..."
              />
            </div>
          </div>

          {overdueRows.length === 0 ? (
            <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
              Tidak ada pelanggan terlambat saat ini.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">
                      <input
                        type="checkbox"
                        checked={
                          selectedIds.length > 0 &&
                          selectedIds.length === overdueRows.length
                        }
                        onChange={toggleAll}
                      />
                    </th>
                    <th className="py-2 pr-4 font-medium">Pelanggan</th>
                    <th className="py-2 pr-4 font-medium">WhatsApp</th>
                    <th className="py-2 pr-4 font-medium">Tunggakan</th>
                    <th className="py-2 pr-4 font-medium">Terlambat</th>
                    <th className="py-2 font-medium">Opt-Out</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {overdueRows.map((r) => {
                    const invId = r.invoice_id ?? "";
                    return (
                      <tr key={invId} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(invId)}
                            onChange={() => toggleInvoice(invId)}
                          />
                        </td>
                        <td className="py-2.5 pr-4 font-medium">
                          {r.customer_code} — {r.customer_name}
                        </td>
                        <td className="py-2.5 pr-4">{r.whatsapp_number}</td>
                        <td className="py-2.5 pr-4 text-red-700 font-medium">
                          {formatCurrencyIDR(r.balance_due)}
                        </td>
                        <td className="py-2.5 pr-4">{r.days_overdue} hari</td>
                        <td className="py-2.5">
                          <Badge variant={r.whatsapp_opt_out ? "danger" : "success"}>
                            {r.whatsapp_opt_out ? "OPT-OUT" : "AKTIF"}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Automation Rules & Message History */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Automatic Trigger Rules (H-3 .. H+30)</CardTitle>
            <CardDescription>
              Dijalankan oleh Vercel Cron <code>/api/cron/whatsapp</code> hanya
              dalam jam pengiriman WIB.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {rules.map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3"
              >
                <div>
                  <p className="font-semibold text-navy-900">{r.name}</p>
                  <p className="text-slate-500">
                    Window: {r.send_window_start.slice(0, 5)}–
                    {r.send_window_end.slice(0, 5)} WIB · Target:{" "}
                    {r.recipient_type}
                  </p>
                </div>
                {canSend ? (
                  <Button
                    size="sm"
                    variant={r.is_enabled ? "electric" : "outline"}
                    disabled={togglingRuleId === r.id}
                    onClick={() => handleToggleRule(r)}
                  >
                    {r.is_enabled ? "AKTIF" : "NONAKTIF"}
                  </Button>
                ) : (
                  <Badge variant={r.is_enabled ? "success" : "default"}>
                    {r.is_enabled ? "AKTIF" : "NONAKTIF"}
                  </Badge>
                )}
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat & Status Pengiriman ({messages.length})</CardTitle>
            <CardDescription>
              Status diperbarui langsung melalui webhook resmi{" "}
              <code>/api/webhooks/whatsapp</code>.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs max-h-[420px] overflow-y-auto">
            {messages.length === 0 ? (
              <p className="rounded-lg border border-dashed border-slate-200 bg-slate-50 p-6 text-center text-slate-500">
                Belum ada riwayat pengiriman WhatsApp.
              </p>
            ) : (
              messages.map((m) => (
                <div
                  key={m.id}
                  className="rounded-lg border border-slate-200 p-3 space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-navy-900">
                      {m.recipient_phone} ({m.trigger_type})
                    </span>
                    <Badge
                      variant={
                        m.delivery_status === "READ" ||
                        m.delivery_status === "DELIVERED"
                          ? "success"
                          : m.delivery_status === "FAILED"
                            ? "danger"
                            : "info"
                      }
                    >
                      {m.delivery_status}
                    </Badge>
                  </div>
                  <p className="text-slate-500">
                    {formatDateTimeID(m.created_at)}{" "}
                    {m.provider_message_id ? `· ${m.provider_message_id}` : ""}
                  </p>
                  {m.error_message && (
                    <p className="text-red-600">{m.error_message}</p>
                  )}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Add Template Modal */}
      {tplOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4">
          <div className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-base font-bold text-navy-900">
                Tambah Template WhatsApp
              </h3>
              <button onClick={() => setTplOpen(false)} className="p-1 text-slate-500">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleCreateTemplate} className="space-y-4">
              <div className="space-y-1.5">
                <Label>Template Code (internal) *</Label>
                <Input
                  required
                  value={tplForm.template_code}
                  onChange={(e) =>
                    setTplForm({ ...tplForm, template_code: e.target.value })
                  }
                  placeholder="OVERDUE_REMINDER_V1"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Meta Template Name *</Label>
                <Input
                  required
                  value={tplForm.meta_template_name}
                  onChange={(e) =>
                    setTplForm({
                      ...tplForm,
                      meta_template_name: e.target.value,
                    })
                  }
                  placeholder="vdm_tokyo_overdue_reminder"
                />
              </div>
              <div className="space-y-1.5">
                <Label>Status Approval Meta</Label>
                <select
                  value={tplForm.approval_status}
                  onChange={(e) =>
                    setTplForm({ ...tplForm, approval_status: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  <option value="DRAFT">DRAFT</option>
                  <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                  <option value="APPROVED">APPROVED</option>
                  <option value="REJECTED">REJECTED</option>
                </select>
              </div>
              <div className="space-y-1.5">
                <Label>Isi Pesan *</Label>
                <textarea
                  required
                  rows={4}
                  value={tplForm.body_text}
                  onChange={(e) =>
                    setTplForm({ ...tplForm, body_text: e.target.value })
                  }
                  className="w-full rounded-lg border border-slate-200 p-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-electric-500"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setTplOpen(false)}>
                  Batal
                </Button>
                <Button type="submit" variant="electric" disabled={savingTpl}>
                  {savingTpl && <Loader2 className="h-4 w-4 animate-spin" />}
                  Simpan Template
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
