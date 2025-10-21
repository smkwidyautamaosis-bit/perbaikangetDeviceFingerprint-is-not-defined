/*
 * Nama File: statistik.js
 * Proyek: Redesign Aplikasi Absensi SMK Widya Utama
 * Deskripsi: Logika untuk halaman Statistik Absensi Bulanan.
 * Versi: 2.1 (Perbaikan Peringkat Kehadiran Tercepat)
*/

document.addEventListener('DOMContentLoaded', () => {
    // Fungsi checkAdminAuth() dan populateDropdowns ada di main.js
    // checkAdminAuth(); 
    initializeStatsFilters();

    const lihatStatistikBtn = document.getElementById('lihat-statistik-btn');
    if (lihatStatistikBtn) {
        lihatStatistikBtn.addEventListener('click', loadMonthlyStats);
    }
});

function initializeStatsFilters() {
    populateTahunDropdown('stats-tahun-filter');
    populateBulanDropdown('stats-bulan-filter');
    populateKelasDropdown('stats-kelas-filter');

    // Set nilai default ke bulan dan tahun saat ini
    document.getElementById('stats-tahun-filter').value = new Date().getFullYear();
    const currentMonth = String(new Date().getMonth() + 1).padStart(2, '0');
    document.getElementById('stats-bulan-filter').value = currentMonth;
}

async function loadMonthlyStats() {
    const tahun = document.getElementById('stats-tahun-filter').value;
    const bulan = document.getElementById('stats-bulan-filter').value;
    const kelasSelect = document.getElementById('stats-kelas-filter');
    const kelas = kelasSelect.value;
    const kelasNama = kelasSelect.options[kelasSelect.selectedIndex].text;
    const hasilContainer = document.getElementById('hasil-statistik-container');

    if (!kelas) {
        showToast("Silakan pilih kelas terlebih dahulu.", "error");
        return;
    }

    showToast("Memuat data statistik...", "success");
    hasilContainer.style.display = 'none';

    try {
        const absensiSnapshot = await db.collectionGroup('data').get();
        const monthlyData = [];

        absensiSnapshot.forEach(doc => {
            const absensi = doc.data();
            if (absensi.timestamp && absensi.timestamp.toDate) {
                const absensiDate = absensi.timestamp.toDate();
                if (absensi.kelas === kelas &&
                    absensiDate.getFullYear() == tahun &&
                    absensiDate.getMonth() == (bulan - 1)) {
                    monthlyData.push(absensi);
                }
            }
        });

        if (monthlyData.length === 0) {
            showToast("Tidak ada data absensi untuk periode ini.", "warning");
            // Tampilkan container hasil agar pesan "tidak ada data" bisa muncul di list
            hasilContainer.style.display = 'block';
            renderFastestMonthly([], kelasNama);
            renderMostLateMonthly([], kelasNama);
            return;
        }

        renderFastestMonthly(monthlyData, kelasNama);
        renderMostLateMonthly(monthlyData, kelasNama);
        hasilContainer.style.display = 'block';

    } catch (error) {
        console.error("Gagal memuat statistik bulanan:", error);
        showToast("Gagal memuat data. Cek konsol.", "error");
    }
}

/**
 * --- PERBAIKAN LOGIKA ---
 * Merender peringkat siswa tercepat berdasarkan rekor terbaik masing-masing siswa.
 * @param {Array} data - Data absensi bulanan.
 * @param {string} kelasNama - Nama kelas untuk subjudul.
 */
function renderFastestMonthly(data, kelasNama) {
    const listElement = document.getElementById('fastest-list');
    const subtitleElement = document.getElementById('fastest-list-subtitle');
    if (!listElement || !subtitleElement) return;

    subtitleElement.textContent = `Kelas: ${kelasNama}`;

    // 1. Temukan waktu tercepat untuk SETIAP siswa
    const fastestByStudent = data
        // --- PERBAIKAN: Pastikan hanya data dengan waktu valid yang diproses ---
        .filter(att => att.status.includes('Hadir') && att.waktu !== '-') 
        .reduce((acc, curr) => {
            const nis = curr.nis;
            const currentTime = curr.waktu;

            // Jika siswa belum ada di daftar, atau waktu saat ini lebih cepat dari waktu tersimpan
            if (!acc[nis] || currentTime < acc[nis].waktu) {
                acc[nis] = {
                    nama: curr.nama,
                    waktu: currentTime,
                    tanggal: curr.timestamp.toDate().getDate() // Simpan tanggal rekor tercepatnya
                };
            }
            return acc;
        }, {});

    // 2. Ubah objek menjadi array dan urutkan berdasarkan waktu
    const sortedStudents = Object.values(fastestByStudent)
        .sort((a, b) => a.waktu.localeCompare(b.waktu));

    // 3. Ambil 5 siswa teratas
    const topFive = sortedStudents.slice(0, 5);
    const medals = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'];
    
    listElement.innerHTML = '';
    
    if (topFive.length === 0) {
        listElement.innerHTML = `<li style="color: var(--text-light); padding: 1rem 0;">Tidak ada data kehadiran untuk ditampilkan.</li>`;
        return;
    }

    topFive.forEach((siswa, index) => {
        const li = document.createElement('li');
        li.className = `leaderboard-item rank-${index + 1}`;
        li.innerHTML = `
            <div class="leaderboard-rank medal">${medals[index] || '🔹'}</div>
            <div class="leaderboard-info">
                <div class="name">${siswa.nama}</div>
                <div class="detail">Rekor tercepat tgl ${siswa.tanggal}</div>
            </div>
            <div class="leaderboard-time">${siswa.waktu}</div>
        `;
        listElement.appendChild(li);
    });
}


/**
 * Merender daftar siswa yang paling sering terlambat.
 * Logika ini sudah benar.
 */
function renderMostLateMonthly(data, kelasNama) {
    const listElement = document.getElementById('most-late-list');
    const subtitleElement = document.getElementById('most-late-subtitle');
    if (!listElement || !subtitleElement) return;
    
    subtitleElement.textContent = `Kelas: ${kelasNama}`;

    const lateCountsByNis = data
        .filter(att => att.status === 'Hadir (Telat)')
        .reduce((acc, curr) => {
            if (!acc[curr.nis]) {
                acc[curr.nis] = { nama: curr.nama, count: 0 };
            }
            acc[curr.nis].count += 1;
            return acc;
        }, {});

    const sortedLate = Object.values(lateCountsByNis)
        .sort((a, b) => b.count - a.count)
        .slice(0, 5);

    listElement.innerHTML = '';
    if (sortedLate.length === 0) {
        listElement.innerHTML = `<li style="color: var(--text-light); padding: 1rem 0;">Tidak ada siswa yang terlambat pada periode ini.</li>`;
        return;
    }

    sortedLate.forEach((siswa) => {
        const li = document.createElement('li');
        li.className = 'stats-item';
        li.innerHTML = `
             <svg class="stats-icon" xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><polyline points="12 6 12 12 16 14"></polyline></svg>
            <div class="leaderboard-info">
                <div class="name">${siswa.nama}</div>
            </div>
            <div class="leaderboard-time">${siswa.count} kali</div>
        `;
        listElement.appendChild(li);
    });
}

