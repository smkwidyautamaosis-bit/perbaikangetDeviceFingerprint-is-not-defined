/*
 * Nama File: tahun-ajaran.js
 * Deskripsi: Logika untuk halaman Manajemen Tahun Ajaran dengan impor Excel dan validasi duplikat NIS.
*/

// Variabel global untuk menyimpan data siswa dari file Excel
let newStudentData = null;

document.addEventListener('DOMContentLoaded', () => {
    // Pastikan hanya admin yang bisa mengakses
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    // Event listener untuk tombol-tombol
    document.getElementById('graduate-btn').addEventListener('click', handleGraduation);
    document.getElementById('promote-btn').addEventListener('click', handlePromotion);
    document.getElementById('import-new-btn').addEventListener('click', handleNewStudentImport);
    document.getElementById('download-template-btn').addEventListener('click', generateAndDownloadTemplate);

    // Event listener untuk area upload file
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');

    uploadArea.addEventListener('click', () => fileInput.click());
    fileInput.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (file) {
            handleFile(file);
        }
    });

    // Handle drag and drop
    uploadArea.addEventListener('dragover', (event) => {
        event.preventDefault();
        uploadArea.style.backgroundColor = '#eef2ff';
    });
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.style.backgroundColor = 'transparent';
    });
    uploadArea.addEventListener('drop', (event) => {
        event.preventDefault();
        uploadArea.style.backgroundColor = 'transparent';
        const file = event.dataTransfer.files[0];
        if (file) {
            handleFile(file);
        }
    });
});

function generateAndDownloadTemplate(event) {
    event.preventDefault(); 

    const headers = [["nis", "nama", "kelas"]];
    const exampleData = [
        ["262710001", "Contoh Siswa Satu", "X_AP"],
        ["262710002", "Contoh Siswa Dua", "X_KULINER"],
        ["262710003", "Nama Siswa Tiga", "X_BANK"]
    ];

    const worksheet = XLSX.utils.aoa_to_sheet([...headers, ...exampleData]);
    
    worksheet['!cols'] = [ { wch: 15 }, { wch: 30 }, { wch: 15 } ];
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Data Siswa Baru");
    XLSX.writeFile(workbook, "template_siswa_baru.xlsx");
    showToast("Template Excel berhasil diunduh.", "success");
}

function handleFile(file) {
    const statusEl = document.getElementById('import-status');
    const importBtn = document.getElementById('import-new-btn');
    const reader = new FileReader();

    reader.onload = function(e) {
        try {
            const data = new Uint8Array(e.target.result);
            const workbook = XLSX.read(data, { type: 'array' });
            const firstSheetName = workbook.SheetNames[0];
            const worksheet = workbook.Sheets[firstSheetName];
            const jsonData = XLSX.utils.sheet_to_json(worksheet, { header: 1 });

            if (jsonData.length < 2) throw new Error("File kosong atau tidak memiliki data.");
            
            const headers = jsonData[0].map(h => String(h).toLowerCase().trim());
            if (!headers.includes('nis') || !headers.includes('nama') || !headers.includes('kelas')) {
                throw new Error("File harus memiliki kolom 'nis', 'nama', dan 'kelas'.");
            }
            
            const students = jsonData.slice(1).map(row => ({
                nis: String(row[headers.indexOf('nis')]),
                nama: String(row[headers.indexOf('nama')]),
                kelas: String(row[headers.indexOf('kelas')])
            })).filter(s => s.nis && s.nama && s.kelas);

            if (students.length === 0) throw new Error("Tidak ada data siswa yang valid ditemukan dalam file.");
            
            newStudentData = students;
            statusEl.textContent = `File "${file.name}" berhasil dibaca. Ditemukan ${students.length} data siswa. Klik tombol "Mulai Impor" untuk melanjutkan.`;
            importBtn.style.display = 'block';

        } catch (error) {
            statusEl.textContent = `Error: ${error.message}`;
            showToast("Gagal memproses file.", "error");
            newStudentData = null;
            importBtn.style.display = 'none';
        }
    };
    
    reader.onerror = function() {
        statusEl.textContent = "Gagal membaca file.";
        showToast("Gagal membaca file.", "error");
    };

    reader.readAsArrayBuffer(file);
}

// (Fungsi handleGraduation dan handlePromotion tetap sama, tidak ada perubahan)
// ... kode handleGraduation dan handlePromotion ...
async function handleGraduation() {
    if (!confirm("PERINGATAN! Anda akan mengarsipkan semua riwayat absensi siswa kelas XII dan menghapus profil mereka. Aksi ini tidak dapat dibatalkan. Lanjutkan?")) return;

    const statusEl = document.getElementById('graduate-status');
    const btn = document.getElementById('graduate-btn');
    btn.disabled = true;
    statusEl.textContent = 'Memulai proses... Mengambil daftar siswa kelas XII...';

    try {
        const graduatingClasses = window.MASTER_KELAS_LIST.filter(k => k.startsWith('XII_'));
        let totalArchived = 0;
        let totalDeleted = 0;

        for (const kelas of graduatingClasses) {
            statusEl.textContent = `Memproses kelas ${kelas.replace(/_/g, ' ')}...`;
            const siswaSnapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            if (siswaSnapshot.empty) continue;

            for (const siswaDoc of siswaSnapshot.docs) {
                const siswa = siswaDoc.data();
                
                const attendanceSnapshot = await db.collectionGroup('data').where('nis', '==', siswa.nis).get();
                if (!attendanceSnapshot.empty) {
                    const archiveBatch = db.batch();
                    attendanceSnapshot.forEach(attDoc => {
                        const newArchiveRef = db.collection('arsip_absensi').doc(siswa.nis).collection('riwayat').doc(attDoc.id);
                        archiveBatch.set(newArchiveRef, attDoc.data());
                    });
                    await archiveBatch.commit();
                    totalArchived += attendanceSnapshot.size;
                }

                await db.collection('siswa').doc(kelas).collection('data').doc(siswa.nis).delete();
                totalDeleted++;
                statusEl.textContent = `Siswa ${siswa.nama} berhasil diarsipkan dan diluluskan.`;
            }
        }

        statusEl.textContent = `Proses kelulusan selesai! Total ${totalDeleted} siswa diluluskan dan ${totalArchived} catatan absensi diarsipkan.`;
        showToast('Proses kelulusan selesai!', 'success');
    } catch (error) {
        console.error("Gagal menjalankan proses kelulusan:", error);
        statusEl.textContent = 'Terjadi kesalahan. Lihat konsol untuk detail.';
        showToast('Proses kelulusan gagal.', 'error');
    } finally {
        btn.disabled = false;
    }
}

async function handlePromotion() {
    if (!confirm("PENTING! Anda akan memindahkan siswa kelas X ke XI dan XI ke XII. Pastikan langkah kelulusan sudah selesai. Lanjutkan?")) return;

    const statusEl = document.getElementById('promote-status');
    const btn = document.getElementById('promote-btn');
    btn.disabled = true;
    statusEl.textContent = 'Memulai proses kenaikan kelas...';

    const promotionMap = {
        'XI_AP_1': 'XII_AP_1', 'XI_AP_2': 'XII_AP_2', 'XI_KULINER': 'XII_KULINER_1', 'XI_BANK': 'XII_BANK', 'XI_ULP': 'XII_ULP',
        'X_AP': 'XI_AP_1', 'X_KULINER': 'XI_KULINER', 'X_BANK': 'XI_BANK', 'X_ULP': 'XI_ULP'
    };
    const promotionOrder = ['XI_AP_1', 'XI_AP_2', 'XI_KULINER', 'XI_BANK', 'XI_ULP', 'X_AP', 'X_KULINER', 'X_BANK', 'X_ULP'];

    try {
        for (const sourceClass of promotionOrder) {
            const targetClass = promotionMap[sourceClass];
            if (!targetClass) continue;
            
            statusEl.textContent = `Memindahkan siswa dari ${sourceClass.replace(/_/g,' ')} ke ${targetClass.replace(/_/g,' ')}...`;

            const siswaSnapshot = await db.collection('siswa').doc(sourceClass).collection('data').get();
            if (siswaSnapshot.empty) continue;

            const batch = db.batch();
            siswaSnapshot.forEach(doc => {
                const siswaData = doc.data();
                const newSiswaRef = db.collection('siswa').doc(targetClass).collection('data').doc(doc.id);
                const updatedSiswaData = { ...siswaData, kelas: targetClass };
                batch.set(newSiswaRef, updatedSiswaData);
                batch.delete(doc.ref);
            });

            await batch.commit();
        }

        statusEl.textContent = 'Proses kenaikan kelas berhasil diselesaikan!';
        showToast('Kenaikan kelas selesai!', 'success');

    } catch (error) {
        console.error("Gagal menjalankan kenaikan kelas:", error);
        statusEl.textContent = 'Terjadi kesalahan. Lihat konsol untuk detail.';
        showToast('Kenaikan kelas gagal.', 'error');
    } finally {
        btn.disabled = false;
    }
}


// --- FUNGSI BARU: Mengambil semua NIS yang ada dari siswa kelas XI & XII ---
async function getAllExistingNis() {
    const existingNis = new Map();
    const activeClasses = window.KELAS_LIST.filter(k => k.startsWith('XI_') || k.startsWith('XII_'));

    for (const kelas of activeClasses) {
        const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
        snapshot.forEach(doc => {
            const siswa = doc.data();
            if (!existingNis.has(siswa.nis)) {
                existingNis.set(siswa.nis, `${siswa.nama} (Kelas ${siswa.kelas.replace(/_/g, ' ')})`);
            }
        });
    }
    return existingNis;
}


// --- LANGKAH 3: IMPOR SISWA BARU DENGAN VALIDASI DUPLIKAT ---
async function handleNewStudentImport() {
    if (!newStudentData) {
        showToast("Tidak ada data siswa untuk diimpor. Silakan unggah file terlebih dahulu.", "error");
        return;
    }
    if (!confirm(`Anda akan mengimpor ${newStudentData.length} data siswa baru. Sistem akan memeriksa duplikasi NIS terlebih dahulu. Lanjutkan?`)) return;

    const statusEl = document.getElementById('import-status');
    const btn = document.getElementById('import-new-btn');
    btn.disabled = true;
    statusEl.textContent = 'Memulai validasi... Mengambil data siswa yang ada...';

    try {
        // 1. Ambil semua NIS yang sudah ada
        const existingNisMap = await getAllExistingNis();
        statusEl.textContent = `Ditemukan ${existingNisMap.size} siswa aktif. Memeriksa duplikasi...`;
        
        // 2. Periksa duplikasi
        const duplicates = [];
        for (const siswaBaru of newStudentData) {
            if (existingNisMap.has(siswaBaru.nis)) {
                duplicates.push(`NIS ${siswaBaru.nis} (${siswaBaru.nama}) sudah digunakan oleh ${existingNisMap.get(siswaBaru.nis)}.`);
            }
        }
        
        // 3. Jika ada duplikat, hentikan proses dan tampilkan error
        if (duplicates.length > 0) {
            const errorMessage = `Impor Dibatalkan! Ditemukan ${duplicates.length} NIS duplikat:\n- ${duplicates.join('\n- ')}`;
            alert(errorMessage); // Tampilkan alert agar mudah dibaca
            throw new Error("Ditemukan duplikasi NIS.");
        }

        // 4. Jika tidak ada duplikat, lanjutkan proses impor
        statusEl.textContent = 'Validasi berhasil. Tidak ada NIS duplikat. Memulai impor...';
        const batch = db.batch();
        let totalImported = 0;

        const groupedByClass = newStudentData.reduce((acc, siswa) => {
            if (!acc[siswa.kelas]) acc[siswa.kelas] = [];
            acc[siswa.kelas].push(siswa);
            return acc;
        }, {});

        for (const [kelas, daftarSiswa] of Object.entries(groupedByClass)) {
            if (!kelas.startsWith('X_')) continue;

            for (const siswa of daftarSiswa) {
                const siswaRef = db.collection('siswa').doc(kelas).collection('data').doc(siswa.nis);
                batch.set(siswaRef, { nis: siswa.nis, nama: siswa.nama, kelas: kelas, qrcodeBase64: null });
                totalImported++;
            }
        }
        
        if (totalImported === 0) throw new Error("Tidak ada data siswa kelas X yang valid untuk diimpor.");

        await batch.commit();
        statusEl.textContent = `Impor selesai! Berhasil menambahkan ${totalImported} siswa baru.`;
        showToast('Impor siswa baru berhasil!', 'success');

    } catch (error) {
        console.error('Gagal mengimpor siswa baru:', error);
        statusEl.textContent = `Error: ${error.message}`;
        showToast(error.message, 'error');
    } finally {
        btn.disabled = false;
        btn.style.display = 'none';
        newStudentData = null;
    }
}
