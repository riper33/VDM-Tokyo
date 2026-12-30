# Dokumen RCA & Panduan Penggunaan Sistem VDM-Tokyo (Per Role)

**Aplikasi:** VDM-Tokyo · Engineer Japan Internet  
**URL Produksi:** https://vdm-tokyo1.vercel.app  
**Terakhir Diperbarui:** 30 Desember 2026

---

## 1. Jawaban Singkat: Siapa yang Bisa Input Bayar & Kendala / Tukar Unit?

| Aktivitas pada Halaman Detail Pelanggan | Izin (Permission) | Role Bawaan yang Bisa |
| --- | --- | --- |
| **Input Pembayaran / Verifikasi Bayar** | `billing.write` | `SUPER_ADMIN`, `ADMIN`, `FINANCE` |
| **Lapor Kendala / Tiket / Tukar Unit** | `tickets.write` | `SUPER_ADMIN`, `ADMIN`, `CUSTOMER_SERVICE`, `TECHNICIAN` |
| **Edit Data Pelanggan (Alamat, Paket, SN, dsb.)** | `customers.write` | `SUPER_ADMIN`, `ADMIN`, `CUSTOMER_SERVICE` |
| **Hapus / Keluarkan Unit Pengganti (Warehouse)** | `warehouse.write` | `SUPER_ADMIN`, `ADMIN`, `WAREHOUSE` |

> **Catatan Fleksibel:** Super Admin dapat mengaktifkan atau mematikan izin (`ON/OFF`) per akun kapan saja melalui menu **User Management → Edit Permission** (atau **Admin Staf → Edit & Akses**), walaupun rolenya sama.
>
> Pada halaman detail pelanggan (`/customers/[id]`), tombol aksi cepat (**Input Pembayaran**, **Lapor Kendala / Tukar Unit**, **Edit Pelanggan**) otomatis muncul hanya untuk akun yang memiliki izin terkait.

---

## 2. Matriks Hak Akses (8 Role RBAC)

| Menu / Fitur | `SUPER_ADMIN` | `ADMIN` | `FINANCE` | `CUSTOMER_SERVICE` | `WAREHOUSE` | `TECHNICIAN` | `STAFF_VIEWER` | `AFFILIATE_VIEWER` |
| --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| Dashboard | Penuh | Penuh | Lihat | Lihat | Lihat | Lihat | Lihat | Lihat |
| Customers | Penuh | Penuh | Lihat | Baca + Edit | - | - | Lihat saja | - |
| Overdue Customers | Penuh | Penuh | Lihat | - | - | - | - | - |
| WhatsApp Center | Penuh | Penuh | - | Penuh | - | - | - | - |
| Tracking Paket | Penuh | Penuh | Lihat | Lihat | Lihat | Lihat | Lihat | Lihat (`Customer Tracking`) |
| **Team Chat (Semua Role)** | Penuh | Penuh | Baca/Kirim | Baca/Kirim | Baca/Kirim | Baca/Kirim | Baca/Kirim | Baca/Kirim |
| Billing & Payments | Penuh | Penuh | Penuh | - | - | - | Lihat saja | - |
| Support Tickets | Penuh | Penuh | - | Penuh | - | Update | Lihat saja | - |
| Warehouse & Stock | Penuh | Penuh | - | - | Penuh | - | - | - |
| Admin Staf & Work Orders | Penuh | Penuh | - | - | - | Update | - | - |
| Network Devices | Penuh | Penuh | - | - | Lihat | Lihat | - | - |
| Reports & Analytics | Penuh | Penuh | Keuangan | - | - | - | - | - |
| Data Synchronization | Penuh | Penuh | - | - | - | - | - | - |
| User Management | Penuh | - | - | - | - | - | - | - |
| System Settings & Audit Logs | Penuh | - | - | - | - | - | - | - |

---

## 3. Panduan Cara Pemakaian per Role

### 3.1 SUPER_ADMIN
- **Fokus:** Kendali penuh sistem, keamanan akun, sinkronisasi data, dan audit.
- **Alur Harian:**
  1. Login menggunakan email & password. Sistem otomatis logout jika idle **15 menit**.
  2. Kelola pengguna di **User Management** (`+ Tambah User`, atur **Switch ON/OFF Permission**, reset password, nonaktifkan/blokir/hapus akun).
  3. Kelola profil staf operasional di **Admin Staf** (`Ian VDM`, `Darius VDM`, `Rini VDM`, `Steven VDM`, `Iky VDM`).
  4. Pantau sinkronisasi Google Sheets ↔ Supabase di **Data Synchronization**.
  5. Tinjau seluruh aktivitas penting pengguna di **Audit Logs**.
  6. Dapat menghapus pesan apa pun dan room kustom di **Team Chat**.

### 3.2 ADMIN
- **Fokus:** Operasional menyeluruh (pelanggan, penagihan, WhatsApp, laporan, sinkronisasi, koordinasi tim).
- **Alur Harian:**
  1. Cek ringkasan KPI di **Dashboard** (klik kartu untuk langsung membuka daftar terfilter).
  2. Kelola data pelanggan di **Customers** dan tindak lanjuti keterlambatan di **Overdue Customers** (`1–7`, `8–14`, `15–30`, `31–60`, `>60 hari`).
  3. Kirim pengingat tagihan massal via **WhatsApp Center** sesuai template kategori.
  4. Input pembayaran (`Input Pembayaran`), buat tiket gangguan/tukar unit (`Lapor Kendala / Tukar Unit`), dan pantau pengiriman di **Tracking Paket**.
  5. Kelola room kustom di **Team Chat**.

### 3.3 FINANCE
- **Fokus:** Tagihan, verifikasi pembayaran, dan laporan keuangan.
- **Alur Harian:**
  1. Buka **Billing & Payments** atau klik tombol **Input Pembayaran** dari halaman detail pelanggan.
  2. Catat pembayaran lunas/sebagian, metode pembayaran, serta unggah bukti bayar bila perlu.
  3. Pantau **Overdue Customers** untuk daftar pelanggan belum bayar.
  4. Ekspor laporan bulanan (**PDF / Excel / CSV**) dari **Reports & Analytics**.
  5. Konfirmasi bukti transfer dengan tim operasional melalui **Team Chat** (lampiran otomatis terhapus dari DB setelah **60 hari / 2 bulan**).

### 3.4 CUSTOMER_SERVICE
- **Fokus:** Layanan pelanggan, keluhan, permintaan tukar unit, dan pengingat WhatsApp.
- **Alur Harian:**
  1. Cari pelanggan berdasarkan nama atau **Customer ID / SMARTPIT** di **Customers**.
  2. Jika ada keluhan atau unit rusak yang perlu ditukar:
     - Buka detail pelanggan → klik **Lapor Kendala / Tukar Unit** (atau buka menu **Support Tickets**).
     - Pilih kategori (mis. `Router Problem`, `LOS`, `Internet Down`, `Other`), isi kronologi & nomor seri unit bermasalah.
  3. Lacak pengiriman unit pengganti di **Tracking Paket** atau langsung tempel nomor resi di **Team Chat**.
  4. Kirim pengingat atau follow-up pelanggan melalui **WhatsApp Center**.

### 3.5 WAREHOUSE
- **Fokus:** Stok perangkat ISP, barang masuk/keluar, dan unit pengganti.
- **Alur Harian:**
  1. Catat stok masuk (**Stock In**) saat pembelian router/ONT/SIM/adapter baru.
  2. Saat ada permintaan **tukar unit** dari CS/Admin:
     - Lakukan **Stock Out** dengan keterangan nama pelanggan/teknisi penerima & nomor seri unit baru.
     - Ubah status unit lama yang kembali menjadi `DAMAGED` atau `MAINTENANCE`.
  3. Pantau peringatan stok menipis (**Low Stock Alert**) dan unduh laporan inventori.
  4. Kirim foto fisik unit/resi di **Team Chat** (tersimpan di DB selama 2 bulan).

### 3.6 TECHNICIAN
- **Fokus:** Penyelesaian tugas lapangan, pemasangan, perbaikan, dan tukar unit.
- **Alur Harian:**
  1. Buka **Work Orders** dan **Support Tickets** yang ditugaskan.
  2. Perbarui status pekerjaan (`IN PROGRESS` → `RESOLVED`) dan isi catatan teknisi.
  3. Koordinasi kendala lapangan beserta foto melalui **Team Chat**.

### 3.7 STAFF_VIEWER (Read Only)
- **Fokus:** Memantau data operasional tanpa risiko mengubah data.
- **Akses:** **Dashboard**, **Customers (Lihat)**, **Billing & Payments (Lihat)**, **Tracking**, **Support Tickets (Lihat)**, dan **Team Chat**.
- **Batasan:** Tidak dapat mengubah/menghapus data pelanggan, tagihan, password, atau role sendiri.

### 3.8 AFFILIATE_VIEWER (Viewer Only)
- **Fokus:** Memantau status tracking pengiriman pelanggan afiliasi & berkomunikasi dengan tim.
- **Akses:** **Dashboard**, **Customer Tracking**, dan **Team Chat**.
- **Batasan:** Tidak dapat mengakses data finansial/billing sensitif, warehouse, pengaturan sistem, maupun mengekspor data.

---

## 4. Fitur Umum yang Berlaku untuk Semua Role

- **Mode Terang / Gelap:** Klik ikon **Bulan / Matahari** di header kanan atas (tersimpan otomatis di browser).
- **Kurs Live JPY → IDR:** Klik badge **`¥1 ≈ Rp ...`** di header kanan atas untuk membuka kalkulator konversi Yen ke Rupiah.
- **Auto-Logout (Idle 15 Menit):** Jika tidak ada aktivitas selama **15 menit**, sistem memberi peringatan pada menit ke-14 lalu otomatis keluar dan meminta login ulang dengan email & password.
- **Team Chat:**
  - Semua role dapat mengirim pesan, membalas (*reply/stitch*), melihat tanda baca (`✓` / `✓✓` → klik untuk modal **Info Pesan**), serta melampirkan **foto/dokumen (maks 5 MB/file)**.
  - **Retensi Lampiran Otomatis:** Seluruh foto & dokumen chat disimpan **hanya di database PostgreSQL** dan **dihapus otomatis setelah 2 bulan (60 hari)** oleh cron job harian (`/api/cron/chat-files-cleanup`, pukul 03:00 UTC).
  - Menempel **nomor SMARTPIT / resi Kuroneko** otomatis memunculkan kartu pelanggan & tombol **Lacak Resi**.
  - Posisi room terakhir tersimpan di URL (`?room=<slug>`) sehingga aman saat halaman di-refresh.

---

## 5. Dokumen RCA (Root Cause Analysis) — Kendala Operasional & Solusi

| Kode | Gejala / Masalah | Penyebab Utama (Root Cause) | Tindakan Perbaikan & Pencegahan | Role Penanggung Jawab |
| --- | --- | --- | --- | --- |
| **RCA-01** | Pelanggan sudah bayar tetapi status masih `UNPAID` di halaman detail | Pembayaran belum diverifikasi di modul Billing atau belum disinkronkan dari Google Sheets | 1) Cek tab bulan terkait di Google Sheets lalu jalankan **Incremental Sync** di `/sync`, **atau** 2) Input pembayaran manual melalui **Input Pembayaran** (`/billing`). | `FINANCE`, `ADMIN`, `SUPER_ADMIN` |
| **RCA-02** | Unit pelanggan rusak / perlu tukar (mis. `REISSUE`) dan riwayat belum tercatat | Tiket gangguan belum dibuat atau transaksi keluar/masuk unit belum dicatat di Warehouse | 1) Buat tiket di **Support Tickets** (`/tickets`) dari tombol **Lapor Kendala / Tukar Unit** pada detail pelanggan. 2) Catat **Stock Out** unit baru & tandai unit lama `DAMAGED` di `/warehouse`. 3) Lampirkan resi pengiriman pengganti di **Team Chat**. | `CUSTOMER_SERVICE`, `WAREHOUSE`, `TECHNICIAN`, `ADMIN` |
| **RCA-03** | User tiba-tiba keluar dan kembali ke halaman `/login` | Tidak ada aktivitas selama **15 menit** sehingga fitur **Idle Session Timeout** memutus sesi demi keamanan | Login kembali menggunakan email & password. Simpan draft pesan/form penting sebelum meninggalkan layar lebih dari 14 menit. | Semua Role |
| **RCA-04** | Foto/dokumen lama di Team Chat tidak bisa dibuka (`410 Gone`) | Lampiran melewati masa retensi **2 bulan (60 hari)** dan telah dihapus otomatis dari database untuk menjaga kapasitas DB | Pastikan dokumen penting/arsip permanen (kontrak, bukti transfer tahunan) diunduh sebelum 60 hari dan disimpan di arsip keuangan/operasional. | Semua Role |
| **RCA-05** | Menu `Input Pembayaran` atau `Edit Pelanggan` tidak muncul pada akun tertentu | Role akun tersebut tidak memiliki izin (`billing.write` / `customers.write` / `tickets.write`) atau switch izin dimatikan | Minta `SUPER_ADMIN` memeriksa dan mengaktifkan switch izin terkait di **User Management → Edit Permission**. | `SUPER_ADMIN` |
| **RCA-06** | Nomor resi Kuroneko tidak muncul di halaman Tracking | Format nomor resi salah (bukan 12 digit) atau paket belum dipickup/terdaftar di sistem Yamato | Verifikasi 12 digit nomor resi di sheet/chat. Jika baru dibuat, tunggu beberapa jam lalu klik **Lacak Paket** kembali. | `CUSTOMER_SERVICE`, `ADMIN`, `AFFILIATE_VIEWER` |
| **RCA-07** | Data pelanggan terbaru di Google Sheets belum muncul di web | Jadwal cron sinkronisasi harian belum berjalan atau nama tab bukan format `Bulan Tahun` | Pastikan nama tab sesuai format (mis. `Desember 2026`), lalu jalankan **Incremental Sync** secara manual di **Data Synchronization**. | `ADMIN`, `SUPER_ADMIN` |
| **RCA-08** | Staf/Affiliate tidak bisa login (pesan akun diblokir/nonaktif) | Status akun diubah menjadi `SUSPENDED` atau `BLOCKED` oleh Super Admin | Konfirmasi status kerja staf/affiliate; hanya `SUPER_ADMIN` yang dapat mengaktifkan kembali akun di **User Management**. | `SUPER_ADMIN` |
