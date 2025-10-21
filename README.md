Aplikasi Absensi Sekolah Berbasis QR Code - SMK Widya Utama
Aplikasi web ini dirancang untuk mempermudah proses pencatatan absensi siswa di SMK Widya Utama menggunakan pemindaian QR code. Aplikasi ini terintegrasi dengan Firebase (Firestore) sebagai database utama untuk pencatatan data secara real-time dan Google Sheets sebagai cadangan (rekap).

✨ Fitur Utama
Absensi QR Code: Admin dapat melakukan absensi dengan cepat hanya dengan memindai QR code unik milik setiap siswa.

Absensi Manual: Siswa dapat melakukan absensi mandiri dengan memasukkan NIS jika QR code bermasalah.

Dashboard Admin: Halaman khusus admin untuk melihat rekapitulasi absensi harian secara real-time.

Manajemen Siswa: Admin dapat mengimpor data siswa dari file JSON dan men-generate QR code untuk semua siswa.

Export ke CSV: Admin dapat mengunduh data rekap absensi harian dalam format CSV.

Integrasi Google Sheets: Setiap data absensi yang berhasil dicatat akan otomatis dikirim ke Google Sheet per kelas sebagai cadangan.

Desain Responsif: Tampilan yang optimal di berbagai perangkat, baik desktop, tablet, maupun mobile.

📂 Struktur Proyek
/
├── index.html           # Halaman absensi manual untuk siswa
├── login.html           # Halaman login admin
├── admin.html           # Dashboard admin (rekap absensi)
├── siswa.html           # Halaman manajemen data siswa
├── absensi.html         # Halaman scan QR code oleh admin
├── README.md            # File ini (dokumentasi proyek)
├── assets/
│   ├── css/style.css
│   └── js/
│       ├── firebase.js  # Konfigurasi Firebase
│       ├── main.js      # Logika UI umum & rekap
│       ├── login.js     # Logika untuk halaman login
│       ├── scan.js      # Logika pemindaian QR & pengiriman data
│       ├── qr.js        # Fungsi untuk generate QR code
│       └── siswa.js     # Logika untuk halaman manajemen siswa
└── data/
    └── siswa.json       # Data siswa awal untuk diimpor

🚀 Panduan Penggunaan & Uji Coba
1. Setup Awal (Hanya dilakukan sekali)
Login sebagai Admin: Buka login.html, masukkan password admin123, lalu login.

Import Data Siswa: Navigasi ke halaman Manajemen Siswa, lalu klik tombol "Import Siswa dari JSON". Tunggu hingga tabel terisi data.

Generate QR Code: Klik tombol "Generate Semua QR Code". Proses ini akan membuat QR code untuk setiap siswa dan menampilkannya di tabel.

2. Proses Absensi
Via Scan (oleh Admin): Buka halaman Scan Absensi, klik "Mulai Scan", dan arahkan kamera ke QR code siswa.

Via Manual (oleh Siswa): Buka halaman utama (index.html), pilih kelas, masukkan NIS, pilih status, lalu kirim.

3. Melihat Laporan
Buka halaman Admin Dashboard (admin.html) untuk melihat rekap absensi yang masuk hari ini secara real-time.

Gunakan filter untuk melihat data per kelas.

Klik "Export ke CSV" untuk mengunduh laporan.

🛠️ Teknologi yang Digunakan
Frontend: HTML5, CSS3, JavaScript (ES6)

Database: Google Firestore (Real-time NoSQL Database)

Backup: Google Sheets API via Google Apps Script

Library QR Code: qrcodejs, html5-qrcode

🔐 Catatan Keamanan
Aturan keamanan (security rules) pada Firebase Firestore dalam proyek ini diatur untuk kemudahan pengembangan (mengizinkan baca/tulis). Untuk penggunaan di lingkungan produksi, sangat disarankan untuk memperketat aturan ini, misalnya dengan mewajibkan autentikasi untuk semua operasi tulis data.

© Copyright
© 2025 SMK Widya Utama By Sandi Nutrya