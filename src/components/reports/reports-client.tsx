"use client";

import { useState } from "react";
import { Download, Printer, BarChart3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const REPORT_TYPES = [
  { key: "customers", label: "Customer Report", desc: "Daftar pelanggan aktif, nonaktif, paket, dan status bayar." },
  { key: "revenue", label: "Monthly Revenue", desc: "Rekap invoice & nominal tagihan berdasarkan periode." },
  { key: "payments", label: "Payment Report", desc: "Riwayat pembayaran masuk & status verifikasi." },
  { key: "overdue", label: "Overdue Report", desc: "Daftar tagihan terlambat / tunggakan pelanggan." },
  { key: "warehouse", label: "Warehouse Report", desc: "Inventori stok perangkat, lokasi, dan harga beli." },
  { key: "stock_movement", label: "Stock Movement", desc: "Mutasi Stock In, Stock Out, Transfer, Adjustment, Opname." },
  { key: "technicians", label: "Technician Performance", desc: "Data teknisi dan status penugasan." },
  { key: "installations", label: "Installation Report", desc: "Daftar work order instalasi pelanggan baru." },
  { key: "tickets", label: "Ticket Report", desc: "Rekap tiket gangguan, kategori, dan penyelesaian." },
  { key: "whatsapp", label: "WhatsApp Delivery Report", desc: "Status pengiriman pesan Cloud API aktual." },
  { key: "sync", label: "Synchronization Report", desc: "Log sinkronisasi Google Sheets → Supabase." },
];

export function ReportsClient({
  summary,
}: {
  summary: {
    customers: number;
    invoices: number;
    payments: number;
    warehouseItems: number;
    tickets: number;
    syncLogs: number;
  };
}) {
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  function exportCsv(type: string) {
    const params = new URLSearchParams({ type });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    window.location.href = `/api/reports/export?${params.toString()}`;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center print:hidden">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Reports & Analytics
          </h2>
          <p className="text-sm text-slate-500">
            Pilih rentang tanggal lalu ekspor laporan ke CSV / Excel atau cetak
            sebagai PDF.
          </p>
        </div>
        <Button variant="outline" onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          Cetak / Export PDF
        </Button>
      </div>

      {/* Summary numbers */}
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Pelanggan</p><p className="text-xl font-bold text-navy-900">{summary.customers}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Invoice</p><p className="text-xl font-bold text-navy-900">{summary.invoices}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Pembayaran</p><p className="text-xl font-bold text-navy-900">{summary.payments}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Perangkat WH</p><p className="text-xl font-bold text-navy-900">{summary.warehouseItems}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Tiket</p><p className="text-xl font-bold text-navy-900">{summary.tickets}</p></CardContent></Card>
        <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Log Sync</p><p className="text-xl font-bold text-navy-900">{summary.syncLogs}</p></CardContent></Card>
      </div>

      {/* Date filter */}
      <Card className="print:hidden">
        <CardContent className="grid gap-4 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <Label>Dari Tanggal</Label>
            <Input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="space-y-1">
            <Label>Sampai Tanggal</Label>
            <Input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {/* Report catalog */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {REPORT_TYPES.map((rep) => (
          <Card key={rep.key} className="flex flex-col justify-between">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-sm">
                <BarChart3 className="h-4 w-4 text-electric-500" />
                {rep.label}
              </CardTitle>
              <CardDescription>{rep.desc}</CardDescription>
            </CardHeader>
            <CardContent className="print:hidden">
              <Button
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => exportCsv(rep.key)}
              >
                <Download className="h-3.5 w-3.5" />
                Export CSV / Excel
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
