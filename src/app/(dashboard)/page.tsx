import Link from "next/link";
import {
  Users,
  UserCheck,
  UserX,
  UserPlus,
  Receipt,
  CheckCircle2,
  AlertOctagon,
  Clock,
  CalendarClock,
  Package,
  Box,
  Cpu,
  Wrench,
  LifeBuoy,
  RefreshCw,
} from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { DashboardCharts } from "@/components/dashboard/dashboard-charts";
import { formatCurrencyIDR, formatDateTimeID } from "@/lib/utils";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const supabase = await createClient();

  const [{ data: summary }, { data: syncState }] = await Promise.all([
    supabase.from("v_dashboard_summary").select("*").maybeSingle(),
    supabase
      .from("synchronization_state")
      .select("connection_status, last_successful_sync_at, last_row_count, last_failed_count")
      .eq("source_name", "customers")
      .maybeSingle(),
  ]);

  const stats = {
    totalCustomers: Number(summary?.total_customers ?? 0),
    activeCustomers: Number(summary?.active_customers ?? 0),
    inactiveCustomers: Number(summary?.inactive_customers ?? 0),
    newCustomers: Number(summary?.new_customers_this_month ?? 0),
    totalBilled: Number(summary?.total_billed_this_month ?? 0),
    totalPaid: Number(summary?.total_paid_this_month ?? 0),
    totalArrears: Number(summary?.total_arrears ?? 0),
    overdueCustomers: Number(summary?.overdue_customers ?? 0),
    dueSoonCustomers: Number(summary?.due_soon_customers ?? 0),
    totalWarehouse: Number(summary?.total_warehouse_items ?? 0),
    availableItems: Number(summary?.available_items ?? 0),
    installedItems: Number(summary?.installed_items ?? 0),
    damagedItems: Number(summary?.damaged_items ?? 0),
    openTickets: Number(summary?.open_tickets ?? 0),
  };

  const kpiCards = [
    { label: "Total Pelanggan", value: stats.totalCustomers, icon: Users, tone: "text-navy-900 bg-navy-50" },
    { label: "Pelanggan Aktif", value: stats.activeCustomers, icon: UserCheck, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Pelanggan Tidak Aktif", value: stats.inactiveCustomers, icon: UserX, tone: "text-slate-600 bg-slate-100" },
    { label: "Pelanggan Baru", value: stats.newCustomers, icon: UserPlus, tone: "text-electric-700 bg-electric-50" },
    { label: "Tagihan Bulan Ini", value: formatCurrencyIDR(stats.totalBilled), icon: Receipt, tone: "text-navy-900 bg-navy-50" },
    { label: "Pembayaran Bulan Ini", value: formatCurrencyIDR(stats.totalPaid), icon: CheckCircle2, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Total Tunggakan", value: formatCurrencyIDR(stats.totalArrears), icon: AlertOctagon, tone: "text-red-700 bg-red-50" },
    { label: "Terlambat Membayar", value: stats.overdueCustomers, icon: Clock, tone: "text-red-700 bg-red-50" },
    { label: "Akan Jatuh Tempo (7 Hari)", value: stats.dueSoonCustomers, icon: CalendarClock, tone: "text-amber-700 bg-amber-50" },
    { label: "Total Perangkat Warehouse", value: stats.totalWarehouse, icon: Package, tone: "text-navy-900 bg-navy-50" },
    { label: "Perangkat Tersedia", value: stats.availableItems, icon: Box, tone: "text-emerald-700 bg-emerald-50" },
    { label: "Perangkat Terpasang", value: stats.installedItems, icon: Cpu, tone: "text-electric-700 bg-electric-50" },
    { label: "Perangkat Rusak", value: stats.damagedItems, icon: Wrench, tone: "text-amber-700 bg-amber-50" },
    { label: "Tiket Gangguan Aktif", value: stats.openTickets, icon: LifeBuoy, tone: "text-red-700 bg-red-50" },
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

  return (
    <div className="space-y-6">
      {/* Banner status sinkronisasi */}
      <Card className="border-electric-100 bg-gradient-to-r from-navy-900 to-navy-800 text-white">
        <CardContent className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">Ringkasan Operasional VDM-Tokyo</h2>
              <Badge variant={syncBadgeVariant}>
                Google Sheets: {syncStatus.replace(/_/g, " ")}
              </Badge>
            </div>
            <p className="text-xs text-slate-300">
              Sinkronisasi terakhir:{" "}
              {formatDateTimeID(syncState?.last_successful_sync_at)} · Data
              dibaca langsung dari Supabase PostgreSQL (tidak ada data dummy).
            </p>
          </div>
          <Link
            href="/sync"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg bg-electric-500 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-electric-600"
          >
            <RefreshCw className="h-4 w-4" />
            Data Synchronization Center
          </Link>
        </CardContent>
      </Card>

      {/* KPI Grid (14 metrik sesuai spesifikasi) */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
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
                <p className="text-xl font-bold tracking-tight text-navy-900">
                  {item.value}
                </p>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* Charts */}
      <DashboardCharts
        billingComparison={[
          { label: "Tagihan", amount: stats.totalBilled },
          { label: "Pembayaran", amount: stats.totalPaid },
          { label: "Tunggakan", amount: stats.totalArrears },
        ]}
        customerBreakdown={[
          { name: "Aktif", value: stats.activeCustomers, color: "#10B981" },
          { name: "Tidak Aktif", value: stats.inactiveCustomers, color: "#64748B" },
          { name: "Baru Bulan Ini", value: stats.newCustomers, color: "#2563EB" },
        ]}
        warehouseBreakdown={[
          { name: "Tersedia", value: stats.availableItems },
          { name: "Terpasang", value: stats.installedItems },
          { name: "Rusak", value: stats.damagedItems },
        ]}
      />

      {/* Info Phase 1 */}
      <Card>
        <CardHeader>
          <CardTitle>Status Implementasi Phase 1</CardTitle>
          <CardDescription>
            Fondasi backend, keamanan RLS, dan mesin sinkronisasi siap digunakan.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm text-slate-600 md:grid-cols-3">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-navy-900">1. Supabase & Auth</p>
            <p className="mt-1 text-xs">
              27 tabel PostgreSQL + RLS aktif di region ap-southeast-1 (Singapore)
              beserta 6 role RBAC.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-navy-900">2. Google Sheets Sync</p>
            <p className="mt-1 text-xs">
              Full Sync, Incremental Sync (checksum SHA-256), Retry Failed Records,
              dan proteksi tanpa hapus data saat error.
            </p>
          </div>
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
            <p className="font-semibold text-navy-900">3. Backup Historis</p>
            <p className="mt-1 text-xs">
              Snapshot JSON privat ke bucket Storage `backups` terpisah dari
              mekanisme replikasi harian.
            </p>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
