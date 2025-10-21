// Variabel global untuk menyimpan listener Firestore
let unsubscribe;

// --- FUNGSI INISIALISASI HALAMAN SISWA ---
function initializeSiswaPage() {
    // Pastikan hanya admin yang bisa akses (dobel verifikasi)
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'admin') {
        window.location.href = 'login.html';
        return;
    }

    // Menghubungkan tombol dengan fungsi
    document.getElementById('import-btn')?.addEventListener('click', importSiswaFromJSON);
    document.getElementById('delete-all-btn')?.addEventListener('click', deleteAllSiswa);
    // --- TOMBOL BARU ---
    document.getElementById('download-accounts-btn')?.addEventListener('click', downloadAccountDataForCanva);
    
    // Mengisi dan mengatur filter kelas
    const kelasFilterSelect = document.getElementById('kelas-filter-select');
    if (kelasFilterSelect) {
        window.populateKelasDropdown('kelas-filter-select');
        
        if (window.KELAS_LIST && window.KELAS_LIST.length > 0) {
            kelasFilterSelect.value = window.KELAS_LIST[0];
            loadSiswaByKelas(window.KELAS_LIST[0]);
        }
        
        kelasFilterSelect.addEventListener('change', (e) => {
            loadSiswaByKelas(e.target.value);
        });
    }
}

// --- DAFTARKAN FUNGSI INISIALISASI KE OBJEK GLOBAL ---
window.pageInitializers.siswa = initializeSiswaPage;


// --- FUNGSI BARU UNTUK EXPORT DATA KE EXCEL ---
/**
 * Mengambil semua data siswa dari koleksi 'siswa' dan mengekspornya ke file Excel
 * dengan format yang sesuai untuk Canva Bulk Create.
 */
async function downloadAccountDataForCanva() {
    const statusEl = document.getElementById('process-status');
    const updateStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };

    updateStatus('Mengumpulkan data semua siswa...');
    showToast("Mempersiapkan data untuk diunduh...", "info");

    try {
        let allStudents = [];
        // Loop melalui semua kelas yang terdaftar untuk mengambil data siswa
        for (const kelas of window.MASTER_KELAS_LIST) {
            const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            snapshot.forEach(doc => {
                allStudents.push(doc.data());
            });
        }

        if (allStudents.length === 0) {
            throw new Error("Tidak ada data siswa untuk diunduh.");
        }
        
        // Urutkan data berdasarkan kelas, lalu nama
        allStudents.sort((a, b) => {
            if (a.kelas < b.kelas) return -1;
            if (a.kelas > b.kelas) return 1;
            return a.nama.localeCompare(b.nama);
        });
        
        updateStatus(`Ditemukan ${allStudents.length} siswa. Membuat file Excel...`);

        // Siapkan data untuk Excel. Canva Bulk Create membutuhkan header kolom.
        const dataForExcel = [
            ['nama', 'nis', 'kelas', 'email', 'password'] // Header kolom
        ];

        allStudents.forEach(siswa => {
            const email = `${siswa.nis}@smkwu.sch.id`;
            const password = 'smkwu2025'; // Asumsi password default
            const kelasFormatted = siswa.kelas.replace(/_/g, ' ');
            dataForExcel.push([siswa.nama, siswa.nis, kelasFormatted, email, password]);
        });

        // Buat workbook dan worksheet menggunakan SheetJS
        const worksheet = XLSX.utils.aoa_to_sheet(dataForExcel);
        const workbook = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(workbook, worksheet, 'Data Akun Siswa');

        // Atur lebar kolom agar mudah dibaca
        worksheet['!cols'] = [
            { wch: 30 }, // nama
            { wch: 15 }, // nis
            { wch: 15 }, // kelas
            { wch: 30 }, // email
            { wch: 15 }  // password
        ];
        
        // Picu unduhan file Excel
        XLSX.writeFile(workbook, 'Data_Akun_Siswa_untuk_Canva.xlsx');
        
        updateStatus('');
        showToast("File Excel berhasil diunduh!", "success");

    } catch (error) {
        console.error("Gagal mengunduh data akun:", error);
        updateStatus(`Error: ${error.message}`);
        showToast(error.message, "error");
    }
}


/**
 * Memuat dan menampilkan data siswa dari Firebase berdasarkan kelas yang dipilih.
 * @param {string} kelas - Nama kelas yang akan dimuat.
 */
function loadSiswaByKelas(kelas) {
    const tableBody = document.getElementById('siswa-table-body');
    if (!tableBody) return;

    if (!kelas) {
        tableBody.innerHTML = '<tr><td colspan="4" class="text-center">Silakan pilih kelas untuk menampilkan data.</td></tr>';
        return;
    }

    if (unsubscribe) unsubscribe();

    const siswaRef = db.collection('siswa').doc(kelas).collection('data');

    unsubscribe = siswaRef.onSnapshot(snapshot => {
        tableBody.innerHTML = '';
        if (snapshot.empty) {
            tableBody.innerHTML = `<tr><td colspan="4" class="text-center">Belum ada data siswa untuk kelas ${kelas.replace(/_/g, ' ')}.</td></tr>`;
            return;
        }

        let siswaDocs = [];
        snapshot.forEach(doc => siswaDocs.push(doc.data()));
        
        siswaDocs.sort((a, b) => a.nis.localeCompare(b.nis));

        siswaDocs.forEach(siswa => {
            const namaSiswaHTML = `<a href="profil.html?nis=${siswa.nis}" class="nama-link">${siswa.nama}</a>`;
            const emailAkun = `${siswa.nis}@smkwu.sch.id`;

            const row = `
                <tr>
                    <td>${siswa.nis}</td>
                    <td>${namaSiswaHTML}</td>
                    <td>${siswa.kelas.replace(/_/g, ' ')}</td>
                    <td>${emailAkun}</td>
                </tr>
            `;
            tableBody.innerHTML += row;
        });
    }, error => {
        console.error("Error memuat data siswa:", error);
        tableBody.innerHTML = `<tr><td colspan="4" class="text-center">Gagal memuat data.</td></tr>`;
    });
}


/**
 * Mengimpor data siswa dari file JSON ke Firestore.
 */
async function importSiswaFromJSON() {
    const statusEl = document.getElementById('process-status');
    const updateStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };

    updateStatus('Memulai proses impor...');

    try {
        const response = await fetch('data/siswa.json?cache_bust=' + new Date().getTime());
        if (!response.ok) throw new Error(`Gagal memuat file siswa.json.`);
        
        const siswaData = await response.json();
        if (Object.keys(siswaData).length === 0) throw new Error('File siswa.json kosong.');

        // ... (validasi duplikat tetap sama) ...
        const nisTracker = {};
        let duplicates = [];
        for (const [kelas, daftarSiswa] of Object.entries(siswaData)) {
            for (const siswa of daftarSiswa) {
                if (!nisTracker[siswa.nis]) nisTracker[siswa.nis] = [];
                nisTracker[siswa.nis].push(`${siswa.nama} (Kelas ${kelas.replace(/_/g, ' ')})`);
            }
        }
        for (const nis in nisTracker) {
            if (nisTracker[nis].length > 1) {
                duplicates.push(`NIS ${nis} digunakan oleh: ${nisTracker[nis].join(' dan ')}`);
            }
        }
        if (duplicates.length > 0) {
            throw new Error(`Ditemukan NIS duplikat! Impor dibatalkan.\n\n${duplicates.join('\n')}`);
        }

        let totalSiswa = 0;
        Object.values(siswaData).forEach(arr => totalSiswa += arr.length);
        updateStatus(`Ditemukan ${totalSiswa} total siswa. Memulai penyimpanan...`);

        const batch = db.batch();
        for (const [kelas, daftarSiswa] of Object.entries(siswaData)) {
            for (const siswa of daftarSiswa) {
                if (!siswa.nis || !siswa.nama) continue;
                const siswaRef = db.collection('siswa').doc(kelas).collection('data').doc(String(siswa.nis));
                batch.set(siswaRef, {
                    nis: String(siswa.nis),
                    nama: siswa.nama,
                    kelas: kelas
                });
            }
        }

        await batch.commit();
        
        updateStatus('');
        showToast('Impor data siswa berhasil!', 'success');
        
    } catch (error) {
        console.error('Gagal mengimpor siswa:', error);
        updateStatus(`Error: ${error.message}`);
        showToast(error.message, 'error');
    }
}


/**
 * Menghapus semua data siswa dari Firestore.
 */
async function deleteAllSiswa() {
    if (!confirm("PERINGATAN: Aksi ini akan menghapus SEMUA data siswa dari SEMUA kelas. Lanjutkan?")) return;
    
    const statusEl = document.getElementById('process-status');
    const updateStatus = (msg) => { if (statusEl) statusEl.textContent = msg; };

    updateStatus('Memulai proses penghapusan...');
    try {
        for(const kelas of window.MASTER_KELAS_LIST) {
            updateStatus(`Menghapus data kelas ${kelas.replace(/_/g, ' ')}...`);
            const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            if (snapshot.empty) continue;
            
            const batch = db.batch();
            snapshot.docs.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
        }
        updateStatus('');
        showToast('Semua data siswa telah berhasil dihapus.', 'success');
    } catch (error) { // <-- PERBAIKAN DI SINI
        console.error('Gagal menghapus data siswa:', error);
        updateStatus('Proses penghapusan gagal.');
        showToast('Gagal menghapus data. Cek konsol.', 'error');
    }
}

