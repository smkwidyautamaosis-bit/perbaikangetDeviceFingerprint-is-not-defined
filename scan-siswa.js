/*
 * Nama File: scan-siswa.js
 * Deskripsi: Logika untuk halaman scan absensi oleh siswa.
 * Versi: 2.3 (Menghapus deklarasi konstanta duplikat)
*/

// --- PENGATURAN PENTING ---
// Ganti koordinat ini dengan titik pusat lokasi sekolah Anda.
const SCHOOL_COORDINATES = {
    latitude: -7.0116415515352255,
    longitude: 107.61034846291932
};
const MAX_RADIUS_METERS = 100; // Jarak maksimal absensi (dalam meter)
// --- AKHIR PENGATURAN ---

// DEKLARASI DUPLIKAT DIHAPUS DARI SINI.
// 'SCHOOL_QR_CODE_CONTENT' sekarang diambil dari main.js

let html5QrcodeScanner;
let isProcessingScan = false;

document.addEventListener('DOMContentLoaded', function() {
    // Pastikan hanya siswa yang login yang bisa akses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'siswa') {
        window.location.href = 'login.html';
        return;
    }

    // Tampilkan informasi siswa
    document.getElementById('student-name').textContent = user.name || 'Siswa';
    document.getElementById('student-class').textContent = (user.kelas || 'Belum ada kelas').replace(/_/g, ' ');

    // Inisialisasi scanner
    const qrReaderElement = document.getElementById("qr-reader");
    if (qrReaderElement) {
        html5QrcodeScanner = new Html5QrcodeScanner(
            "qr-reader",
            { fps: 10, qrbox: { width: 250, height: 250 } },
            false
        );
    }

    // Event listener untuk tombol scan
    const startScanBtn = document.getElementById('start-scan-btn');
    if (startScanBtn) {
        startScanBtn.addEventListener('click', () => {
            const scanContainer = document.getElementById('scan-container');
            const statusContainer = document.getElementById('status-container');

            scanContainer.style.display = 'block';
            startScanBtn.style.display = 'none';
            statusContainer.innerHTML = `<p class="status-text">Arahkan kamera ke QR Code sekolah...</p>`;

            html5QrcodeScanner.render(onScanSuccess, onScanFailure);
        });
    }
});


function onScanFailure(error) {
    // Fungsi ini bisa diabaikan
}

async function onScanSuccess(decodedText) {
    if (isProcessingScan) return;
    isProcessingScan = true;
    html5QrcodeScanner.pause();

    const statusContainer = document.getElementById('status-container');
    const updateStatus = (message, isError = false) => {
        statusContainer.innerHTML = `<p class="status-text ${isError ? 'error' : ''}">${message}</p>`;
    };

    try {
        // 1. Validasi Konten QR Code
        updateStatus("QR Terdeteksi. Memvalidasi...");
        if (decodedText !== SCHOOL_QR_CODE_CONTENT) {
            throw new Error("QR Code tidak valid. Pastikan Anda memindai QR absensi sekolah.");
        }

        const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
        const today = getLocalDateString(); // Fungsi ini dari main.js
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(user.nis);

        // 2. Cek Absensi Ganda
        updateStatus("Memeriksa riwayat absensi hari ini...");
        const attendanceDoc = await attendanceRef.get();
        if (attendanceDoc.exists) {
            throw new Error("Anda sudah melakukan absensi hari ini.");
        }

        // 3. Validasi Lokasi GPS
        updateStatus("Memvalidasi lokasi Anda...");
        const currentLocation = await getCurrentLocation(); // Fungsi dari location.js
        const distance = calculateDistance(SCHOOL_COORDINATES, currentLocation); // Fungsi dari location.js

        updateStatus(`Jarak Anda dari sekolah: ${distance.toFixed(0)} meter.`);

        if (distance > MAX_RADIUS_METERS) {
            throw new Error(`Anda berada ${distance.toFixed(0)} meter dari sekolah. Absensi hanya bisa dilakukan dalam radius ${MAX_RADIUS_METERS} meter.`);
        }

        // 4. Jika semua valid, simpan data absensi
        updateStatus("Lokasi valid. Menyimpan data absensi...");
        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0);
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis: user.nis,
            nama: user.name,
            kelas: user.kelas,
            status: status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: firebase.firestore.FieldValue.serverTimestamp(),
            metode: 'qr_siswa_gps',
            lokasi: {
                latitude: currentLocation.latitude,
                longitude: currentLocation.longitude,
                jarak: Math.round(distance)
            }
        };

        await attendanceRef.set(attendanceRecord);

        updateStatus(`Absensi berhasil! Selamat datang, ${user.name}.`);
        html5QrcodeScanner.clear();
        document.getElementById('scan-container').style.display = 'none';

    } catch (error) {
        updateStatus(error.message, true);
        setTimeout(() => {
            if (html5QrcodeScanner.getState() === 2) {
                html5QrcodeScanner.resume();
            }
            updateStatus("Silakan coba pindai lagi...");
            isProcessingScan = false;
        }, 4000);
    }
}

