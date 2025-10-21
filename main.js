/*
 * Nama File: main.js
 * Deskripsi: Logika utama untuk aplikasi, otentikasi, dan fungsi global.
 * Versi: 14.0 (Implementasi Alur Inisialisasi Terpusat)
*/

// --- OBJEK UNTUK MENDAFTARKAN FUNGSI INISIALISASI SETIAP HALAMAN ---
window.pageInitializers = {};

// === Konstanta & Variabel Global ===
window.MASTER_KELAS_LIST = [
    'X_AP', 'X_KULINER', 'X_BANK', 'X_ULP',
    'XI_AP_1', 'XI_AP_2', 'XI_KULINER', 'XI_BANK', 'XI_ULP',
    'XII_AP_1', 'XII_AP_2', 'XII_KULINER_1', 'XII_KULINER_2', 'XII_BANK', 'XII_ULP'
];
const GOOGLE_SHEET_URL = "https://script.google.com/macros/s/AKfycbwv5TBHyhE0NI3NRw5sUEuLQaWS4HoHTRjDStNRWERxHYgqg7zY60DGADlm4NHGwds5Mw/exec";
const SCHOOL_QR_CODE_CONTENT = "SMKWU-ABSENSI-2025";
window.KELAS_LIST = [];

// Variabel untuk sistem notifikasi
let notificationQueue = [];
let isNotifying = false;
let isInitialLoad = true;


// === Inisialisasi Aplikasi (Titik Masuk Utama) ===
document.addEventListener('DOMContentLoaded', () => {
    initializeApp();
});

async function initializeApp() {
    // 1. Muat data penting terlebih dahulu (seperti daftar kelas)
    await loadActiveKelasList();
    
    // 2. Periksa status otentikasi dan otorisasi
    checkAuth();
    
    // 3. Tambahkan listener umum seperti tombol logout
    attachCommonListeners();

    // 4. Jalankan logika spesifik untuk halaman yang sedang aktif
    runPageSpecificLogic();
}


async function loadActiveKelasList() {
    const cachedKelas = sessionStorage.getItem('activeKelasList');
    if (cachedKelas) {
        window.KELAS_LIST = JSON.parse(cachedKelas);
        return;
    }
    try {
        const settingsRef = db.collection('settings').doc('kelas_status');
        const doc = await settingsRef.get();
        if (doc.exists) {
            const settings = doc.data();
            window.KELAS_LIST = window.MASTER_KELAS_LIST.filter(kelas => settings[kelas] !== false);
        } else {
            window.KELAS_LIST = [...window.MASTER_KELAS_LIST];
        }
        sessionStorage.setItem('activeKelasList', JSON.stringify(window.KELAS_LIST));
    } catch (error) {
        console.error("Gagal memuat pengaturan kelas:", error);
        window.KELAS_LIST = [...window.MASTER_KELAS_LIST];
    }
}

function checkAuth() {
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    const currentPage = window.location.pathname.split('/').pop() || 'index.html';
    
    const adminPages = ['admin.html', 'siswa.html', 'rekap.html', 'konfirmasi.html', 'pengaturan.html', 'laporan-insiden.html', 'tahun-ajaran.html', 'generate-users.html', 'profil.html'];
    const waliKelasPages = ['walikelas.html', 'profil.html'];
    const piketPages = ['piket.html'];
    const osisPages = ['osis.html'];
    const siswaPages = ['scan-siswa.html'];
    const publicPages = ['login.html', 'index.html', '404.html', ''];

    if (!user) {
        if (!publicPages.includes(currentPage)) {
            window.location.href = 'login.html';
        }
        return;
    }

    let allowedPages = [];
    let redirectPage = 'login.html';

    switch (user.role) {
        case 'admin':
            allowedPages = adminPages;
            redirectPage = 'admin.html';
            break;
        case 'wali_kelas':
            allowedPages = waliKelasPages;
            redirectPage = 'walikelas.html';
            break;
        case 'guru_piket':
            allowedPages = piketPages;
            redirectPage = 'piket.html';
            break;
        case 'osis':
            allowedPages = osisPages;
            redirectPage = 'osis.html';
            break;
        case 'siswa':
            allowedPages = siswaPages;
            redirectPage = 'scan-siswa.html';
            break;
    }

    if (!allowedPages.includes(currentPage) && !publicPages.includes(currentPage)) {
        window.location.href = redirectPage;
    }
}

function attachCommonListeners() {
    document.body.addEventListener('click', function(e) {
        if (e.target.closest('.logout-btn')) {
            e.preventDefault();
            auth.signOut().then(() => {
                sessionStorage.clear();
                showToast('Logout berhasil!', 'success');
                setTimeout(() => { window.location.href = 'login.html'; }, 1000);
            });
        }
    });
}

// --- FUNGSI BARU: PENGONTROL INISIALISASI HALAMAN ---
function runPageSpecificLogic() {
    const path = window.location.pathname.split('/').pop();
    const pageName = path.replace('.html', ''); // Contoh: 'siswa', 'rekap', 'admin'

    // Jalankan fungsi initializer yang sudah terdaftar untuk halaman ini
    if (window.pageInitializers[pageName]) {
        window.pageInitializers[pageName]();
    }
}


// === FUNGSI SPESIFIK UNTUK ADMIN DASHBOARD (tetap di main.js) ===
function initializeAdminDashboard() {
    const today = getLocalDateString();
    db.collection('absensi').doc(today).collection('data')
      .orderBy('timestamp', 'desc')
      .onSnapshot(snapshot => {
        let allDocs = snapshot.docs.map(doc => doc.data());
        renderDailyRecapTable(allDocs);

        if (!isInitialLoad) {
            snapshot.docChanges().forEach(change => {
                if (change.type === 'added') {
                    notificationQueue.push(change.doc.data());
                    processNotificationQueue();
                }
            });
        }
        isInitialLoad = false;
    }, error => {
        console.error("Gagal memuat data real-time:", error);
        showToast('Gagal memuat data harian.', 'error');
    });

    const selesaiAbsensiBtn = document.getElementById('selesai-absensi-btn');
    if (selesaiAbsensiBtn) {
        selesaiAbsensiBtn.addEventListener('click', handleSelesaiAbsensi);
    }
    
    // Listener untuk tombol download QR
    const downloadQrBtn = document.getElementById('download-qr-btn');
    if (downloadQrBtn) {
        downloadQrBtn.addEventListener('click', downloadSchoolQR);
    }
}
// Daftarkan initializer untuk halaman admin
window.pageInitializers.admin = initializeAdminDashboard;


// ... (Fungsi-fungsi lain seperti renderDailyRecapTable, handleSelesaiAbsensi, dll tetap sama) ...
function renderDailyRecapTable(docs) {
    const tableBody = document.getElementById('rekap-table-body');
    if (!tableBody) return;
    
    tableBody.innerHTML = '';
    if (docs.length === 0) {
        tableBody.innerHTML = '<tr><td colspan="5" style="text-align:center;">Belum ada data absensi hari ini.</td></tr>';
        return;
    }
    docs.forEach(data => {
        const statusClass = data.status === 'Hadir (Telat)' ? 'status-telat' : 
                            data.status === 'Alpha' ? 'status-alpha' : 'status-hadir';
        const namaLink = `<a href="profil.html?nis=${data.nis}" class="nama-link">${data.nama || '-'}</a>`;

        tableBody.innerHTML += `
            <tr>
                <td>${data.nis || '-'}</td>
                <td>${namaLink}</td>
                <td>${(data.kelas || '').replace(/_/g, ' ')}</td>
                <td>${data.waktu || '-'}</td>
                <td><span class="status ${statusClass}">${data.status || 'Hadir'}</span></td>
            </tr>
        `;
    });
}

async function handleSelesaiAbsensi() {
    if (!confirm("Apakah Anda yakin? Siswa yang belum hadir akan dikirim ke halaman konfirmasi untuk ditinjau.")) {
        return;
    }
    showToast("Mengirim siswa untuk dikonfirmasi...", "info");
    const today = getLocalDateString();
    const batch = db.batch();
    let pendingCount = 0;
    try {
        const attendedSnapshot = await db.collection('absensi').doc(today).collection('data').get();
        const attendedNis = new Set(attendedSnapshot.docs.map(doc => doc.id));
        
        const pendingSnapshot = await db.collection('pending_confirmations').where('tanggal', '==', today).get();
        const alreadyPendingNis = new Set(pendingSnapshot.docs.map(doc => doc.data().nis));

        for (const kelas of window.KELAS_LIST) {
            const allSiswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            allSiswaSnapshot.forEach(doc => {
                const siswa = doc.data();
                if (!attendedNis.has(siswa.nis) && !alreadyPendingNis.has(siswa.nis)) {
                    const pendingRecord = {
                        nis: siswa.nis,
                        nama: siswa.nama,
                        kelas: siswa.kelas,
                        tanggal: today,
                        status: 'pending'
                    };
                    const docRef = db.collection('pending_confirmations').doc(`${today}_${siswa.nis}`);
                    batch.set(docRef, pendingRecord);
                    pendingCount++;
                }
            });
        }
        if (pendingCount > 0) {
            await batch.commit();
            showToast(`${pendingCount} siswa berhasil dikirim ke halaman Konfirmasi.`, "success");
        } else {
            showToast("Tidak ada siswa baru yang perlu dikonfirmasi.", "info");
        }
    } catch (error) {
        console.error("Gagal mengirim siswa untuk konfirmasi:", error);
        showToast("Terjadi kesalahan. Cek konsol.", "error");
    }
}


// === FUNGSI GLOBAL & HELPERS ===

window.getLocalDateString = function() {
    const now = new Date();
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

window.formatDateToYYYYMMDD = function(date) {
    if (!date || typeof date.getFullYear !== 'function') return null;
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

window.populateKelasDropdown = function(id) {
    const kelasSelect = document.getElementById(id);
    if (kelasSelect) {
        kelasSelect.innerHTML = '<option value="">-- Pilih Kelas --</option>';
        window.KELAS_LIST.forEach(kelas => {
            const option = document.createElement('option');
            option.value = kelas;
            option.textContent = kelas.replace(/_/g, ' ');
            kelasSelect.appendChild(option);
        });
    }
}

window.populateTahunDropdown = function(id) {
    const select = document.getElementById(id);
    if (!select) return;
    const currentYear = new Date().getFullYear();
    select.innerHTML = '';
    for (let year = currentYear; year >= 2023; year--) {
        select.add(new Option(year, year));
    }
}

window.populateBulanDropdown = function(id) {
    const select = document.getElementById(id);
    if (!select) return;
    const namaBulan = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
    select.innerHTML = '<option value="">-- Pilih Bulan --</option>';
    for (let i = 0; i < 12; i++) {
        const monthValue = String(i + 1).padStart(2, '0');
        select.add(new Option(namaBulan[i], monthValue));
    }
}


// === SISTEM NOTIFIKASI & POPUP ===

function processNotificationQueue() {
    if (isNotifying || notificationQueue.length === 0) {
        return;
    }
    isNotifying = true;
    const data = notificationQueue.shift();
    showRealtimeNotification(data, () => {
        isNotifying = false;
        processNotificationQueue();
    });
}

function showRealtimeNotification(data, callback) {
    const notifElement = document.getElementById('realtime-notification');
    if (!notifElement) { if(callback) callback(); return; }

    const nameEl = notifElement.querySelector('#notification-name');
    const detailsEl = notifElement.querySelector('#notification-details');
    
    if (!nameEl || !detailsEl) { if(callback) callback(); return; }

    nameEl.textContent = data.nama;
    detailsEl.textContent = `${data.kelas.replace(/_/g, ' ')} - ${data.waktu}`;
    notifElement.classList.add('show');

    // Suara notifikasi (opsional, bisa diaktifkan jika perlu)
    // speakText(`Selamat datang, ${data.nama}`);
    
    setTimeout(() => {
        notifElement.classList.remove('show');
        if (callback) callback();
    }, 4000);
}

window.showToast = function(message, type = 'success') {
    const toastElement = document.getElementById('toast');
    if (!toastElement) return;
    toastElement.textContent = message;
    toastElement.className = `toast show ${type}`;
    setTimeout(() => { toastElement.className = toastElement.className.replace('show', '') }, 4000);
}

// Fungsi download QR
function downloadSchoolQR() {
    const tempContainer = document.getElementById('qr-temp-container');
    if (!tempContainer) {
        showToast("Elemen temporer QR tidak ditemukan.", "error");
        return;
    }
    tempContainer.innerHTML = '';
    
    new QRCode(tempContainer, {
        text: SCHOOL_QR_CODE_CONTENT,
        width: 512,
        height: 512,
        correctLevel: QRCode.CorrectLevel.H
    });

    setTimeout(() => {
        const canvas = tempContainer.querySelector('canvas');
        if (canvas) {
            const link = document.createElement('a');
            link.download = 'QR_Absensi_SMKWU.png';
            link.href = canvas.toDataURL('image/png');
            link.click();
        } else {
            showToast("Gagal membuat gambar QR.", "error");
        }
    }, 500);
}

