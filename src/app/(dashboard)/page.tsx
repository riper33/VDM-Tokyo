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
  ArrowUpRight,
  AlertTriangle,
  BarChart3,
  MessageSquare,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getSessionContext } from "@/lib/auth/session";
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
  const session = await getSessionContext();

  // Dedicated Affiliate Dashboard (VIEWER ONLY — no sensitive customer/billing numbers)
  if (session?.roleCode === "AFFILIATE_VIEWER") {
    return (
      <div className="space-y-6">
        <Card className="overflow-hidden border-navy-800 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white shadow-md">
          <CardContent className="flex flex-col justify-between gap-4 p-6 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2.5">
                <h2 className="text-xl font-semibold tracking-tight">
                  Selamat Datang, {session.fullName}
                </h2>
                <Badge variant="info">Affiliate Viewer</Badge>
              </div>
              <p className="text-xs text-slate-300">
                Akses terbatas untuk memantau status pengiriman &amp; tracking pelanggan VDM-Tokyo.
              </p>
            </div>
            <Link
              href="/tracking"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-electric-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-electric-600"
            >
              Buka Customer Tracking
              <ArrowRight className="h-4 w-4" />
            </Link>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Akses Anda</CardTitle>
            <CardDescription>
              Anda login dengan tingkat akses <strong>VIEWER ONLY</strong>.
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3 sm:grid-cols-2">
            <Link
              href="/tracking"
              className="group flex items-start justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition hover:border-electric-300 hover:bg-white hover:shadow-sm"
            >
              <div>
                <p className="text-sm font-semibold text-navy-900">Customer Tracking</p>
                <p className="mt-1 text-xs text-slate-500">
                  Lacak status pengiriman resi Kuroneko Yamato &amp; perkembangan layanan pelanggan.
                </p>
              </div>
              <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-electric-600" />
            </Link>
          </CardContent>
        </Card>
      </div>
    );
  }

  const supabase = await createClient();

  const [
    { data: summary },
    { data: syncState },
    { data: monthlyRows },
    { data: pkgRows },
    { data: latestAreaRow },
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
    supabase
      .from("v_customer_area_options" as never)
      .select("area_zone")
      .limit(1)
      .maybeSingle(),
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
  const latestAreaZone =
    (latestAreaRow as { area_zone?: string } | null)?.area_zone ?? "";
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
      href: "/customers",
      icon: Users,
      tone: "text-navy-900 bg-navy-50",
    },
    {
      label: "Pelanggan Aktif",
      value: fmt(activeCustomers),
      sub: `${pct(activeCustomers, totalCustomers)} dari total`,
      href: "/customers?status=ACTIVE",
      icon: UserCheck,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Nonaktif / Cancel / Retur",
      value: fmt(inactiveCustomers),
      sub: `${pct(inactiveCustomers, totalCustomers)} dari total`,
      href: "/customers?status=INACTIVE",
      icon: UserX,
      tone: "text-slate-600 bg-slate-100",
    },
    {
      label: "Sudah Bayar (PAID)",
      value: fmt(paidCustomers),
      sub: `${pct(paidCustomers, totalCustomers)} dari total`,
      href: "/customers?payment=PAID",
      icon: CheckCircle2,
      tone: "text-emerald-700 bg-emerald-50",
    },
    {
      label: "Belum Bayar (UNPAID)",
      value: fmt(unpaidCustomers),
      sub: `${pct(unpaidCustomers, totalCustomers)} perlu tindak lanjut`,
      href: "/customers?payment=UNPAID",
      icon: AlertCircle,
      tone: "text-amber-700 bg-amber-50",
    },
    {
      label: `Order ${latestMonth?.month_label ?? "Bulan Ini"}`,
      value: fmt(latestMonth?.total_orders ?? 0),
      sub: `${fmt(latestMonth?.unpaid_orders ?? 0)} belum lunas`,
      href: latestAreaZone
        ? `/customers?area=${encodeURIComponent(latestAreaZone)}`
        : "/customers",
      icon: CalendarDays,
      tone: "text-electric-700 bg-electric-50",
    },
    {
      label: "Paket Terpopuler",
      value: topPackage?.package_name ?? "—",
      sub: topPackage ? `${fmt(topPackage.total_customers)} pelanggan` : "Belum ada data",
      href: topPackage?.package_name
        ? `/customers?pkg=${encodeURIComponent(topPackage.package_name)}`
        : "/customers",
      icon: Wifi,
      tone: "text-navy-900 bg-navy-50",
    },
    {
      label: "Status Sinkronisasi",
      value: syncState?.connection_status === "CONNECTED" ? "Terhubung" : "Menunggu",
      sub: syncState?.sheet_tab_name ?? "Google Sheets",
      href: "/sync",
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
      label: "Daftar Pelanggan",
      desc: `${fmt(totalCustomers)} data siap dicari & difilter`,
      href: "/customers",
      icon: Users,
    },
    {
      label: "Overdue Customers",
      desc: "Pantau keterlambatan & kategori > 60 hari",
      href: "/overdue",
      icon: AlertTriangle,
    },
    {
      label: "WhatsApp Center",
      desc: `${fmt(unpaidCustomers)} pelanggan belum bayar`,
      href: "/whatsapp",
      icon: MessageSquare,
    },
    {
      label: "Reports & Analytics",
      desc: "Export laporan PDF & CSV / Excel",
      href: "/reports",
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <Card className="overflow-hidden border-navy-800 bg-gradient-to-r from-navy-950 via-navy-900 to-navy-800 text-white shadow-md">
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold tracking-tight sm:text-xl">
                Dashboard Operasional VDM-Tokyo
              </h2>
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
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-white/10 px-4 py-2 text-xs font-medium text-white backdrop-blur transition hover:bg-white/20 sm:text-sm"
            >
              Semua Pelanggan
            </Link>
            <Link
              href="/sync"
              className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-electric-500 px-4 py-2 text-xs font-medium text-white shadow-sm transition hover:bg-electric-600 sm:text-sm"
            >
              <RefreshCw className="h-4 w-4" />
              Sync Center
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* 8 Clickable KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpiCards.map((item) => {
          const Icon = item.icon;
          return (
            <Link key={item.label} href={item.href} className="group block focus:outline-none">
              <Card className="h-full border-slate-200/90 transition duration-200 group-hover:-translate-y-0.5 group-hover:border-electric-300 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-electric-500">
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-xs font-medium text-slate-500 transition-colors group-hover:text-navy-900 dark:text-slate-400 dark:group-hover:text-white">
                    {item.label}
                  </CardTitle>
                  <div className={`shrink-0 rounded-lg p-2 transition-transform group-hover:scale-105 ${item.tone}`}>
                    <Icon className="h-4 w-4" />
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="truncate text-2xl font-bold tracking-tight text-navy-900">
                      {item.value}
                    </p>
                    <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-electric-600" />
                  </div>
                  <p className="mt-1 text-[11px] text-slate-500">{item.sub}</p>
                </CardContent>
              </Card>
            </Link>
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
        <CardHeader className="pb-4">
          <CardTitle className="text-base">Akses Cepat</CardTitle>
          <CardDescription>
            Langsung buka alur operasional utama VDM-Tokyo.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {quickLinks.map((q) => {
            const Icon = q.icon;
            return (
              <Link
                key={q.href}
                href={q.href}
                className="group flex items-start justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/70 p-4 transition duration-200 hover:-translate-y-0.5 hover:border-electric-300 hover:bg-white hover:shadow-sm"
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
