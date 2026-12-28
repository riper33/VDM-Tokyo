"use client";

import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

interface MonthlyOrderPoint {
  month_label: string;
  paid_orders: number;
  unpaid_orders: number;
  total_orders: number;
}

interface PackagePoint {
  package_name: string;
  total_customers: number;
}

interface DashboardChartsProps {
  monthlyOrders: MonthlyOrderPoint[];
  topPackages: PackagePoint[];
  paymentBreakdown: { name: string; value: number; color: string }[];
}

export function DashboardCharts({
  monthlyOrders,
  topPackages,
  paymentBreakdown,
}: DashboardChartsProps) {
  const hasMonthly = monthlyOrders.length > 0;
  const hasPackages = topPackages.length > 0;
  const hasPayments = paymentBreakdown.some((d) => d.value > 0);

  return (
    <div className="grid gap-4 lg:grid-cols-12">
      {/* Tren Order Bulanan */}
      <Card className="lg:col-span-7">
        <CardHeader>
          <CardTitle>Tren Order Bulanan (12 Bulan Terakhir)</CardTitle>
          <CardDescription>
            Perbandingan pelanggan PAID vs UNPAID per bulan dari data Google Sheets
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {hasMonthly ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyOrders}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month_label" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: number, name: string) => [
                    new Intl.NumberFormat("id-ID").format(value),
                    name,
                  ]}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar
                  dataKey="paid_orders"
                  name="PAID"
                  stackId="a"
                  fill="#10B981"
                  radius={[0, 0, 0, 0]}
                />
                <Bar
                  dataKey="unpaid_orders"
                  name="UNPAID"
                  stackId="a"
                  fill="#F59E0B"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState text="Belum ada data order bulanan." />
          )}
        </CardContent>
      </Card>

      {/* Status Pembayaran */}
      <Card className="lg:col-span-5">
        <CardHeader>
          <CardTitle>Proporsi Pembayaran</CardTitle>
          <CardDescription>
            Distribusi status pembayaran seluruh pelanggan aktif & historis
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {hasPayments ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={paymentBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={88}
                  paddingAngle={3}
                >
                  {paymentBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip
                  formatter={(value: number) =>
                    new Intl.NumberFormat("id-ID").format(value)
                  }
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState text="Belum ada data pembayaran." />
          )}
        </CardContent>
      </Card>

      {/* Top 8 Paket */}
      <Card className="lg:col-span-12">
        <CardHeader>
          <CardTitle>Top 8 Paket Internet / SIM</CardTitle>
          <CardDescription>
            Distribusi paket terbanyak berdasarkan jumlah pelanggan real di Supabase
          </CardDescription>
        </CardHeader>
        <CardContent className="h-72">
          {hasPackages ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={topPackages}
                layout="vertical"
                margin={{ left: 24, right: 24 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                <YAxis
                  dataKey="package_name"
                  type="category"
                  width={150}
                  tick={{ fontSize: 11 }}
                />
                <Tooltip
                  formatter={(value: number) => [
                    new Intl.NumberFormat("id-ID").format(value) + " pelanggan",
                    "Total",
                  ]}
                />
                <Bar
                  dataKey="total_customers"
                  name="Pelanggan"
                  fill="#2563EB"
                  radius={[0, 6, 6, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState text="Belum ada data distribusi paket." />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EmptyChartState({ text }: { text: string }) {
  return (
    <div className="flex h-full items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/70 p-4 text-center text-xs text-slate-500">
      {text}
    </div>
  );
}
