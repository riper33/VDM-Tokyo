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

interface DashboardChartsProps {
  customerBreakdown: { name: string; value: number; color: string }[];
  warehouseBreakdown: { name: string; value: number }[];
  billingComparison: { label: string; amount: number }[];
}

export function DashboardCharts({
  customerBreakdown,
  warehouseBreakdown,
  billingComparison,
}: DashboardChartsProps) {
  const hasCustomerData = customerBreakdown.some((d) => d.value > 0);
  const hasWarehouseData = warehouseBreakdown.some((d) => d.value > 0);
  const hasBillingData = billingComparison.some((d) => d.amount > 0);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card>
        <CardHeader>
          <CardTitle>Tagihan vs Pembayaran (Bulan Ini)</CardTitle>
          <CardDescription>
            Data real dari tabel invoices & payments di Supabase
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {hasBillingData ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={billingComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip
                  formatter={(value: number) =>
                    new Intl.NumberFormat("id-ID", {
                      style: "currency",
                      currency: "IDR",
                      maximumFractionDigits: 0,
                    }).format(value)
                  }
                />
                <Bar dataKey="amount" fill="#2563EB" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState text="Belum ada tagihan atau pembayaran bulan ini." />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status Pelanggan</CardTitle>
          <CardDescription>
            Pelanggan aktif, tidak aktif, dan baru bulan ini
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {hasCustomerData ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={customerBreakdown}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {customerBreakdown.map((entry) => (
                    <Cell key={entry.name} fill={entry.color} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState text="Belum ada data pelanggan tersinkronisasi dari Google Sheets." />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status Perangkat Warehouse</CardTitle>
          <CardDescription>
            Distribusi tersedia, terpasang, dan rusak
          </CardDescription>
        </CardHeader>
        <CardContent className="h-64">
          {hasWarehouseData ? (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={warehouseBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="value" fill="#0A192F" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChartState text="Belum ada perangkat terdaftar di modul Warehouse." />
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
