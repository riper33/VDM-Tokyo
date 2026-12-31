# Panduan Lengkap Penggunaan & Fungsi Sistem VDM-Tokyo

**Nama Sistem:** VDM-Tokyo · Engineer Japan Internet  
**URL Aplikasi:** https://vdm-tokyo1.vercel.app  
**Versi Dokumen:** 31 Desember 2026

---

## 1. Gambaran Umum

**VDM-Tokyo** adalah sistem manajemen operasional **ISP & Warehouse** terintegrasi untuk mengelola pelanggan internet Jepang (SIMCARD, Pocket WiFi, Home WiFi), sinkronisasi otomatis Google Sheets ↔ Supabase, tagihan & pembayaran dalam Yen (`¥`), pelacakan paket Kuroneko Yamato, komunikasi internal tim, penanganan kendala/tukar unit, serta kontrol akses berbasis peran (**RBAC + Approval**).

---

## 2. Login, Keamanan Akun & Tampilan Umum

### 2.1 Cara Login
1. Buka **https://vdm-tokyo1.vercel.app**.
2. Masukkan **Email** dan **Password** yang dibuatkan oleh **Super Admin**.
3. Gunakan **ikon mata** di kolom password untuk melihat atau menyembunyikan teks password.
4. Klik **Masuk**.

### 2.2 Aturan Password & Sesi
- **Ubah / Reset Password Hanya oleh Super Admin:** Seluruh role tidak dapat mengganti atau mereset password secara mandiri (`/forgot-password` dan `/set-password` dinonaktifkan). Jika lupa password, hubungi **Super Admin**.
- **Auto-Logout Idle 15 Menit:** Jika tidak ada aktivitas selama **15 menit** (termasuk saat tab ditinggalkan/ditutup), sistem memberi peringatan 1 menit sebelumnya lalu otomatis keluar dan meminta login ulang.
- **Mode Terang / Gelap:** Klik ikon **Bulan / Matahari** di header kanan atas. Pilihan tersimpan otomatis di browser.
- **Kurs Live JPY → IDR:** Klik badge **`¥1 ≈ Rp ...`** di header kanan atas untuk membuka kalkulator konversi Yen ke Rupiah secara real-time.

---

## 3. Pembagian Role & Alur Persetujuan (Approval)

| Role | Nama di Sistem | Hak Akses & Aturan |
| --- | --- | --- |
| `SUPER_ADMIN` | **Super Admin** | Akses penuh ke seluruh sistem. Semua perubahan langsung berlaku tanpa approval. Satu-satunya yang bisa mengelola akun, password, riwayat password, dan blokir user. |
| `STAFF_VIEWER` | **Staff / Admin VDM (Approval)** | Memantau data operasional dan menjadi **approver** utama untuk menyetujui/menolak perubahan data, pembayaran, dan tukar unit dari Admin Engineer & Affiliate. |
| `ADMIN` | **Admin Engineer** | Mengelola pelanggan, tagihan, tiket, WhatsApp, laporan, dan sync. Perubahan data pelanggan, input pembayaran, serta request tukar unit **wajib approval** Staff/Admin VDM atau Super Admin. |
| `AFFILIATE_VIEWER` | **Affiliate** | Melihat data tracking & chat, serta edit terbatas jika diaktifkan via switch ON/OFF. Setiap perubahan **wajib approval** Staff/Admin VDM atau Super Admin. |
| `FINANCE` | **Finance** | Mengelola invoice, verifikasi pembayaran, dan laporan keuangan. |
| `CUSTOMER_SERVICE` | **Customer Service** | Mengelola pelanggan, tiket gangguan/tukar unit, dan komunikasi WhatsApp. |
| `WAREHOUSE` | **Warehouse** | Mengelola stok perangkat ISP, Stock In/Out, dan unit pengganti. |
| `TECHNICIAN` | **Technician** | Melihat & memperbarui tugas Work Order dan Support Tickets. |

> **Fleksibilitas Izin:** Super Admin dapat menyalakan/mematikan izin tertentu (**switch ON/OFF** termasuk `approvals.manage`) per akun di **User Management → Edit Permission** atau **Admin Staf → Edit & Akses**, meskipun rolenya sama.

---

## 4. Fungsi & Cara Penggunaan Setiap Menu

### 4.1 Dashboard (`/`)
- **Fungsi:** Ringkasan kondisi operasional real-time (Total Pelanggan, Aktif, Nonaktif/Cancel/Retur, `PAID`, `UNPAID`, Order Bulan Ini, Paket Terpopuler, Status Sinkronisasi).
- **Cara Pakai:**
  - Klik **kartu KPI** mana pun untuk langsung membuka daftar pelanggan terfilter sesuai angka tersebut.
  - Lihat grafik tren order bulanan, distribusi paket, dan proporsi pembayaran.
  - Gunakan panel **Akses Cepat** untuk berpindah cepat ke modul utama.

### 4.2 Customers (`/customers` & `/customers/[id]`)
- **Fungsi:** Database pelanggan lengkap (terintegrasi live dengan Google Sheets). ID pelanggan dipisah rapi antara **kode SMARTPIT** dan **tag status** (mis. `REISSUE`, `CANCEL`).
- **Cara Pakai:**
  - Cari pelanggan berdasarkan nama, nomor SMARTPIT, WhatsApp, atau nomor resi.
  - Filter berdasarkan status aktif, status bayar, paket, atau wilayah/bulan.
  - Klik nomor WhatsApp untuk langsung membuka chat WA (`wa.me` dengan normalisasi kode negara `+62`/`+81`).
  - Klik baris/ikon lihat untuk membuka **Detail Pelanggan** (`/customers/[id]`).
  - Di dalam halaman Detail Pelanggan, tersedia 3 tombol modal langsung (tanpa pindah halaman):
    1. **Edit Pelanggan** — ubah nama, WA, alamat, wilayah, paket, harga (`¥`), status, SN, resi/ODP/ODC, MAC, IP, catatan.
    2. **Input Pembayaran** — catat tagihan & pembayaran langsung (`¥`) beserta **foto bukti opsional**.
    3. **Lapor Kendala / Tukar Unit** — buat tiket gangguan/tukar unit beserta **foto bukti opsional**.

### 4.3 Overdue Customers (`/overdue`)
- **Fungsi:** Memantau pelanggan yang melewati jatuh tempo.
- **Cara Pakai:** Gunakan filter keterlambatan (**1–7 hari**, **8–14 hari**, **15–30 hari**, **31–60 hari**, **> 60 hari**) dan kolom pencarian untuk menindaklanjuti pelanggan menunggak.

### 4.4 WhatsApp Center (`/whatsapp`)
- **Fungsi:** Pengiriman pengingat tagihan massal menggunakan template pesan per kategori tanpa perlu setup API berbayar (`wa.me`).
- **Cara Pakai:** Pilih kategori tunggakan, tinjau/sesuaikan template pesan, lalu kirim pengingat ke pelanggan terpilih.

### 4.5 Tracking Paket (`/tracking`)
- **Fungsi:** Melacak status pengiriman paket **Kuroneko Yamato** langsung di dalam web tanpa harus keluar ke situs eksternal.
- **Cara Pakai:** Masukkan 12 digit nomor resi lalu klik **Lacak Paket** untuk melihat status terbaru (terjemahan JP→EN) dan nama cabang pengirim/penerima.

### 4.6 Team Chat (`/chat`) — *Terbuka untuk Semua Role*
- **Fungsi:** Komunikasi internal antar seluruh role (Admin, Staff, Technician, Affiliate, dll.) dengan tampilan **split ala WhatsApp Web** di desktop dan **single-pane penuh** di HP.
- **Fitur Utama & Cara Pakai:**
  - **Daftar Room & Filter:** Cari room, filter `Semua` / `Belum dibaca`, dan buat room baru lengkap dengan **Topik/Keterangan** lewat tombol **`+`**.
  - **Tombol Kembali (`←`):** Di desktop menutup chat ke layar selamat datang; di HP kembali ke daftar room. Status room terakhir tersimpan di URL (`?room=<slug>`) sehingga aman saat di-refresh.
  - **Notifikasi Belum Dibaca:** Badge angka merah tampil di sidebar menu **Team Chat**, dan badge hijau tampil di masing-masing room.
  - **Balas / Stitch Pesan:** Arahkan kursor ke pesan lalu klik **Balas**. Klik kutipan balasan untuk melompat ke pesan asli.
  - **Tanda Baca (`✓` / `✓✓`) & Info Pesan:** Klik ikon centang pada pesan Anda untuk melihat **daftar siapa saja yang sudah membaca** beserta waktunya.
  - **Lampiran Foto & Dokumen (DB-Only, Retensi 2 Bulan):** Klik ikon **klip kertas** atau tempel (paste) gambar langsung ke kolom ketik (maks **5 MB/file**, **5 file/pesan**). Seluruh file disimpan **hanya di database PostgreSQL** dan **dihapus otomatis setelah 2 bulan (60 hari)**.
  - **Kartu SMARTPIT & Resi Otomatis:** Menempel nomor SMARTPIT atau resi Kuroneko langsung memunculkan kartu pelanggan & tombol **Lacak Resi** di dalam chat.

### 4.7 Billing & Payments (`/billing`)
- **Fungsi:** Pembuatan invoice manual maupun massal, pencatatan pembayaran (`¥`), dan verifikasi bukti transfer.
- **Pilihan Metode Pembayaran:**
  - `Transfer bank (YUCHO)`
  - `GMO`
  - `RUPIAH`
  - `QRIS`
- **Cara Pakai:**
  - Klik **`+ Buat Invoice / Input Bayar`**, cari pelanggan dengan **CustomerPicker** (ketik nama/SMARTPIT/WA tanpa scroll), isi nominal (`¥`) & jatuh tempo.
  - Centang **Langsung tandai sudah dibayar (PAID)** jika dana sudah masuk, pilih metode bayar, dan unggah **foto bukti opsional** (maks 5 MB).
  - Gunakan **Generate Massal** untuk membuat tagihan bulanan seluruh pelanggan aktif sekaligus.
  - Untuk role `ADMIN` (Admin Engineer) dan `AFFILIATE_VIEWER`, input pembayaran masuk ke antrean **Menunggu Persetujuan** sebelum aktif.

### 4.8 Support Tickets & Kendala Unit (`/tickets`)
- **Fungsi:** Mencatat keluhan layanan dan permintaan penukaran unit pelanggan.
- **Kategori Kendala / Tukar Unit:**
  - `UNIT POCKET /HOME BERMASALAH`
  - `SIM POCKET WAJIB TUKAR`
  - `SIM HOME WIFI WAJIB TUKAR`
  - `PENUKARAN SIMCARD EROR`
- **Cara Pakai:**
  - Klik **`+ Buat Tiket`**, cari pelanggan menggunakan **CustomerPicker** (tanpa scroll dropdown panjang), pilih kategori, prioritas, assign staf/teknisi, tulis deskripsi, dan unggah **foto bukti opsional**.
  - Perbarui status tiket (`OPEN` → `IN_PROGRESS` → `WAITING` → `RESOLVED` → `CLOSED`).

### 4.9 Warehouse, Network Devices, Admin Staf & Work Orders
- **Warehouse (`/warehouse`):** Kelola stok perangkat ISP (`Stock In`, `Stock Out`, `Transfer`, `Adjustment`, `Opname`), alert stok menipis, dan unit pengganti saat tukar unit.
- **Network Devices (`/network-devices`):** Inventaris dan status perangkat jaringan (OLT, ODC, ODP, Router, Switch, AP).
- **Admin Staf (`/technicians`):** Kelola profil & akses login staf (`Ian VDM`, `Darius VDM`, `Rini VDM`, `Steven VDM`, `Iky VDM`) melalui tombol **Edit & Akses** (termasuk switch izin ON/OFF).
- **Work Orders (`/work-orders`):** Penugasan pekerjaan pemasangan, perbaikan, dan maintenance.

### 4.10 Reports & Analytics (`/reports`)
- **Fungsi:** Laporan operasional & keuangan dengan filter tanggal.
- **Cara Pakai:** Pilih jenis laporan dan periode, lalu ekspor ke **PDF**, **Excel**, atau **CSV**.

### 4.11 Data Synchronization (`/sync`)
- **Fungsi:** Menjaga keselarasan data antara **Google Sheets (Primary)** dan **Supabase PostgreSQL (Replica)** serta mengelola backup historis.
- **Cara Kerja Otomatis:**
  - **Auto-Sync 60 Detik:** Selama tab web dibuka oleh Super Admin, Admin Engineer, atau Staff/Admin VDM, sistem otomatis memeriksa perubahan di Google Sheets setiap 60 detik (maks 1x/menit di server) dan memperbarui data secara *incremental*.
  - **Deduplikasi Cerdas:** Mencocokkan berdasarkan kode SMARTPIT, *case-insensitive*, serial number, serta **nama + nomor WA** (lintas wilayah/tab) sambil memprioritaskan kode **SMARTPIT resmi (12–13 digit)**.
  - **Auto-Cleanup Lampiran Chat:** Cron harian (`/api/cron/sync`) juga menjalankan pembersihan otomatis lampiran Team Chat yang berusia **> 60 hari**.
- **Tombol Manual:** `Incremental Sync`, `Full Sync`, `Retry Failed`, **`Bersihkan Duplikat`**, dan `Buat Backup`.

### 4.12 User Management (`/users`) — *Khusus Super Admin*
- **Fungsi:** Kendali penuh atas semua akun login VDM-Tokyo.
- **Fitur Utama:**
  - **`+ Tambah User`:** Buat akun langsung dengan nama, username, email login, tipe akun, role RBAC, dan password awal (**ada ikon mata**).
  - **Edit Permission (`ShieldCheck`):** Atur **switch ON/OFF** tiap izin per akun (termasuk **`approvals.manage`**).
  - **Reset Password (`KeyRound`):** Ubah password user (**ada ikon mata**); semua sesi lama user otomatis dikeluarkan.
  - **Riwayat Perubahan Password (`History`):** Lihat daftar lengkap kapan dan oleh siapa password awal dibuat atau direset (tanpa menampilkan password asli).
  - **Kontrol Keamanan:** Paksa logout semua perangkat, **Nonaktifkan**, **Blokir**, **Aktifkan Kembali**, dan **Hapus Permanen**.

### 4.13 Audit Logs & Persetujuan (`/audit-logs`)
- **Fungsi:** Pusat **Approval** untuk perubahan data & pencatatan riwayat aktivitas yang dapat diaudit dan diunduh.
- **Cara Pakai:**
  - **Panel Menunggu Persetujuan:** Menampilkan pengajuan edit pelanggan, input pembayaran, atau request tukar unit dari **Admin Engineer** dan **Affiliate**. Klik **Approve** untuk langsung menerapkan perubahan ke database, atau **Tolak**.
  - **Tabel Riwayat Aktivitas:** Menampilkan waktu, aktor, label aktivitas bahasa Indonesia, **Data Lama**, **Data Baru**, dan IP. Gunakan pencarian/filter lalu klik **Download Audit CSV** untuk mengunduh laporan (format UTF-8 BOM, siap dibuka di Excel).

---

## 5. Alur Kerja Standar Singkat (SOP)

1. **Pencatatan Pembayaran Pelanggan:**
   - Buka **Detail Pelanggan** → klik **Input Pembayaran** → isi nominal (`¥`), pilih metode (`Transfer bank (YUCHO)` / `GMO` / `RUPIAH` / `QRIS`), lampirkan foto bukti bila ada → **Simpan**.
   - Jika dilakukan oleh **Admin Engineer** / **Affiliate**, tunggu **Approve** dari **Staff/Admin VDM** atau **Super Admin** di menu **Approval & Audit**.
2. **Penanganan Unit Bermasalah / Tukar Unit:**
   - Buka **Detail Pelanggan** → klik **Lapor Kendala / Tukar Unit** → pilih kategori yang sesuai → lampirkan foto unit bila ada → **Simpan**.
   - Setelah disetujui (jika perlu approval), tim **Warehouse** melakukan `Stock Out` unit pengganti, dan nomor resi Kuroneko dapat langsung ditempel di **Team Chat** untuk dipantau bersama.
3. **Jika Ada Data Pelanggan Berubah di Google Sheets:**
   - Biarkan tab web aktif agar **Auto-Sync 60 detik** menarik perubahan otomatis, atau buka **Data Synchronization** → klik **Incremental Sync**.
