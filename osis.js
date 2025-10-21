/*
 * Nama File: osis.js
 * Deskripsi: Logika untuk Dasbor OSIS, termasuk jadwal, laporan insiden, dan absen darurat.
 * Versi: 3.0 (Penambahan Fitur Laporan Insiden & Pencarian Siswa)
*/

// Variabel global untuk menyimpan data semua siswa untuk pencarian
let allStudentsCache = [];

document.addEventListener('DOMContentLoaded', () => {
    // Verifikasi peran
    const user = JSON.parse(sessionStorage.getItem('loggedInUser'));
    if (!user || user.role !== 'osis') {
        window.location.href = 'login.html';
        return;
    }

    // Memuat data dasbor
    loadOsisDashboard();
    displaySchedule();
    loadAllStudentsForSearch(); // Muat data siswa untuk fitur pencarian

    // === Event Listeners untuk Fitur Baru ===

    // 1. Lapor Insiden
    const laporInsidenBtn = document.getElementById('lapor-insiden-btn');
    const insidenModal = document.getElementById('insiden-modal');
    const insidenForm = document.getElementById('insiden-form');
    const batalInsidenBtn = document.getElementById('batal-insiden-btn');

    if (laporInsidenBtn) laporInsidenBtn.addEventListener('click', () => insidenModal.classList.add('show'));
    if (batalInsidenBtn) batalInsidenBtn.addEventListener('click', () => insidenModal.classList.remove('show'));
    if (insidenForm) insidenForm.addEventListener('submit', (e) => handleIncidentReport(e, user.username));

    // 2. Pencarian Siswa & Absen Darurat
    const searchInput = document.getElementById('search-siswa-input');
    if (searchInput) searchInput.addEventListener('keyup', handleSearch);

    const searchResults = document.getElementById('search-results');
    if (searchResults) searchResults.addEventListener('click', handleEmergencyAttendance);
});


// ... (Fungsi Jadwal Piket tidak berubah)
const JADWAL_PIKET = {
    minggu_1: { 1: ["Khumaira", "Khatar", "Alif"], 2: ["Kamel", "Andika", "Nisa"], 3: ["Rais", "Meysa"], 4: ["Fajar", "Asty C"], 5: ["Irma"], 6: ["Pramuka"] },
    minggu_2: { 1: ["Audita", "Adi"], 2: ["Sandi", "Nurfitri", "Tiwi"], 3: ["Eki", "Asty N"], 4: ["Fadelya", "Irfan"], 5: ["Irma"], 6: ["Pramuka"] }
};
function displaySchedule() {
    const today = new Date();
    const dayOfWeek = today.getDay();
    if (dayOfWeek === 0) {
        document.getElementById('schedule-info').textContent = "Tidak ada jadwal piket hari ini.";
        document.getElementById('schedule-list').innerHTML = '<li>Libur</li>';
        return;
    }
    const weekOfMonth = Math.ceil(today.getDate() / 7);
    const jadwalMingguIni = (weekOfMonth % 2 !== 0) ? JADWAL_PIKET.minggu_1 : JADWAL_PIKET.minggu_2;
    const petugasHariIni = jadwalMingguIni[dayOfWeek] || [];
    const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    document.getElementById('schedule-day').textContent = `Petugas Hari ${dayNames[dayOfWeek]}`;
    document.getElementById('schedule-info').textContent = `Jadwal untuk minggu ke-${weekOfMonth}`;
    const scheduleListEl = document.getElementById('schedule-list');
    scheduleListEl.innerHTML = '';
    if (petugasHariIni.length > 0) {
        petugasHariIni.forEach(nama => {
            const li = document.createElement('li');
            li.textContent = nama;
            scheduleListEl.appendChild(li);
        });
    } else {
        scheduleListEl.innerHTML = '<li>Tidak ada data</li>';
    }
}


/**
 * Mengirim laporan insiden ke Firestore.
 * @param {Event} e - Event submit form.
 * @param {string} username - Username OSIS yang melapor.
 */
async function handleIncidentReport(e, username) {
    e.preventDefault();
    const deskripsi = document.getElementById('insiden-deskripsi').value;
    if (!deskripsi.trim()) {
        showToast("Deskripsi insiden tidak boleh kosong.", "error");
        return;
    }

    const report = {
        deskripsi: deskripsi,
        pelapor: username,
        tanggal: getLocalDateString(),
        waktu: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
        timestamp: serverTimestamp()
    };

    try {
        await db.collection('insiden').add(report);
        showToast("Laporan berhasil dikirim.", "success");
        document.getElementById('insiden-form').reset();
        document.getElementById('insiden-modal').classList.remove('show');
    } catch (error) {
        console.error("Gagal mengirim laporan insiden:", error);
        showToast("Gagal mengirim laporan. Cek konsol.", "error");
    }
}


/**
 * Memuat semua data siswa dari semua kelas aktif ke dalam cache.
 */
async function loadAllStudentsForSearch() {
    // Gunakan cache jika ada untuk menghindari fetch berulang
    const cachedSiswa = sessionStorage.getItem('allStudentsCache');
    if (cachedSiswa) {
        allStudentsCache = JSON.parse(cachedSiswa);
        console.log("Memuat data siswa dari cache untuk pencarian.");
        return;
    }

    console.log("Mengambil data semua siswa dari Firestore untuk pencarian...");
    try {
        const activeKelasList = KELAS_LIST || [];
        let students = [];
        for (const kelas of activeKelasList) {
            const snapshot = await db.collection('siswa').doc(kelas).collection('data').get();
            snapshot.forEach(doc => students.push(doc.data()));
        }
        allStudentsCache = students;
        // Simpan ke session storage untuk efisiensi
        sessionStorage.setItem('allStudentsCache', JSON.stringify(allStudentsCache));
    } catch (error) {
        console.error("Gagal memuat data siswa untuk pencarian:", error);
    }
}


/**
 * Menangani input pada kolom pencarian dan menampilkan hasilnya.
 */
function handleSearch(e) {
    const searchTerm = e.target.value.toLowerCase().trim();
    const resultsContainer = document.getElementById('search-results');
    
    if (searchTerm.length < 3) {
        resultsContainer.innerHTML = '<p style="text-align:center; color: var(--text-light);">Ketik minimal 3 huruf...</p>';
        return;
    }

    const filteredStudents = allStudentsCache.filter(siswa => 
        siswa.nama.toLowerCase().includes(searchTerm) || 
        siswa.nis.includes(searchTerm)
    );

    if (filteredStudents.length === 0) {
        resultsContainer.innerHTML = '<p style="text-align:center; color: var(--text-light);">Siswa tidak ditemukan.</p>';
        return;
    }

    resultsContainer.innerHTML = '';
    filteredStudents.slice(0, 10).forEach(siswa => { // Batasi 10 hasil
        const item = document.createElement('div');
        item.className = 'search-result-item';
        item.innerHTML = `
            <div>
                <p class="nama">${siswa.nama}</p>
                <p class="kelas">${siswa.nis} - ${siswa.kelas.replace(/_/g, ' ')}</p>
            </div>
            <button class="btn btn-secondary btn-sm btn-absen-darurat" 
                    data-nis="${siswa.nis}" 
                    data-nama="${siswa.nama}"
                    data-kelas="${siswa.kelas}">
                Absenkan
            </button>
        `;
        resultsContainer.appendChild(item);
    });
}


/**
 * Menangani klik pada tombol "Absenkan" di hasil pencarian.
 */
async function handleEmergencyAttendance(e) {
    if (!e.target.classList.contains('btn-absen-darurat')) return;

    const button = e.target;
    const { nis, nama, kelas } = button.dataset;

    if (!confirm(`Anda yakin ingin mengabsenkan ${nama} (${nis}) secara manual?`)) return;

    const today = getLocalDateString();
    const attendanceRef = db.collection('absensi').doc(today).collection('data').doc(nis);
    
    try {
        const attDoc = await attendanceRef.get();
        if (attDoc.exists) {
            showToast(`${nama} sudah tercatat absen hari ini.`, 'warning');
            return;
        }

        const now = new Date();
        const lateThreshold = new Date();
        lateThreshold.setHours(6, 30, 0, 0);
        const status = now > lateThreshold ? 'Hadir (Telat)' : 'Hadir';

        const attendanceRecord = {
            nis,
            nama,
            kelas,
            status,
            waktu: now.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            timestamp: serverTimestamp(),
            metode: 'manual_osis' // Metode khusus
        };

        await attendanceRef.set(attendanceRecord);
        
        // Perbarui UI popup sukses
        document.getElementById('popup-title').textContent = "Absen Darurat Berhasil";
        document.getElementById('popup-message').textContent = `${nama} telah berhasil diabsenkan.`;
        showSuccessPopup();
        document.getElementById('search-siswa-input').value = '';
        document.getElementById('search-results').innerHTML = '<p style="text-align:center; color: var(--text-light);">Hasil pencarian akan muncul di sini.</p>';

    } catch (error) {
        console.error("Gagal melakukan absen darurat:", error);
        showToast("Gagal menyimpan absensi. Cek konsol.", "error");
    }
}


/**
 * Memuat data ringkasan kehadiran (tidak berubah).
 */
function loadOsisDashboard() {
    const today = getLocalDateString();
    const totalHadirEl = document.getElementById('total-hadir');
    const totalTelatEl = document.getElementById('total-telat');

    db.collection('absensi').doc(today).collection('data').onSnapshot(snapshot => {
        let hadirCount = 0;
        let telatCount = 0;
        snapshot.forEach(doc => {
            const data = doc.data();
            if (data.status.includes('Hadir')) {
                hadirCount++;
                if (data.status === 'Hadir (Telat)') {
                    telatCount++;
                }
            }
        });
        if(totalHadirEl) totalHadirEl.textContent = hadirCount;
        if(totalTelatEl) totalTelatEl.textContent = telatCount;
    });
}
