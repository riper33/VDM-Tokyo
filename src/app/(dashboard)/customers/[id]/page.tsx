import { notFound, redirect } from "next/navigation";
import Link from "next/link";
import { Receipt, LifeBuoy, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext, hasPermission } from "@/lib/auth/session";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BackNavigationBar } from "@/components/customers/back-nav";
import {
  formatCurrencyJPY,
  formatDateTimeID,
  buildWhatsAppUrl,
  splitCustomerCode,
  extractBillingCycle,
  extractAdminStaff,
} from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function CustomerDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const session = await getSessionContext();
  if (!session) redirect("/login");
  if (!hasPermission(session, "customers.read")) {
    return (
      <div className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-800">
        Anda tidak memiliki izin untuk melihat detail pelanggan.
      </div>
    );
  }

  const { id } = await params;
  const supabase = await createClient();

  const { data: customer } = await supabase
    .from("customers")
    .select("*")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();

  if (!customer) notFound();

  const [invoicesRes, paymentsRes, ticketsRes, waRes] = await Promise.all([
    supabase
      .from("invoices")
      .select("*")
      .eq("customer_id", id)
      .is("deleted_at", null)
      .order("due_date", { ascending: false })
      .limit(24),
    supabase
      .from("payments")
      .select("*")
      .eq("customer_id", id)
      .order("payment_date", { ascending: false })
      .limit(24),
    supabase
      .from("support_tickets")
      .select("*")
      .eq("customer_id", id)
      .is("deleted_at", null)
      .order("reported_at", { ascending: false })
      .limit(20),
    supabase
      .from("whatsapp_messages")
      .select("*")
      .eq("customer_id", id)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  const { baseId, tag } = splitCustomerCode(customer.customer_code);
  const waHref = buildWhatsAppUrl(customer.whatsapp_number);
  const cycle = extractBillingCycle(customer.notes);
  const adminStaff = extractAdminStaff(customer.notes);

  const canEditCustomer = hasPermission(session, "customers.write");
  const canInputBilling = hasPermission(session, "billing.write");
  const canCreateTicket = hasPermission(session, "tickets.write");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <BackNavigationBar fallbackHref="/customers" label="Kembali" />
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-bold text-navy-900">
              {customer.full_name}
            </h2>
            <Badge variant="navy">{baseId}</Badge>
            {tag && (
              <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                {tag}
              </span>
            )}
            <Badge
              variant={
                customer.customer_status === "ACTIVE" ? "success" : "warning"
              }
            >
              {customer.customer_status}
            </Badge>
          </div>
          <p className="text-xs text-slate-500">
            {customer.installation_address}
          </p>
        </div>

        {(canEditCustomer || canInputBilling || canCreateTicket) && (
          <div className="flex flex-wrap items-center gap-2">
            {canInputBilling && (
              <Link
                href={`/billing?search=${encodeURIComponent(baseId)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-700"
              >
                <Receipt className="h-3.5 w-3.5" />
                Input Pembayaran
              </Link>
            )}
            {canCreateTicket && (
              <Link
                href={`/tickets?search=${encodeURIComponent(baseId)}`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-amber-600"
              >
                <LifeBuoy className="h-3.5 w-3.5" />
                Lapor Kendala / Tukar Unit
              </Link>
            )}
            {canEditCustomer && (
              <Link
                href={`/customers?search=${encodeURIComponent(baseId)}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-navy-900 shadow-sm transition hover:bg-slate-50"
              >
                <Pencil className="h-3.5 w-3.5" />
                Edit Pelanggan
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Info cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Kontak & Layanan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <p>
              <span className="text-slate-500">WhatsApp:</span>{" "}
              {waHref ? (
                <a
                  href={waHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-emerald-700 hover:underline"
                >
                  {customer.whatsapp_number}
                </a>
              ) : (
                customer.whatsapp_number
              )}
            </p>
            <p><span className="text-slate-500">Wilayah / Bulan:</span> {customer.area_zone ?? "—"}</p>
            <p><span className="text-slate-500">Paket:</span> {customer.package_name ?? "—"} ({customer.bandwidth_label ?? "—"})</p>
            <p><span className="text-slate-500">Harga Bulanan:</span> <strong>{formatCurrencyJPY(customer.monthly_price)}</strong></p>
            <p><span className="text-slate-500">Jatuh Tempo:</span> {cycle ? `Siklus ${cycle}` : customer.billing_due_day ? `Tgl ${customer.billing_due_day}` : "—"}</p>
            <p><span className="text-slate-500">Admin Staf:</span> {adminStaff ?? "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Perangkat & Jaringan</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <p><span className="text-slate-500">Serial Number:</span> {customer.device_serial_number ?? "—"}</p>
            <p><span className="text-slate-500">MAC Address:</span> {customer.device_mac_address ?? "—"}</p>
            <p><span className="text-slate-500">IP Address:</span> {customer.ip_address ?? "—"}</p>
            <p><span className="text-slate-500">ODP / ODC:</span> {customer.odp_odc_code ?? "—"}</p>
            <p><span className="text-slate-500">Koordinat:</span> {customer.latitude && customer.longitude ? `${customer.latitude}, ${customer.longitude}` : "—"}</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm">Status Sinkronisasi</CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 text-xs">
            <p><span className="text-slate-500">Sumber Data:</span> {customer.source_system}</p>
            <p><span className="text-slate-500">Terakhir Sync:</span> {formatDateTimeID(customer.last_synced_at)}</p>
            <p><span className="text-slate-500">Status Pembayaran:</span> <Badge variant={customer.payment_status === "PAID" ? "success" : "warning"}>{customer.payment_status}</Badge></p>
            <p><span className="text-slate-500">Opt-Out WA:</span> {customer.whatsapp_opt_out ? "Ya" : "Tidak"}</p>
          </CardContent>
        </Card>
      </div>

      {/* Riwayat Pembayaran & Invoice */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Riwayat Tagihan (Invoice)</CardTitle>
            <CardDescription>{invoicesRes.data?.length ?? 0} invoice tercatat</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(invoicesRes.data ?? []).length === 0 ? (
              <p className="text-slate-500">Belum ada invoice.</p>
            ) : (
              (invoicesRes.data ?? []).map((inv) => (
                <div key={inv.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-navy-900">{inv.invoice_number}</p>
                    <p className="text-slate-500">Jatuh tempo: {inv.due_date}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatCurrencyJPY(inv.amount_due)}</p>
                    <Badge variant={inv.status === "PAID" ? "success" : inv.status === "OVERDUE" ? "danger" : "warning"}>
                      {inv.status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat Pembayaran</CardTitle>
            <CardDescription>{paymentsRes.data?.length ?? 0} pembayaran tercatat</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(paymentsRes.data ?? []).length === 0 ? (
              <p className="text-slate-500">Belum ada pembayaran.</p>
            ) : (
              (paymentsRes.data ?? []).map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-navy-900">{p.payment_number}</p>
                    <p className="text-slate-500">{formatDateTimeID(p.payment_date)}</p>
                  </div>
                  <div className="text-right">
                    <p className="font-semibold">{formatCurrencyJPY(p.amount)}</p>
                    <Badge variant={p.verification_status === "VERIFIED" ? "success" : p.verification_status === "REJECTED" ? "danger" : "warning"}>
                      {p.verification_status}
                    </Badge>
                  </div>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Riwayat Gangguan & WhatsApp */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Riwayat Gangguan (Tiket)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(ticketsRes.data ?? []).length === 0 ? (
              <p className="text-slate-500">Belum ada tiket gangguan.</p>
            ) : (
              (ticketsRes.data ?? []).map((t) => (
                <div key={t.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold text-navy-900">{t.ticket_number} — {t.subject}</p>
                    <p className="text-slate-500">{t.category} · {formatDateTimeID(t.reported_at)}</p>
                  </div>
                  <Badge variant="info">{t.status}</Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Riwayat Notifikasi WhatsApp</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {(waRes.data ?? []).length === 0 ? (
              <p className="text-slate-500">Belum ada notifikasi WhatsApp terkirim.</p>
            ) : (
              (waRes.data ?? []).map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-medium text-navy-900">{m.trigger_type}</p>
                    <p className="text-slate-500">{formatDateTimeID(m.created_at)}</p>
                  </div>
                  <Badge variant={m.delivery_status === "READ" || m.delivery_status === "DELIVERED" ? "success" : m.delivery_status === "FAILED" ? "danger" : "info"}>
                    {m.delivery_status}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
