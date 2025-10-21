/*
 * Nama File: scan.js
 * Deskripsi: Logika untuk pemindaian QR Code.
 * Versi: 6.5 (Perbaikan Error 'showSuccessPopup is not defined')
*/

let html5QrcodeScanner;
let isProcessingScan = false;

document.addEventListener('DOMContentLoaded', function() {
    const qrReaderElement = document.getElementById("qr-reader");
    if (qrReaderElement) {
        html5QrcodeScanner = new Html5QrcodeScanner(
            "qr-reader", 
            { fps: 10, qrbox: { width: 250, height: 250 } },
            false
        );
        
        const startScanBtn = document.getElementById('start-scan-btn');
        if (startScanBtn) {
            startScanBtn.addEventListener('click', () => {
                const scanActions = document.getElementById('scan-actions');
                const scanResult = document.getElementById('scan-result');
                
                if(scanActions) scanActions.style.display = 'none';
                if(scanResult) scanResult.textContent = "Arahkan kamera ke QR code...";

                html5QrcodeScanner.render(onScanSuccess, onScanFailure);
            });
        }
    }
});

function onScanFailure(error) {
    // Fungsi ini bisa diabaikan
}

async function onScanSuccess(decodedText) {
    if (isProcessingScan) return;
    isProcessingScan = true;

    const resultElement = document.getElementById('scan-result');
    if (resultElement) resultElement.textContent = `Memproses...`;

    if (!decodedText.startsWith('smkwu_')) {
        handleScanError('QR Code tidak valid.');
        return;
    }

    const parts = decodedText.split('_');
    const kelas = parts.slice(1, -1).join('_');
    const nis = parts[parts.length - 1];
    const today = getLocalDateString();

    try {
        const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(nis);
        const siswaRef = db.collection('siswa').doc(kelas).collection('data').doc(nis);

        const [attDoc, siswaDoc] = await Promise.all([attendanceRef.get(), siswaRef.get()]);

        if (attDoc.exists) {
            handleScanError(`Siswa ini sudah absen.`, 'warning');
            return;
        }

        if (!siswaDoc.exists) {
            handleScanError(`Data siswa tidak ditemukan.`);
            return;
        }

        const siswaData = siswaDoc.data();
        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0); // Batas telat jam 06:30:00
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis: siswaData.nis,
            nama: siswaData.nama,
            kelas: siswaData.kelas,
            status: status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: serverTimestamp(),
            metode: 'qr'
        };

        await attendanceRef.set(attendanceRecord);
        handleScanSuccess(siswaData, status);
        sendToGoogleSheet(attendanceRecord);

    } catch (error) {
        console.error('Error saat proses absensi:', error);
        handleScanError('Gagal memproses absensi.');
    }
}

function handleScanSuccess(siswaData, status) {
    speakText(`Selamat datang di Smk Widya Utama, ${siswaData.nama}`);
    
    // --- PERBAIKAN UTAMA ---
    // Memanggil fungsi showSuccessPopup yang sudah ada di main.js dengan parameter
    showSuccessPopup('Absensi Berhasil', `${siswaData.nama} (${status})`); 
    
    const resultElement = document.getElementById('scan-result');
    if (resultElement) resultElement.textContent = `Berhasil: ${siswaData.nama}`;
    
    setTimeout(() => {
        isProcessingScan = false;
        if(resultElement) resultElement.textContent = "Arahkan kamera ke QR code";
    }, 2500); // Waktu diperpanjang sedikit agar pesan lebih terbaca
}

function handleScanError(message, type = 'error') {
    showToast(message, type);
    const resultElement = document.getElementById('scan-result');
    if (resultElement) resultElement.textContent = message;

    setTimeout(() => {
        isProcessingScan = false;
        if(resultElement) resultElement.textContent = "Arahkan kamera ke QR code";
    }, 2500); // Waktu diperpanjang sedikit agar pesan lebih terbaca
}
