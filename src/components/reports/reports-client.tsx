"use client";

import { useState } from "react";
import { Download, FileText, BarChart3, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

const REPORT_TYPES = [
  { key: "customers", label: "Customer Report", desc: "Daftar pelanggan aktif, nonaktif, paket SIM/WiFi, dan status bayar.", active: true },
  { key: "overdue", label: "Overdue Report", desc: "Daftar tagihan terlambat / tunggakan pelanggan.", active: true },
  { key: "sync", label: "Synchronization Report", desc: "Log sinkronisasi Google Sheets → Supabase.", active: true },
  { key: "revenue", label: "Monthly Revenue", desc: "Rekap invoice & nominal tagihan berdasarkan periode.", active: false },
  { key: "payments", label: "Payment Report", desc: "Riwayat pembayaran masuk & status verifikasi.", active: false },
  { key: "warehouse", label: "Warehouse Report", desc: "Inventori stok perangkat, lokasi, dan harga beli.", active: false },
  { key: "stock_movement", label: "Stock Movement", desc: "Mutasi Stock In, Stock Out, Transfer, Adjustment, Opname.", active: false },
  { key: "technicians", label: "Technician Performance", desc: "Data teknisi dan status penugasan.", active: false },
  { key: "installations", label: "Installation Report", desc: "Daftar work order instalasi pelanggan baru.", active: false },
  { key: "tickets", label: "Ticket Report", desc: "Rekap tiket gangguan, kategori, dan penyelesaian.", active: false },
  { key: "whatsapp", label: "WhatsApp Delivery Report", desc: "Status pengiriman pesan Cloud API aktual.", active: false },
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
  const [pdfLoadingKey, setPdfLoadingKey] = useState<string | null>(null);

  function exportCsv(type: string) {
    const params = new URLSearchParams({ type });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    window.location.href = `/api/reports/export?${params.toString()}`;
  }

  function addPdfHeader(doc: jsPDF, title: string, subtitle: string) {
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.setFillColor(10, 25, 47); // Navy Blue
    doc.rect(0, 0, pageWidth, 24, "F");

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(14);
    doc.setFont("helvetica", "bold");
    doc.text("VDM-Tokyo · Engineer Japan Internet", 14, 10);

    doc.setFontSize(9.5);
    doc.setFont("helvetica", "normal");
    doc.text(`${title} — SIMCARD · Pocket WiFi · Home WiFi`, 14, 17);

    doc.setFontSize(8.5);
    doc.text(subtitle, pageWidth - 14, 10, { align: "right" });
    doc.text(
      `Dicetak: ${new Date().toLocaleString("id-ID")}`,
      pageWidth - 14,
      17,
      { align: "right" }
    );
    doc.setTextColor(15, 23, 42);
  }

  function addPdfFooters(doc: jsPDF) {
    const totalPages = doc.getNumberOfPages();
    const pageWidth = doc.internal.pageSize.getWidth();
    const pageHeight = doc.internal.pageSize.getHeight();
    for (let i = 1; i <= totalPages; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `VDM-Tokyo — Laporan Operasional Resmi`,
        14,
        pageHeight - 8
      );
      doc.text(
        `Halaman ${i} / ${totalPages}`,
        pageWidth - 14,
        pageHeight - 8,
        { align: "right" }
      );
    }
  }

  function exportSummaryPdf() {
    const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    const period =
      fromDate || toDate
        ? `Periode: ${fromDate || "Awal"} s/d ${toDate || "Sekarang"}`
        : "Periode: Semua Data";

    addPdfHeader(doc, "Ringkasan Reports & Analytics", period);

    autoTable(doc, {
      startY: 32,
      head: [["Modul Data", "Total Record"]],
      body: [
        ["Pelanggan", new Intl.NumberFormat("id-ID").format(summary.customers)],
        ["Invoice", new Intl.NumberFormat("id-ID").format(summary.invoices)],
        ["Pembayaran", new Intl.NumberFormat("id-ID").format(summary.payments)],
        [
          "Perangkat Warehouse",
          new Intl.NumberFormat("id-ID").format(summary.warehouseItems),
        ],
        [
          "Tiket Gangguan",
          new Intl.NumberFormat("id-ID").format(summary.tickets),
        ],
        [
          "Log Sinkronisasi",
          new Intl.NumberFormat("id-ID").format(summary.syncLogs),
        ],
      ],
      headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 10 },
      bodyStyles: { fontSize: 10, cellPadding: 4 },
      alternateRowStyles: { fillColor: [248, 250, 252] },
    });

    addPdfFooters(doc);
    doc.save(`vdm-tokyo-ringkasan-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast.success("Ringkasan PDF berhasil diunduh.");
  }

  async function exportReportPdf(type: string, label: string) {
    setPdfLoadingKey(type);
    try {
      const params = new URLSearchParams({ type, format: "json" });
      if (fromDate) params.set("from", fromDate);
      if (toDate) params.set("to", toDate);

      const res = await fetch(`/api/reports/export?${params.toString()}`);
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Gagal mengambil data laporan.");
        return;
      }

      const headers: string[] = json.headers ?? [];
      const rawRows: unknown[][] = json.rows ?? [];
      const bodyRows = rawRows.map((row) =>
        row.map((cell) => (cell === null || cell === undefined ? "—" : String(cell)))
      );

      const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
      const period =
        fromDate || toDate
          ? `Periode: ${fromDate || "Awal"} s/d ${toDate || "Sekarang"}`
          : `Total: ${new Intl.NumberFormat("id-ID").format(bodyRows.length)} baris`;

      addPdfHeader(doc, label, period);

      if (bodyRows.length === 0) {
        doc.setFontSize(10);
        doc.text("Tidak ada data untuk filter / periode yang dipilih.", 14, 38);
      } else {
        autoTable(doc, {
          startY: 30,
          head: [headers],
          body: bodyRows,
          headStyles: { fillColor: [37, 99, 235], textColor: 255, fontSize: 7.5 },
          bodyStyles: { fontSize: 7, cellPadding: 2 },
          alternateRowStyles: { fillColor: [248, 250, 252] },
          margin: { top: 28, left: 10, right: 10, bottom: 14 },
        });
      }

      addPdfFooters(doc);
      doc.save(
        `vdm-tokyo-report-${type}-${new Date().toISOString().slice(0, 10)}.pdf`
      );
      toast.success(`Laporan PDF "${label}" berhasil diunduh.`);
    } catch {
      toast.error("Gagal membuat file PDF.");
    } finally {
      setPdfLoadingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-navy-900">
            Reports &amp; Analytics
          </h2>
          <p className="text-sm text-slate-500">
            Pilih rentang tanggal lalu ekspor laporan langsung ke{" "}
            <strong>PDF</strong> atau <strong>CSV / Excel</strong>.
          </p>
        </div>
        <Button variant="electric" onClick={exportSummaryPdf}>
          <FileText className="h-4 w-4" />
          Download Ringkasan PDF
        </Button>
      </div>

      {/* Summary numbers */}
      <div className="grid gap-4 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Pelanggan</p>
            <p className="text-xl font-bold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(summary.customers)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Invoice</p>
            <p className="text-xl font-bold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(summary.invoices)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Pembayaran</p>
            <p className="text-xl font-bold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(summary.payments)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Perangkat WH</p>
            <p className="text-xl font-bold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(summary.warehouseItems)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Tiket</p>
            <p className="text-xl font-bold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(summary.tickets)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Log Sync</p>
            <p className="text-xl font-bold text-navy-900">
              {new Intl.NumberFormat("id-ID").format(summary.syncLogs)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Date filter */}
      <Card>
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
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-sm">
                  <BarChart3 className="h-4 w-4 text-electric-500" />
                  {rep.label}
                </CardTitle>
                {rep.active && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                    Data Aktif
                  </span>
                )}
              </div>
              <CardDescription>{rep.desc}</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => exportCsv(rep.key)}
              >
                <Download className="h-3.5 w-3.5" />
                CSV / Excel
              </Button>
              <Button
                variant="electric"
                size="sm"
                disabled={pdfLoadingKey === rep.key}
                onClick={() => exportReportPdf(rep.key, rep.label)}
              >
                {pdfLoadingKey === rep.key ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileText className="h-3.5 w-3.5" />
                )}
                Export PDF
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
