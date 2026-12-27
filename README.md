# VDM-Tokyo — ISP Warehouse & Customer Management System

Sistem manajemen operasional **Warehouse & Internet Service Provider (ISP)** berbasis **Next.js (App Router, TypeScript)**, **Tailwind CSS**, **Supabase (PostgreSQL, Auth, Storage)**, dan **Google Sheets API** sebagai *Primary Data Source*.

## Status Implementasi: Phase 1 ✅

Yang sudah selesai di Phase 1:
- **Supabase Project (`VDM-Tokyo`)** aktif di region `ap-southeast-1` (Singapore), ref `mxynbtwbihvwqlbughfm`.
- **27 Tabel PostgreSQL + RLS aktif** (`roles`, `permissions`, `role_permissions`, `profiles`, `audit_logs`, `system_settings`, `internet_packages`, `technicians`, `customers`, `customer_services`, `payment_methods`, `invoices`, `payments`, `synchronization_state`, `synchronization_logs`, `synchronization_failed_records`, `backup_snapshots`, `warehouse_categories`, `suppliers`, `warehouse_items`, `warehouse_transactions`, `network_devices`, `work_orders`, `support_tickets`, `whatsapp_templates`, `whatsapp_automation_rules`, `whatsapp_messages`).
- **View `v_dashboard_summary`** dengan `WITH (security_invoker = true)` agar selalu menghormati RLS.
- **Private Storage Buckets**: `backups`, `payment-proofs`, `work-order-photos`.
- **Seed Referensi (tanpa data dummy produksi)**: 6 role RBAC, 21 permission, 14 kategori warehouse, 4 metode pembayaran, 7 aturan otomasi WhatsApp (nonaktif default), dan `synchronization_state`.
- **Authentication & RBAC**: Login/logout Supabase Auth (`@supabase/ssr`), middleware proteksi route, dan role/permission guard.
- **Google Sheets Sync Engine**: `Full Sync`, `Incremental Sync` (SHA-256 checksum + `updated_at`), `Retry Failed Records`, proteksi tanpa hapus data Supabase saat Google Sheets gagal dibaca, serta endpoint Cron (`/api/cron/sync`).
- **Historical Backup Snapshot**: Endpoint `POST /api/backups` yang mengekspor JSON terkompresi ke bucket privat `backups` (terpisah dari replikasi).
- **Dashboard & Data Synchronization Center**: 14 KPI cards, grafik Recharts, sidebar 15 menu (Phase 1 aktif + placeholder rapi untuk Phase 2–5).

## Menjalankan Aplikasi Secara Lokal

1. Pastikan **Node.js LTS (v20 atau v22)** dan `npm` sudah terinstal di mesin Anda.
2. Instal dependensi:
   ```bash
   npm install
   ```
3. Lengkapi variabel server-only di `.env.local` (gunakan `.env.example` sebagai acuan):
   - `SUPABASE_SECRET_KEY`: Secret key dari Supabase Dashboard → Settings → API.
   - `GOOGLE_SHEETS_SPREADSHEET_ID`, `GOOGLE_SHEETS_TAB_NAME`, `GOOGLE_SERVICE_ACCOUNT_EMAIL`, `GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY`: dari Google Cloud Service Account yang sudah diberi akses **Viewer** ke Google Spreadsheet Anda.
   - `CRON_SECRET`: string acak panjang untuk mengamankan `/api/cron/sync`.
4. Jalankan typecheck & dev server:
   ```bash
   npm run typecheck
   npm run dev
   ```
5. Buka `http://localhost:3000`.

## Membuat Akun `SUPER_ADMIN` Pertama

1. Buat user di Supabase Dashboard → **Authentication → Users → Add user**.
2. Jalankan SQL berikut di Supabase SQL Editor untuk menetapkan role `SUPER_ADMIN`:
   ```sql
   update public.profiles
   set role_id = (select id from public.roles where code = 'SUPER_ADMIN')
   where email = 'email-admin-anda@domain.com';
   ```

## Format Header Google Spreadsheet (`Customers`)

Baris header default (baris 1) menerima nama kolom bahasa Indonesia maupun Inggris:
- `customer_id` / `customer_code` / `id_pelanggan` (Wajib, unik)
- `full_name` / `nama_pelanggan` (Wajib)
- `whatsapp_number` / `nomor_whatsapp` (Wajib)
- `installation_address` / `alamat_pemasangan` (Wajib)
- `area_zone` / `wilayah`
- `package_name` / `paket_internet`
- `bandwidth_label` / `bandwidth`
- `monthly_price` / `harga_bulanan`
- `installation_date` / `tanggal_pemasangan`
- `billing_due_day` / `tanggal_jatuh_tempo` (1–31)
- `next_due_date` / `jatuh_tempo_berikutnya`
- `customer_status` / `status_pelanggan` (`ACTIVE` / `AKTIF`, `INACTIVE`, `SUSPENDED`, `PENDING_INSTALL`, `ARCHIVED`)
- `payment_status` / `status_pembayaran` (`PAID` / `LUNAS`, `UNPAID`, `OVERDUE`, `PARTIALLY_PAID`, `PENDING`)
- `device_serial_number` / `serial_number`
- `device_mac_address` / `mac_address`
- `ip_address`
- `odp_odc_code` / `odp_odc`
- `notes` / `catatan_tambahan`
- `updated_at` (format ISO 8601 disarankan untuk deteksi Incremental Sync)
