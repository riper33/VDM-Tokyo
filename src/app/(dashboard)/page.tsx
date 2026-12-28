import Link from "next/link";
import {
  Users,
  UserCheck,
  UserX,
  CheckCircle2,
  AlertCircle,
  CalendarDays,
  Wifi,
  RefreshCw,
  ArrowRight,
  Package,
  LifeBuoy,
  Receipt,
  MessageSquare,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { formatDateTimeID } from "@/lib/utils";

export const dynamic = "force-dynamic";

function fmt(num: number): string {
  return new Intl.NumberFormat("id-ID").format(num);
}

function pct(part: number, total: number): string {
  if (!total) return "0%";
  return `${((part / total) * 100).toFixed(1)}%`;
}

export default async function DashboardPage() {
  const supabase = await createClient();

  const [
    { data: summary },
    { data: syncState },
    { data: monthlyRows },
    { data: pkgRows },
    { data: opsSummary },
  ] = await Promise.all([
    supabase
      .from("v_customer_payment_summary" as never)
      .select("*")
      .maybeSingle(),
    supabase
      .from("synchronization_state")
      .select("connection_status, sheet_tab_name, last_successful_sync_at, last_supabase_count, last_failed_count")
      .eq("source_name", "customers")
      .maybeSingle(),
    supabase
      .from("v_monthly_orders" as never)
      .select("month_key, month_label, total_orders, active_orders, inactive_orders, paid_orders, unpaid_orders")
      .limit(12),
    supabase
      .from("v_package_distribution" as never)
      .select("package_name, total_customers, paid_customers, unpaid_customers")
      .limit(8),
    supabase.from("v_dashboard_summary").select("total_warehouse_items, open_tickets, total_billed_this_month, overdue_customers").maybeSingle(),
  ]);

  const s = (summary ?? {}) as Record<string, number | string | null>;
  const totalCustomers = Number(s.total_customers ?? 0);
  const activeCustomers = Number(s.active_customers ?? 0);
  const inactiveCustomers = Number(s.inactive_customers ?? 0);
  const paidCustomers = Number(s.paid_customers ?? 0);
  const unpaidCustomers = Number(s.unpaid_customers ?? 0);

  const monthlyList = ((monthlyRows ?? []) as unknown as {
    month_key: string;
    month_label: string;
    total_orders: number;
    paid_orders: number;
    unpaid_orders: number;
  }[]).slice().reverse();

  const latestMonth = monthlyList[monthlyList.length - 1];
  const topPackages = (pkgRows ?? []) as unknown as {
    package_name: string;
    total_customers: number;
  }[];
  const topPackage = topPackages[0];

  const kpiCards = [
    {
      label: "Total Pelanggan",
      value: fmt(totalCustomers),
      sub: "Semua tab bulan-tahun aktif",
      icon: Users,
      tone: "text-navy-900 bg-navy-50",
    },
    {
      label: "Pelanggan Aktif",
      value: fmt(activeCustomers),
      sub: `${pct(activeCustomers, totalCustomers)} dari total`,
      icon: UserCheck,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Nonaktif / Cancel / Retur",
      value: fmt(inactiveCustomers),
      sub: `${pct(inactiveCustomers, totalCustomers)} dari total`,
      icon: UserX,
      tone: "text-slate-600 bg-slate-100",
    },
    {
      label: "Sudah Bayar (PAID)",
      value: fmt(paidCustomers),
      sub: `${pct(paidCustomers, totalCustomers)} dari total`,
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Belum Bayar (UNPAID)",
      value: fmt(unpaidCustomers),
      sub: `${pct(unpaidCustomers, totalCustomers)} perlu tindak lanjut`,
      icon: AlertCircle,
      tone: "text-amber-700 bg-amber-50",
    },
    {
      label: `Order ${latestMonth?.month_label ?? "Bulan Ini"}`,
      value: fmt(latestMonth?.total_orders ?? 0),
      sub: `${fmt(latestMonth?.unpaid_orders ?? 0)} belum lunas`,
      icon: CalendarDays,
      tone: "text-electric-700 bg-electric-50",
    },
    {
      label: "Paket Terpopuler",
      value: topPackage?.package_name ?? "—",
      sub: topPackage ? `${fmt(topPackage.total_customers)} pelanggan` : "Belum ada data",
      icon: Wifi,
      tone: "text-navy-900 bg-navy-50",
    },
    {
      label: "Status Sinkronisasi",
      value: syncState?.connection_status === "CONNECTED" ? "Terhubung" : "Menunggu",
      sub: syncState?.sheet_tab_name ?? "Google Sheets",
      icon: RefreshCw,
      tone:
        syncState?.connection_status === "CONNECTED"
          ? "text-emerald-700 bg-emerald-50"
          : "text-amber-700 bg-amber-50",
    },
  ];

  const syncStatus = syncState?.connection_status ?? "NOT_CONFIGURED";
  const syncBadgeVariant =
    syncStatus === "CONNECTED"
      ? "success"
      : syncStatus === "DEGRADED"
        ? "warning"
        : syncStatus === "DISCONNECTED"
          ? "danger"
          : "info";

  const quickLinks = [
    {
      label: "Kelola Pelanggan",
      desc: `${fmt(totalCustomers)} data siap dicari & difilter`,
      href: "/customers",
      icon: Users,
    },
    {
      label: "Follow-up WhatsApp",
      desc: `${fmt(unpaidCustomers)} pelanggan berstatus UNPAID`,
      href: "/whatsapp",
      icon: MessageSquare,
    },
    {
      label: "Billing & Invoice",
      desc: `${Number(opsSummary?.overdue_customers ?? 0)} overdue tercatat`,
      href: "/billing",
      icon: Receipt,
    },
    {
      label: "Warehouse & Tiket",
      desc: `${Number(opsSummary?.total_warehouse_items ?? 0)} perangkat · ${Number(opsSummary?.open_tickets ?? 0)} tiket`,
      href: "/warehouse",
      icon: Package,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card className="border-electric-100 bg-gradient-to-r from-navy-900 to-navy-800 text-white">
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">Dashboard Operasional VDM-Tokyo</h2>
              <Badge variant={syncBadgeVariant}>
                {syncStatus.replace(/_/g, " ")}
              </Badge>
            </div>
            <p className="text-xs text-slate-300">
              {syncState?.sheet_tab_name ?? "Google Sheets"} · Sinkronisasi terakhir:{" "}
              {formatDateTimeID(syncState?.last_successful_sync_at)}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Link
              href="/customers"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-sm font-medium text-white transition hover:bg-white/20"
            >
              Lihat Semua Pelanggan
            </Link>
            <Link
              href="/sync"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-electric-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-electric-600"
            >
              <RefreshCw className="h-4 w-4" />
              Sync Center
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 8 Real KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="transition hover:shadow-md">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-slate-500">
                  {item.label}
                </CardTitle>
                <div className={`rounded-lg p-2 ${item.tone}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </CardHeader>
              <CardContent>
                <p className="truncate text-xl font-bold tracking-tight text-navy-900">
                  {item.value}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">{item.sub}</p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Real Data Charts */}
      <DashboardCharts
        monthlyOrders={monthlyList}
        topPackages={topPackages}
        paymentBreakdown={[
          { name: "PAID", value: paidCustomers, color: "#10B981" },
          { name: "UNPAID", value: unpaidCustomers, color: "#F59E0B" },
          { name: "INACTIVE / CANCEL", value: inactiveCustomers, color: "#64748B" },
        ]}
      />

      {/* Quick Action Shortcuts */}
      <Card>
        <CardHeader>
          <CardTitle>Akses Cepat Modul Operasional</CardTitle>
          <CardDescription>
            Langsung menuju modul yang aktif digunakan tim VDM-Tokyo.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((q) => {
            const Icon = q.icon;
            return (
              <Link
                key={q.href}
                href={q.href}
                className="group flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 transition hover:border-electric-300 hover:bg-electric-50/40"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-electric-600" />
                    <p className="truncate text-sm font-semibold text-navy-900">
                      {q.label}
                    </p>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{q.desc}</p>
                </div>
                <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-electric-600" />
              </Link>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
